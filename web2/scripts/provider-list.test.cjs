const { appPath, srcPath, srcFile } = require('./_paths.cjs')
const {test} = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')
const path = require('node:path')
const sources = new Map()
function load(file, fetch) {
  if (!sources.has(file)) sources.set(file, ts.transpileModule(fs.readFileSync(srcFile(file),'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  }).outputText)
  const out={}
  function resolve(name) {
    if (name==='@/lib/rate-limit') return {rateLimit:async()=>null}
    if (name==='@/lib/cache/cache-manager') return {cachedFetch:()=>{throw Error('Unexpected cache access')}}
    if (name.startsWith('@/')) return load(srcPath('src/'+name.slice(2)),fetch)
    if (name.startsWith('.')) return load(path.join(path.dirname(file), name),fetch)
    return require(name)
  }
  new Function('exports','require','fetch','process',sources.get(file))(out,resolve,fetch,{env:{STRAPI_API_URL:'https://mock.invalid/api'}})
  return out
}
const {sortProviders,providerOffer}=load('src/lib/providerList')
const {giftCampaign,listOfferEligible}=load('src/lib/wash')
const {vehicleKind}=load('src/lib/washCatalog')
const card=(id,displayedPrice,originalPrice,distance,rating)=>({srv:{id,rating},displayedPrice,originalPrice,distance})
const ids=(rows,...args)=>sortProviders(rows,...args).map(row=>row.srv.id)
const campaign=(id,discount_value,discount_type='percentage')=>({id,campaign_type:'first_wash',discount_value,discount_type})
const items=[{serviceKey:'dis_yikama',price:203,duration:25},{serviceKey:'motor_yikama',price:100,duration:15}]
const price=(...offers)=>providerOffer(offers,items,'otomobil')
test('provider price sorting uses the displayed lira price without changing the net discount',()=>{
  const {displayed,savings}=price(campaign(1,20))
  assert.equal(displayed,242)
  assert.equal(savings,60.6)
  assert.deepEqual(ids([card(2,242.2,242.2),card(1,displayed,303)],'price'),[1,2])
})
test('ties use list price then distance; free, unknown and exact zero are distinct',()=>{
  const rows=[card(1,100,140,1),card(2,100,120),card(3,100,120,2),card(4,100,120,0),card(5,0,150),card(6)]
  assert.deepEqual(ids(rows,'price'),[5,4,3,2,1,6])
  assert.deepEqual(ids(rows,'distance'),[4,1,3,2,5,6])
  assert.equal(rows[0].srv.id,1)
})
test('campaign precedes same-business right in all three sorts; a missing campaign never manufactures a row',()=>{
  const rows=[card(1,700,700,10,1),card(2,500,500,5,4.5),card(3,100,100,2,5)]
  for (const sort of ['price','distance','rating']){
    assert.deepEqual(ids(rows,sort),[3,2,1])
    assert.deepEqual(ids(rows,sort,null,1),[1,3,2])
    assert.deepEqual(ids(rows,sort,2,1),[2,3,1])
    assert.deepEqual(ids(rows,sort,42,1),[3,2,1])
  }
})
test('a tied card uses the larger raw offer value and ignores unavailable services',()=>{
  const flat=campaign(2,61,'fixed_amount')
  assert.equal(price(campaign(1,20),flat).best.id,2)
  assert.equal(price(flat,campaign(1,20)).best.id,2)
  // Store app 2.3.0: the discount is per service; scope [dış] with dış 203 + motor 100 discounts the exterior only (303 - 61).
  assert.equal(price({...flat,applicable_car_wash_services:['dis_yikama']}).displayed,242)
  assert.equal(price({...flat,applicable_vehicle_types:['suv']}).displayed,303)
  assert.equal(price({...flat,min_order_amount:400}).displayed,303)
  assert.equal(price({...campaign(3,50),max_discount_amount:40}).displayed,263)
})
test('gift, pending first wash and loyalty previews respect eligibility',()=>{
  const gift=giftCampaign({price:203,active:true})
  assert.equal(price(campaign(1,50),gift).displayed,100)
  assert.equal(price(campaign(1,50),gift).best.id,-1)
  assert.equal(providerOffer([gift],items.slice(1),'otomobil').savings,0)
  assert.equal(listOfferEligible(campaign(1,50),{totalWashes:0},true),false)
  assert.equal(listOfferEligible({...campaign(1,50),campaign_type:'loyalty'},{availableRewards:1}),true)
})
test('saved class precedes inferred class, unknown class falls back to the model',()=>{
  assert.equal(vehicleKind('Focus','suv'),'suv')
  assert.equal(vehicleKind('Tiguan','otomobil'),'otomobil')
  assert.equal(vehicleKind('Vito','x'),'minibus')
  assert.equal(vehicleKind('Ranger'),'pickup')
})
test('vehicles carry an optional saved class from flat and nested Strapi responses',async()=>{
  const {GET}=load(appPath('api/user/vehicles/route'),async()=>Response.json({data:[
    {id:1,attributes:{model:'Tourneo',vehicle_type:'minibus'}},{id:2,model:'Duster',vehicle_type:'suv'},
  ]}))
  const result=await GET(new Request('https://local.invalid/api/user/vehicles',{headers:{Authorization:'Bearer example'}}))
  assert.deepEqual((await result.json()).data.map(v=>[v.id,v.model,v.vehicle_type]),[[1,'Tourneo','minibus'],[2,'Duster','suv']])
})
test('booking search sends only the allowlisted vehicle type and the visitor bearer to car-wash',async()=>{
  const calls=[]
  const {GET}=load(appPath('api/services/search/route'),async(url,options)=>{
    calls.push([url,options.headers.Authorization])
    return Response.json({data:[{id:2,attributes:{name:'Servis',location:'İzmir',latitude:'41',longitude:'29',ratingCount:2,available:true,car_wash_pricing:{}}}]})
  })
  const send=vehicle=>GET(new Request('https://local.invalid/?wash=1&vehicleType='+vehicle,{headers:{Authorization:'Bearer example'}}))
  assert.equal((await send('unknown')).status,400)
  for(const type of ['otomobil','suv','minibus','pickup']){
    const r=await send(type)
    assert.equal(r.status,200)
    assert.equal((await r.json()).data[0].latitude,41)
    assert.deepEqual(calls.at(-1),['https://mock.invalid/api/services/car-wash?vehicleType='+type,'Bearer example'])
  }
  assert.equal(calls.length,4)
})
for(const saved of [false,true]) test('a mismatched '+(saved?'saved':'new')+' vehicle type stops before any write',async()=>{
  const calls=[]
  const {POST}=load(appPath('api/randevu-talebi/route'),async(url,init)=>{
    calls.push({url,method:init.method || 'GET'})
    if(url.endsWith('/users/me'))return Response.json({id:8})
    if(url.includes('/appointments?'))return Response.json([])
    if(url.endsWith('/services/4'))return Response.json({data:{id:4,attributes:{is_insured:true,is_open_24_7:true}}})
    if(url.includes('/vehicles?'))return Response.json({data:saved?[{id:3,attributes:{vehicle_type:'suv',model:'Focus'}}]:[]})
    throw Error('Unexpected request')
  })
  const vehicle=saved?{vehicle_id:3}:{brand:'Volkswagen',model:'Tiguan',plate:'TEST',fuelType:'Benzin',year:2023}
  const r=await POST({json:async()=>({userId:8,jwt:'example',wash:true,service_id:4,contract:true,...vehicle,keys:['dis_yikama'],vehicle_body_type:'otomobil'})})
  assert.equal(r.status,400)
  assert.match((await r.json()).error,/araç tipi/i)
  assert.ok(calls.every(call=>call.method==='GET'))
})
