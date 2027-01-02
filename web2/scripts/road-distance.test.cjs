const { appPath, srcPath, srcFile } = require('./_paths.cjs')
const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const fs=require('node:fs')
const path=require('node:path')
const modules=new Map()
function load(file,fetch){
  if(!modules.has(file))modules.set(file,ts.transpileModule(fs.readFileSync(srcFile(file),'utf8'),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},
  }).outputText)
  const out={}
  function resolve(name){
    if(name==='@/lib/rate-limit')return {rateLimit:async()=>null}
    if(name==='@/lib/cache/cache-manager')return {cachedFetch:async(k,fn)=>fn()}
    if(name.startsWith('@/'))return load(srcPath('src/'+name.slice(2)),fetch)
    if(name.startsWith('.'))return load(path.join(path.dirname(file), name),fetch)
    return require(name)
  }
  new Function('exports','require','fetch','process',modules.get(file))(out,resolve,fetch,{env:{STRAPI_API_URL:'https://fixture.invalid/api',STRAPI_API_TOKEN:'fixture-admin'}})
  return out
}
const {roadTargets,driveTime,drivingLink}=load('src/lib/roadDistance')
const {distanceText,withDistances,nearestServices}=load('src/lib/homeRules')
const {detailPrices,detailTotal,normalizeCampaign}=load('src/lib/serviceAvailability')
const origin={latitude:41.00005,longitude:27}
const row={id:1,latitude:41.003,longitude:27}
test('location keys match the device rounding; duplicates and invalid coordinates are dropped',()=>{
  const targets=roadTargets(origin,[row,{...row,id:2,latitude:0},{...row,id:3,longitude:181},row])
  assert.deepEqual(targets,[{id:1,key:origin.latitude.toFixed(4)+',27.0000>41.00300,27.00000'}])
  assert.equal(drivingLink({...row,latitude:null}),null)
  assert.equal(drivingLink(row),'https://www.google.com/maps/dir/?api=1&destination=41.003,27&travelmode=driving')
})
test('mobile estimated minutes use each distance band and verified duration wins',()=>{
  assert.deepEqual([0,4,5,19,20,49,50].map(k=>driveTime(k)),['≈ 1 dk','≈ 12 dk','≈ 10 dk','≈ 38 dk','≈ 27 dk','≈ 65 dk','≈ 50 dk'])
  assert.equal(driveTime(undefined),'')
  assert.equal(driveTime(2,0),'1 dk')
  assert.equal(driveTime(0.4,12),'12 dk')
})
test('home nearest slice reorders when roads arrive without inventing missing distances',()=>{
  const list=[row,{...row,id:2,latitude:41.03},{id:3}]
  assert.equal(nearestServices(withDistances(list,origin))[0].id,1)
  const actual=nearestServices(withDistances(list,origin,new Map([[1,{km:9}],[2,{km:1.2}]])))
  assert.equal(actual[0].id,2)
  assert.equal(distanceText(actual[0].distance,actual[0].byRoad),'1,2 km')
  assert.equal(distanceText(actual[2].distance),'')
  assert.equal(distanceText(0.4),'≈ 400 m')
})
function fixture(...answers){
  const calls=[]
  const {POST}=load(appPath('api/services/distance/route'),async(url,opt)=>{
    calls.push(new URL(url))
    assert.equal(opt.cache,'no-store')
    assert.equal(opt.redirect,'error')
    assert.ok(opt.signal instanceof AbortSignal)
    assert.equal(opt.headers,undefined)
    const answer=answers.shift()
    return answer instanceof Response?answer:Response.json(answer)
  })
  return {calls,post:async (extra={})=>POST(new Request('https://local.invalid/api/services/distance',{
    method:'POST',body:JSON.stringify({...origin,ids:[7,3,2],...extra}),
  }))}
}
const services={data:[{id:2,attributes:{latitude:'41.26',longitude:'27.3'}},{id:7,latitude:41.1,longitude:27.2},
  {id:99,latitude:41,longitude:29},{id:3,latitude:0,longitude:27}]}
test('distance matrix uses only resolved registered targets and preserves sparse ID order',async()=>{
  const f=fixture(services,{durations:[{minutes:0,km:0},{minutes:4,km:2.3,secret:'omit'}]})
  const r=await f.post({destinations:'1,2'})
  assert.equal(r.headers.get('cache-control'),'private, no-store')
  assert.equal(f.calls[0].searchParams.get('filters[id][$in][0]'),'7')
  assert.equal(f.calls[1].pathname,'/api/distance-matrix')
  assert.equal(f.calls[1].searchParams.get('destinations'),'41.10000,27.20000|41.26000,27.30000')
  assert.deepEqual((await r.json()).data,[{id:7,destination:'41.10000,27.20000',km:0,minutes:1},
    {id:2,destination:'41.26000,27.30000',km:2.3,minutes:4}])
})
test('bad origin and destination lists never reach Strapi',async()=>{
  const f=fixture()
  for(const body of [{latitude:91},{longitude:0},{longitude:null},{ids:[]},{ids:[1,1]},
    {ids:[-1]},{ids:['1']},{ids:Array.from({length:26},(_,i)=>i+1)}])assert.equal((await f.post(body)).status,400)
  assert.equal(f.calls.length,0)
})
test('rate limits, missing targets and misaligned responses preserve the fallback',async()=>{
  for(const [rows,result,status] of [[services,new Response(null,{status:429}),429],[services,{durations:[null]},502],[{data:[]},null,200]]){
    const f=fixture(rows,result)
    const res=await f.post()
    assert.equal(res.status,status)
    assert.equal(f.calls.length,status===200?1:2)
  }
})
test('mobile wash and nearby entries use their own Strapi endpoints and user credentials',async()=>{
  for(const catalog of ['wash','nearby']){
    const calls=[]
    const {GET}=load(appPath('api/services/search/route'),async(url,opts)=>{
      assert.equal(opts.headers.Authorization,'Bearer fixture-user')
      calls.push(new URL(url))
      return Response.json({data:[{id:7,attributes:{name:'Servis',location:'İzmir',service_type:'car_wash',
        available_service_keys:['dis_yikama'],has_wifi:true,supported_vehicles:{brands:[{brand:'Ford',private:1}]}}},
        {id:9,available:false,location:'İzmir'}]})
    })
    const res=await GET(new Request('https://web.invalid/?categoryType=car_wash&city=İzmir&catalog='+catalog,{headers:{Authorization:'Bearer fixture-user'}}))
    assert.equal(res.status,200)
    const body=await res.json()
    assert.equal(calls[0].pathname,catalog==='wash'?'/api/services/car-wash':'/api/services')
    if(catalog==='nearby')assert.equal(calls[0].searchParams.get('filters[categories][id][$eq]'),'3142')
    assert.equal(body.data.length,catalog==='wash'?1:2)
    assert.deepEqual(body.data[0].supported_vehicles,['Ford'])
    assert.deepEqual(body.data[0].amenities,['Wi-Fi'])
    assert.deepEqual(body.data[0].availableServiceKeys,['dis_yikama'])
  }
})
test('full wash search accepts the same address and advertised pricing keys as suggestions',async()=>{
  const {GET}=load(appPath('api/services/search/route'),async()=>Response.json({data:[
    {id:41,attributes:{name:'Deniz',location:'İzmir',address:'Atatürk Sokak',available_service_keys:['ic_temizlik']}},
    {id:42,name:'Yağmur',location:'Konak',available_service_keys:['motor_yikama']},
  ]}))
  const find=async q=>{
    const res=await GET(new Request('https://web.invalid/?catalog=wash&categoryType=car_wash&q='+encodeURIComponent(q),
      {headers:{Authorization:'Bearer fixture-user'}}))
    return (await res.json()).data.map(row=>row.id)
  }
  assert.deepEqual(await find('ataturk sokak'),[41])
  assert.deepEqual(await find('vakum'),[41])
  assert.deepEqual(await find('motor temizliği'),[42])
})
test('detail selection shows the best applicable price per active automobile service and sums time once',()=>{
  const p=(price,duration,active=true)=>({otomobil:{price,duration,active}})
  const prices=detailPrices({a:p(203,25),b:p(100,15),c:p(400,40,false),d:{suv:{price:50,active:true}}},[
    normalizeCampaign({id:1,terms_conditions:'Koşul',discount_type:'percentage',discount_value:20}),
    normalizeCampaign({id:2,discount_type:'fixed_amount',discount_value:35,applicable_car_wash_services:['b']}),
  ])
  assert.deepEqual(prices.map(p=>p.best),[162,65])
  assert.equal(prices[0].offers[0].campaign.terms,'Koşul')
  assert.equal(prices[1].offers[0].campaign.id,2)
  assert.deepEqual(detailTotal(prices,['a','b','b','d']),{count:2,price:303,duration:40,best:227})
})
