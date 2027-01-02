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
  // closed: the live backend answers 403 on /api/remote-configs (kapali-uclar middleware, empty row) and 404 means no
  // such endpoint; the flag source is missing, not broken, so the safe default is a verified 200
  for(const options of [{configStatus:403},{configStatus:404}])
    assert.deepEqual(await flags(options),{status:200,json:defaults})
  // failed: 5xx, network error or a non-JSON body stay an unverified 503 with safe defaults
  for(const options of [{configError:true},{configThrow:true},{config:new Response('<html>',{status:200})}])
    assert.deepEqual(await flags(options),{status:503,json:defaults})
  // absent: nothing published, a row without feature_flags or no row at all is unverified, not "everything closed"
  for(const config of [{data:[]},{data:[{id:1,attributes:{feature_flags:null}}]},{data:[{id:1,attributes:{}}]},{},{data:null}])
    assert.deepEqual(await flags({config}),{status:503,json:defaults})
  // the waiting flow no longer shares that source: mobile ServiceTypeSelection.tsx:2371-2376 posts {hizmetTuru} straight to the
  // backend, so a service the flags call open and a forbidden config are both written, and remote-configs is never asked
  for(const options of [{config:row({industrial:{enabled:true}})},{configStatus:403},{configThrow:true}]){
    const f=proxy(options)
    assert.equal((await f.send('hizmet-bekleme',{hizmetTuru:'industrial'})).status,201)
    assert.deepEqual(f.writes,[['/api/hizmet-bekleme',{hizmetTuru:'industrial'}]])
    assert.ok(!f.calls.some(u=>u.pathname==='/api/remote-configs'),JSON.stringify(options))
  }
})
test('selection navigation: config outage, disabled non-wash and changed flags',async()=>{
  const row=service_types=>({data:[{id:1,attributes:{feature_flags:{service_types}}}]})
  const flags=async options=>enabledModes((await proxy(options).send('service-flags',null,false)).json.disabled)
  // outage: the refresh is an unverified 503, so the grid still shows the safe default (wash only)
  // cold outage: the first load failed too, so the grid was built from the safe default
  const shown=enabledModes((await proxy({configThrow:true}).send('service-flags',null,false)).json.disabled)
  assert.deepEqual(shown,enabledModes(null))
  // a closed or absent flag endpoint (403/404) is not an outage: its safe default is a verified 200; 5xx is the outage
  assert.equal((await proxy({configStatus:403}).send('service-flags',null,false)).status,200)
  assert.equal((await proxy({configError:true}).send('service-flags',null,false)).status,503)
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
  // 2026-12-29 (p24-c): the district may open with a number (Samsun's 19 Mayıs); a bare number, a bad mark or a non-string is still refused.
  assert.deepEqual(regionInput('Samsun',' 19   Mayıs '),{il:'Samsun',ilce:'19 Mayıs'})
  assert.equal(regionInput('19 Mayıs','Samsun'),null,'the city still opens with a letter')
  for(const value of ['1','42','19','.<x>', 'x'.repeat(61),null,{}])assert.equal(regionInput('Ankara',value),null)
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
  assert.equal((await f.send('bolge-bekleme',{il:'Samsun',ilce:'19 Mayıs'})).status,201,'a district opening with a number goes through')
  assert.deepEqual(f.writes,[['/api/hizmet-bekleme',{hizmetTuru:'industrial'}],['/api/bolge-bekleme',{il:'İzmir',ilce:'Konak'}],['/api/bolge-bekleme',{il:'Samsun',ilce:'19 Mayıs'}]])
})
test('stale selection, malformed values and a closed region do not mutate; the service waitlist needs no config',async()=>{
  const f=proxy({visibility:{goster:false}})
  assert.equal((await f.send('hizmet-bekleme',{hizmetTuru:'other'})).status,400)
  assert.equal((await f.send('bolge-bekleme',{il:'Ankara'})).status,409)
  assert.equal((await f.send('bolge-bekleme',{il:'Ankara',ilce:123})).status,400)
  assert.equal(f.writes.length,0)
  const bad=proxy({visibility:{},configError:true})
  assert.equal((await bad.send('bolge-bekleme',{il:'Ankara'})).status,502)
  assert.equal(bad.writes.length,0)
  // mobile ServiceTypeSelection.tsx:2362-2383: the registration is the only request of the button; the flags are not consulted
  assert.deepEqual(await bad.send('hizmet-bekleme',{hizmetTuru:'roadside'}),{status:201,json:{ok:true,mesaj:'Listedesiniz'}})
  assert.deepEqual(bad.writes,[['/api/hizmet-bekleme',{hizmetTuru:'roadside'}]])
  assert.ok(!bad.calls.some(u=>u.pathname==='/api/remote-configs'))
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
  const refused=proxy({status:500,result:{error:{message:'Liste kapalı'}}})
  assert.deepEqual(await refused.send('hizmet-bekleme',{hizmetTuru:'roadside'}),{status:500,json:{message:'Liste kapalı'}})
  assert.equal(refused.writes.length,1)
})
test('hizmet-sec: band, kept chat, search texts, result headings and the waiting-list dialog (P10-C)',()=>{
  const sec=fs.readFileSync(appPath('hizmet-sec/page.tsx'),'utf8')
  // Search result targets stay as they are (no serviceDestination change for the result rows).
  for(const name of ['Hizmetlerimiz','Hizmet arama sonuçları','Bölge bekleme listesi'])assert.ok(sec.includes(name)||fs.readFileSync(appPath('oto-yikama/MobileExtras.tsx'),'utf8').includes(name),'region kept: '+name)
  assert.ok(sec.includes('aria-label="Hizmetlerimiz"') && sec.includes('aria-label="Hizmet arama sonuçları"'),'the two result region names are unchanged')
  assert.ok(sec.includes('aria-label="Hizmet ara"') && sec.includes('placeholder="Hizmet, Servis veya Kampanya Ara..."'),'search keeps its name and uses the new placeholder')
  // Band
  assert.ok(sec.includes('from-[#FFD32E] to-[#FBC300]') && sec.includes('/brand-logo.png') && sec.includes('Merhaba 👋') && /<h1 className="font-display text-\[clamp\(13px,[^"]*,24px\)\][^"]*font-extrabold">Hangi hizmeti arıyorsunuz\?<\/h1>/.test(sec),'gradient band with logo, greeting and the new h1')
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
  assert.ok(sec.includes('<Loader label="Aranıyor..." className="flex justify-center" />') && sec.includes('&quot;{query}&quot; için sonuç bulunamadı</p>'),'loading (the shared spinner with the sr-only text) and empty texts')
  // Full width from md
  assert.match(sec,/<header className="[^"]*md:col-span-2/)
  // 2026-12-28 (p23): the box leads with the app's own icon (MciCarWrench) instead of the lucide Search; the box and the input are as before.
  assert.match(sec,/<div className="[^"]*md:col-span-2[^"]*">\s*<MciCarWrench [^>]*\/>\s*<input type="search" aria-label="Hizmet ara"/)
  assert.match(sec,/<p role="alert" className="[^"]*md:col-span-2[^"]*">\{message\}/)
  assert.match(sec,/<p className="[^"]*md:col-span-2[^"]*" role="status">\{moving\?<Loader size="small" label="Hizmet açılıyor…" status=\{false\} \/>:<Loader size="small" label="Hizmetler yükleniyor…" status=\{false\} \/>}/)
  assert.match(sec,/<section aria-label="Hizmet arama sonuçları" className="[^"]*md:col-span-2/)
  // E38-5: the section carries the typeback pattern (a positioned, isolated box); the order after the slider is the same.
  assert.match(sec,/<Slider\/>\s*(?:\{\/\*[\s\S]*?\*\/\}\s*)?<section aria-label="Hizmetlerimiz" className="relative isolate">/)
  assert.doesNotMatch(sec,/<section aria-label="Duyurular"[^>]*md:col-span-2/)
  assert.ok(sec.includes('<PanelPage variant="grid" columns={2}'),'the grid container is unchanged')
  // Slider: no fallback image before the answer
  assert.ok(sec.includes('useState<Slide[]|null>(null)') && !sec.includes('useState(fallback)'),'the slider starts empty')
  assert.ok(sec.includes('?data:fallback)') && sec.includes('catch(()=>{if(!controller.signal.aborted)setSlides(fallback)})'),'fallback only for an empty answer or an error')
  // P19 slider (mobile ServiceTypeSelection.tsx:450-535): the picture keeps its box before the answer, cut by the oval
  // mask; the text is one absolute column over the cut-out corner on the right, so it takes no row of its own
  // (:2666-2673); the page indicator hangs at the bottom right (:2795-2807). The phone box is 11:7: the app's 375:260
  // does not fit the panel's 56 px top bar and 65 px tab bar (see the phone layout test below). sm keeps the old layout.
  assert.ok(sec.includes('relative aspect-[11/7] sm:aspect-[3/2] overflow-hidden') && sec.includes("{slide?<Link href=\"/firsatlar\""),'same-size placeholder and the picture link')
  assert.match(sec,/<clipPath id="th-slide-oval" clipPathUnits="objectBoundingBox"><path d="M0,0H1V0\.615Q0\.5,0\.654 0,0\.923Z"\/><\/clipPath>/,'the oval mask: flat on top, lower on the left')
  // 2026-12-28 (p23): the star is the app's own outline star (Mci), 12px as before.
  assert.match(sec,/<MciStarOutline size=\{12\} aria-hidden="true"\/>\{\s*slide\.badge\|\|'Özel Kampanya'\}/,'the star badge with the mobile fallback')
  assert.match(sec,/\{slide\.description\|\|slide\.subtitle\}<\/span>/,'description || subtitle as mobile shows it')
  assert.match(sec,/className="pointer-events-none absolute inset-x-5 top-\[calc\(100%-\d+px\)\] z-10 flex flex-col items-end gap-1[^"]*sm:relative sm:inset-x-auto sm:top-auto sm:-mt-14 sm:pb-12 md:-mt-16"/,'the text is one absolute column on the phone and the old flow block from sm, on the right, never blocking the picture link')
  assert.match(sec,/<div className="absolute -bottom-4 right-5 z-10 flex items-center gap-1\.5 rounded-full bg-\[#5A5A5A\]\/60[^"]*sm:bottom-2 sm:z-auto sm:py-1">\s*\{slides\.map\(\(s,i\)=><button[^>]*aria-current=\{index===i\} aria-label=\{i\+1\+'\. duyuru'\} onClick=\{\(\)=>setIndex\(i\)\}>/,'the page indicator at the bottom right, below the box on the phone and bottom-2 from sm, still buttons with their names')
  for(const text of ['onTouchStart={e=>{start.current=e.touches[0].clientX;pause(true)}}','setInterval(()=>{if(!document.hidden)setIndex(i=>(i+1)%slides.length)},5000)','onMouseEnter={()=>pause(true)} onMouseLeave={()=>pause(false)}'])assert.ok(sec.includes(text),'kept: '+text)
  for(const gone of ['from-black/95 via-black/40','md:min-h-96','bg-slate-900'])assert.ok(!sec.includes(gone),'the old dark card is gone: '+gone)
  // Badges
  assert.ok(!sec.includes('ml-auto text-xs">Yakında') && !sec.includes('bg-slate-800 text-white font-bold text-[10px]'),'no doubled ml-auto; the Yakında badge is no longer dark')
  assert.ok(!sec.includes('>Hizmet seç</h1>'),'the old title is gone')
  // Waiting dialog
  const wait=fs.readFileSync(srcFile('src/components/ServiceWaitlist'),'utf8')
  // 2026-12-28 (p23): the pill's clock is the app's own outline clock (Mci), 12px.
  for(const text of ['Yakında Aktif','<MciClockOutline size={12} aria-hidden/>','Hizmet açıldığında bildirim alın.','Listedesiniz. Bu hizmet açıldığında size bildirim göndereceğiz.','Açılınca Bana Haber Ver','Haber Almak İçin Giriş Yapın','Kapat','Pencereyi kapat','const registrations = new Map<string, Promise<void>>()','hizmetTuru:mode'])assert.ok(wait.includes(text),'waitlist keeps/uses: '+text)
  assert.ok(wait.includes('id="waiting-title">{serviceNames[mode]}') && !wait.includes('{serviceLabels[mode]}'),'the dialog title uses the card name (Sigorta)')
  assert.equal(serviceNames.insurance,'Sigorta')
})
test('hizmet-sec phone layout: the mobile measures fit the six cards on the first screen at 390x844',()=>{
  const sec=fs.readFileSync(appPath('hizmet-sec/page.tsx'),'utf8')
  // selection.browser.cjs:14,1099-1101: the viewport is 390x844 and the last card's bottom edge must be at most 844-56.
  // The real limit is tighter: 65 px of room (the fixed tab bar, MobileTabs.tsx:113,157; /hizmet-sec itself draws no bar since the bar
  // is a tab-root thing, panelTabs.ts isTabBarPath — the room is kept as the margin), so the cards end above 779.
  const WIDTH=390,VIEWPORT=844,BAR=65,LIMIT=VIEWPORT-56
  // ServiceTypeSelection.tsx:163 scale(n) = n * width / 375. Grid: :544-549 SMALL_CARD_H 76, CARD_GAP 6, BIG = 2*76+12;
  // :715-719 paddingTop 10; :721-726 header marginBottom 12; :769-773 topRow marginBottom 12; :854-856 rightCol gap 12.
  // Slider: :2656-2663 box 260 and margin 16; :2501-2506 search padding 12. The same numbers are vw classes below.
  const scaled=vw=>parseFloat(vw)*WIDTH/100
  const one=(re,what)=>{const m=re.exec(sec);assert.ok(m,what);return m}
  const pic=one(/relative aspect-\[(\d+)\/(\d+)\] sm:aspect-\[3\/2\] overflow-hidden/,'the phone picture box, with the tablet 3:2 kept')
  const picture=(WIDTH-32)*Number(pic[2])/Number(pic[1])
  const space=4*Number(one(/<PanelPage variant="grid" columns=\{2\} className="space-y-(\d) pt-4">/,'the page gaps')[1])
  const head=one(/className="flex justify-between items-center mb-\[([\d.]+)vw\] pt-\[([\d.]+)vw\] sm:mb-4 sm:pt-0"/,'the grid header takes the mobile padding and gap')
  const h2=Number(one(/pl-2 font-bold text-\[18px\] leading-(\d+) sm:text-xl">Hizmetlerimiz/,'the Hizmetlerimiz title is 18 px like the app (scaleFont 17)')[1])
  const card=scaled(one(/'gap-1 sm:gap-2 min-h-\[([\d.]+)vw\] sm:min-h-28 bg-th-bg'/,"the small card is the app's 76 scaled")[1])
  const gaps=one(/grid grid-cols-3 gap-x-\[([\d.]+)vw\] gap-y-\[([\d.]+)vw\] sm:gap-4"/,'the grid gaps are the app\'s 6 and 12 scaled')
  const rowGap=scaled(gaps[2])
  // Fixed above the picture: PanelShell pt-14 (56), PanelPage pt-4 (16), the band (p-4 + greeting 20 + h1 leading-7 28),
  // the search box (min-h-12 + 1 px border). The grid: padding, the header row (h2 line), its gap, three rows of cards.
  const top=56+16+80+space+50+space
  const gridTop=top+picture+space+scaled(head[2])+h2*4+scaled(head[1])
  const bottom=gridTop+3*card+2*rowGap
  assert.ok(bottom<=VIEWPORT-BAR,`the six cards end at ${bottom.toFixed(1)}: above the kept 65 px room (${VIEWPORT-BAR})`)
  assert.ok(bottom<=LIMIT,`the six cards end at ${bottom.toFixed(1)}: above the browser test's limit (${LIMIT})`)
  // The app's card: SMALL_CARD_H 76 scaled, the big card 2 rows + the 12 gap, so the right column equals the big card.
  assert.ok(Math.abs(card-76*WIDTH/375)<0.01 && Math.abs(scaled(gaps[1])-6*WIDTH/375)<0.01,'the card and column gaps are 76 and 6 scaled')
  // The text column takes no row (absolute over the cut-out corner) and ends 4 px above the indicator, whose 24 px
  // target hangs 16 px below the box (-bottom-4).
  const text=one(/className="pointer-events-none absolute inset-x-5 top-\[calc\(100%-(\d+)px\)\] z-10 flex flex-col items-end gap-1[^"]*sm:relative/,'the badge, title and text are one absolute column (ServiceTypeSelection.tsx:2666-2673)')
  assert.match(sec,/rounded-2xl border-\[1\.5px\] border-\[#FBC300\] bg-white px-2\.5 py-1 text-\[9px\] font-bold leading-3 tracking-\[0\.3px\]/,'the badge is 23 px on the phone: 4 + 12 + 4 and a 1.5 px border (:2681-2703)')
  const textTop=picture-Number(text[1]),textHeight=23+4+18+4+15
  assert.ok(textTop+textHeight+4<=picture+16-24,`the text ends at ${(textTop+textHeight).toFixed(1)}, 4 px above the indicator (${(picture-8).toFixed(1)})`)
  // The badge starts below the oval edge under its left end: the mask runs from y 0.615 at the right to 0.923 at the
  // left (:460-470); the badge reaches about 72 % of the width ("Kampanya" + star).
  const edge=x=>{const t=1-x;return (1-t)**2*0.615+2*(1-t)*t*0.654+t*t*0.923}
  assert.ok(textTop>=edge(0.72)*picture,`the badge top (${textTop.toFixed(1)}) is under the picture edge (${(edge(0.72)*picture).toFixed(1)})`)
  // Long text is cut on the phone, never pushed over the indicator; from sm the two-line clamp stays.
  assert.equal((sec.match(/line-clamp-1 break-words sm:line-clamp-2/g)||[]).length,2,'title and text are one line on the phone, two from sm')
  assert.match(sec,/absolute -bottom-4 right-5 z-10 flex items-center gap-1\.5 rounded-full bg-\[#5A5A5A\]\/60 px-2\.5 sm:bottom-2 sm:z-auto sm:py-1">\s*\{slides\.map\(\(s,i\)=><button[^>]*className="grid h-6 min-w-6 place-items-center"/,'the indicator: 24 px targets, 16 px below the box on the phone, bottom-2 and padded from sm')
  // From sm the indicator sits inside the section: 24 px targets + sm:py-1 (2 x 4) = 32 px, at sm:bottom-2 (8 px), so it
  // takes the last 40 px. The text block's bottom padding must be more than that, or the dots cover the description.
  const textPad=Number(/sm:-mt-14 sm:pb-(\d+) md:-mt-16"/.exec(sec)[1])*4
  assert.ok(textPad>24+2*4+8,`from sm the text ends above the indicator: padding ${textPad} px, indicator 40 px`)
  // Tablet and desktop keep their measures.
  for(const kept of ['sm:aspect-[3/2]','sm:relative sm:inset-x-auto sm:top-auto sm:-mt-14 sm:pb-12 md:-mt-16','sm:leading-4','sm:bottom-2 sm:z-auto sm:py-1','sm:mb-4 sm:pt-0','sm:text-xl">Hizmetlerimiz','sm:gap-4','!p-3.5 sm:!p-5','sm:gap-2','size-9 sm:size-10','text-[17px] leading-5 sm:text-2xl','text-[11px] leading-\[13px\] sm:text-sm','min-h-[20.267vw] sm:min-h-28','gap-1 sm:gap-2'])
    assert.ok(sec.includes(kept),'kept from sm: '+kept)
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
  assert.deepEqual((await (await get('slides')).json()).data,[{id:1,title:'Yaz',subtitle:'Hazırlık',description:'Hazırlık',badge:'Özel Kampanya',image:'https://fixture.invalid/uploads/a.png'}])
  assert.equal((await get('directory&q=test')).status,401)
  assert.equal((await get('directory&q='+encodeURIComponent('Kış & Yaz'),true)).status,200)
  assert.equal(calls.at(-1).searchParams.get('filters[name][$containsi]'),'Kış & Yaz')
})
test('tips are read without the visitor token; services and favorites still carry it, and favorites stay gated',async()=>{
  const calls=[]
  const {GET}=load(appPath('api/home/route'),async(url,init)=>{
    const u=new URL(url);calls.push({u,init})
    return Response.json({data:u.pathname==='/api/ipuclari'?[{id:1,attributes:{renk:'#FBC300',metin:'Kopukle'}}]:[]})
  })
  const get=(kind,auth=false)=>GET(new NextRequest('https://web.invalid/api/home?kind='+kind,{headers:auth?{authorization:'Bearer fixture-a'}:{}}))
  // The tips list is the same for everyone and Strapi's authenticated role may not read it: no token, signed in or not.
  for(const auth of [false,true]){
    const r=await get('tips',auth)
    assert.equal(r.status,200)
    assert.deepEqual((await r.json()).data,[{id:1,color:'#FBC300',tip:'Kopukle'}])
    assert.equal(calls.at(-1).u.pathname,'/api/ipuclari')
    assert.ok(!('Authorization' in calls.at(-1).init.headers),JSON.stringify(calls.at(-1).init.headers))
    assert.equal(calls.at(-1).init.headers['Content-Type'],'application/json')
  }
  for(const [kind,pathname] of [['services','/api/services'],['favorites','/api/favorites']]){
    const r=await get(kind,true)
    assert.equal(r.status,200)
    assert.equal(calls.at(-1).u.pathname,pathname)
    assert.equal(calls.at(-1).init.headers.Authorization,'Bearer fixture-a')
  }
  const before=calls.length
  assert.equal((await get('favorites')).status,401)
  assert.equal(calls.length,before,'a guest is still refused before Strapi is asked')
})
