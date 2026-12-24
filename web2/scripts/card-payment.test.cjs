const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const React=require('react')
const {appPath,srcPath}=require('./_paths.cjs')
const {createRenderer}=require('./_render.cjs')
const code=ts.transpileModule(fs.readFileSync('src/lib/paymentReturn.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const r={};new Function('exports',code)(r)
const OWN='https://www.tamirhanem.com',API='https://api.tamirhanem.net',TICKET='https://www.nomupay.com.tr/pgate/tr/creditcard/pay?ticket=1'
const storage=()=>{const refs=new Map();return {refs,getItem:k=>refs.get(k)??null,setItem:(k,v)=>refs.set(k,String(v)),removeItem:k=>refs.delete(k)}}

test('only the documented provider origin may be embedded',()=>{
  assert.equal(r.embeddableBankUrl(TICKET),TICKET)
  for(const url of ['https://other.example/pay','https://www.nomupay.com.tr.evil.test/','http://www.nomupay.com.tr/pay','javascript:alert(1)',null])assert.equal(r.embeddableBankUrl(url),null)
})
test('the return frame posts to its own origin and both web hosts, never to *',()=>{
  const web=['https://tamirhanem.com','https://www.tamirhanem.com']
  assert.deepEqual(r.paymentFrameTargets(web[0]),web)
  assert.deepEqual(r.paymentFrameTargets(web[1]).sort(),web)
  assert.deepEqual(r.paymentFrameTargets('http://127.0.0.1:4000'),['http://127.0.0.1:4000',...web])
})
test('web return: origin list, source and payment id are all required',()=>{
  const frame={},good={kaynak:'tamirhanem-web-odeme',odeme:45}
  const signal=(data,origin,source=frame,expected=frame,id=45)=>r.paymentMessageSignal(data,origin,id,OWN,source,expected)
  for(const origin of [OWN,'https://tamirhanem.com'])assert.equal(signal(good,origin),'web-return')
  for(const origin of ['https://evil.test','https://tamirhanem.com.evil.test','http://tamirhanem.com',API,'null'])assert.equal(signal(good,origin),null,origin)
  assert.equal(signal(good,OWN,{}),null);assert.equal(signal(good,OWN,null),null);assert.equal(signal(good,OWN,null,null),null)
  assert.equal(r.paymentMessageSignal(good,OWN,45,OWN,frame,undefined),null)
  assert.equal(signal(good,OWN,frame,frame,46),null)
  for(const data of [null,'x',{odeme:45},{kaynak:'x',odeme:45},{kaynak:'tamirhanem-web-odeme'}])assert.equal(signal(data,OWN),null)
})
test('provider message: exact origin and one of the three states as text',()=>{
  const frame={},signal=(durum,origin=API)=>r.paymentMessageSignal({kaynak:'tamirhanem-odeme',durum},origin,45,OWN,frame,frame)
  for(const durum of ['basarili','basarisiz','iade'])assert.equal(signal(durum),'provider')
  for(const durum of ['success',undefined,['basarili']])assert.equal(signal(durum),null)
  assert.equal(signal('basarili',OWN),null)
})
test('summary is per user and payment; clearing removes it, another payment stays',()=>{
  const ss=storage(),lib={};new Function('exports','sessionStorage',code)(lib,ss)
  lib.storePaymentSummary(14,45,{business:'A'});lib.storePaymentSummary(19,45,{business:'B'})
  lib.storePending(14,46,'save')
  assert.equal(lib.loadPaymentSummary(14,45).business,'A')
  lib.storePending(14,45,'clear')
  assert.equal(lib.loadPaymentSummary(14,45),null);assert.equal(lib.pendingFor(14),46)
  assert.equal(lib.loadPaymentSummary(19,45).business,'B')
})
test('summary date',()=>{
  assert.equal(r.summaryDate({date:'2026-12-23',time:'11:00'}),'23 Aralık Çar · 11:00')
  assert.equal(r.summaryDate(null),'');assert.equal(r.summaryDate({}),'')
})
test('only a 404 is a missing payment',()=>{
  assert.equal(r.isMissingPayment({status:404}),true)
  for(const error of [{status:401},{status:500},{status:502},new TypeError('net'),null])assert.equal(r.isMissingPayment(error),false)
})
test('dropReturnParam removes only this payment from the address',()=>{
  const run=(href,id)=>{let url=null;const lib={};new Function('exports','window',code)(lib,{location:{href},history:{replaceState:(_,__,next)=>{url=next}}});lib.dropReturnParam(id);return url}
  assert.equal(run('https://x.test/randevu?tip=car_wash&odeme=45#a',45),'/randevu?tip=car_wash#a')
  assert.equal(run('https://x.test/randevu?odeme=46',45),null)
})
test('api() errors carry the HTTP status',async()=>{
  const out={},src=ts.transpileModule(fs.readFileSync(srcPath('src/lib/mobil.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
  new Function('exports','require','fetch','localStorage',src)(out,k=>k==='react'?React:{},async()=>({ok:false,status:404,json:async()=>({error:'Unavailable'})}),{getItem:()=>null})
  await assert.rejects(out.api('/api/payment/status?id=1'),error=>error.status===404&&error.message==='Unavailable')
})

// The real component with a hand-driven clock, network and window.
async function mount({answers=[],session=storage(),href='https://www.tamirhanem.com/randevu',strict=false}={}){
  const timers=new Map(),listeners={},requests=[],calls={back:0,missing:0}
  let next=1
  const listen=type=>({addEventListener:(name,fn)=>(listeners[type+name]??=new Set()).add(fn),removeEventListener:(name,fn)=>listeners[type+name]?.delete(fn)})
  const setTimer=(fn,ms)=>{timers.set(next,{fn,ms});return next++},clearTimer=id=>timers.delete(id)
  const address=new URL(href)
  const window={...listen('w'),setTimeout:setTimer,clearTimeout:clearTimer,location:{get href(){return address.href},get origin(){return address.origin},get search(){return address.search}},history:{replaceState:(_,__,url)=>{address.href=new URL(url,address).href}}}
  const document={...listen('d'),hidden:false,visibilityState:'visible'}
  const screen=name=>props=>React.createElement('screen',{name,...props})
  const ui=createRenderer({strict,globals:{window,document,sessionStorage:session,setTimeout:setTimer,AbortSignal:{timeout:()=>undefined}},stubs:{
    'next/link':{default:props=>React.createElement('a',props)},'./PaymentScreens.module.css':{default:{}},
    '@/components/shared/AppAlert':{AppAlert:({alert})=>alert&&React.createElement('alert',alert)},
    '@/components/panel/PanelPage':{default:({children,...props})=>React.createElement('page',props,children)},
    '@/lib/mobil':{api:path=>new Promise((resolve,reject)=>{
      requests.push({path,resolve,reject})
      const answer=answers.shift()
      if(answer instanceof Error||answer?.httpStatus)reject(answer.httpStatus?{status:answer.httpStatus}:answer);else if(answer)resolve(answer)
    })},
    './PaymentScreens':{...Object.fromEntries(['NeutralPaymentScreen','PaymentFailureScreen','PaymentProcessingOverlay','PaymentReturnCover','PaymentSuccessScreen','PaymentSummaryCard'].map(name=>[name,screen(name)])),PaymentCard:({children})=>React.createElement('section',null,children)},
  }})
  const Card=ui.load(appPath('randevu/CardPayment.tsx')).default
  const props={id:45,userId:14,jwt:'one',onBack:()=>{calls.back++},onMissing:()=>{calls.missing++}}
  ui.set(React.createElement(Card,props));await ui.settle()
  const contentWindow={}
  const frame=()=>{const [node]=ui.find(n=>n.type==='iframe');if(node)node.props.ref.current={contentWindow};return node}
  frame()
  return {ui,session,requests,calls,timers,document,address,frame,props,Card,answers,
    shown:()=>ui.find(n=>n.type==='screen').map(n=>n.props.name),
    screen:name=>ui.find(n=>n.type==='screen'&&n.props.name===name)[0]?.props,
    async load(){frame().props.onLoad();await ui.settle()},
    async message(data,origin=OWN,source=contentWindow){for(const fn of [...listeners.wmessage??[]])fn({data,origin,source});await ui.settle()},
    async fire(name){for(const fn of [...listeners[name]??[]])fn({preventDefault(){}});await ui.settle()},
    count:name=>listeners[name]?.size??0,
    async tick(){const due=[...timers];timers.clear();for(const [,timer] of due)timer.fn();await ui.settle();return due.map(([,timer])=>timer.ms)}}
}
const PENDING={status:'pending',amount:550,redirectUrl:TICKET},CONSUMED={status:'consumed',appointmentId:7,amount:550},PAID={payment_status:'paid'}
const RETURN={kaynak:'tamirhanem-web-odeme',odeme:45},SUCCESS={kaynak:'tamirhanem-odeme',durum:'basarili'}

test('a success message with a pending server shows no result and keeps the frame; the server decides',async()=>{
  const p=await mount({answers:[PENDING,PENDING,PENDING]})
  await p.message(SUCCESS,API)
  assert.deepEqual(p.shown(),['PaymentSummaryCard','PaymentProcessingOverlay']);assert.ok(p.frame())
  assert.deepEqual(await p.tick(),[1000],'asked quickly after a message')
  assert.ok(!p.shown().includes('PaymentSuccessScreen'))
  p.answers.push(CONSUMED,PAID)
  await p.tick()
  assert.deepEqual(p.shown(),['PaymentSuccessScreen']);assert.equal(p.screen('PaymentSuccessScreen').amount,550)
})
test('a failure or refund message is not a result either',async()=>{
  for(const durum of ['basarisiz','iade']){
    const p=await mount({answers:[PENDING,PENDING]})
    await p.message({kaynak:'tamirhanem-odeme',durum},API)
    assert.deepEqual(p.shown(),['PaymentSummaryCard','PaymentProcessingOverlay'])
  }
})
test('ignored messages cause no request and no overlay',async()=>{
  const p=await mount({answers:[PENDING]})
  await p.message(RETURN,'https://evil.test');await p.message(RETURN,OWN,{});await p.message(RETURN,OWN,null);await p.message({...RETURN,odeme:46})
  assert.equal(p.requests.length,1);assert.deepEqual(p.shown(),['PaymentSummaryCard'])
})
test('a message during a running query is asked again after it; repeats start nothing more',async()=>{
  const p=await mount({answers:[PENDING]})
  await p.tick()
  assert.equal(p.requests.length,2,'the slow poll is waiting for its answer')
  await p.message(RETURN);await p.message(RETURN);await p.message(SUCCESS,API)
  assert.equal(p.requests.length,2,'no overlapping request')
  p.answers.push(CONSUMED,PAID)
  p.requests[1].resolve(PENDING);await p.ui.settle()
  assert.deepEqual(p.shown(),['PaymentSuccessScreen']);assert.equal(p.requests.length,4)
})
test('fast polling that stays pending ends in the neutral screen, never in a failure',async()=>{
  const p=await mount({answers:[PENDING]})
  p.answers.push(...Array(40).fill(PENDING))
  await p.message(RETURN)
  for(let i=0;i<29;i++)await p.tick()
  assert.deepEqual(p.shown(),['NeutralPaymentScreen']);assert.equal(p.requests.length,1+r.POLL_TRIES)
  assert.equal(p.calls.back,0)
})
test('without any message the 4 s poll finds the result; hidden pages wait and ask when visible',async()=>{
  const p=await mount({answers:[PENDING,new TypeError('net')]})
  assert.deepEqual(await p.tick(),[4000]);assert.deepEqual(p.shown(),['PaymentSummaryCard'],'a network error changes nothing')
  p.document.hidden=true;await p.tick()
  assert.equal(p.requests.length,2);assert.equal(p.timers.size,0)
  p.document.hidden=false;p.answers.push({status:'failed',error:'Banka reddetti https://x.y/z',amount:550})
  await p.fire('dvisibilitychange')
  assert.deepEqual(p.shown(),['PaymentFailureScreen']);assert.equal(p.screen('PaymentFailureScreen').message,'Banka reddetti')
  p.screen('PaymentFailureScreen').onRetry();assert.equal(p.calls.back,1)
})
test('the bank counts as opened at the second load; the frame stays and a reload then only asks',async()=>{
  const p=await mount({answers:[PENDING]})
  await p.load();assert.equal(p.session.getItem('th-wash-opened-14'),null)
  const early=await mount({answers:[PENDING],session:p.session});assert.ok(early.frame(),'a reload before it shows the form again')
  await p.load();assert.equal(p.session.getItem('th-wash-opened-14'),'45');assert.ok(p.frame())
  const late=await mount({answers:[PENDING],session:p.session})
  assert.equal(late.frame(),undefined);assert.deepEqual(late.shown(),['PaymentProcessingOverlay'])
})
test('404 of ?id= is final: reference and address are cleared, no result is shown',async()=>{
  for(const first of [[{httpStatus:404}],[PENDING,{httpStatus:404}]]){
    const session=storage();session.setItem('th-wash-pending-14','45')
    const p=await mount({answers:first,session,href:'https://www.tamirhanem.com/randevu?tip=car_wash&odeme=45'})
    if(first.length)await p.tick()
    assert.equal(p.calls.missing,1);assert.equal(session.getItem('th-wash-pending-14'),null);assert.equal(p.address.search,'?tip=car_wash')
    assert.ok(!p.shown().some(name=>/Success|Failure|Neutral/.test(name)))
  }
})
test('401, 5xx and network errors of ?id= and a 404 of ?appointment= keep the reference',async()=>{
  for(const error of [{httpStatus:401},{httpStatus:502},new TypeError('net')]){
    const session=storage();session.setItem('th-wash-pending-14','45')
    const p=await mount({answers:[error,error],session})
    assert.equal(p.calls.missing,0);assert.equal(session.getItem('th-wash-pending-14'),'45');assert.deepEqual(p.shown(),['PaymentProcessingOverlay'])
  }
  const session=storage();session.setItem('th-wash-pending-14','45')
  const p=await mount({answers:[CONSUMED,{httpStatus:404}],session})
  assert.equal(p.calls.missing,0);assert.equal(session.getItem('th-wash-pending-14'),'45')
  assert.equal(p.screen('NeutralPaymentScreen').title,'Ödeme Doğrulanamadı')
})
test('an answer after unmounting writes nothing; a renewed token does not restart the form',async()=>{
  const session=storage();session.setItem('th-wash-pending-14','45')
  const p=await mount({answers:[PENDING],session})
  p.ui.set(React.createElement(p.Card,{...p.props,jwt:'two'}));await p.ui.settle()
  assert.equal(p.requests.length,1);assert.ok(p.frame())
  p.answers.push(CONSUMED);await p.tick()
  assert.equal(p.requests.length,3,'the appointment is being asked')
  p.ui.set(null);await p.ui.settle()
  p.requests[2].resolve(PAID);await p.ui.settle()
  assert.equal(session.getItem('th-wash-pending-14'),'45')
  for(const name of ['wmessage','wfocus','wbeforeunload','dvisibilitychange'])assert.equal(p.count(name),0,name)
})
test('new tab: the frame goes, the link is not offered again and the return asks the server',async()=>{
  const p=await mount({answers:[PENDING]})
  assert.equal(p.count('wbeforeunload'),1)
  p.ui.find(n=>n.type==='a'&&n.props.target==='_blank'&&n.props.href===TICKET)[0].props.onClick();await p.ui.settle()
  assert.equal(p.frame(),undefined);assert.equal(p.ui.find(n=>n.props.href===TICKET).length,0)
  assert.equal(p.session.getItem('th-wash-opened-14'),'45')
  p.answers.push(CONSUMED,PAID);await p.fire('wfocus')
  assert.deepEqual(p.shown(),['PaymentSuccessScreen']);assert.equal(p.count('wbeforeunload'),0,'no warning after the result')
})
test('StrictMode does not lose the form',async()=>{
  const p=await mount({answers:[PENDING,PENDING],strict:true})
  assert.ok(p.frame())
})
