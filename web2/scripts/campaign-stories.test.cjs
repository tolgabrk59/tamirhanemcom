const { appPath, srcPath, srcFile } = require('./_paths.cjs')
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const {NextRequest}=require('next/server')
const js=new Map()
function load(file,fetch) {
  if(!js.has(file)) js.set(file,ts.transpileModule(fs.readFileSync(srcFile(file),'utf8'),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},
  }).outputText)
  const resolve=name=>name.startsWith('.')?load(path.join(path.dirname(file), name),fetch):
    name.startsWith('@/')?load(srcPath('src/'+name.slice(2)),fetch):require(name)
  const out={}
  new Function('exports','require','fetch','process',js.get(file))(out,resolve,fetch,{env:{STRAPI_API_URL:'https://fixture.invalid/api'}})
  return out
}
const {storyPrices,storyAge,storyText,storyGesture,storyBackground,storyBooking,STORY_MS}=load('src/lib/campaignStories')
const p=price=>({price,active:true})
const pricing={dis_yikama:{otomobil:p(200),suv:p(310)},motor_yikama:{otomobil:p(100),suv:p(140)}}
const c={id:42,title:'Kış',campaignType:'first_wash',applicableServices:Object.keys(pricing),discountType:'fixed_amount',discountValue:50}
test('story preview applies one basket discount, percent cents, minimum and cap',()=>{
  assert.deepEqual(storyPrices(pricing,c),{original:300,discounted:250,vehicle:'otomobil'})
  assert.equal(storyPrices(pricing,{...c,discountType:'percentage',discountValue:12.5}).discounted,262.5)
  assert.equal(storyPrices(pricing,{...c,maxDiscountAmount:35}).discounted,265)
  assert.equal(storyPrices(pricing,{...c,minOrderAmount:500}),null)
  assert.equal(storyPrices(pricing,{...c,applicableVehicleTypes:['suv']}).discounted,400)
})
test('no mixed classes, partial, duplicated, or conflicting service totals',()=>{
  assert.equal(storyPrices({dis_yikama:{otomobil:p(200)},motor_yikama:{suv:p(100)}},c),null)
  assert.equal(storyPrices({dis_yikama:{otomobil:p(200)}},c),null)
  for(const keys of [[],['dis_yikama','dis_yikama'],['ic_dis_yikama','dis_yikama'],['unknown']])
    assert.equal(storyPrices(pricing,{...c,applicableServices:keys}),null)
  assert.equal(storyPrices({dis_yikama:{binek:p(123),otomobil:p(300)}},{...c,applicableServices:['dis_yikama']}).original,123)
})
test('10 second segments, left third, 150 ms hold, swipe >100 and cancelled drags',()=>{
  assert.equal(STORY_MS,10000)
  assert.equal(storyGesture(149,99,300,0,0),'previous')
  assert.equal(storyGesture(60,100,300,0,0),'next')
  assert.equal(storyGesture(150,120,300,0,0),'stay')
  assert.equal(storyGesture(30,120,300,0,100),'stay')
  assert.equal(storyGesture(400,120,300,0,101),'close')
  assert.equal(storyGesture(50,120,300,-20,0),'stay')
})
test('relative time and campaign type copy',()=>{
  const t=Date.parse('2026-12-21T10:00:00Z')
  for(const [s,age] of [[5,'5sn'],[60,'1dk'],[3700,'1sa'],[86500,'1g'],[604800,'1h']])
    assert.equal(storyAge(new Date(t-s*1000).toISOString(),t),age)
  assert.equal(storyAge('bad'), '')
  assert.equal(storyText(c).badge,'İLK YIKAMA İNDİRİMİ')
  assert.match(storyText({...c,campaignType:'loyalty',loyaltyWashCount:3}).badge,/HER 3. YIKAMADA 50,00 ₺/)
  assert.match(storyText({...c,campaignType:'happy_hours',happyHoursDays:['monday']}).description,/Pazartesi.*10:00–14:00/)
  assert.equal(storyText({...c,campaignType:'vip_package',packagePrice:220}).fallback,'220,00 ₺')
})
test('only local template keys, eligible service ids and current windows link to booking',()=>{
  for(const key of ['bg_0','bg_01','bg_11','bg_1/2',null])assert.equal(storyBackground(key),null)
  assert.equal(storyBackground('bg_10'),'/discount-backgrounds/10.webp')
  const row={...c,service:{id:7}}
  assert.equal(storyBooking(row).url,'/randevu?serviceId=7&campaign=42')
  for(const x of [c,{...c,service:{id:0}},{...row,endDate:'2020-01-01'},{...c,service:{id:7,sample:true}}])
    assert.equal(storyBooking(x).url,undefined)
})
const raw={id:42,campaign_type:'first_wash',title:'Temizlik',discount_type:'fixed_amount',discount_value:50,
  applicable_car_wash_services:Object.keys(pricing),service:{id:7,name:'Servis',car_wash_pricing:pricing,credits:200},
  story_background_key:'bg_3',story_images:[{url:'/uploads/a.jpg',formats:{large:{url:'/large'}}},{url:'/other.jpg'}],
  gradient_start_color:'#112233',gradient_end_color:'url(x)'}
function harness(payload){
  const calls=[]
  const {GET,POST}=load(appPath('api/home/route'),async(url,opts)=>{
    calls.push({url,opts})
    return Response.json(payload)
  })
  return {calls,get:async(query,jwt='')=>GET(new NextRequest('https://web.invalid/api/home?'+query,{headers:{Authorization:jwt}})),
    click:id=>POST(new NextRequest('https://web.invalid/api/home?kind=click&id='+id,{method:'POST'}))}
}
const query='kind=round&type=first_wash'
test('type fetch is scoped, not repeated and emits only display fields',async()=>{
  const h=harness({data:[raw,{...raw,id:0},{...raw,id:3,campaign_type:'loyalty'},{...raw,id:4,is_active:false},
    {...raw,id:5,end_date:'2020-01-01'},{...raw,id:6,start_date:'2099-01-01'},null]})
  assert.equal((await h.get('kind=round&type=discount')).status,400)
  const r=await h.get(query,'Bearer fixture-a')
  assert.equal(r.headers.get('cache-control'),'private, no-store')
  const {data}=await r.json()
  assert.equal(h.calls.length,1)
  assert.equal(h.calls[0].url,'https://fixture.invalid/api/wash-home-campaigns/type/first_wash')
  assert.equal(h.calls[0].opts.headers.Authorization,'Bearer fixture-a')
  assert.equal(h.calls[0].opts.cache,'no-store')
  assert.equal(data.length,1)
  assert.equal(data[0].prices.discounted,250)
  assert.equal(data[0].background,'/discount-backgrounds/3.webp')
  assert.equal(data[0].image,'https://fixture.invalid/uploads/a.jpg')
  assert.deepEqual(data[0].gradient,['#112233','#FF8E53'])
  assert.doesNotMatch(JSON.stringify(data),/car_wash_pricing|credits|other.jpg/)
})
test('v4 first image uses large then medium, no arbitrary URL schemes or private auth',async()=>{
  for(const [image,url] of [[{formats:{large:{url:'/b'},medium:{url:'/c'}}},'/b'],[{formats:{medium:{url:'/c'}}},'/c'],[{url:'data:text/html,hi'},null]]){
    const h=harness({data:[{id:43,attributes:{...raw,id:43,story_images:{data:[{id:7,attributes:image}]}}}]})
    const {data}=await(await h.get(query)).json()
    assert.equal(data[0].image,url?'https://fixture.invalid'+url:null)
    assert.equal(h.calls[0].opts.headers.Authorization,undefined)
  }
})
test('error is distinct from empty and only an explicit valid click writes',async()=>{
  const h=harness({success:false,data:[]})
  assert.equal((await h.get(query)).status,502)
  assert.equal((await harness({data:[]}).get(query)).status,200)
  assert.equal((await h.click('bad')).status,400)
  assert.equal(h.calls.length,1)
  await h.click(42)
  assert.equal(h.calls[1].url,'https://fixture.invalid/api/wash-home-campaigns/42/click')
  assert.equal(h.calls[1].opts.method,'POST')
})
