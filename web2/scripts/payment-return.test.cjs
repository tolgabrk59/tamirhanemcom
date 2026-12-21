const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/paymentReturn.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const r={}
new Function('exports',code)(r)
const pause=()=>Promise.resolve()

test('settled states',()=>{
  assert.equal(r.settle({status:'consumed',appointmentId:7}).status,'success')
  assert.equal(r.settle({status:'consumed',appointmentId:null}),null)
  for(const s of ['refund_processing','refund_submitted','refund_review'])assert.equal(r.settle({status:s}).status,s)
  assert.equal(r.settle({status:'failed',error:'x'}).status,'failed')
  assert.equal(r.settle({status:'expired'}).status,'failed')
  assert.equal(r.settle({status:'pending'}),null);assert.equal(r.settle(null),null);assert.equal(r.settle({}),null)
})
test('polling stops at the first settled state',async()=>{
  let n=0
  const out=await r.waitForPayment(async()=>(++n<3?{status:'pending'}:{status:'consumed',appointmentId:9}),{pause})
  assert.deepEqual(out,{status:'success',appointmentId:9});assert.equal(n,3)
})
test('network errors are ignored and 30 tries end as pending',async()=>{
  let n=0,pauses=0
  const out=await r.waitForPayment(async()=>{n++;throw new Error('net')},{pause:async()=>{pauses++}})
  assert.deepEqual(out,{status:'pending'});assert.equal(n,30);assert.equal(pauses,29)
  n=0
  assert.equal((await r.waitForPayment(async()=>{if(++n<2)throw new Error('net');return{status:'failed',error:'red'}},{pause})).error,'red')
})
test('cancelled polling reports nothing',async()=>{
  let n=0
  assert.deepEqual(await r.waitForPayment(async()=>{n++;return{status:'consumed',appointmentId:1}},{pause,cancelled:()=>n>0}),{status:'cancelled'})
  assert.equal(r.POLL_MS,1000);assert.equal(r.POLL_TRIES,30)
})
test('paid check',()=>{
  assert.equal(r.isPaid('paid'),true);assert.equal(r.isPaid('awaiting_completion'),true)
  assert.equal(r.settle({status:'awaiting_completion',appointmentId:7}),null)
  for(const s of ['pending','failed','refunded',undefined,null])assert.equal(r.isPaid(s),false)
})
test('result views',()=>{
  assert.deepEqual(r.resultView('success','paid'),{kind:'success',title:'Ödeme Başarılı!',message:'Ödemeniz alındı. Randevu talebinizi Randevularım bölümünden takip edebilirsiniz.'})
  assert.equal(r.resultView('success','checking').title,'Ödeme Doğrulanıyor')
  const no=r.resultView('success','unpaid');assert.equal(no.title,'Ödeme Doğrulanamadı');assert.equal(no.kind,'recovery')
  assert.equal(no.message,'Ödeme durumu doğrulanamadı. Yeniden ödeme yapmadan önce Randevularım bölümünü kontrol edin.')
  assert.equal(r.resultView('refund_submitted','checking','İade talebi alındı.').title,'İade Talebi Alındı')
  assert.equal(r.resultView('refund_submitted','checking','İade talebi alındı.').message,'İade talebi alındı.')
  assert.equal(r.resultView('refund_review','checking').title,'Ödeme İnceleniyor')
  assert.equal(r.resultView('refund_processing','checking').message,'Ödemenizin iade durumu kontrol ediliyor. Yeniden ödeme yapmayın.')
  assert.deepEqual(r.resultView('failed','checking'),{kind:'failed',title:'Ödeme Başarısız',message:'Ödeme doğrulanamadı.'})
  assert.equal(r.resultView('failed','checking','Banka reddetti https://x.y/z').message,'Banka reddetti')
})
test('texts and money',()=>{
  assert.equal(r.STUCK_TITLE,'Ödeme Kontrol Ediliyor')
  assert.equal(r.STUCK_TEXT,'Ödeme durumu henüz doğrulanamadı. Yeni ödeme başlatmadan önce Randevularım veya Ödeme Geçmişi bölümünü kontrol edin.')
  assert.equal(r.payMoney(null),'—');assert.equal(r.payMoney(1234.5),'1.234,50 ₺');assert.equal(r.cleanError('a'.repeat(300)).length,200)
})

test('payment references accept only positive canonical identifiers',()=>{
 for(const bad of [0,-1,1.5,'0','1&appointment=42','01','1e3',{},[3],null])assert.equal(r.paymentId(bad),null)
 assert.equal(r.paymentId('123'),123)
})
test('bank link must use HTTPS and contain no credentials',()=>{
 for(const url of ['http://bank.test/','javascript:alert(1)','/checkout','https://a:b@bank.test','https://',undefined])assert.equal(r.bankLink(url),null)
 assert.equal(r.bankLink('https://bank.test/checkout?a=1'),'https://bank.test/checkout?a=1')
})
test('a late confirmation cannot clear a newer or different account payment',()=>{
 const refs=new Map(),lib={}
 new Function('exports','sessionStorage',code)(lib,{getItem:k=>refs.get(k),setItem:(k,v)=>refs.set(k,v),removeItem:k=>refs.delete(k)})
 lib.storePending(14,10,'save')
 lib.storePending(19,11,'save')
 lib.storePending(14,12,'save')
 lib.storePending(14,10,'clear')
 assert.equal(lib.pendingFor(14),12)
 lib.storePending(14,12,'clear')
 assert.equal(lib.pendingFor(14),null)
 assert.equal(lib.pendingFor(19),11)
})
test('storage failure does not interrupt mounted payment checks',()=>{
 assert.doesNotThrow(()=>r.storePending(14,1,'save'))
 assert.equal(r.pendingFor(14),null)
})
test('same booking checks the existing session, unrelated bookings remain available',()=>{
 const refs=new Map(),lib={}
 new Function('exports','sessionStorage',code)(lib,{getItem:k=>refs.get(k),setItem:(k,v)=>refs.set(k,v),removeItem:k=>refs.delete(k)})
 const data={business:'12',vehicle:'95',keys:['b','a'],slots:[{date:'2026-12-20',time:'10:30'},{date:'2026-12-21',time:'11:00'}]}
 lib.storePending(14,123,'save')
 lib.rememberSelection(14,123,data)
 assert.equal(lib.matchingPending(14,{...data,keys:['a','b'],slots:[...data.slots].reverse()}),123)
 for(const patch of [{business:'13'},{vehicle:'96'},{keys:['a']},{slots:data.slots.slice(0,1)}])assert.equal(lib.matchingPending(14,{...data,...patch}),null)
 assert.equal(lib.matchingPending(19,data),null)
 lib.storePending(14,123,'clear')
 assert.equal(refs.size,0)
})
test('bank handoff survives reload only for the matching user and session',()=>{
 const refs=new Map(),lib={}
 new Function('exports','sessionStorage',code)(lib,{getItem:k=>refs.get(k),setItem:(k,v)=>refs.set(k,v),removeItem:k=>refs.delete(k)})
 lib.storePending(14,45,'save')
 lib.markBankOpened(14,45)
 assert.equal(lib.bankWasOpened(14,45),true)
 assert.equal(lib.bankWasOpened(19,45),false)
 assert.equal(lib.bankWasOpened(14,46),false)
 lib.storePending(14,45,'clear')
 assert.equal(lib.bankWasOpened(14,45),false)
})
