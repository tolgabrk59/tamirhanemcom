const test=require('node:test')
const assert=require('node:assert/strict')
const {srcPath}=require('./_paths.cjs')
const r=require('./_render.cjs').createRenderer().load(srcPath('src/lib/earningsRules.ts'))
const now=Date.parse('2026-12-19T10:00:00+03:00')
// HAKEDIS.md §2, the documented reply of randevu-hesaplasmalari/ozet?servisId=11&kalemler=1.
const DOC={servisId:11,hesaplandi:'2026-12-24T08:28:52.316Z',
 kazanilan:{bugun:0,hafta:192,ay:408,yil:408,toplam:408,adet:2},
 bekleyen:{toplam:408,adet:2,nomupay:192,iban:216,incelemede:0},
 odenen:{toplam:0,adet:0},beklenen:{toplam:0,adet:0},askida:{adet:0},
 kalemler:[
  {randevuId:588,sinif:'bekleyen',tutar:192,kanal:'nomupay',asama:'itiraz_suresi',tarih:'2026-12-23T16:09:27.388Z',odemeTarihi:null},
  {randevuId:566,sinif:'bekleyen',tutar:216,kanal:'platform_iban',asama:'fatura_bekliyor',tarih:'2026-12-13T17:05:00.324Z',odemeTarihi:null}]}
const rows=[
 {id:1,senaryo:'tamamlandi',durum:'hesaplandi',servis_payi:270,platform_komisyonu:30,visit:{id:588}},
 {id:2,senaryo:'tamamlandi',durum:'servise_odendi',servis_payi:100,platform_komisyonu:10,visit:{id:566}},
 {id:3,senaryo:'gelmedi',durum:'hesaplandi',servis_payi:225,platform_komisyonu:75,sgate_released_at:'2026-12-18T12:00:00+03:00',visit:{id:701}},
 {id:4,senaryo:'iptal_24plus',durum:'iptal',servis_payi:50,platform_komisyonu:5,visit:{id:702}},
 {id:5,senaryo:'free_rebook_credit',durum:'hesaplandi',servis_payi:0,platform_komisyonu:0},
 {id:6,senaryo:'reddedildi',durum:'hesaplandi',servis_payi:0,platform_komisyonu:0},
]
const item=(patch={})=>({randevuId:9,sinif:'bekleyen',tutar:300,kanal:'nomupay',asama:'aktarim_bekliyor',tarih:null,odemeTarihi:null,...patch})
test('free rebook rows are hidden',()=>assert.deepEqual(r.visibleSettlements(rows).map(x=>x.id),[1,2,3,4,6]))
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
test('a cancelled row keeps its servis_payi but earns nothing and shows nothing',()=>{
 const items=r.earningItems(r.parseEarningsSummary(DOC,11))
 assert.deepEqual(r.rowEarnings(rows,items).get(4),{})
 assert.deepEqual(r.settlementStatus(rows[3],undefined),{label:'Ödeme yok',paid:false,tone:'gray',meta:'Randevu iptal ya da iade edildi; bu randevudan hakediş doğmadı'})
 // A refused appointment with no share: HAKEDIS.md §3.2 gives every row without an item its note (it had none before).
 assert.deepEqual(r.settlementStatus(rows[5],undefined),{label:'Ödeme yok',paid:false,tone:'gray',meta:'Randevu iptal ya da iade edildi; bu randevudan hakediş doğmadı'})
 // "Platform Payı": 30 + 10 of the two earned rows; the cancelled 5 and the unlisted 75 stay out.
 assert.equal(r.earnedCommission(r.visibleSettlements(rows),items),40)
 assert.equal(r.earnedCommission(rows,new Map()),0)
 assert.deepEqual(r.rowEarnings([{id:7,servis_payi:300,visit:null}],items).get(7),{},'a row without an appointment has no item')
 assert.equal(r.earningItem,undefined,'rows get their item through rowEarnings only')
})
// A1: one item per appointment, so one row carries it.
test('A1 a cancelled row never carries the item of its appointment: the valid row of the same appointment does',()=>{
 const items=r.earningItems(r.parseEarningsSummary(DOC,11))
 const pair=[{id:1,senaryo:'iptal_24plus',durum:'iptal',servis_payi:192,platform_komisyonu:21,visit:{id:588}},{id:2,senaryo:'tamamlandi',durum:'hesaplandi',servis_payi:192,platform_komisyonu:21,visit:{id:588}}]
 for(const list of [pair,[...pair].reverse()]){
  const got=r.rowEarnings(list,items)
  assert.deepEqual(got.get(1),{},'the cancelled row has no item')
  assert.equal(got.get(2).item.randevuId,588)
  assert.equal(r.earnedCommission(list,items),21,'the commission of the cancelled row is not added')
 }
 assert.deepEqual(r.settlementStatus(pair[0],undefined,undefined),{label:'Ödeme yok',paid:false,tone:'gray',meta:'Randevu iptal ya da iade edildi; bu randevudan hakediş doğmadı'})
 // Alone it still has no item: the appointment's item belongs to a row that is not in this list.
 assert.deepEqual(r.rowEarnings([pair[0]],items).get(1),{})
 assert.equal(r.earnedCommission([pair[0]],items),0)
})
test('A1 two valid rows of one appointment: one carries the item, the commission counts once',()=>{
 const items=r.earningItems(r.parseEarningsSummary(DOC,11))
 const row=(id,servis_payi,platform_komisyonu)=>({id,senaryo:'tamamlandi',durum:'hesaplandi',servis_payi,platform_komisyonu,visit:{id:566}})
 // The row whose own share is the item's amount (216) carries it, whatever its place or id.
 for(const list of [[row(3,100,11),row(4,216,24)],[row(4,216,24),row(3,100,11)],[row(9,100,11),row(4,216,24)]]){
  const got=r.rowEarnings(list,items),other=list.find(x=>x.servis_payi===100).id
  assert.equal(got.get(4).item.tutar,216)
  assert.deepEqual(got.get(other),{why:'elsewhere'})
  assert.equal(r.earnedCommission(list,items),24)
 }
 // No row or both rows match: the newest record (highest id).
 for(const list of [[row(3,100,11),row(4,150,24)],[row(4,150,24),row(3,100,11)],[row(3,216,11),row(4,216,24)],[row(4,216,24),row(3,216,11)]]){
  const got=r.rowEarnings(list,items)
  assert.equal(got.get(4).item.randevuId,566)
  assert.deepEqual(got.get(3),{why:'elsewhere'})
  assert.equal(r.earnedCommission(list,items),24)
 }
 assert.deepEqual(r.settlementStatus(row(3,100,11),undefined,'elsewhere'),{label:'Ödeme yok',paid:false,tone:'gray',meta:'Bu randevunun hakedişi aynı randevunun diğer kaydında gösteriliyor'})
})
test('A2 a stale summary judges no row it has no item for; a cancelled row and a row without an appointment stay decided',()=>{
 const items=r.earningItems(r.parseEarningsSummary(DOC,11))
 const list=[{id:1,durum:'hesaplandi',servis_payi:300,visit:{id:900}},{id:2,durum:'iptal',servis_payi:300,visit:{id:901}},{id:3,durum:'hesaplandi',servis_payi:300,visit:null},{id:4,durum:'hesaplandi',servis_payi:192,visit:{id:588}}]
 const stale=r.rowEarnings(list,items,true)
 assert.deepEqual([stale.get(1),stale.get(2),stale.get(3)],[{why:'unknown'},{},{}])
 assert.equal(stale.get(4).item.randevuId,588)
 assert.deepEqual(r.rowEarnings(list,items).get(1),{},'with a fresh summary the same row earned nothing')
 const status=r.settlementStatus(list[0],undefined,'unknown')
 assert.deepEqual(status,{label:'Durum güncellenemedi',paid:false,tone:'gray',meta:'Hakediş özeti yenilenemedi; bu kaydın ödeme durumu şu an bilinmiyor'})
 assert.doesNotMatch(status.meta,/doğmadı|iptal|iade/)
})
test('status badges: one for every sinif, kanal and asama of HAKEDIS.md §3.2',()=>{
 const badge=patch=>{const s=r.settlementStatus({id:9,servis_payi:300},item(patch));return [s.label,s.paid,s.tone]}
 assert.deepEqual(badge({sinif:'beklenen',asama:'is_suruyor',kanal:null}),['Randevu sürüyor',false,'sky'])
 assert.deepEqual(badge({sinif:'beklenen',asama:'onay_bekliyor',kanal:'nomupay'}),['Randevu sürüyor',false,'sky'])
 assert.deepEqual(badge({sinif:'askida',asama:'telafi_bekliyor',kanal:null}),['Telafi hakkı açık',false,'gray'])
 assert.deepEqual(badge({asama:'itiraz_suresi'}),['İtiraz süresi',false,'sky'])
 for(const asama of ['aktarim_bekliyor','durduruldu',null,'yeni_asama'])assert.deepEqual(badge({asama}),['Aktarım sırada',false,'amber'],String(asama))
 for(const asama of ['fatura_bekliyor','odeme_bekliyor','durduruldu','itiraz_suresi',null])assert.deepEqual(badge({kanal:'platform_iban',asama}),['Ödeme bekliyor',false,'amber'],String(asama))
 for(const asama of ['aktarildi','odendi',null])assert.deepEqual(badge({sinif:'odendi',asama}),['Aktarıldı',true,'green'],String(asama))
 for(const asama of ['odendi','aktarildi',null])assert.deepEqual(badge({sinif:'odendi',kanal:'platform_iban',asama}),["IBAN'a ödendi",true,'green'],String(asama))
 // The badge follows the item the row carries, not the row's own marks. (A cancelled row carries none: see A1.)
 for(const row of [{durum:'hesaplandi'},{durum:'servise_odendi'},{sgate_released_at:'2026-12-18T12:00:00+03:00'},{servis_payi:0}]){
  const full={id:9,servis_payi:300,visit:{id:9},...row}
  assert.equal(r.settlementStatus(full,r.rowEarnings([full],new Map([[9,item()]])).get(9).item).label,'Aktarım sırada')
 }
 const cancelled={id:9,servis_payi:300,durum:'iptal',visit:{id:9}}
 assert.equal(r.settlementStatus(cancelled,r.rowEarnings([cancelled],new Map([[9,item()]])).get(9).item).label,'Ödeme yok')
})
test('E23-11/16 settlement texts: transfer dates, the text without a date and the sign after the amount',()=>{
 const local=(month,day,hour)=>new Date(2026,month-1,day,hour).toISOString()
 const meta=patch=>r.settlementStatus({id:9,senaryo:'gelmedi',servis_payi:300},item(patch)).meta
 assert.equal(meta({sinif:'beklenen'}),'İş tamamlanınca hakedişinize eklenir')
 assert.equal(meta({sinif:'askida'}),'Müşterinin telafi hakkı sürüyor; sonuca göre belli olacak')
 assert.equal(meta({asama:'itiraz_suresi',tarih:local(12,18,12)}),'Aktarım 19 Ara 12:00 sonrası')
 assert.equal(meta({asama:'itiraz_suresi'}),'İtiraz süresi bitince NomuPay hesabınıza aktarılacak')
 assert.equal(meta({}),'NomuPay hesabınıza aktarılacak')
 assert.equal(meta({kanal:'platform_iban',asama:'odeme_bekliyor'}),"Platform tarafından IBAN'ınıza ödenecek")
 assert.equal(meta({sinif:'odendi',kanal:'platform_iban'}),"IBAN'ınıza gönderildi")
 assert.equal(meta({sinif:'odendi',kanal:'platform_iban',odemeTarihi:local(12,18,12)}),"Platform 18 Ara 12:00 tarihinde IBAN'ınıza gönderdi")
 assert.equal(meta({sinif:'odendi',odemeTarihi:local(12,18,12)}),'NomuPay hesabınıza 18 Ara 12:00 aktarıldı; bankanıza NomuPay ödeme takvimiyle geçer')
 assert.equal(meta({sinif:'odendi'}),'NomuPay hesabınıza aktarıldı; bankanıza NomuPay ödeme takvimiyle geçer')
 assert.equal(meta({kanal:'platform_iban',asama:'fatura_bekliyor'}),"Kredi ödemesi: platforma 300,00 ₺ (KDV dahil) ayrı fatura kesin; ödeme IBAN'ınıza yapılır")
})
test('scenario labels',()=>assert.equal(r.SCENARIO_LABELS.iptal_telafi_suresi_doldu,'Telafi hakkı yandı'))
// Live 2026-12-24: #581, #580, #576, #575, #574 (iptal_24plus, share 0) and #550 (tamamlandi, share 0) had no note.
const VOID_NOTE='Randevu iptal ya da iade edildi; bu randevudan hakediş doğmadı',PLAIN_NOTE='Bu randevudan hakediş doğmadı'
test('HAKEDIS §3.2 every row without an item says why; only a cancelled, refunded or refused appointment is called one',()=>{
 const note=row=>{const s=r.settlementStatus({id:9,...row},undefined);assert.deepEqual([s.label,s.paid,s.tone],['Ödeme yok',false,'gray']);return s.meta}
 assert.equal(note({senaryo:'iptal_24plus',durum:'iptal',servis_payi:0}),VOID_NOTE,'#581')
 assert.equal(note({senaryo:'tamamlandi',durum:'hesaplandi',servis_payi:0}),PLAIN_NOTE,'#550')
 for(const senaryo of ['iptal_24plus','iptal_6_24s','iptal_3_6s','iptal_3_24s','iptal_3s_alti','iptal_free_rebooking','iptal_telafi_suresi_doldu','iade_kart','iade_cuzdan','reddedildi'])
  for(const servis_payi of [0,'0.00',null,undefined])assert.equal(note({senaryo,durum:'hesaplandi',servis_payi}),VOID_NOTE,senaryo+' '+servis_payi)
 // A finished or missed appointment that earned nothing was not cancelled.
 for(const senaryo of ['tamamlandi','gelmedi','',undefined,'yeni_senaryo','iptal','iade','reddedildi_degil'])
  for(const servis_payi of [0,'0.00','',null,undefined,-5,'abc'])assert.equal(note({senaryo,durum:'hesaplandi',servis_payi}),PLAIN_NOTE,senaryo+' '+servis_payi)
 assert.equal(note({senaryo:'tamamlandi',durum:'iptal',servis_payi:0}),VOID_NOTE,'durum iptal')
 for(const servis_payi of [225,'225.00',0.01])assert.equal(note({senaryo:'tamamlandi',durum:'hesaplandi',servis_payi}),VOID_NOTE,'a share that was written and earned nothing: '+servis_payi)
 // The other two reasons and the view without a summary keep their texts.
 assert.equal(r.settlementStatus({id:9,senaryo:'iptal_24plus',servis_payi:0},undefined,'elsewhere').meta,'Bu randevunun hakedişi aynı randevunun diğer kaydında gösteriliyor')
 assert.equal(r.settlementStatus({id:9,senaryo:'iptal_24plus',servis_payi:0},undefined,'unknown').meta,'Hakediş özeti yenilenemedi; bu kaydın ödeme durumu şu an bilinmiyor')
 assert.deepEqual(r.fallbackStatus({id:9,senaryo:'iptal_24plus',durum:'iptal',servis_payi:0}),{label:'İptal',paid:false,tone:'gray',meta:null})
 assert.deepEqual(r.fallbackStatus({id:9,senaryo:'tamamlandi',durum:'hesaplandi',servis_payi:0}),{label:'Ödeme yok',paid:false,tone:'gray',meta:null})
})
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
test('the filter of a card comes from what the card shows: paid, nothing, waiting; a row that is not judged has no filter',()=>{
 const row=(patch={})=>({id:9,senaryo:'tamamlandi',durum:'hesaplandi',servis_payi:300,visit:{id:9},...patch})
 const group=(patch,earning)=>{const view=r.settlementView(row(patch),earning);return [r.settlementGroup(row(patch),view,earning),view.share,view.status.label]}
 // An item that is not paid waits, whatever its amount: "Randevu sürüyor" with 0 TL is not a row without a payment.
 assert.deepEqual(group({},{item:item({sinif:'beklenen',kanal:null,tutar:0})}),['bekleyen',0,'Randevu sürüyor'])
 assert.deepEqual(group({},{item:item({sinif:'askida',kanal:null,tutar:0})}),['bekleyen',0,'Telafi hakkı açık'])
 assert.deepEqual(group({servis_payi:0},{item:item({tutar:0})}),['bekleyen',0,'Aktarım sırada'])
 // With the summary: the amount is the item's, never the row's.
 assert.deepEqual(group({},{item:item({sinif:'odendi',tutar:255})}),['odenen',255,'Aktarıldı'])
 assert.deepEqual(group({},{item:item({sinif:'odendi',kanal:'platform_iban',tutar:255})}),['odenen',255,"IBAN'a ödendi"])
 assert.deepEqual(group({},{item:item({tutar:45})}),['bekleyen',45,'Aktarım sırada'])
 assert.deepEqual(group({},{item:item({asama:'itiraz_suresi',tutar:45})}),['bekleyen',45,'İtiraz süresi'])
 assert.deepEqual(group({},{item:item({kanal:'platform_iban',tutar:45})}),['bekleyen',45,'Ödeme bekliyor'])
 assert.deepEqual(group({},{item:item({sinif:'beklenen',kanal:null,tutar:270})}),['bekleyen',270,'Randevu sürüyor'])
 assert.deepEqual(group({},{item:item({sinif:'askida',kanal:null,tutar:225})}),['bekleyen',225,'Telafi hakkı açık'])
 assert.deepEqual(group({},{}),['yok',0,'Ödeme yok'])
 assert.deepEqual(group({durum:'iptal',senaryo:'iptal_24plus'},{}),['yok',0,'Ödeme yok'])
 assert.deepEqual(group({},{why:'elsewhere'}),['yok',0,'Ödeme yok'])
 assert.deepEqual(group({},{why:'unknown'}),[null,0,'Durum güncellenemedi'])
 // The status of the card and the status behind its filter are one object's worth: the same call gives both.
 const earning={item:item({asama:'itiraz_suresi'})}
 assert.deepEqual(r.settlementView(row(),earning).status,r.settlementStatus(row(),earning.item,earning.why))
 // Without the summary (earning null): the old view of the row, as on mobile.
 assert.deepEqual(r.settlementView(row(),null).status,r.fallbackStatus(row()))
 assert.deepEqual(group({durum:'servise_odendi',servis_payi:255},null),['odenen',255,"IBAN'a ödendi"])
 assert.deepEqual(group({sgate_released_at:'2026-12-18T12:00:00+03:00',servis_payi:'255.00'},null),['odenen',255,'Aktarıldı'])
 assert.deepEqual(group({servis_payi:45,tamamlandi_at:'2020-01-01T00:00:00Z'},null),['bekleyen',45,'Aktarım sırada'])
 assert.deepEqual(group({servis_payi:0},null),['yok',0,'Ödeme yok'])
 assert.deepEqual(group({servis_payi:-3},null),['yok',0,'Ödeme yok'])
 // The cancelled row keeps its written share on its old card (mobile), but it is never waiting.
 assert.deepEqual(group({durum:'iptal',servis_payi:777},null),['yok',777,'İptal'])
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

test('settled shares are never estimated from the commission rate', () => {
  const settled = [
    {id:7, senaryo:'tamamlandi', servis_payi:300, platform_komisyonu:0, komisyon_orani:15, visit:{id:9}},
    {id:8, senaryo:'tamamlandi', servis_payi:0, platform_komisyonu:25, komisyon_orani:100, visit:{id:10}},
  ]
  const items = new Map([[9, item()], [10, item({randevuId:10, sinif:'odendi'})]])
  assert.equal(r.earnedCommission(settled, items), 25)
})
test('row amounts are summed in the fallback block only (decision of 2026-12-24: mobile parity); nowhere else, and settlementTotals is gone', () => {
  const source = require('fs').readFileSync(srcPath('src/lib/earningsRules.ts'), 'utf8') + require('fs').readFileSync(srcPath('src/lib/panelRules.ts'), 'utf8')
  const rules = require('fs').readFileSync(srcPath('src/lib/earningsRules.ts'), 'utf8')
  // The fallback block starts at its heading and ends at earningItems; everything before it never touches a share or a transfer date.
  const start = rules.indexOf('// ── Without the summary'), end = rules.indexOf('export const earningItems')
  assert.ok(start > 0 && end > start, 'the fallback block is marked')
  const outside = rules.slice(0, start) + rules.slice(end) + require('fs').readFileSync(srcPath('src/lib/panelRules.ts'), 'utf8')
  // (The type lists the fallback fields; what is forbidden is reading them.)
  assert.doesNotMatch(outside, /\.sgate_released_at|\.servise_odendi|settlementTotals|servis_payi[^\n]*reduce|reduce[^\n]*servis_payi/)
  assert.match(rules.slice(start, end), /reduce\([^\n]*servis_payi/, 'the fallback sums the rows as mobile does')
  // durum is read for one question only outside the fallback: is the row cancelled (it then carries no item). No amount is chosen by it.
  const reads = outside.match(/\.durum\b[^\n]{0,12}/g) || []
  assert.ok(reads.length > 0 && reads.every(read => /^\.durum [!=]== 'iptal'/.test(read)), JSON.stringify(reads))
  // Inside the fallback block durum is read for two questions only (OdemeTakibi.tsx:467, 493): paid by the platform, or cancelled.
  const inside = rules.slice(start, end).match(/\.durum\b[^\n]{0,30}/g) || []
  assert.ok(inside.length > 0 && inside.every(read => /^\.durum [!=]== '(servise_odendi|iptal)'/.test(read)), JSON.stringify(inside))
  assert.doesNotMatch(source, /hesaplandi\b/)
  assert.equal(r.settlementTotals, undefined)
  assert.equal(typeof r.fallbackTotals, 'function')
  assert.equal(typeof r.fallbackStatus, 'function')
})
