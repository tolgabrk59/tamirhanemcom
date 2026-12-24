const { appPath, srcPath, srcFile } = require('./_paths.cjs')
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const {NextRequest}=require('next/server')
const js=new Map()
function load(file,fetch){
  if(!js.has(file))js.set(file,ts.transpileModule(fs.readFileSync(srcFile(file),'utf8'),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},
  }).outputText)
  const resolve=name=>name.startsWith('.')?load(path.join(path.dirname(file), name),fetch):
    name.startsWith('@/')?load(srcPath('src/'+name.slice(2)),fetch):require(name)
  const out={}
  new Function('exports','require','fetch','process',js.get(file))(out,resolve,fetch,{env:{STRAPI_API_URL:'https://fixture.invalid/api'}})
  return out
}
const {localChoices,personalResults,searchHref,serviceNames}=load('src/lib/serviceSelection')
const {serviceDestination,serviceModes,regionInput,enabledModes}=load('src/lib/serviceMode')
const {outageModes}=load('src/components/ServiceMode')
const wash=['car_wash']
const request=(path,body,auth=true)=>new NextRequest('https://web.invalid/api/mobil?path='+path,{
  headers:auth?{authorization:'Bearer fixture-a'}:{},method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
})
function proxy(options={}){
  const calls=[],writes=[]
  const routes=load(appPath('api/mobil/route'),async(url,init)=>{
    const u=new URL(url)
    calls.push(u)
    assert.equal(u.hostname,'fixture.invalid')
    assert.equal(init.cache,'no-store')
    assert.equal(init.redirect,'error')
    if(u.pathname==='/api/remote-configs'){
      // Public read: no account token and no populate/preview query, so permissions cannot be bypassed.
      assert.equal(init.headers?.Authorization,undefined)
      assert.equal(u.search,'')
      if(options.configThrow)throw new TypeError('fetch failed')
      if(options.configStatus)return Response.json({data:null,error:{status:options.configStatus,name:'ForbiddenError',message:'Bu işlem kullanılamaz.'}},{status:options.configStatus})
      if(options.configError)return Response.json({}, {status:503})
      if(options.config instanceof Response)return options.config
      if(options.config!==undefined)return Response.json(options.config)
      return Response.json({data:[{id:1,attributes:{feature_flags:{service_types:{car_wash:{enabled:true}}}}}]})
    }
    if(u.pathname==='/api/bolge-bekleme/durum')return Response.json(options.visibility??{goster:true})
    assert.equal(init.headers.Authorization,'Bearer fixture-a')
    if(u.pathname==='/api/users/me')return Response.json(options.me??{id:71})
    if(init.method!=='POST')return Response.json(options.list??{data:['industrial','industrial','unknown']})
    writes.push([u.pathname,JSON.parse(init.body)])
    return Response.json(options.result??{ok:true,mesaj:'Listedesiniz',internal:44},{status:options.status??201})
  })
  return {calls,writes,send:async(path,body,auth=true)=>{
    const r=await routes[body?'POST':'GET'](request(path,body,auth))
    assert.equal(r.headers.get('cache-control'),'private, no-store')
    return {status:r.status,json:await r.json()}
  }}
}
test('all six modes and both search and card navigation obey flags',()=>{
  assert.deepEqual(serviceModes,['car_wash','industrial','roadside','car_rental','insurance','all'])
  for(const mode of serviceModes)assert.equal(serviceDestination(mode,[]),null)
  assert.equal(serviceDestination('car_wash',[],'ic_temizlik'),null)
  assert.equal(serviceDestination('car_wash',wash,'ic_temizlik'),'/servis-ara?tip=car_wash&hizmet=ic_temizlik')
  assert.equal(serviceDestination('car_wash',wash),'/oto-yikama')
  // each enabled mode opens its own web page; disabled modes never navigate
  const targets={car_wash:'/oto-yikama',industrial:'/oto-sanayi',roadside:'/servis-ara?tip=roadside',car_rental:'/oto-kiralama',insurance:'/oto-sigorta',all:'/servis-ara?tip=all'}
  for(const mode of serviceModes)assert.equal(serviceDestination(mode,[mode]),targets[mode])
  assert.equal(serviceDestination('industrial',['car_wash']),null)
  assert.equal(serviceDestination('insurance',serviceModes,'ic_temizlik'),'/oto-sigorta')
  assert.deepEqual(localChoices('KASKO').types,['insurance'])
  assert.deepEqual(localChoices('yol yardim').types,['roadside'])
  assert.equal(localChoices('vakum').washes[0][0],'ic_temizlik')
})
const data={
  directory:[{id:5,name:'Motor A',address:'',keys:[]},{id:7,name:'Motor B',address:'',keys:[]}],
  wash:[{id:5,name:'Motor A',keys:['motor_yikama']}],
  visits:[{id:20,mine:71,serviceName:'Motor',carWash:false},{id:21,mine:71,serviceName:'Motor',carWash:true},
    {id:22,mine:72,serviceName:'Motor',carWash:true},{id:23,mine:71,serviceName:'Motor',carWash:true,hiddenByUser:true}],
  campaigns:[{id:11,title:'Motor A',service_type_filter:'all'},{id:12,title:'Motor B',service_type_filter:'industrial'}],
  rounds:[{campaigns:[{id:11,title:'Teklif',applicableServices:['motor_yikama']}]}],
  vehicles:[{id:4,brand:'Motor',model:'A',plate:'TEST'}],
}
test('selection filters personal results by caller and wash mode, without id collisions',()=>{
  assert.deepEqual(personalResults('motor',0,wash,data),{services:[],appointments:[],vehicles:[],offers:[]})
  const mine=personalResults('motor',71,wash,data)
  assert.deepEqual(mine.services.map(s=>s.id),['5'])
  assert.deepEqual(mine.appointments.map(s=>s.href),['/profilim/randevular?appointmentId=21'])
  assert.equal(mine.vehicles[0].href,'/profilim/araclar')
  assert.deepEqual(mine.offers.map(s=>s.id),['general-11','wash-11'])
  const all=personalResults('motor',71,serviceModes,data)
  assert.deepEqual(all.services.map(s=>s.id),['5','7'])
  assert.deepEqual(all.appointments.map(s=>s.id),['20','21'])
  assert.equal(all.offers.length,3)
  assert.deepEqual(personalResults('motor',71,[],data).services.map(s=>s.id),['5'])
})
const defaults={disabled:['industrial','roadside','car_rental','insurance','all']}
test('service flags read Strapi remote-configs: valid, failed and absent flags',async()=>{
  const row=service_types=>({data:[{id:1,attributes:{feature_flags:{service_types}}}]})
  const flags=options=>proxy(options).send('service-flags')
  // valid: the anonymous call hits /api/remote-configs only; only car_wash is enabled.
  const f=proxy()
  assert.deepEqual(await f.send('service-flags',null,false),{status:200,json:defaults})
  assert.deepEqual(f.calls.map(u=>u.pathname),['/api/remote-configs'])
  assert.deepEqual((await flags({config:row({car_wash:{enabled:true},industrial:{enabled:true},roadside:{enabled:false}})})).json,
    {disabled:['roadside','car_rental','insurance','all']})
  assert.deepEqual((await flags({config:{data:[{feature_flags:{service_types:{car_wash:{enabled:true}}}}]}})).json,defaults)
  // flags without service_types enable nothing, like configStore.isServiceTypeEnabled
  for(const service_types of [undefined,null,'car_wash'])
    assert.deepEqual(await flags({config:row(service_types)}),{status:200,json:{disabled:[...serviceModes]}})
  // failed: 403 (live public role today), 404, 5xx, network error or a non-JSON body stay an unverified 503 with safe defaults
  for(const options of [{configStatus:403},{configStatus:404},{configError:true},{configThrow:true},{config:new Response('<html>',{status:200})}])
    assert.deepEqual(await flags(options),{status:503,json:defaults})
  // absent: nothing published, a row without feature_flags or no row at all is unverified, not "everything closed"
  for(const config of [{data:[]},{data:[{id:1,attributes:{feature_flags:null}}]},{data:[{id:1,attributes:{}}]},{},{data:null}])
    assert.deepEqual(await flags({config}),{status:503,json:defaults})
  // the waiting flow shares that source: an open service is refused, a closed one is written, a forbidden config never writes
  const open=proxy({config:row({industrial:{enabled:true}})})
  assert.equal((await open.send('hizmet-bekleme',{hizmetTuru:'industrial'})).status,409)
  assert.equal(open.writes.length,0)
  const closed=proxy()
  assert.equal((await closed.send('hizmet-bekleme',{hizmetTuru:'industrial'})).status,201)
  assert.deepEqual(closed.writes,[['/api/hizmet-bekleme',{hizmetTuru:'industrial'}]])
  const denied=proxy({configStatus:403})
  assert.equal((await denied.send('hizmet-bekleme',{hizmetTuru:'industrial'})).status,503)
  assert.equal(denied.writes.length,0)
})
test('selection navigation: config outage, disabled non-wash and changed flags',async()=>{
  const row=service_types=>({data:[{id:1,attributes:{feature_flags:{service_types}}}]})
  const flags=async options=>enabledModes((await proxy(options).send('service-flags',null,false)).json.disabled)
  // outage: the refresh is an unverified 503, so the grid still shows the safe default (wash only)
  // cold outage: the first load failed too, so the grid was built from the safe default
  const shown=enabledModes((await proxy({configThrow:true}).send('service-flags',null,false)).json.disabled)
  assert.deepEqual(shown,enabledModes(null))
  assert.equal((await proxy({configStatus:403}).send('service-flags',null,false)).status,503)
  // the displayed wash entry navigates, with and without a category, and keeps its choice
  assert.deepEqual(outageModes('car_wash',shown),['car_wash'])
  assert.equal(serviceDestination('car_wash',outageModes('car_wash',shown)),'/oto-yikama')
  assert.equal(serviceDestination('car_wash',outageModes('car_wash',shown),'ic_temizlik'),'/servis-ara?tip=car_wash&hizmet=ic_temizlik')
  // every other mode stays blocked during the outage, even one that was on screen before
  for(const mode of serviceModes.slice(1))assert.equal(outageModes(mode,shown),undefined)
  assert.equal(outageModes('industrial',['car_wash','industrial']),undefined)
  // wash verified closed earlier stays closed through the outage, and nothing on screen yet never falls back
  assert.equal(outageModes('car_wash',[]),undefined)
  assert.equal(outageModes('car_wash',undefined),undefined)
  // verified disabled non-wash: a successful refresh closes it, so the click has no destination
  const closed=await flags({config:row({car_wash:{enabled:true},industrial:{enabled:true}})})
  assert.equal(serviceDestination('roadside',closed),null)
  assert.equal(serviceDestination('industrial',closed),'/oto-sanayi')
  // changed flags: a mode shown earlier is judged by the fresh list, not the one on screen
  const changed=await flags({config:row({car_wash:{enabled:true}})})
  assert.equal(serviceDestination('industrial',changed),null)
  assert.equal(serviceDestination('car_wash',changed),'/oto-yikama')
  assert.equal((await flags({config:row(undefined)})).length,0)
})
test('closed grid retains personal wash history, vehicles and scoped campaigns like Expo',()=>{
  const results=personalResults('motor',71,[],data)
  assert.deepEqual(results.appointments.map(a=>a.id),['21'])
  assert.deepEqual(results.offers.map(a=>a.id),['general-11','wash-11'])
  assert.equal(results.vehicles.length,1)
})
test('favorites explore link follows the open mode',()=>{
  assert.equal(searchHref(undefined),'/servis-ara')
  assert.equal(searchHref('all'),'/servis-ara')
  assert.equal(searchHref('car_wash'),'/servis-ara?tip=car_wash')
  assert.equal(searchHref('industrial'),'/servis-ara?tip=industrial')
  assert.equal(searchHref('roadside'),'/servis-ara?tip=roadside')
  assert.equal(searchHref('car_rental'),'/servis-ara?tip=car_rental')
  const panel=fs.readFileSync(appPath('profilim/favoriler/FavoritePanel.tsx'),'utf8')
  assert.ok(panel.includes('go(searchHref(mode))') && !panel.includes("go('/servis-ara?tip=car_wash')"),'the favorites explore link follows the open mode')
})
test('region input collapses whitespace and rejects invalid values',()=>{
  assert.deepEqual(regionInput('  İzmir  ','  Merkez    İlçe '),{il:'İzmir',ilce:'Merkez İlçe'})
  for(const value of ['1','42','.<x>', 'x'.repeat(61),null,{}])assert.equal(regionInput('Ankara',value),null)
  assert.equal(regionInput('x'.repeat(41)),null)
})
test('guest cannot list or write, public region probe supports an unknown city',async()=>{
  const f=proxy()
  for(const [path,body] of [['hizmet-bekleme'],['hizmet-bekleme',{hizmetTuru:'industrial'}],['bolge-bekleme',{il:'İzmir'}]])
    assert.equal((await f.send(path,body,false)).status,401)
  assert.equal(f.calls.length,0)
  assert.deepEqual((await f.send('bolge-bekleme/durum&il=',null,false)).json,{goster:true})
  assert.equal(f.calls[0].searchParams.get('il'),'')
})
test('waitlist payloads strip account overrides, mobile push credentials and coordinates',async()=>{
  const f=proxy()
  assert.deepEqual((await f.send('hizmet-bekleme')).json,{data:['industrial']})
  const r=await f.send('hizmet-bekleme',{hizmetTuru:'industrial',user:92,bildirildi:true})
  assert.deepEqual(r,{status:201,json:{ok:true,mesaj:'Listedesiniz'}})
  assert.equal((await f.send('bolge-bekleme',{il:'İzmir',ilce:' Konak ',userId:92,latitude:41,longitude:27,pushToken:'bad',platform:'ios'})).status,201)
  assert.deepEqual(f.writes,[['/api/hizmet-bekleme',{hizmetTuru:'industrial'}],['/api/bolge-bekleme',{il:'İzmir',ilce:'Konak'}]])
})
test('stale selection, malformed values, unavailable config or closed region do not mutate',async()=>{
  const f=proxy({visibility:{goster:false}})
  assert.equal((await f.send('hizmet-bekleme',{hizmetTuru:'car_wash'})).status,409)
  assert.equal((await f.send('hizmet-bekleme',{hizmetTuru:'other'})).status,400)
  assert.equal((await f.send('bolge-bekleme',{il:'Ankara'})).status,409)
  assert.equal((await f.send('bolge-bekleme',{il:'Ankara',ilce:123})).status,400)
  assert.equal(f.writes.length,0)
  const bad=proxy({visibility:{},configError:true})
  assert.equal((await bad.send('hizmet-bekleme',{hizmetTuru:'roadside'})).status,503)
  assert.equal((await bad.send('bolge-bekleme',{il:'Ankara'})).status,502)
  assert.equal(bad.writes.length,0)
})
test('waitlist rejects unverifiable and blocked accounts before writing',async()=>{
  for(const me of [{},{id:'71'},{id:71,blocked:true}]){
    const f=proxy({me})
    assert.equal((await f.send('bolge-bekleme',{il:'İzmir'})).status,me.blocked?403:502)
    assert.equal(f.writes.length,0)
  }
})
test('waitlist isolates accounts, rejects conflicting regions and releases failed writes',async()=>{
  let release,started
  const gate=new Promise(resolve=>{release=resolve})
  const entered=new Promise(resolve=>{started=resolve})
  const posts=[]
  const {POST}=load(appPath('api/mobil/route'),async(url,init)=>{
    const p=new URL(url).pathname
    if(p==='/api/bolge-bekleme/durum')return Response.json({goster:true})
    if(p==='/api/users/me')return Response.json({id:init.headers.Authorization==='Bearer fixture-b'?72:71})
    assert.equal(p,'/api/bolge-bekleme')
    posts.push(JSON.parse(init.body).il)
    if(posts.length===1){
      started()
      await gate
      return Response.json({error:{message:'Sınır'}},{status:429})
    }
    return Response.json({ok:true},{status:201})
  })
  function send(il,account){
    const req=request('bolge-bekleme',{il})
    req.headers.set('authorization','Bearer fixture-'+account)
    return POST(req)
  }
  const first=send('İzmir','a')
  await entered
  try{
    assert.equal((await send('Bursa','a')).status,409)
    assert.equal((await send('İzmir','b')).status,201)
  }finally{release()}
  assert.equal((await first).status,429)
  assert.equal((await send('Bursa','a')).status,201)
  assert.deepEqual(posts,['İzmir','İzmir','Bursa'])
})
test('rate limiting, failures and false success never become confirmed records',async()=>{
  for(const [status,result,expected] of [[429,{error:{message:'Sınır'}},429],[200,{ok:false},502],[200,{ok:true,error:{}},502],[200,{},502]]){
    const f=proxy({status,result})
    assert.equal((await f.send('bolge-bekleme',{il:'Bursa'})).status,expected)
    assert.equal(f.writes.length,1)
  }
  assert.equal((await proxy({list:{}}).send('hizmet-bekleme')).status,502)
})
test('hizmet-sec: band, kept chat, search texts, result headings and the waiting-list dialog (P10-C)',()=>{
  const sec=fs.readFileSync(appPath('hizmet-sec/page.tsx'),'utf8')
  // Search result targets stay as they are (no serviceDestination change for the result rows).
  for(const name of ['Hizmetlerimiz','Hizmet arama sonuçları','Bölge bekleme listesi'])assert.ok(sec.includes(name)||fs.readFileSync(appPath('oto-yikama/MobileExtras.tsx'),'utf8').includes(name),'region kept: '+name)
  assert.ok(sec.includes('aria-label="Hizmetlerimiz"') && sec.includes('aria-label="Hizmet arama sonuçları"'),'the two result region names are unchanged')
  assert.ok(sec.includes('aria-label="Hizmet ara"') && sec.includes('placeholder="Hizmet, Servis veya Kampanya Ara..."'),'search keeps its name and uses the new placeholder')
  // Band
  assert.ok(sec.includes('from-[#FFD32E] to-[#FFC507]') && sec.includes('/brand-logo.png') && sec.includes('Merhaba 👋') && /<h1 className="font-display text-\[clamp\(13px,[^"]*,24px\)\][^"]*font-extrabold">Hangi hizmeti arıyorsunuz\?<\/h1>/.test(sec),'gradient band with logo, greeting and the new h1')
  const logo=sec.match(/src="\/brand-logo\.png" className="([^"]+)"/)?.[1].split(' ')??[]
  assert.ok(logo.includes('lg:hidden') && !logo.includes('hidden'),'the band logo is visible below lg only')
  assert.ok(sec.includes('aria-label="Asistan"') && sec.includes('Nasıl yardımcı olabilirim?') && !sec.includes('<Bot size={19}/>Asistan'),'icon-only assistant button with its bubble')
  assert.match(sec,/\{!chatMounted && <span className="pointer-events-none absolute [^"]*">Nasıl yardımcı olabilirim\?<\/span>\}/,'the bubble takes no room in the band')
  // Chat: mounted on first open, then only hidden.
  assert.match(sec,/\{chatMounted&&<div hidden=\{!chatOpen\}><Modal title="TamirHanem Asistan"/,'the chat stays mounted and is hidden on close')
  assert.ok(!/\{chat&&<Modal/.test(sec),'the chat is no longer unmounted on close')
  // Headings and states
  const headings=[...sec.matchAll(/<h2 className="font-bold">([A-ZİÇĞÜÖŞ ]+)<\/h2>|<h2 className="font-bold">\{title\}/g)].map(m=>m[1]??'groups')
  assert.deepEqual(headings,['HİZMET TİPLERİ','OTO YIKAMA HİZMETLERİ','groups'],'type and wash headings come first')
  assert.ok(sec.includes("[['SERVİSLER',results.services],['RANDEVULARIM',results.appointments],['ARAÇLARIM',results.vehicles],['KAMPANYALAR',results.offers]]"),'the four personal headings follow in order')
  assert.ok(sec.includes('role="status">Aranıyor...</p>') && sec.includes('&quot;{query}&quot; için sonuç bulunamadı</p>'),'loading and empty texts')
  // Full width from md
  assert.match(sec,/<header className="[^"]*md:col-span-2/)
  assert.match(sec,/<div className="[^"]*md:col-span-2[^"]*">\s*<Search /)
  assert.match(sec,/<p role="alert" className="[^"]*md:col-span-2[^"]*">\{message\}/)
  assert.match(sec,/<p className="[^"]*md:col-span-2[^"]*" role="status"><Loader2/)
  assert.match(sec,/<section aria-label="Hizmet arama sonuçları" className="[^"]*md:col-span-2/)
  assert.match(sec,/<Slider\/>\s*<section aria-label="Hizmetlerimiz">/)
  assert.doesNotMatch(sec,/<section aria-label="Duyurular"[^>]*md:col-span-2/)
  assert.ok(sec.includes('<PanelPage variant="grid" columns={2}'),'the grid container is unchanged')
  // Slider: no fallback image before the answer
  assert.ok(sec.includes('useState<Slide[]|null>(null)') && !sec.includes('useState(fallback)'),'the slider starts empty')
  assert.ok(sec.includes('?data:fallback)') && sec.includes('catch(()=>{if(!controller.signal.aborted)setSlides(fallback)})'),'fallback only for an empty answer or an error')
  assert.ok(sec.includes('min-h-36 md:min-h-96') && sec.includes("{slide?<Link"),'same-size placeholder and md:min-h-96')
  // Badges
  assert.ok(!sec.includes('ml-auto text-xs">Yakında') && !sec.includes('bg-slate-800 text-white font-bold text-[10px]'),'no doubled ml-auto; the Yakında badge is no longer dark')
  assert.ok(!sec.includes('>Hizmet seç</h1>'),'the old title is gone')
  // Waiting dialog
  const wait=fs.readFileSync(srcFile('src/components/ServiceWaitlist'),'utf8')
  for(const text of ['Yakında Aktif','<Clock size={14}/>','Bu hizmet çok yakında aktif olacak.','Açıldığında size haber vermemizi ister misiniz?','Listedesiniz. Bu hizmet açıldığında size bildirim göndereceğiz.','Açılınca Bana Haber Ver','Haber Almak İçin Giriş Yapın','Kapat','Pencereyi kapat','const registrations = new Map<string, Promise<void>>()','hizmetTuru:mode'])assert.ok(wait.includes(text),'waitlist keeps/uses: '+text)
  assert.ok(wait.includes('id="waiting-title">{serviceNames[mode]}') && !wait.includes('{serviceLabels[mode]}'),'the dialog title uses the card name (Sigorta)')
  assert.equal(serviceNames.insurance,'Sigorta')
})
test('slider returns only display fields, private directory uses a bounded encoded query',async()=>{
  const calls=[]
  const {GET}=load(appPath('api/home/route'),async(url,init)=>{
    const u=new URL(url);calls.push(u)
    if(u.pathname==='/api/home-page-sliders')return Response.json({data:[{id:1,attributes:{Title:'Yaz',SubTitle:'Hazırlık',SlideImage:{data:{attributes:{url:'/uploads/a.png'}}},private:'omit'}}]})
    assert.equal(init.headers.Authorization,'Bearer fixture-a')
    return Response.json({data:[]})
  })
  const get=(q,auth=false)=>GET(new NextRequest('https://web.invalid/api/home?kind='+q,{headers:auth?{authorization:'Bearer fixture-a'}:{}}))
  assert.deepEqual((await (await get('slides')).json()).data,[{id:1,title:'Yaz',subtitle:'Hazırlık',badge:'Özel Kampanya',image:'https://fixture.invalid/uploads/a.png'}])
  assert.equal((await get('directory&q=test')).status,401)
  assert.equal((await get('directory&q='+encodeURIComponent('Kış & Yaz'),true)).status,200)
  assert.equal(calls.at(-1).searchParams.get('filters[name][$containsi]'),'Kış & Yaz')
})
