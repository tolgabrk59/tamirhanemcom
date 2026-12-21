const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const {NextRequest}=require('next/server')
const js=new Map()
function load(file,fetch){
  if(!js.has(file))js.set(file,ts.transpileModule(fs.readFileSync(file+'.ts','utf8'),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},
  }).outputText)
  const resolve=name=>name.startsWith('.')?load(path.posix.join(path.posix.dirname(file),name),fetch):
    name.startsWith('@/')?load('src/'+name.slice(2),fetch):require(name)
  const out={}
  new Function('exports','require','fetch','process',js.get(file))(out,resolve,fetch,{env:{STRAPI_API_URL:'https://fixture.invalid/api'}})
  return out
}
const {localChoices,personalResults}=load('src/lib/serviceSelection')
const {serviceDestination,serviceModes,regionInput}=load('src/lib/serviceMode')
const wash=['car_wash']
const request=(path,body,auth=true)=>new NextRequest('https://web.invalid/api/mobil?path='+path,{
  headers:auth?{authorization:'Bearer fixture-a'}:{},method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
})
function proxy(options={}){
  const calls=[],writes=[]
  const routes=load('src/app/api/mobil/route',async(url,init)=>{
    const u=new URL(url)
    calls.push(u)
    assert.equal(u.hostname,'fixture.invalid')
    assert.equal(init.cache,'no-store')
    assert.equal(init.redirect,'error')
    if(u.pathname==='/api/configs'){
      assert.equal(init.headers?.Authorization,undefined)
      if(options.configError)return Response.json({}, {status:503})
      return Response.json({data:[{feature_flags:{service_types:{car_wash:{enabled:true}}}}]})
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
  for(const mode of serviceModes)assert.equal(serviceDestination(mode,[mode]),'/oto-yikama')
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
test('selection distinguishes an unavailable configuration from a verified list',async()=>{
  assert.equal((await proxy({configError:true}).send('service-flags')).status,503)
  assert.equal((await proxy().send('service-flags')).status,200)
})
test('closed grid retains personal wash history, vehicles and scoped campaigns like Expo',()=>{
  const results=personalResults('motor',71,[],data)
  assert.deepEqual(results.appointments.map(a=>a.id),['21'])
  assert.deepEqual(results.offers.map(a=>a.id),['general-11','wash-11'])
  assert.equal(results.vehicles.length,1)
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
  const {POST}=load('src/app/api/mobil/route',async(url,init)=>{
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
test('slider returns only display fields, private directory uses a bounded encoded query',async()=>{
  const calls=[]
  const {GET}=load('src/app/api/home/route',async(url,init)=>{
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
