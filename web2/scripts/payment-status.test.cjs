const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/paymentStatus.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const r={}
new Function('exports',code)(r)
const now=Date.parse('2026-12-19T10:00:00+03:00'),H=3600000
test('payment views reject mismatched roles and malformed step lists',()=>{
  for(const role of ['musteri','servis']){
    const data={rol:role,odemeAraci:'kart',baslik:'Test',adimlar:[{key:'paid',label:'Ödendi',durum:'tamam'}]}
    assert.ok(r.matchesPaymentRole(data,role))
    assert.equal(r.matchesPaymentRole(data,role==='servis'?'musteri':'servis'),false)
    for(const bad of [undefined,null,{}, {...data,adimlar:[null]}, {...data,odemeAraci:'other'}])
      assert.equal(r.matchesPaymentRole(bad,role),false)
  }
})
test('extension uses the server deadline and caps total duration at 480 minutes',()=>{
  const row={status:'İşlem Başladı',started:new Date(now).toISOString(),estimated:30,
    estimatedCompletion:new Date(now+31*60000).toISOString()}
  assert.equal(r.autoReadyAt(row),now+31*60000)
  assert.equal(r.extensionPlan(row,45,now).next,now+76*60000)
  for(const invalid of [4,5.5,450,NaN])assert.equal(r.extensionPlan(row,invalid,now).valid,false)
  assert.equal(r.extensionPlan(row,449,now).valid,true)
  assert.equal(r.extensionPlan(row,5,now+475*60000).next,now+480*60000)
  assert.equal(r.extensionPlan(row,5,now+475*60000+1).valid,false)
  for(const patch of [{estimated:-1},{estimatedCompletion:'bad'},{completedByService:true},{status:'Araç Hazır'}]){
    assert.equal(r.extensionPlan({...row,...patch},30,now),null)
  }
})
const apt=(p)=>({id:1,status:'Onaylandı',appointmentDate:'2026-12-19',timeSlot:'14:00-14:30',price:300,paymentMethod:'wallet',commission:30,...p})
const st=(p)=>({rol:'musteri',odemeAraci:'kredi',kanal:null,asama:'guvende',baslik:'',aciklama:'',adimlar:[],tutarlar:{liste:300,kampanya:0,odenen:300},geriSayim:null,iade:null,iptalOnizleme:null,durduruldu:null,...p})
const prev=(dilim,yuzde,iade)=>({dilim,yuzde,iade,kesinti:300-iade,telafi:true,arac:'kredi',aciklama:''})
test('money uses the app format',()=>assert.equal(r.money(1234.5).replace(/\u00a0/g,' '),'1.234,50 ₺'))
test('lead-gen means no method and no commission',()=>{assert.equal(r.isLeadGen(apt({paymentMethod:null,commission:0})),true);assert.equal(r.isLeadGen(apt({paymentMethod:null})),false);assert.equal(r.isLeadGen(apt()),false)})
test('owner card uses stamped commission after campaign, wallet discount and guarantee',()=>{
 const price=p=>r.ownerCardPrice(apt(p))
 assert.equal(price({originalPrice:400,campaignDiscount:100,commission:75,paymentMethod:'card'}).net,225)
 assert.equal(price({originalPrice:300,walletDiscount:15,guaranteed:true}).net,355)
 assert.equal(price({creditServiceAmount:247.5}).net,247.5)
 assert.equal(price({creditServiceAmount:0}).net,0)
 assert.equal(price({paymentMethod:null,commission:0}).label,'Anlaşılan Fiyat')
 assert.equal(price({paymentMethod:'card',commission:0}).net,300)
})
test('owner transfers and rejected replacements never pay twice',()=>{
 const price=p=>r.ownerCardPrice(apt({creditServiceAmount:240,...p}))
 assert.equal(price({transferred:true}).net,0)
 assert.equal(price({replacement:true,originalPrice:300,price:0}).free,true)
 for(const status of ['İptal','Reddedildi']){
  assert.deepEqual(price({replacement:true,status,price:0}),{label:'Net Tutar',free:false,net:0,cancelled:true})
  assert.equal(price({status}).cancelled,true)
 }
})
test('strip before data: approved and under 24 h only',()=>{assert.equal(r.stripVisible(apt(),null,now),true);assert.equal(r.stripVisible(apt({appointmentDate:'2026-12-21'}),null,now),false);assert.equal(r.stripVisible(apt({status:'Beklemede'}),null,now),false);assert.equal(r.stripVisible(apt({timeSlot:'09:00-09:30'}),null,now),false);assert.equal(r.stripVisible(apt({timeSlot:'09:45-10:15'}),null,now),true)})
test('strip with data: late cancel bands or objection period',()=>{assert.equal(r.stripVisible(apt(),st({iptalOnizleme:prev('24+',100,300)}),now),false);for(const d of ['6-24','3-6','<3'])assert.equal(r.stripVisible(apt(),st({iptalOnizleme:prev(d,70,210)}),now),true);assert.equal(r.stripVisible(apt({status:'Tamamlandı'}),st({asama:'itiraz_suresi'}),now),true);assert.equal(r.stripVisible(apt({status:'Tamamlandı'}),st({asama:'itiraz_suresi',durduruldu:{neden:'Sorun bildirildi'}}),now),false);assert.equal(r.stripVisible(apt(),st({odemeAraci:'saha'}),now),false);assert.equal(r.stripVisible(apt({status:'İptal'}),st({asama:'itiraz_suresi'}),now),false);assert.equal(r.stripVisible(apt({paymentMethod:null,commission:0}),null,now),false)})
test('short status texts',()=>{assert.equal(r.shortStatus(st({iptalOnizleme:prev('onaysiz',100,300)})),'şimdi iptal ederseniz tam iade');assert.equal(r.shortStatus(st({iptalOnizleme:prev('3-6',50,150)})),'iptalde %50 iade ya da telafi');assert.equal(r.shortStatus(st({iptalOnizleme:prev('<3',0,0)})),'iptalde iade yok, telafi hakkı var');assert.equal(r.shortStatus(st({iptalOnizleme:prev('telafi',0,0)})),'telafi randevusu; iptalde hak yanar');assert.equal(r.shortStatus(st({asama:'itiraz_suresi'})),'süre dolunca ödeme işletmeye aktarılır');assert.equal(r.shortStatus(st({asama:'kapandi'})),'işletmeye aktarıldı');assert.equal(r.shortStatus(st({asama:'telafi_kok'})),'ek ödeme yok');assert.equal(r.shortStatus(st({durduruldu:{neden:'Sorun inceleniyor'}})),'Sorun inceleniyor');assert.equal(r.shortStatus(st()),'ödeme hizmet bitene kadar güvende')})
test('strip text, tone and badge',()=>{assert.match(r.stripText(apt(),null).replace(/\u00a0/g,' '),/^Ödenen 300,00 ₺ · Platform kredisi · ödeme bilgisi alınıyor$/);assert.match(r.stripText(apt({paymentMethod:'card',guaranteed:true,deposit:50}),null).replace(/\u00a0/g,' '),/^Ödenen 250,00 ₺ · Kart/);assert.equal(r.stripTone(st({iptalOnizleme:prev('<3',0,0)})),'warn');assert.equal(r.stripTone(st({durduruldu:{neden:'x'}})),'stop');assert.equal(r.stripTone(null),'default');assert.equal(r.stripBadge(null,null),null);assert.deepEqual(r.stripBadge(st({asama:'itiraz_suresi',geriSayim:{hedef:'x',etiket:'y'}}),'01:00:00'),{label:'SÜRE',value:'01:00:00'});assert.deepEqual(r.stripBadge(st({geriSayim:{hedef:'x',etiket:'y'}}),'01:00:00'),{label:'KALAN',value:'01:00:00'});assert.equal(r.stripBadge(st({iptalOnizleme:prev('24+',100,300)}),null).value,'Tam iade');assert.equal(r.stripBadge(st({iptalOnizleme:prev('<3',0,0)}),null).value,'İade yok');assert.equal(r.stripBadge(st({iptalOnizleme:prev('6-24',70,210)}),null).label,'ŞİMDİ İPTAL')})
test('remaining text',()=>{assert.equal(r.remainingText(0),'Süre doldu');assert.equal(r.remainingText(3725000),'01:02:05');assert.equal(r.remainingText(26*H),'1 gün 2 sa')})
test('step time in Istanbul',()=>{assert.equal(r.stepTime('2026-12-19T06:30:00.000Z',now),'Bugün 09:30');assert.equal(r.stepTime('2026-12-19T21:30:00.000Z',now),'Yarın 00:30');assert.equal(r.stepTime('2026-12-18T12:00:00.000Z',now),'Dün 15:00');assert.equal(r.stepTime('2026-12-25T12:05:00.000Z',now),'25 Ara 15:05');assert.equal(r.stepTime(null,now),null);assert.equal(r.stepTime('x',now),null)})
test('completion deadline follows the server job',()=>{const ready='2026-12-19T10:00:00+03:00',t=Date.parse(ready);assert.equal(r.completionDeadline({readyAt:ready}),t+48*H);assert.equal(r.completionDeadline({readyAt:ready,completedByService:true}),t+24*H);assert.equal(r.completionDeadline({readyAt:ready,completedByService:true,completedByUser:true}),t+48*H);assert.equal(r.completionDeadline({readyAt:ready,received:'2026-12-19T12:00:00+03:00'}),t+26*H);assert.equal(r.completionDeadline({}),0);assert.equal(r.completionDeadline({updatedAt:ready}),t+48*H)})
test('appointment steps',()=>{const s=r.appointmentSteps(apt({createdAt:'2026-12-18T10:00:00Z'}));assert.deepEqual(s.map(x=>x.durum),['tamam','tamam','aktif','bekliyor','bekliyor','bekliyor']);const w=r.appointmentSteps(apt({status:'Beklemede'}));assert.equal(w[1].durum,'aktif');assert.equal(w[1].label,'Randevunun onaylanması');const c=r.appointmentSteps(apt({status:'İptal'}));assert.deepEqual(c.map(x=>x.durum),['tamam','bekliyor','bekliyor','bekliyor','bekliyor','bekliyor']);const h=r.appointmentSteps(apt({status:'Araç Hazır',readyAt:'2026-12-19T09:00:00Z'}));assert.equal(h[4].durum,'aktif');assert.equal(h[4].not,'Teslim edince "Teslim Ettim"e basın');const d=r.appointmentSteps(apt({status:'Tamamlama Bekleniyor',completedByService:true}));assert.equal(d[5].not,'Müşteri onaylayınca ya da süre dolunca tamamlanır');assert.equal(r.appointmentSteps(apt({status:'Tamamlandı'})).every(x=>x.durum==='tamam'),true)})
test('completion rules highlight the current case',()=>{assert.deepEqual(r.completionRules({}).map(x=>x.now),[false,false,true]);assert.deepEqual(r.completionRules({completedByService:true}).map(x=>x.now),[false,true,false]);assert.deepEqual(r.completionRules({completedByService:true,completedByUser:true}).map(x=>x.now),[true,false,false]);assert.equal(r.completionRules({received:'x'})[2].time,'Teslimden 24 saat sonra');assert.equal(r.completionRules({})[2].time,'Araç hazırdan 48 saat sonra')})
test('commission rate text',()=>{assert.equal(r.rate(),'10');assert.equal(r.rate(12),'12');assert.equal(r.rate(12.5),'12,5')})
test('automatic business reports',()=>{const t=Date.parse('2026-12-19T14:00:00+03:00');assert.equal(r.delayReportAt(apt()),t+30*60000);assert.equal(r.delayReportAt(apt({status:'İşlem Başladı'})),null);assert.equal(r.delayReportAt(apt({completedByService:true})),null);assert.equal(r.delayReportAt(apt({appointmentDate:''})),null);const s='2026-12-19T14:05:00+03:00';assert.equal(r.autoReadyAt(apt({status:'İşlem Başladı',started:s,estimated:30})),Date.parse(s)+30*60000);assert.equal(r.autoReadyAt(apt({status:'İşlem Başladı',started:s})),null);assert.equal(r.autoReadyAt(apt({started:s,estimated:30})),null)})
test('preload ids',()=>{const rows=[{id:1,status:'Onaylandı'},{id:2,status:'İptal'},{id:3,status:'Kullanıcı Gelmedi'},{id:4,status:'Tamamlandı'}];assert.deepEqual(r.primeIds(rows,false),[1,4]);assert.deepEqual(r.primeIds(rows,true),[1,2,3,4]);assert.equal(r.primeIds(Array.from({length:60},(_, i)=>({id:i+1,status:'Onaylandı'})),true).length,40)})
