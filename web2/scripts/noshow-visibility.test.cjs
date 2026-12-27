const { appPath } = require('./_paths.cjs')
const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const ts = require('typescript')
const React = require('react')
const {renderToStaticMarkup} = require('react-dom/server')
const jsx = require('react/jsx-runtime')
const read = file => fs.readFileSync(file,'utf8')
function load(file, imports={}, globals={}) {
  const result=ts.transpileModule(read(file),{
    fileName:file,reportDiagnostics:true,
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}
  })
  assert.deepEqual(result.diagnostics.map(d=>d.messageText),[])
  const exports={}
  const env={fetch:()=>{throw Error('Unexpected fetch')},...globals}
  new Function('exports','require',...Object.keys(env),result.outputText)(
    exports,name=>imports[name] || {},...Object.values(env))
  return exports
}
const lib=name=>path.join(root,'src/lib/'+name+'.ts')
const rules=load(lib('appointmentRules'))
const visibility=load(lib('noShowVisibility'))
const telafi=load(lib('telafi'))
const list=appPath('profilim/randevular/AppointmentList.tsx',root)
const route=appPath('api/user/appointments/route.ts',root)
const start=Date.parse('2026-12-21T10:00:00+03:00')
const row={id:71,serviceId:12,status:'Onaylandı',appointmentDate:'2026-12-21',timeSlot:'10:00-11:00',
  services:[],issue:'none',servicePhone:'0 (212) 555 00 00',customerPhone:'+90 555 111 22 33'}
const claim={...row,delivered:true,claimed:true,claimedAt:'2026-12-21T07:04:00Z'}
const disputed={...claim,review:true}
async function getRow(owner, nested, patch={}) {
  const rel=(id,attrs)=>nested?{data:{id,attributes:attrs}}:{id,...attrs}
  const item={status:row.status,service:rel(12,{phone:row.servicePhone}),user:rel(14,{phone:row.customerPhone}),
    customerClaimedDelivery:true,customerClaimedDeliveryAt:claim.claimedAt,noShowReviewPending:true,
    payment_mode:'lead_gen',...patch}
  const requests=[]
  const {GET}=load(route,{
    'next/server':{NextResponse:Response},'@/lib/auth':{getJwtFromRequest:()=> 'mock'},
    '@/lib/telafi':telafi,'@/lib/pastOffer':load(lib('pastOffer')),'@/lib/dateProposal':load(lib('dateProposal')),
  },{fetch:async(url,init)=>{
    requests.push([url,init])
    return Response.json({data:[nested?{id:71,attributes:item}:{id:71,...item}]})
  }})
  const response=await GET(new Request('https://mock.invalid/api/user/appointments?history=1'+(owner?'&serviceId=12':'')))
  assert.equal(response.status,200)
  assert.equal(requests.length,1)
  assert.equal(requests[0][1].method||'GET','GET')
  assert.equal(new URL(requests[0][0]).searchParams.get('serviceId'),owner?'12':null)
  return (await response.json()).data[0]
}
for(const nested of [false,true]) {
  test('customer GET with populated service.id=12 still exposes service phone, nested='+nested,async()=>{
    const a=await getRow(false,nested)
    assert.equal(a.serviceId,12)
    assert.equal(a.servicePhone,row.servicePhone)
    assert.equal(a.customerPhone,undefined)
    assert.equal(a.claimedAt,undefined)
    assert.ok(a.review && a.claimed && a.delivered)
    assert.equal(visibility.deliveryView(a,false,-12).contact,'902125550000')
  })
  test('owner GET isolates phones and maps time and payment mode, nested='+nested,async()=>{
    const a=await getRow(true,nested)
    assert.equal(a.servicePhone,undefined)
    assert.equal(a.customerPhone,row.customerPhone)
    assert.equal(a.claimedAt,claim.claimedAt)
    assert.equal(a.leadGen,true)
    assert.equal((await getRow(true,nested,{vehicleDelivered:true})).claimedAt,null)
  })
}

// Seed only the list state. Render the actual appointment cards with local replacements for other widgets.
function card(visit,{owner=false,ms=31*60000,embedded=false,accept=true,respond}={}) {
  const buttons=new Map()
  let jwt='mock'
  const calls=[],prompts=[],changes=[],messages=[],forms=[]
  const noop=()=>{}
  const blank=()=>null
  const at=start+ms
  const session={account:{id:owner?19:14,service:owner?{id:12}:null}}
  const accountPage=({children})=>children
  const react={...React,useEffect:noop,useState(initial){
    const [value,set]=React.useState(initial)
    if (Array.isArray(initial))return [[visit],update=>changes.push(update([visit]))]
    // The result window (E11) is read like a status message: "title: message".
    const state=s=>s&&s.title?messages.push(s.title+': '+s.message):changes.push(s)
    return [value,typeof initial==='string'?s=>messages.push(s):initial===null?state:set]
  }}
  function capture(type,props,key) {
    if(type==='form') forms.push(props)
    if(type==='button' && key)buttons.set(key,props)
    return (Array.isArray(props.children)?jsx.jsxs:jsx.jsx)(type,props,key)
  }
  const imports={
    react,'react/jsx-runtime':{...jsx,jsx:capture,jsxs:capture},
    '@/lib/appointmentRules':rules,'@/lib/noShowVisibility':visibility,
    '@/lib/panelRules':{ownerFilters:[],customerFilters:[]},
    '@/lib/paymentStatus':{...load(lib('paymentStatus')),ownerCardPrice:()=>null},
    '@/lib/mobil':{token:()=>jwt,api:async(...args)=>{
      calls.push(args)
      if(respond)return respond(args,calls.length)
      return {success:true,pendingPlatformReview:!!visit.claimed}
    }},
    '@/components/account/AccountPage':{default:accountPage},'next/link':{default:'a'},
    // Shared service flags for the list: wash open (every mode enabled), so "Tekrar Al" renders as before.
    '@/components/ServiceMode':{useServiceMode:()=>({enabled:['car_wash','industrial','roadside','car_rental','insurance','all']})},
    'lucide-react':{RefreshCw:blank},'./CustomerTrust':{default:blank},
    './PaymentStatus':{PaymentRow:blank,PaymentStrip:blank},
    '@/components/shared/AppAlert':{AppAlert:blank},'@/lib/appointmentResult':load(lib('appointmentResult')),
  }
  imports['../teklifler/useOfferHistory']=load(appPath('profilim/teklifler/useOfferHistory.ts',root),imports)
  const {default:List}=load(list,imports,{
    Date:class extends Date {static now(){return at}},
    confirm:message=>{prompts.push(message);return typeof accept==='function'?accept(message,()=>{jwt='other'}):accept},
    FormData:class {constructor(form){this.form=form} has(key){return !!this.form[key]}},
    window:new EventTarget(),
    document:{activeElement:null},HTMLElement:class {},
  })
  const panel=embedded?{rows:[visit],actionIds:[71],refresh:async()=>{}}:undefined
  const html=renderToStaticMarkup(React.createElement(List,{session,embedded:panel}))
  async function submit(contacted) {
    const form=forms.find(f=>JSON.stringify(f.children).includes('anlaşmazlığını bildir') ||
      JSON.stringify(f.children).includes('Kullanıcı gelmedi'))
    assert.ok(form,'no-show form missing')
    form.onSubmit({preventDefault:noop,currentTarget:{contacted}})
    await new Promise(done=>setImmediate(done))
  }
  return {html,calls,prompts,changes,messages,submit,buttons}
}

const pending={...row,status:'Beklemede',primary:{date:row.appointmentDate,timeSlot:row.timeSlot}}
const accepted={id:71,status:'Onaylandı',matchedDate:[pending.primary]}
test('service progress actions respect status and existing service confirmation',()=>{
  const view=(status,completedByService=false)=>card({...row,status,completedByService},{owner:true,embedded:true})
  assert.match(view('Onaylandı').html,/İşleme başla/)
  assert.doesNotMatch(view('Onaylandı',true).html,/İşleme başla/)
  assert.equal(view('İşlem Başladı').buttons.has('Araç hazır'),true)
  assert.equal(view('İşlem Başladı',true).buttons.has('Araç hazır'),false)
  assert.equal(view('Araç Hazır').buttons.has('Teslim ettim'),true)
  assert.equal(view('Tamamlama Bekleniyor').buttons.has('Teslim ettim'),false)
})
test('customer completion follows receipt and is unavailable during a dispute',()=>{
  const ready=card({...row,status:'Araç Hazır'})
  assert.match(ready.html,/Daha sonra karar vereceğim/)
  assert.match(ready.html,/24 saat/)
  assert.equal(ready.buttons.has('Tamamla'),false)
  const waiting={...row,status:'Tamamlama Bekleniyor',received:'2026-12-21T07:00:00Z'}
  assert.equal(card(waiting).buttons.has('Tamamla'),true)
  assert.equal(card({...waiting,issue:'under_review'}).buttons.has('Tamamla'),false)
  assert.equal(card({...row,completedByService:true}).buttons.has('Tamamla'),false)
})
test('wrong progress response cannot be acknowledged as success',async()=>{
  const view=card(row,{owner:true,embedded:true,respond:()=>({appointment:{id:72,status:'İşlem Başladı'}})})
  await view.buttons.get('30 dk sonra hazır').onClick()
  assert.deepEqual(view.calls,[['appointments/71/update-progress','PUT',{newStatus:'İşlem Başladı',estimatedDuration:30}]])
  assert.match(view.messages.join(' '),/doğrulanamadı/)
})
test('owner approval without a preferred slot sends one accept even on rapid clicks',async()=>{
  const view=card({...pending,primary:null},{owner:true,embedded:true,accept:false,respond:()=>({appointment:accepted})})
  const click=view.buttons.get('Onayla').onClick
  await Promise.all([click(),click()])
  assert.deepEqual(view.calls,[['appointments/71/accept','POST',{}]])
  assert.equal(view.prompts.length,1)
  assert.match(view.prompts[0],/dolu işaretlensin/)
})
test('matched slot conflict retries only after consent and preserves the exact slot',async()=>{
  for(const decision of ['cancel','accept','switch']){
    const view=card(pending,{owner:true,embedded:true,accept:(message,change)=>{
      if(!message.includes('Çakışması'))return !message.includes('dolu işaretlensin')
      if(decision==='switch')change()
      return decision!=='cancel'
    },respond:(_,n)=>{
      if(n===1)throw Object.assign(Error('Çakışma'),{code:'SLOT_CONFLICT'})
      return {data:{appointment:accepted}}
    }})
    await view.buttons.get('Onayla').onClick()
    assert.match(view.prompts[1],/devam etmek/)
    assert.deepEqual(view.calls[0],['appointments/71/matchDate','POST',{data:{matchedDate:[pending.primary]}}])
    assert.equal(view.calls.length,decision==='accept'?2:1)
    if(decision==='accept')assert.deepEqual(view.calls[1][2],{data:{matchedDate:[pending.primary],force:true}})
  }
})
test('mismatched or suggested responses never close time or announce approval',async()=>{
  for(const appointment of [{...accepted,id:72},{...accepted,status:'Tarih Belirlendi'},{}]){
    const view=card(pending,{owner:true,embedded:true,respond:()=>({data:{appointment}})})
    await view.buttons.get('Onayla').onClick()
    assert.equal(view.calls.length,1)
    assert.equal(view.prompts.length,1)
    assert.doesNotMatch(view.messages.join(' '),/Randevu onaylandı/)
    assert.match(view.messages.join(' '),appointment.status==='Tarih Belirlendi'?/önerisi müşteriye/:/doğrulanamadı/)
  }
})
test('service rejection is limited to pending visits and session changes invalidate confirmations',async()=>{
  const proposed=card({...pending,status:'Tarih Belirlendi'},{owner:true,embedded:true})
  assert.equal(proposed.buttons.has('Reddet'),false)
  const view=card(pending,{owner:true,embedded:true,accept:(_,change)=>{change();return true}})
  await view.buttons.get('Reddet').onClick()
  assert.deepEqual(view.calls,[])
})

test('no delivery means no customer contact or waiting issue even after 30 minutes',()=>{
  for(const review of [false,true]) {
    const {html}=card({...row,review},{ms:65*60000})
    assert.doesNotMatch(html,/Servisi Ara|WhatsApp|wa\.me|tel:|Sorun bildir/)
  }
})
test('exactly 30 minutes and one millisecond later',()=>{
  for(const visit of [claim,{...row,delivered:true}]){
    const before=card(visit,{ms:1800000}).html
    assert.doesNotMatch(before,/Sorun bildir|Servisi Ara|WhatsApp/)
    const after=card(visit,{ms:1800001}).html
    assert.match(after,/Sorun bildir/)
    assert.match(after,/tel:\+902125550000/)
    assert.match(after,/https:\/\/wa.me\/902125550000/)
    assert.match(after,/Servis henüz işlemi başlatmadı/)
  }
})
test('customer review overrides timer, blocks duplicate actions and keeps contact',()=>{
  const {html}=card({...disputed,delay:30},{ms:16*60000})
  assert.match(html,/Teslim durumu inceleniyor/)
  assert.match(html,/Servisi Ara/)
  assert.match(html,/WhatsApp/)
  assert.doesNotMatch(html,/Sorun bildir|İşlem Başladı Bildir|Aracımı Teslim Ettim|Gecikmeli|İşlem Bekliyor|Kullanıcı gelmedi/)
})
test('no invalid phone links and no duplicate issue after existing report',()=>{
  const {html}=card({...claim,servicePhone:'javascript:123',issue:'under_review'})
  assert.doesNotMatch(html,/Servisi Ara|WhatsApp|Sorun bildir/)
})
test('other issue states remain available',()=>{
  for(const status of ['İşlem Başladı','Araç Hazır','Tamamlama Bekleniyor']){
    assert.match(card({...row,status}).html,/Sorun bildir/)
  }
  assert.match(card({...row,completedByService:true}).html,/Sorun bildir/)
})
test('review suppresses second no-show in owner list and embedded dashboard',()=>{
  for(const embedded of [true,false]){
    const {html}=card(disputed,{owner:true,embedded})
    assert.match(html,/Platform onayı bekleniyor/)
    assert.match(html,/İşleme başla/)
    assert.doesNotMatch(html,/Kullanıcı gelmedi|Teslim anlaşmazlığını bildir|Müşteriyi Ara|Sorun bildir/)
  }
})
test('delay grace remains enforced for delivery disputes',()=>{
  const delayed={...claim,delay:30,delayReportedAt:new Date(start+5*60000).toISOString()}
  assert.doesNotMatch(card(delayed,{owner:true,ms:50*60000-1}).html,/Teslim anlaşmazlığını bildir/)
  assert.match(card(delayed,{owner:true,ms:50*60000}).html,/Teslim anlaşmazlığını bildir/)
})
for(const contacted of [false,true])test('claimed delivery confirmation, contacted='+contacted,async()=>{
  const view=card(claim,{owner:true,embedded:true})
  assert.match(view.html,/tel:\+905551112233/)
  await view.submit(contacted)
  assert.equal(view.prompts.length,1)
  assert.match(view.prompts[0],/10:04/)
  assert.match(view.prompts[0],/platform ekibi/)
  assert.deepEqual(view.calls,[['appointments/71/no-show','POST',{confirmed:true,serviceContactedCustomer:contacted}]])
  assert.ok(view.changes.includes(claim))
  assert.ok(view.messages.includes('Platform Onayı Bekleniyor: Ekibimiz müşteriyle görüşüp teslim durumunu doğrulayacak. Karar size bildirilecek.'))
})
test('cancel confirmation sends nothing',async()=>{
  const view=card(claim,{owner:true,embedded:true,accept:false})
  await view.submit(true)
  assert.deepEqual(view.calls,[])
})
test('ordinary no-show excludes contact step, lead gen and online have distinct notices',async()=>{
  for(const leadGen of [false,true]){
    const view=card({...row,leadGen},{owner:true,embedded:true})
    assert.doesNotMatch(view.html,/Müşteriyle görüştüm|Müşteriyi Ara/)
    await view.submit(true)
    assert.match(view.prompts[0],leadGen?/Tahsilat servis sahasında/:/Hakediş/)
    assert.match(view.prompts[0],/güven puanı/)
    assert.deepEqual(view.calls,[['appointments/71/no-show','POST',{confirmed:true,serviceContactedCustomer:false}]])
  }
})
test('service phone omitted from waiting GET before delivery, even with stale review flag',async()=>{
  for(const review of [false,true]){
    const a=await getRow(false,true,{customerClaimedDelivery:false,vehicleDelivered:false,noShowReviewPending:review})
    assert.equal(a.serviceId,12)
    assert.equal(a.servicePhone,undefined)
    assert.equal(visibility.deliveryView(a,false,-31).contact,null)
  }
})
test('verified delivery enables contact only after 30 min in customer response',async()=>{
  const a=await getRow(false,false,{customerClaimedDelivery:false,vehicleDelivered:true,noShowReviewPending:false})
  assert.equal(a.servicePhone,row.servicePhone)
  assert.equal(visibility.deliveryView(a,false,-30).contact,null)
  assert.equal(visibility.deliveryView(a,false,-31).contact,'902125550000')
})
