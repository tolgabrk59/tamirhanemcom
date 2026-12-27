const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {srcPath}=require('./_paths.cjs')
const r=require('./_render.cjs').createRenderer().load(srcPath('src/lib/earningsRules.ts'))
const now=Date.parse('2026-12-19T10:00:00+03:00')
// HAKEDIS.md §2, the documented reply of randevu-hesaplasmalari/ozet?servisId=11&kalemler=1. The panel home reads it (PanelHome.tsx).
const DOC={servisId:11,hesaplandi:'2026-12-24T08:28:52.316Z',
 kazanilan:{bugun:0,hafta:192,ay:408,yil:408,toplam:408,adet:2},
 bekleyen:{toplam:408,adet:2,nomupay:192,iban:216,incelemede:0},
 odenen:{toplam:0,adet:0},beklenen:{toplam:0,adet:0},askida:{adet:0},
 kalemler:[
  {randevuId:588,sinif:'bekleyen',tutar:192,kanal:'nomupay',asama:'itiraz_suresi',tarih:'2026-12-23T16:09:27.388Z',odemeTarihi:null},
  {randevuId:566,sinif:'bekleyen',tutar:216,kanal:'platform_iban',asama:'fatura_bekliyor',tarih:'2026-12-13T17:05:00.324Z',odemeTarihi:null}]}
const item=(patch={})=>({randevuId:9,sinif:'bekleyen',tutar:300,kanal:'nomupay',asama:'aktarim_bekliyor',tarih:null,odemeTarihi:null,...patch})
// Rows of randevu-hesaplasmalari as the proxy passes them on (api/mobil/route.ts business-settlements).
const rows=[
 {id:1,senaryo:'tamamlandi',durum:'hesaplandi',servis_payi:270,platform_komisyonu:30,visit:{id:588}},
 {id:2,senaryo:'tamamlandi',durum:'servise_odendi',servis_payi:100,platform_komisyonu:10,visit:{id:566}},
 {id:3,senaryo:'gelmedi',durum:'hesaplandi',servis_payi:225,platform_komisyonu:75,sgate_released_at:'2026-12-18T12:00:00+03:00',visit:{id:701}},
 {id:4,senaryo:'iptal_24plus',durum:'iptal',servis_payi:50,platform_komisyonu:5,visit:{id:702}},
 {id:5,senaryo:'free_rebook_credit',durum:'hesaplandi',servis_payi:0,platform_komisyonu:0},
 {id:6,senaryo:'reddedildi',durum:'hesaplandi',servis_payi:0,platform_komisyonu:0},
]
test('free rebook rows are hidden',()=>assert.deepEqual(r.visibleSettlements(rows).map(x=>x.id),[1,2,3,4,6]))

// ---- The panel home's summary (randevu-hesaplasmalari/ozet) ----
test('the documented summary of business 11: 408 waiting = 192 NomuPay + 216 IBAN',()=>{
 const s=r.parseEarningsSummary(DOC,11)
 assert.deepEqual(s.kazanilan,{bugun:0,hafta:192,ay:408,yil:408,toplam:408})
 assert.deepEqual(s.bekleyen,{toplam:408,nomupay:192,iban:216})
 assert.equal(s.bekleyen.nomupay+s.bekleyen.iban,s.bekleyen.toplam)
 assert.deepEqual(s.odenen,{toplam:0})
 assert.deepEqual(s.kalemler.map(k=>[k.randevuId,k.sinif,k.tutar,k.kanal,k.asama]),[[588,'bekleyen',192,'nomupay','itiraz_suresi'],[566,'bekleyen',216,'platform_iban','fatura_bekliyor']])
 assert.equal(r.parseEarningsSummary(DOC,12),null,'the summary of another business is not this one')
})
test('a reply in another shape is no summary',()=>{
 const broken=[null,undefined,[],'408',{},{...DOC,kazanilan:undefined},{...DOC,kalemler:undefined},{...DOC,kalemler:{}},
  {...DOC,bekleyen:{...DOC.bekleyen,toplam:'408 TL'}},{...DOC,bekleyen:{...DOC.bekleyen,nomupay:null}},{...DOC,bekleyen:{...DOC.bekleyen,iban:undefined}},
  {...DOC,kazanilan:{...DOC.kazanilan,hafta:NaN}},{...DOC,kazanilan:{...DOC.kazanilan,toplam:-1}},{...DOC,odenen:{}},
  {...DOC,kalemler:[null]},{...DOC,kalemler:[item({randevuId:'588'})]},{...DOC,kalemler:[item({randevuId:0})]},
  {...DOC,kalemler:[item({sinif:'iptal'})]},{...DOC,kalemler:[item({tutar:'192,00'})]},
  {...DOC,kalemler:[item({kanal:'havale'})]},{...DOC,kalemler:[item({kanal:null})]},{...DOC,kalemler:[item({sinif:'odendi',kanal:undefined})]}]
 for(const raw of broken)assert.equal(r.parseEarningsSummary(raw,11),null,JSON.stringify(raw))
 // Nothing is owed yet on these two, so they need no channel.
 for(const sinif of ['beklenen','askida'])assert.equal(r.parseEarningsSummary({...DOC,kalemler:[item({sinif,kanal:null,asama:null})]},11).kalemler[0].kanal,null)
})
// Strapi returns a decimal column as text. Canlıda doğrulanmadı; both shapes must read the same.
const NOT_AMOUNTS=['',' ','abc','-408','NaN','Infinity','-Infinity','1,234','1.234,50','408,00','1 234',' 408','408 ','408.','.5','1e3','0x10','+408','408 TL','9'.repeat(400),NaN,Infinity,-Infinity,-1,-0.01,null,undefined,true,[],[408],{}]
test('amounts sent as plain decimal text are read as their numbers',()=>{
 const textual={...DOC,
  kazanilan:{bugun:'0',hafta:'192.00',ay:'408',yil:'408.00',toplam:'408.00',adet:'2'},
  bekleyen:{toplam:'408.00',adet:'2',nomupay:'192.00',iban:'216.5',incelemede:'0.00'},
  odenen:{toplam:'0.00',adet:'0'},
  kalemler:DOC.kalemler.map(k=>({...k,tutar:k.tutar.toFixed(2)}))}
 const s=r.parseEarningsSummary(textual,11)
 assert.deepEqual(s.kazanilan,{bugun:0,hafta:192,ay:408,yil:408,toplam:408})
 assert.deepEqual(s.bekleyen,{toplam:408,nomupay:192,iban:216.5})
 assert.deepEqual(s.odenen,{toplam:0})
 assert.deepEqual(s.kalemler.map(k=>k.tutar),[192,216])
 for(const k of s.kalemler)assert.equal(typeof k.tutar,'number')
 assert.deepEqual(r.parseEarningsSummary({...DOC,kalemler:[item({tutar:'300.00'})]},11).kalemler[0].tutar,300)
})
test('text that is not a plain decimal is never an amount',()=>{
 for(const bad of NOT_AMOUNTS){
  const label=String(JSON.stringify(bad)??bad)+' '+typeof bad
  for(const key of ['bugun','hafta','ay','yil','toplam'])assert.equal(r.parseEarningsSummary({...DOC,kazanilan:{...DOC.kazanilan,[key]:bad}},11),null,'kazanilan.'+key+' '+label)
  for(const key of ['toplam','nomupay','iban'])assert.equal(r.parseEarningsSummary({...DOC,bekleyen:{...DOC.bekleyen,[key]:bad}},11),null,'bekleyen.'+key+' '+label)
  assert.equal(r.parseEarningsSummary({...DOC,odenen:{...DOC.odenen,toplam:bad}},11),null,'odenen.toplam '+label)
  assert.equal(r.parseEarningsSummary({...DOC,kalemler:[item({tutar:bad})]},11),null,'tutar '+label)
 }
})

// ---- The Kazanç screen: the sums over its rows, as the published app computes them ----
// Mobile app/(user)/OdemeTakibi.tsx (2026-12-16) :449-460 and :463-487; user decision of 2026-12-27,
// "Hakediş/kazanç hesabı ve süzgeci mobildeki gibi olsun". The app does not call randevu-hesaplasmalari/ozet.
test('the four boxes are the sums over the rows (OdemeTakibi.tsx:449-460): Toplam Hakediş, Aktarım Bekleyen, Aktarılan, Platform Payı',()=>{
 // Rows 1-3 are not cancelled and have a share: 1 waits, 2 was paid by the platform, 3 was released by NomuPay.
 const t=r.settlementTotals(r.visibleSettlements(rows))
 assert.deepEqual(t,{total:595,pending:270,paid:325,commission:115})
 // :458-460 toplamKomisyon is read over every record that is not cancelled and has a fee, the rows without a share among them.
 const feeOnly={id:7,senaryo:'iptal_telafi_suresi_doldu',durum:'hesaplandi',servis_payi:0,platform_komisyonu:12}
 assert.deepEqual(r.settlementTotals([...r.visibleSettlements(rows),feeOnly]),{total:595,pending:270,paid:325,commission:127})
 // The cancelled row 4 (fee 5) is in no sum; a fee that is not positive adds nothing.
 assert.deepEqual(r.settlementTotals([rows[3]]),{total:0,pending:0,paid:0,commission:0})
 assert.deepEqual(r.settlementTotals([feeOnly,{id:8,durum:'hesaplandi',servis_payi:40,platform_komisyonu:0}]),{total:40,pending:40,paid:0,commission:12})
 // :453 aktarildiMi: the release date, or "servise ödendi", whichever the row says.
 assert.deepEqual([rows[0],rows[1],rows[2],rows[3]].map(r.transferred),[false,true,true,false])
 assert.equal(r.transferred({durum:'iptal',sgate_released_at:'2026-12-18T12:00:00+03:00'}),true,'the mark itself, as in the app')
 // :392-397 parseFloat(...) || 0: Strapi sends decimals as text; what is not a number is 0.
 const text=[{id:9,durum:'hesaplandi',servis_payi:'270.00',platform_komisyonu:'30.00'},{id:10,durum:'iptal',servis_payi:'50.00',platform_komisyonu:'5.00'},{id:11,durum:'hesaplandi',servis_payi:null,platform_komisyonu:'x'}]
 assert.deepEqual(r.settlementTotals(text),{total:270,pending:270,paid:0,commission:30})
 // No float dust in a sum.
 const tenth={durum:'hesaplandi',platform_komisyonu:0}
 assert.equal(r.settlementTotals([{...tenth,servis_payi:0.1},{...tenth,servis_payi:0.2}]).total,0.3)
 assert.deepEqual(r.settlementTotals([]),{total:0,pending:0,paid:0,commission:0})
})
test('the badge and the note of a history card are the row\'s own (kayitDurumu, OdemeTakibi.tsx:463-487)',()=>{
 const row=(patch={})=>({id:9,senaryo:'tamamlandi',durum:'hesaplandi',servis_payi:300,...patch})
 const at=new Date(2026,11,18,12).toISOString()
 const badge=(patch,when)=>r.settlementStatus(row(patch),when)
 assert.deepEqual(badge({senaryo:'iptal_24plus',durum:'iptal',servis_payi:300}),{label:'İptal',paid:false,tone:'gray',meta:null})
 assert.deepEqual(badge({servis_payi:0}),{label:'Ödeme yok',paid:false,tone:'gray',meta:null})
 assert.deepEqual(badge({durum:'servise_odendi',odeme_tarihi:at}),{label:"IBAN'a ödendi",paid:true,tone:'green',meta:"Platform 18 Ara 12:00 tarihinde IBAN'ınıza gönderdi"})
 assert.deepEqual(badge({durum:'servise_odendi'}),{label:"IBAN'a ödendi",paid:true,tone:'green',meta:"IBAN'ınıza gönderildi"})
 assert.deepEqual(badge({sgate_released_at:at}),{label:'Aktarıldı',paid:true,tone:'green',meta:'NomuPay hesabınıza 18 Ara 12:00 aktarıldı; bankanıza NomuPay ödeme takvimiyle geçer'})
 assert.deepEqual(badge({odeme_kanali:'platform_iban'}),{label:'Ödeme bekliyor',paid:false,tone:'amber',meta:"Platform tarafından IBAN'ınıza ödenecek"})
 assert.deepEqual(badge({odeme_kanali:'platform_iban',platform_kredi_faturasi:true}),{label:'Ödeme bekliyor',paid:false,tone:'amber',meta:"Kredi ödemesi: platforma 300,00 ₺ (KDV dahil) ayrı fatura kesin; ödeme IBAN'ınıza yapılır"})
 // :482-485: within 24 hours of the completion of a finished appointment the transfer waits for the objections.
 const done=new Date(2026,11,18,13).getTime()
 assert.deepEqual(badge({tamamlandi_at:new Date(done).toISOString()},done+3600000),{label:'İtiraz süresi',paid:false,tone:'sky',meta:'Aktarım 19 Ara 13:00 sonrası'})
 assert.equal(badge({tamamlandi_at:new Date(done).toISOString()},done+86400000).label,'Aktarım sırada','the 24 hours are over')
 assert.equal(badge({senaryo:'gelmedi',tamamlandi_at:new Date(done).toISOString()},done+3600000).label,'Aktarım sırada','only a finished appointment has an objection period')
 assert.deepEqual(badge({}),{label:'Aktarım sırada',paid:false,tone:'amber',meta:'NomuPay hesabınıza aktarılacak'})
 // The marks are read in the order of the app (:465-486).
 assert.equal(badge({durum:'iptal',sgate_released_at:at,servis_payi:300}).label,'İptal')
 assert.equal(badge({durum:'servise_odendi',servis_payi:0}).label,'Ödeme yok')
 assert.equal(badge({durum:'servise_odendi',sgate_released_at:at}).label,"IBAN'a ödendi")
})
test('the amount of a card is the row\'s own share, never below zero (GecmisKart, OdemeTakibiKartlari.tsx:334)',()=>{
 const view=(patch={})=>r.settlementView({id:9,durum:'hesaplandi',servis_payi:300,...patch})
 assert.deepEqual(view(),{status:r.settlementStatus({id:9,durum:'hesaplandi',servis_payi:300}),share:300})
 assert.equal(view({servis_payi:'45.00'}).share,45)
 assert.equal(view({servis_payi:-3}).share,0)
 assert.equal(view({servis_payi:null}).share,0)
 // A cancelled row keeps the share that was written on its card (mobile); it is in no sum.
 assert.deepEqual([view({durum:'iptal',servis_payi:777}).share,r.settlementTotals([{id:9,durum:'iptal',servis_payi:777}]).total],[777,0])
})
test('the Kazanç screen reads no server summary and has no filter: the sums are the rows\', as the published app does (decision of 2026-12-27)',()=>{
 const page=fs.readFileSync(srcPath('src/app/isletmem/kazanc/page.tsx'),'utf8')
 const records=fs.readFileSync(srcPath('src/app/isletmem/BusinessRecords.tsx'),'utf8')
 const rules=fs.readFileSync(srcPath('src/lib/earningsRules.ts'),'utf8')
 // OdemeTakibi.tsx:308, 370: the app reads appointments and randevu-hesaplasmalari only; randevu-hesaplasmalari/ozet
 // (HAKEDIS.md §2) belongs to the unpublished draft and, on the web, to the panel home.
 assert.doesNotMatch(page,/business-earnings|parseEarningsSummary|EarningsSummary|Hakediş özeti/)
 assert.match(page,/settlementTotals\(records\)/)
 assert.match(page,/business-settlements\//)
 // :704-739: every row in the order of the server; no chips, no filter.
 assert.doesNotMatch(records,/aria-pressed|FILTERS|Geçmiş süzgeci|süzgeçte|settlementGroup|rowEarnings|items=|stale/)
 assert.match(records,/rows\.slice\(0, count\)/)
 for(const gone of ['earningItems','rowEarnings','earnedCommission','settlementGroup','fallbackTotals','fallbackStatus'])assert.equal(r[gone],undefined,gone)
 for(const kept of ['settlementTotals','settlementStatus','settlementView','transferred','visibleSettlements','parseEarningsSummary'])assert.equal(typeof r[kept],'function',kept)
 // The summary parser stays for the panel home.
 assert.match(fs.readFileSync(srcPath('src/app/isletmem/PanelHome.tsx'),'utf8'),/parseEarningsSummary/)
 // A share is added up in settlementTotals only.
 assert.equal((rules.match(/reduce\([^\n]*servis_payi/g)||[]).length,1)
 assert.match(rules,/export function settlementTotals\(rows: Settlement\[\]\)[\s\S]*?servis_payi[\s\S]*?platform_komisyonu/)
 // durum is read for the two questions of the app only (:453, :465): paid by the platform, or cancelled.
 const code=rules.replace(/\/\/[^\n]*/g,'').replace(/\/\*[\s\S]*?\*\//g,'')
 assert.doesNotMatch(code,/hesaplandi\b/)
 for(const read of code.match(/\.durum\b[^\n]{0,30}/g)||[])assert.match(read,/^\.durum [!=]== '(iptal|servise_odendi)'/,read)
})
test('scenario labels',()=>assert.equal(r.SCENARIO_LABELS.iptal_telafi_suresi_doldu,'Telafi hakkı yandı'))
test('the strip of a card never prints a raw code: every visible scenario of the schema has a label, an unlisted one is "Diğer işlem"',()=>{
 assert.equal(typeof r.scenarioLabel,'function')
 assert.deepEqual(['iade_kart','iade_cuzdan','iptal_free_rebooking'].map(r.scenarioLabel),['Karta iade','Krediye iade','İptal (ücretsiz telafi)'])
 // randevu-hesaplasma schema.json, senaryo enum without the hidden free_rebook_* rows.
 const ENUM=['tamamlandi','iptal_24plus','iptal_6_24s','iptal_3_6s','iptal_3_24s','iptal_3s_alti','iptal_free_rebooking','iptal_telafi_suresi_doldu','gelmedi','reddedildi','iade_cuzdan','iade_kart']
 for(const code of ENUM){
  assert.equal(r.scenarioLabel(code),r.SCENARIO_LABELS[code],code)
  assert.doesNotMatch(r.scenarioLabel(code),/_|^Diğer işlem$/,code)
 }
 for(const empty of ['',undefined,null])assert.equal(r.scenarioLabel(empty),'Tamamlandı')
 for(const code of ['yeni_senaryo','IADE_KART','iade_kart ','constructor','toString','__proto__','hasOwnProperty','0'])assert.equal(r.scenarioLabel(code),'Diğer işlem',code)
})
const apt=(patch)=>({status:'Onaylandı',price:300,paymentMethod:'card',appointmentDate:'2026-12-21',timeSlot:'10:00-10:30',...patch})
test('expected earning and bands',()=>{
 const far=r.calcEarnings(apt(),now);assert.deepEqual([far.expected,far.platform,far.minimum,far.percent,far.level],[270,30,0,0,'yok'])
 const edge=r.calcEarnings(apt({appointmentDate:'2026-12-20'}),now);assert.deepEqual([edge.minimum,edge.level],[67.5,'kismi'])
 const d=r.calcEarnings(apt({appointmentDate:'2026-12-19',timeSlot:'20:00-20:30'}),now);assert.deepEqual([d.minimum,d.percent,d.level],[67.5,22.5,'kismi'])
 const e=r.calcEarnings(apt({appointmentDate:'2026-12-19',timeSlot:'14:00-14:30'}),now);assert.deepEqual([e.minimum,e.percent],[112.5,37.5])
 const f=r.calcEarnings(apt({appointmentDate:'2026-12-19',timeSlot:'12:00-12:30'}),now);assert.deepEqual([f.minimum,f.percent,f.level],[225,75,'yuksek'])
 const g=r.calcEarnings(apt({appointmentDate:'2026-12-19',timeSlot:'09:00-09:30'}),now);assert.deepEqual([g.minimum,g.percent,g.level,g.label],[270,100,'tam','Müşteri artık iptal edemez'])
 const h=r.calcEarnings(apt({status:'İşlem Başladı'}),now);assert.equal(h.level,'tam')
 const c=r.calcEarnings(apt({paymentMethod:'wallet',creditServiceAmount:250}),now);assert.deepEqual([c.credit,c.expected,c.platform],[true,250,50])
 const custom=r.calcEarnings(apt({commissionRate:25}),now);assert.deepEqual([custom.expected,custom.platform],[225,75])
 const stamped=r.calcEarnings(apt({commissionRate:25,commissionAmount:30}),now);assert.deepEqual([stamped.expected,stamped.platform],[270,30])
 const mobileShape=r.calcEarnings(apt({commission_rate:25,commission_amount:null}),now);assert.deepEqual([mobileShape.expected,mobileShape.platform],[225,75])
 const zeroStamped=r.calcEarnings(apt({commission_rate:25,commission_amount:0}),now);assert.deepEqual([zeroStamped.expected,zeroStamped.platform],[225,75])
 const legacy=r.calcEarnings(apt({commissionRate:null,commissionAmount:null}),now);assert.deepEqual([legacy.expected,legacy.platform],[270,30])
 assert.equal(r.calcEarnings(apt({appointmentDate:''}),now).label,'Tarih belirsiz')})
test('pending earnings follow the matched slot even when a newer proposal exists',()=>{
 const row=apt({status:'Tarih Belirlendi',commissionAmount:45,panelSlot:{date:'2026-12-19',timeSlot:'14:00-14:30'}})
 const estimate=r.calcEarnings(row,now)
 assert.deepEqual([estimate.hoursLeft,estimate.minimum,estimate.expected],[4,112.5,255])
 const missing=r.calcEarnings({...row,panelSlot:null},now)
 assert.deepEqual([missing.label,missing.minimum],['Tarih belirsiz',0])
 const dateOnly=apt({panelSlot:{date:'2026-12-19',timeSlot:''}})
 assert.equal(r.appointmentStart(dateOnly),now-3600000)
 assert.equal(r.pendingAction(dateOnly,r.calcEarnings(dateOnly,now).hoursLeft),'status')
})
test('pending card offers completion only after work has started',()=>{
 for(const status of ['Onaylandı','Tarih Belirlendi'])assert.equal(r.pendingAction({status},-1),'status')
 for(const status of ['İşlem Başladı','Araç Hazır']){
  assert.equal(r.pendingAction({status},-1),'complete')
  assert.equal(r.pendingAction({status},5),'status')
  assert.equal(r.pendingAction({status,completedByService:true},-1),'remind')
  assert.equal(r.pendingAction({status,completedByService:true,completedByUser:true},-1),'status')
 }
 assert.equal(r.pendingAction({status:'Onaylandı'},5),'status')
 assert.equal(r.pendingAction({status:'Onaylandı',completedByService:true},-1),'remind')
 assert.equal(r.pendingAction({status:'Onaylandı',completedByService:true,completedByUser:true},-1),'status')
})
test('answer validation',()=>{assert.equal(r.validateAnswer('  '),'Lütfen yanıtınızı yazın.');assert.equal(r.validateAnswer('x'.repeat(501)),'Yanıt en fazla 500 karakter olabilir.');assert.equal(r.validateAnswer('Evet var'),null)})

test('pending time label matches the mobile boundaries', () => {
  assert.deepEqual([0, 0.5, 1, 1.25, 24, 48].map(r.appointmentTimeLabel),
    ['Saati geldi', '30 dk kaldı', '1 sa 0 dk kaldı', '1 sa 15 dk kaldı', '1 gün kaldı', '2 gün kaldı'])
})
test('the time left never shows 60 minutes', () => {
  assert.deepEqual([0.9999, 4.9999, 23.9999].map(r.appointmentTimeLabel), ['1 sa 0 dk kaldı', '5 sa 0 dk kaldı', '1 gün kaldı'])
})
test('only owner confirmation starts the updatedAt + 24h clock', () => {
  const row = {updatedAt: new Date(now).toISOString(), completedByService: true, readyAt: new Date(now-5000).toISOString()}
  assert.equal(r.pendingDeadline(row), now+86400000)
  assert.equal(r.pendingDeadline({...row, completedByUser:true}), null)
  assert.equal(r.pendingDeadline({...row, completedByService:false}), null)
  assert.equal(r.pendingDeadline({...row, updatedAt:'bad'}), null)
})

for (const [name, fields, net, fee] of [
  ['zero amount and rate', {commissionAmount:0, commissionRate:0}, 270, 30],
  ['zero amount without rate', {commissionAmount:0}, 270, 30],
  ['zero amount with null rate', {commissionAmount:0, commissionRate:null}, 270, 30],
  ['zero rate without amount', {commissionRate:0}, 270, 30],
  ['zero amount with custom rate', {commissionAmount:0, commissionRate:15}, 255, 45],
  ['null amount with custom rate', {commission_amount:null, commission_rate:15}, 255, 45],
  ['missing amount with custom rate', {commissionRate:15}, 255, 45],
  ['positive fee overrides rate', {commissionAmount:75, commissionRate:15}, 225, 75],
  ['positive fee overrides zero rate', {commission_amount:75, commission_rate:0}, 225, 75],
  ['half cent with missing fee', {price:0.05, commissionRate:10}, 0.04, 0.01],
  ['half cent with zero fee', {price:0.05, commission_amount:0, commission_rate:0}, 0.04, 0.01],
  ['half cent with null fields', {price:0.05, commissionAmount:null, commissionRate:null}, 0.04, 0.01],
  ['sub-cent fee', {price:0.01, commissionAmount:0, commissionRate:10}, 0.01, 0],
  ['full commission', {commissionRate:100, commissionAmount:0}, 0, 300],
  ['wallet special price', {paymentMethod:'wallet', creditServiceAmount:254, commissionAmount:0}, 254, 46],
  ['wallet without special price', {paymentMethod:'wallet', commissionAmount:0}, 300, 0],
  ['on-site', {paymentMethod:null, commissionAmount:0, commissionRate:0}, 300, 0],
  ['cash', {paymentMethod:'cash', commissionAmount:0}, 300, 0],
  ['replacement', {replacement:true, commissionAmount:0}, 300, 0],
  ['rebook generation', {isTelafi:true, commissionAmount:0}, 300, 0],
  ['transferred root', {transferred:true, commissionAmount:0}, 300, 0],
  ['free replacement', {replacement:true, price:0, commissionAmount:0}, 0, 0],
]) {
  test('pending earnings: ' + name, () => {
    const result = r.calcEarnings(apt({status:'İşlem Başladı', ...fields}), now)
    assert.deepEqual([result.expected, result.platform, result.minimum], [net, fee, net])
  })
}
