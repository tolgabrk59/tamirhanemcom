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
// The real mobile icon module (src/components/icons/mobil): the list and its card draw Ion/Mci icons since the phone-parity pass.
const mobil=require('./_mobile-icons.cjs')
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
function card(visit,{owner=false,ms=31*60000,embedded=false,accept=true,respond,history=false}={}) {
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
  const captured={...jsx,jsx:capture,jsxs:capture}
  // The card reads the status words and the money format of the same lib modules the list uses.
  const fisKarti=load(lib('fisKarti')),paymentStatus=load(lib('paymentStatus'))
  const imports={
    react,'react/jsx-runtime':captured,
    '@/lib/appointmentRules':rules,'@/lib/noShowVisibility':visibility,
    // The history page reads the real list rules; the filter lists stay empty as before.
    '@/lib/panelRules':{...load(lib('panelRules')),ownerFilters:[],customerFilters:[]},
    '@/lib/paymentStatus':{...load(lib('paymentStatus')),ownerCardPrice:()=>null},
    '@/lib/mobil':{token:()=>jwt,api:async(...args)=>{
      calls.push(args)
      if(respond)return respond(args,calls.length)
      return {success:true,pendingPlatformReview:!!visit.claimed}
    }},
    '@/components/account/AccountPage':{default:accountPage},'next/link':{default:'a'},
    // Shared service flags for the list: wash open (every mode enabled), so "Yeniden Al" renders as before.
    '@/components/ServiceMode':{useServiceMode:()=>({enabled:['car_wash','industrial','roadside','car_rental','insurance','all']})},
    // The star of the first date (choiceLine) is the real IonStar now; its trace in the markup is the svg class of the mobile icons.
    '@/components/icons':{RefreshCw:blank,Star:props=>jsx.jsx('svg',{'data-icon':'star',...props})},'@/components/icons/mobil':mobil,
    './RandevuKarti':load(appPath('profilim/randevular/RandevuKarti.tsx',root),{'react/jsx-runtime':captured,'@/components/icons/mobil':mobil,'@/lib/fisKarti':fisKarti,'@/lib/paymentStatus':paymentStatus}),
    './CustomerTrust':{default:blank},
    './PaymentStatus':{PaymentRow:blank,PaymentStrip:blank,primePayments:async()=>{}},
    './RatingDialog':{default:blank},'./DamageReport':{default:blank},
    '@/components/shared/AppAlert':{AppAlert:blank},'@/components/shared/Loader':load(path.join(root,'src/components/shared/Loader.tsx'),{'react/jsx-runtime':jsx}),'@/lib/appointmentResult':load(lib('appointmentResult')),
    '@/lib/pastOffer':load(lib('pastOffer')),'@/lib/fisKarti':{...load(lib('fisKarti')),odemeEtiketleri:()=>[]},'@/lib/damageReport':load(lib('damageReport')),
    './GecmisOzet':{default:blank},'./FisKarti':{default:blank,FisAyirici:blank,FisFiyat:blank},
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
  const html=renderToStaticMarkup(React.createElement(List,{session,embedded:panel,...(history?{view:'history'}:{})}))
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
test('customer completion follows receipt, stays while an issue is open and is unavailable during a dispute',async()=>{
  const ready=card({...row,status:'Araç Hazır'})
  assert.match(ready.html,/Daha Sonra Karar Vereceğim/)
  assert.match(ready.html,/24 saat/)
  // The mobile wording: card button (CarWashMyAppointments 4281) and VehicleReceivedPopup (41, 60-113).
  for(const text of ['Aracımı Teslim Aldım','Aracınızı pırıl pırıl yaptık!','Hizmetten memnun musunuz?',
    'Tamamla: Hizmetten memnunum, randevuyu tamamla (+10,00 ₺ bonus)','Sorun Bildir: Hizmette sorun var, değerlendirilmesini istiyorum',
    'Daha Sonra Karar Vereceğim: Aracınızı teslim aldığınız kaydedilecek. 24 saat içinde karar vermezseniz randevu otomatik tamamlanır.'])
    assert.ok(ready.html.includes(text),text)
  // The mobile IssueReportModal (74, 95-97, 188); the form is offered once the receipt is recorded.
  const form=card({...row,status:'Tamamlama Bekleniyor'}).html
  for(const text of ['>Sorun Bildir<','Yaşadığınız sorunu detaylı olarak açıklayın',
    'Bildiriminiz risk inceleme ekibine iletilir. Hakediş ve otomatik tamamlama sonuçlanana kadar durdurulur.','>Gönder<'])
    assert.ok(form.includes(text),text)
  assert.ok(card({...row,status:'Tamamlama Bekleniyor',leadGen:true}).html
    .includes('Bildiriminiz risk inceleme ekibine iletilir. Otomatik tamamlama inceleme sonuçlanana kadar durdurulur.'))
  assert.doesNotMatch(card({...row,status:'Araç Hazır',issue:'under_review'}).html,/Tamamla: |Sorun Bildir: /)
  assert.equal(ready.buttons.has('Tamamla'),false)
  const waiting={...row,status:'Tamamlama Bekleniyor',received:'2026-12-21T07:00:00Z'}
  assert.equal(card(waiting).buttons.has('Tamamla'),true)
  // Mobile CarWashMyAppointments 4301, 4338-4348: "Tamamla" stays while an issue is open; only "Sorun Bildir" hides (4348). The click is
  // the one of a card without an issue: the question of the web list, then confirm-completion alone (2163-2203); nothing else is asked.
  const open=card({...waiting,issue:'under_review'},{accept:false})
  assert.equal(open.buttons.has('Tamamla'),true)
  assert.match(open.html,/>Tamamla<\/button>/)
  assert.doesNotMatch(open.html,/Sorun Bildir/)
  await open.buttons.get('Tamamla').onClick()
  assert.deepEqual(open.prompts,['Tamamla • Randevu #71\nİşlemi onaylıyor musunuz?'])
  assert.deepEqual(open.calls,[])
  // Once agreed: one write, the mobile result window (🎁 Tebrikler!, 2190-2196), then the refresh of the list.
  const sent=card({...waiting,issue:'under_review'},{respond:(_,n)=>n===1
    ?{appointment:{id:71,status:'Tamamlandı',userCompletionConfirmed:true},bonusAdded:true,bonusAmount:10,message:'Onayınız kaydedildi!'}
    :{data:[]}})
  await sent.buttons.get('Tamamla').onClick()
  assert.deepEqual(sent.calls[0],['appointments/71/confirm-completion','POST',{}])
  assert.equal(sent.calls.filter(c=>c[1]==='POST').length,1)
  assert.ok(sent.messages.includes('🎁 Tebrikler!: Randevunuz tamamlandı! 10,00 ₺ bonus cüzdanınıza eklendi. Teşekkür ederiz!'))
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
    assert.doesNotMatch(html,/Servisi Ara|WhatsApp|wa\.me|tel:|Sorun Bildir/)
  }
})
test('exactly 30 minutes and one millisecond later',()=>{
  for(const visit of [claim,{...row,delivered:true}]){
    const before=card(visit,{ms:1800000}).html
    assert.doesNotMatch(before,/Sorun Bildir|Servisi Ara|WhatsApp/)
    const after=card(visit,{ms:1800001}).html
    assert.match(after,/Sorun Bildir/)
    assert.match(after,/tel:\+902125550000/)
    assert.match(after,/https:\/\/wa.me\/902125550000/)
    // The ready message of the mobile card (CarWashMyAppointments 4842).
    assert.ok(after.includes('?text='+encodeURIComponent('Merhaba, randevum için servise geldim ancak işlem henüz başlatılmadı.')))
    assert.match(after,/Servis henüz işlemi başlatmadı/)
  }
})
test('customer review overrides timer, blocks duplicate actions and keeps contact',()=>{
  const {html}=card({...disputed,delay:30},{ms:16*60000})
  assert.match(html,/Teslim durumu inceleniyor/)
  assert.match(html,/Servisi Ara/)
  assert.match(html,/WhatsApp/)
  assert.doesNotMatch(html,/Sorun Bildir|İşlem Başladı Bildir|Aracımı Teslim Ettim|Gecikmeli|İşlem Bekliyor|Kullanıcı gelmedi/)
})
test('no invalid phone links and no duplicate issue after existing report',()=>{
  const {html}=card({...claim,servicePhone:'javascript:123',issue:'under_review'})
  assert.doesNotMatch(html,/Servisi Ara|WhatsApp|Sorun Bildir/)
})
test('other issue states remain available',()=>{
  for(const status of ['İşlem Başladı','Araç Hazır','Tamamlama Bekleniyor']){
    assert.match(card({...row,status}).html,/Sorun Bildir/)
  }
  assert.match(card({...row,completedByService:true}).html,/Sorun Bildir/)
})
test('review suppresses second no-show in owner list and embedded dashboard',()=>{
  for(const embedded of [true,false]){
    const {html}=card(disputed,{owner:true,embedded})
    assert.match(html,/Platform onayı bekleniyor/)
    assert.match(html,/İşleme başla/)
    assert.doesNotMatch(html,/Kullanıcı gelmedi|Teslim anlaşmazlığını bildir|Müşteriyi Ara|Sorun Bildir/)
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
  // ConfirmationModal.tsx 46-53: the review is "platform onayına" in the mobile wording.
  assert.match(view.prompts[0],/platform onayına/)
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
    assert.match(view.prompts[0],leadGen?/Telafi hakkı tanımlanır; tahsilat servis sahasında takip edilir\./:/Hakediş süreci sözleşmedeki kurallara göre işlenir\./)
    assert.match(view.prompts[0],/güven puanı/)
    assert.deepEqual(view.calls,[['appointments/71/no-show','POST',{confirmed:true,serviceContactedCustomer:false}]])
  }
})
test('the business confirmations carry the mobile window texts (ConfirmationModal 59-64, RejectConfirmModal 59-62, DateActionModal 55 and 77-78)',()=>{
  // Araç Hazır: a started job reads its minutes so far (ConfirmationModal 63); a cancelled confirmation sends nothing.
  // The card clock is 31 minutes past the start: a job started 9 minutes before it has run for 40 minutes.
  const ready=card({...row,status:'İşlem Başladı',estimated:30,started:new Date(start-9*60000).toISOString()},{owner:true,embedded:true,accept:false})
  ready.buttons.get('Araç hazır').onClick()
  assert.equal(ready.prompts.length,1)
  assert.equal(ready.prompts[0],['Araç Hazır mı? • Randevu #71','Müşteriye bildirim gönderilecek','Müşteriye "Aracınız hazır" bildirimi gönderilecek','İşlem süresi: 40 dakika','Müşteri teslim almak için 48 saat içinde gelmeli','Aracın hazır olduğunu onaylıyor musunuz?'].join('\n\n'))
  assert.deepEqual(ready.calls,[])
  // Without a start the window says the job is complete.
  assert.ok(visibility.vehicleReadyConfirmation({status:'İşlem Başladı'},71,start).includes('İşlem tamamlandı'))
  // A plain rejection: the title, the sentence and the three facts, in the mobile order.
  const reject=card({...row,status:'Beklemede'},{owner:true,embedded:true,accept:false})
  reject.buttons.get('Reddet').onClick()
  assert.equal(reject.prompts[0],['Reddetme Onayı • Randevu #71','Onaylamadan önce sonuçları kontrol edin','Randevu müşteriye reddedildi olarak gösterilir.','Müşteri başka servis veya tarih seçebilir.','İşlem geri alınamaz.','İşlemi onaylıyor musunuz?'].join('\n\n'))
  assert.deepEqual(reject.calls,[])
  // The customer's own date is confirmed (DateActionModal 55, 77)...
  const own=card({...row,status:'Beklemede',primary:{date:'2026-12-22',timeSlot:'10:00-11:00'}},{owner:true,embedded:true,accept:false})
  own.buttons.get('Onayla').onClick()
  assert.match(own.prompts[0],/^Randevuyu Onayla · 22\.12\.2026 · 10:00-11:00 • Randevu #71\n\nMüşterinin tercih ettiği tarihi onaylayın\n\nOnayladığınızda müşteriye bildirim gönderilecek ve randevu kesinleşecektir\./)
  // ...and one of the customer's alternatives is offered back (DateActionModal 55, 78).
  const alternative=card({...row,status:'Beklemede',slots:[{date:'2026-12-22',timeSlot:'10:00-11:00'}]},{owner:true,embedded:true,accept:false})
  alternative.buttons.get('2026-12-2210:00-11:00').onClick()
  assert.match(alternative.prompts[0],/^Tarihi Onayla · 22\.12\.2026 · 10:00-11:00 • Randevu #71\n\nBu tarihi müşteriye önerin\n\nTarih önerildiğinde müşteriye bildirim gönderilecek ve onay bekleniyor durumuna geçecektir\./)
  assert.deepEqual([own.calls,alternative.calls],[[],[]])
})
test('the customer card carries the mobile status boxes (CarWashMyAppointments 4505-4530, 4547-4567, 4263-4269, 4317-4332, 4407-4454)',()=>{
  // Phone parity (CustomerStatusBox): the title and the countdown wear the status tone (TON_YAZI), the countdown its tint (TON_KUTU).
  const tone='max-lg:text-[color:var(--ton-yazi)] dark:max-lg:text-[color:color-mix(in_srgb,var(--ton)_55%,white)]'
  const count='block tabular-nums max-lg:mx-auto max-lg:my-[5px] max-lg:w-fit max-lg:rounded-lg max-lg:border max-lg:px-2.5 max-lg:py-1 max-lg:text-xs max-lg:font-extrabold max-lg:border-[color:color-mix(in_srgb,var(--ton)_28%,transparent)] max-lg:bg-[color-mix(in_srgb,var(--ton)_8%,transparent)] '+tone
  const pending=card({...row,status:'Beklemede'}).html
  assert.match(pending,/TALEBİNİZ SERVİS TARAFINDAN İNCELENİYOR/)
  assert.ok(pending.includes('<strong class="block font-semibold uppercase max-lg:font-extrabold '+tone+'">TALEBİNİZ SERVİS TARAFINDAN İNCELENİYOR</strong><p class="text-th-fg-sub max-lg:!text-[10.5px] max-lg:!leading-[15px]">Servis yanıt verdiğinde anlık olarak bilgilendirileceksiniz.</p>'))
  // 31 minutes left (a negative ms is before the start): "Yaklaşıyor" (two hours, 2943-2947), the compact countdown in
  // minutes, the three notes of 3146-3150.
  const approaching=card({...row,delay:30},{ms:-31*60000}).html
  assert.ok(approaching.includes('RANDEVUNUZ YAKLAŞIYOR</strong><span class="'+count+'">31dk +30 dk</span>'))
  assert.match(approaching,/Yeni varış planınıza göre servise bu kalan süreden 30 dakika gecikmeli ulaşmanız bekleniyor\./)
  assert.match(card({...row,attendance:'katilacak'},{ms:-31*60000}).html,/Planlanan saate göre hazırlığınızı tamamlayıp servise doğru yola çıkabilirsiniz\./)
  assert.match(card(row,{ms:-31*60000}).html,/Servise zamanında ulaşmanız için bu süreyi dikkate alınız\./)
  const later=card(row,{ms:-5*60000*60}).html
  assert.ok(later.includes('RANDEVUNUZA KALAN SÜRE</strong><span class="'+count+'">5s 0dk</span>'))
  assert.match(later,/Servise zamanında ulaşmanız için planınızı buna göre yapabilirsiniz\./)
  // The completion deadline (carwashStatusHelpers 59-78): ready + 48 h, delivery + 24 h once received, ready + 24 h when only
  // the business confirmed.
  const readyAt=new Date(start+60000).toISOString()
  const ready=card({...row,status:'Araç Hazır',readyAt}).html
  assert.ok(ready.includes('ARACINIZ HAZIR, TESLİM ALMANIZ BEKLENİYOR</strong><span class="'+count+'">1g 23s 30dk</span>'))
  assert.match(ready,/Otomatik tamamlanma süresi dolmadan durumunuzu bildiriniz\./)
  const decision=card({...row,status:'Tamamlama Bekleniyor',completedByService:true,readyAt}).html
  assert.ok(decision.includes('KARARINIZ BEKLENİYOR</strong><span class="'+count+'">23s 30dk</span>'))
  assert.match(decision,/Hizmeti onaylayabilir veya sorun bildirimi açabilirsiniz\. Süre dolarsa sistem otomatik tamamlar\./)
  const issue=card({...row,status:'Tamamlama Bekleniyor',completedByService:true,readyAt,issue:'under_review'}).html
  assert.match(issue,/SORUN İNCELENİYOR/)
  // 4317-4320: the note ends "Sorun çözüldüyse hizmeti tamamlayabilirsiniz" and reads "tamamlama", as the mobile card; the card keeps
  // its "Tamamla" (4338-4348) and hides only "Sorun Bildir" (4348).
  assert.match(issue,/Bildirdiğiniz sorun inceleniyor; otomatik tamamlama durduruldu\. Sorun çözüldüyse hizmeti tamamlayabilirsiniz\./)
  assert.match(issue,/>Tamamla<\/button>/)
  assert.doesNotMatch(issue,/Sorun Bildir/)
  // A record transferred to a new visit: its box and the button that brings the new visit into view; "Yeniden Al" stays.
  // (the usual record: a no-show whose free rebook right was used for a new visit, isNoShowRebookActive)
  const transferred=card({...row,status:'Kullanıcı Gelmedi',replacedByAppointment:99})
  assert.match(transferred.html,/İşlem #99 numaralı randevuya aktarıldı/)
  assert.match(transferred.html,/Ücretsiz telafi hakkınızla yeni bir randevu oluşturduğunuz için bu kayıt aktarıldı\. Değerlendirme yeni randevu üzerinden yapılabilir\./)
  assert.match(transferred.html,/>Yeni Randevuyu Görüntüle<\/button>/)
  assert.match(transferred.html,/>Yeniden Al<\/a>/)
  // The business card has none of them.
  assert.doesNotMatch(card(row,{owner:true}).html,/KALAN SÜRE|YAKLAŞIYOR|İNCELENİYOR|BEKLENİYOR|randevuya aktarıldı/)
})
test('the card badge and the list row read the words of the mobile status badge, not the raw status (CarWashMyAppointments 3003, 3531, 5144; carwashStatus.ts 60-174)',()=>{
  // The phone card badge (RandevuKarti): a tinted pill with the tone dot; the words are the same durumEtiketi table.
  const badge='<i aria-hidden="true" class="size-1.5 shrink-0 rounded-full bg-[color:var(--ton)]"></i>'
  const words={Beklemede:'TALEP ALINDI','Tarih Belirlendi':'SERVİS TARİH ÖNERDİ',Onaylandı:'ONAYLANDI',Tamamlandı:'TAMAMLANDI',İptal:'İPTAL EDİLDİ',
    Reddedildi:'REDDEDİLDİ','İşlem Başladı':'İŞLEM BAŞLADI','Araç Hazır':'ARAÇ HAZIR','Tamamlama Bekleniyor':'TAMAMLAMA BEKLENİYOR',
    'Kullanıcı Gelmedi':'KATILIM SAĞLANAMADI','Ödeme Bekliyor':'TELAFİ BEKLİYOR','İşlem Bekliyor':'İŞLEM BEKLİYOR'}
  // Five hours ahead of the start, so that a plain "Onaylandı" card is not read by its live timing (shownStatus).
  for(const [status,label] of Object.entries(words)){
    const html=card({...row,status},{ms:-5*60000*60}).html
    assert.ok(html.includes(badge+label+'</b>'),status)
    assert.ok(!html.includes(badge+status+'</b>'),status+' raw')
  }
  // The live words of an approved visit (shownStatus) and the business words of the same visits (serviceLabel).
  assert.ok(card(row,{ms:-31*60000}).html.includes(badge+'YAKLAŞIYOR</b>'))
  assert.ok(card(row,{ms:31*60000}).html.includes(badge+'İŞLEM BEKLİYOR</b>'))
  assert.ok(card({...row,status:'Tamamlama Bekleniyor'},{owner:true}).html.includes(badge+'MÜŞTERİ ONAYI BEKLENİYOR</b>'))
  assert.ok(card({...row,status:'Reddedildi'},{owner:true}).html.includes(badge+'REDDETTİNİZ</b>'))
  assert.ok(card({...row,status:'Beklemede'},{owner:true}).html.includes(badge+'YENİ TALEP</b>'))
  // A delivery sentence keeps its place and its capitals (deliveryView, noShowVisibility.ts 27-31).
  assert.ok(card(disputed,{owner:true}).html.includes(badge+'Platform onayı bekleniyor</b>'))
  // The wide list (from lg) asks the table itself; the phone card reads the same words through RandevuKarti.
  const source=read(list)
  assert.ok(source.includes("{delivery.status || durumEtiketi(displayStatus, !!owner)}</b>"),'the wide badge')
  assert.ok(read(appPath('profilim/randevular/RandevuKarti.tsx',root)).includes("{delivery || durumEtiketi(status, owner)}"),'the phone card badge')
  assert.ok(source.includes("<DurumHapi status={shownStatus(a, !!owner, now)} owner={!!owner} />"),'the list row pill (its words: durumEtiketi, step3-visual)')
})
test('the customer card with several dates: a filled star opens the first date and each next one gets an "Alternatif" chip without a number (CarWashMyAppointments 4167-4174, 7443, 7455-7462); the star takes the tone of the status (4172-4174, getStatusTone 3049-3052)',()=>{
  // The fill is the tone of the status, set inline (no class of the web has it): "Beklemede" #E88D2A, "Tarih Belirlendi" #3B82F6.
const icon=tone=>'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 512 512" fill="none" class="lucide size-3.5 shrink-0" aria-hidden="true" style="color:'+tone+'"><path d="M394 480a16 16 0 0 1-9.39-3L256 383.76 127.39 477a16 16 0 0 1-24.55-18.08L153 310.35 23 221.2a16 16 0 0 1 9-29.2h160.38l48.4-148.95a16 16 0 0 1 30.44 0l48.4 149H480a16 16 0 0 1 9.05 29.2L359 310.35l50.13 148.53A16 16 0 0 1 394 480" fill="currentColor"></path></svg>'
  const chip='<span class="rounded bg-th-overlay/10 px-1.5 text-xs lg:text-sm font-bold text-th-fg-sub">Alternatif</span>'
  const line='<p class="flex items-center gap-1.5">'
  const first='21.12.2026 · 10:00-11:00', second='22.12.2026 · 14:00-15:00'
  const slots=[pending.primary,{date:'2026-12-22',timeSlot:'14:00-15:00'}]
  const box='<div class="w-full rounded-xl border border-th-border/20 p-3 lg:p-4">'
  const lines=tone=>line+icon(tone)+'<span class="sr-only">Tercihiniz · </span>'+first+'</p>'+line+chip+second+'</p>'
  // Beklemede (7443): the choices stay on the card while the request waits; the star comes before the first word, the chip before the second.
  const waiting=card({...pending,slots}).html
  assert.ok(waiting.includes(box+lines('#E88D2A')+'</div>'),'Beklemede: the star on the first date in its tone, the chip on the second')
  // Tarih Belirlendi: the same lines follow the sentence of the proposal (1291-1293).
  const proposed=card({...pending,status:'Tarih Belirlendi',slots}).html
  assert.ok(proposed.includes('<strong>Servisin önerisi · '+first+'</strong>'+lines('#3B82F6')+'</div>'),'Tarih Belirlendi: the same lines, the star in the tone of its status')
  assert.equal(rules.choiceStarTone('Beklemede'),'#E88D2A')
  assert.equal(rules.choiceStarTone('Tarih Belirlendi'),'#3B82F6')
  for(const html of [waiting,proposed]){
  assert.equal(html.split('viewBox="0 0 512 512" fill="none" class="lucide size-3.5 shrink-0"').length-1,1,'one star in the card')
    assert.doesNotMatch(html,/Alternatif \d/,'the chip has no number')
  }
  // One date: no star and no chip, and the first word stays visible for everyone (i === 0 without several).
  const single=card({...pending,status:'Tarih Belirlendi',slots:[pending.primary]}).html
  assert.ok(single.includes(box+'<strong>Servisin önerisi · '+first+'</strong>'+line+'Tercihiniz · '+first+'</p></div>'),'the single date')
  assert.equal(single.includes('class="lucide size-3.5 shrink-0"'),false,'no star for one date')
  assert.equal(single.includes(chip),false,'no chip for one date')
  // The business card of the same request has neither: the star marks the choice of the customer (its date window keeps "Tercih" / "Alternatif N").
  const owner=card({...pending,slots},{owner:true}).html
  assert.equal(owner.includes('class="lucide size-3.5 shrink-0"'),false,'no star on the business card')
  assert.equal(owner.includes(chip),false,'no chip on the business card')
})
test('the customer card carries the mobile delay box in its three phases (CarWashMyAppointments 4675-4708), its badge in seconds (AppointmentCountdowns 436-460, 555-575); the business card and the history page have none',()=>{
  const delayed={...row,delay:30,delayReportedAt:new Date(start+10*60000).toISOString()}
  const box='<strong class="block font-semibold uppercase max-lg:font-extrabold max-lg:text-[color:var(--ton-yazi)] dark:max-lg:text-[color:color-mix(in_srgb,var(--ton)_55%,white)]">'
  // 4693-4701: the badge of the box, "MM:SS" at second steps (delayRemainingLabel); the box carries no "+N dk" of its own.
  const tag='<span class="block tabular-nums max-lg:mx-auto max-lg:my-[5px] max-lg:w-fit max-lg:rounded-lg max-lg:border max-lg:px-2.5 max-lg:py-1 max-lg:text-xs max-lg:font-extrabold max-lg:border-[color:color-mix(in_srgb,var(--ton)_28%,transparent)] max-lg:bg-[color-mix(in_srgb,var(--ton)_8%,transparent)] max-lg:text-[color:var(--ton-yazi)] dark:max-lg:text-[color:color-mix(in_srgb,var(--ton)_55%,white)]">'
  // 3561-3562 (showYaklasiyorDelayHeader, 4178-4188): "+30 dk" follows the time of the date line in each of the three statuses,
  // in the status tone (the RandevuKarti date line).
  const dateLine='21.12.2026 · 10:00-11:00 <strong class="font-extrabold max-lg:text-[color:var(--ton-yazi)] dark:max-lg:text-[color:color-mix(in_srgb,var(--ton)_55%,white)]">+30 dk</strong>'
  const note='<p class="text-th-fg-sub max-lg:!text-[10.5px] max-lg:!leading-[15px]">'
  // 31 minutes past the start: the delay reported at +10 runs until +40, so 9 minutes are left.
  const active=card(delayed,{ms:31*60000}).html
  assert.ok(active.includes(dateLine),'the date line carries "+30 dk"')
  assert.ok(active.includes(box+'Gecikme bildiriminiz aktif</strong>'+tag+'09:00</span>'+note+'Bildirdiğiniz gecikme süresi başladı. Bu süre dolmadan servise ulaşmanız bekleniyor.</p>'))
  // The attendance sentence of the mobile card (4665-4667) stays under the box; the expired title is no longer a line of its own.
  assert.match(active,/30 dakika gecikeceğinizi belirttiniz\./)
  assert.doesNotMatch(active,/<span class="uppercase">/)
  // +45: the delay is over, the 15 minute grace counts to the no-show moment (+55).
  const grace=card(delayed,{ms:45*60000}).html
  assert.ok(grace.includes(dateLine))
  assert.ok(grace.includes(box+'Gecikme süreniz doldu</strong>'+tag+'10:00</span>'+note+'Bildirdiğiniz gecikme süreniz doldu. Platformun size tanıdığı ek 15 dakikalık süre başladı. Bu süre sonunda serviste olmazsanız servisin randevuyu iptal etme yetkisi açılacaktır.</p>'))
  // +60: the grace is over too: the title and the note alone (4693: no badge, no time line, no "0dk").
  const over=card(delayed,{ms:60*60000}).html
  assert.ok(over.includes(dateLine))
  assert.ok(over.includes(box+'Ek süreniz doldu</strong>'+note+'Şu an tanınan ek süre içindesiniz. Bu süre içinde servise ulaşmazsanız servis iptal hakkını kullanabilir.</p>'))
  assert.doesNotMatch(over,/tabular-nums">0dk|tabular-nums"><\/span>/)
  // The expired title used to be a line of its own here; now it is the box only, the line is the attendance sentence.
  assert.doesNotMatch(over,/<span class="uppercase">/)
  assert.match(over,/30 dakika gecikeceğinizi belirttiniz\./)
  // Before the start the card is "Yaklaşıyor": the date line and its box (4549-4564) both carry "+30 dk".
  const before=card(delayed,{ms:-31*60000}).html
  assert.match(before,/31dk \+30 dk/)
  assert.ok(before.includes(dateLine))
  assert.doesNotMatch(before,/Gecikme bildiriminiz aktif/)
  // 4748 with 3561-3562: delivered with a reported delay the card reads "İşlem Bekliyor" and has no box; its date line keeps "+30 dk".
  const delivered=card({...delayed,delivered:true},{ms:31*60000}).html
  assert.doesNotMatch(delivered,/Gecikme bildiriminiz aktif|Gecikme süreniz doldu/)
  assert.ok(delivered.includes(dateLine),'the "İşlem Bekliyor" card with a delay keeps "+30 dk" on its date line')
  // "+N dk" needs the mobile's two conditions: a reported delay and one of the three statuses. A plain "Onaylandı"
  // card five hours ahead keeps "5s 0dk" alone even with a delay, and a card without a delay never gets the tag.
  assert.ok(card({...row,delay:30},{ms:-5*60000*60}).html.includes('RANDEVUNUZA KALAN SÜRE</strong>'+tag+'5s 0dk</span>'))
  assert.doesNotMatch(card({...row,delay:30},{ms:-5*60000*60}).html,/\+30 dk/)
  assert.doesNotMatch(card(row,{ms:-31*60000}).html,/\+\d+ dk/)
  assert.doesNotMatch(card(row,{ms:31*60000}).html,/\+\d+ dk/)
  // The conditions are the mobile's: 3561-3562 for the date line, the report alone for the "Yaklaşıyor" box (4551), nothing for
  // the delay box (4675-4709); its badge wakes the list clock every second on a visible page (nextVisitChange).
  const source=read(list)
  assert.ok(source.includes("const dateDelayTag = !owner && !pastView && a.delay > 0 && ['Yaklaşıyor', 'Gecikmeli', 'İşlem Bekliyor'].includes(displayStatus) ? `+${a.delay} dk` : ''"), 'the mobile condition of the "+N dk" date line')
  assert.ok(source.includes('{a.timeSlot}{dateDelayTag && <> <strong>{dateDelayTag}</strong></>}'), 'the tag follows the time of the date line')
  assert.ok(source.includes("const delayTag = a.delay > 0 ? `+${a.delay} dk` : ''"), 'the tag of the "Yaklaşıyor" box needs the report alone')
  assert.ok(source.includes('if (delay) return box(delay.title, delay.note, delayRemainingLabel(delay.remaining))'), 'the delay box draws its seconds badge alone')
  assert.ok(source.includes('    withDelay(left))'), 'the "Yaklaşıyor" box keeps its countdown and its tag')
  assert.ok(source.includes('const next = nextVisitChange(rows, current, !document.hidden)'), 'the list clock wakes every second while the badge counts, never on a hidden page')
  // The business card has no box in any phase (the box title wears the status tone: TON_YAZI).
  const boxTitle='block font-semibold uppercase max-lg:font-extrabold max-lg:text-[color:var(--ton-yazi)] dark:max-lg:text-[color:color-mix(in_srgb,var(--ton)_55%,white)]">'
  const DELAY_TITLES=['Gecikme bildiriminiz aktif','Gecikme süreniz doldu','Ek süreniz doldu']
  const hasBox=html=>DELAY_TITLES.some(title=>html.includes('<strong class="'+boxTitle+title+'</strong>'))
  for(const ms of [31,45,60])
assert.equal(hasBox(card(delayed,{owner:true,ms:ms*60000}).html),false)
  assert.doesNotMatch(card(delayed,{owner:true,ms:31*60000}).html,/Gecikme bildiriminiz aktif|Gecikme süreniz doldu/)
  // ...and no "+30 dk" on its date line (3561: !isServiceOwner).
  assert.doesNotMatch(card(delayed,{owner:true,ms:31*60000}).html,/<strong>\+30 dk<\/strong>/)
  // The history page has no box either; it keeps the expired title as the line of the list.
  const past=card({...delayed,panelSlot:{date:'2026-12-21',timeSlot:'10:00-11:00'}},{ms:70*60000,history:true}).html
  assert.ok(past.includes('<span class="uppercase">Ek süreniz doldu</span>'))
  assert.doesNotMatch(past,/<strong>\+30 dk<\/strong>/)
assert.equal(hasBox(past),false)
  assert.doesNotMatch(past,/Gecikme bildiriminiz aktif|Gecikme süreniz doldu/)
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
