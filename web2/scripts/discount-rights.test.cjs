const { appPath, srcFile } = require('./_paths.cjs')
const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const fs=require('node:fs')
const path=require('node:path')
const cache=new Map()
function load(file,fetch){
  if(!cache.has(file))cache.set(file,ts.transpileModule(fs.readFileSync(srcFile(file),'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  }).outputText)
  const out={}
  // wash.ts reads the package contents from '@/lib/washCatalog'; the alias resolves like a relative import.
  const resolve=name=>name.startsWith('.')?load(path.join(path.dirname(file), name),fetch):name.startsWith('@/')?load('src/'+name.slice(2),fetch):require(name)
  new Function('exports','require','fetch','process',cache.get(file))(out,resolve,fetch,{env:{STRAPI_API_URL:'https://mock.invalid/api'}})
  return out
}
const {discountAccess}=load('src/lib/discountRights')
const {roadTargets}=load('src/lib/roadDistance')
const {listOfferEligible,pendingSummary,eligibleCampaign}=load('src/lib/wash')
const {businessCampaigns,mapDiscountedService,loyaltyProgress,filterDiscounted}=load('src/lib/campaignRules')
const date=new Date(2026,11,21,13,0).getTime()
const first={id:2,campaignType:'first_wash',discountValue:20,discountType:'percentage',title:'İlk yıkama'}
const loyal={...first,id:3,campaignType:'loyalty',loyaltyWashCount:5}
const status={total_washes:0,loyalty_rewards_earned:1,loyalty_rewards_used:0,firstWashCampaigns:[{id:2}],loyaltyCampaign:{id:3}}
function check(c,overrides={},pending=false){
  return discountAccess(c,9,false,true,{loading:false,status:{...status,...overrides},pending},date)
}
test('first wash is held while checking and never inferred from a failed response',()=>{
  for(const rights of [{loading:true},{loading:false},{loading:false,status},{loading:false,status:{},pending:false}]){
    assert.equal(discountAccess(first,9,false,true,rights).eligible,false)
  }
  assert.equal(check(first).eligible,true)
  assert.equal(check(first,{firstWashCampaigns:[{id:4}]}).eligible,false)
  assert.equal(check(first,{is_first_wash_used:true}).eligible,false)
  assert.equal(check(first,{total_washes:1,is_first_wash_used:false}).eligible,false)
  assert.equal(listOfferEligible({campaign_type:'first_wash'},{totalWashes:0,isFirstWashUsed:true},false),false)
  assert.equal(eligibleCampaign({id:2,campaign_type:'first_wash'},{...status,total_washes:1},false),undefined)
})
test('pending and approved first washes block only the matching service',()=>{
  for (const state of ['Beklemede','Onaylandı','İptal','Reddedildi']){
    const {firstWashServices}=pendingSummary([{status:state,serviceId:9,campaign:'first_wash'}])
    assert.equal(check(first,{},firstWashServices.has(9)).eligible,['İptal','Reddedildi'].includes(state))
    assert.equal(check(first,{},firstWashServices.has(7)).eligible,true)
  }
})
test('exact loyalty id and positive balance required at and after the threshold',()=>{
  for(const total_washes of [0,1,4,5,6,9,10]){
    assert.equal(check(loyal,{total_washes}).eligible,true)
    const spent=check(loyal,{total_washes,loyalty_rewards_used:1})
    assert.equal(spent.eligible,false)
    assert.equal(spent.reason,(5-total_washes%5)+' yıkama sonra kullanabilirsin')
    assert.deepEqual(loyaltyProgress(loyal,total_washes),{current:total_washes%5,target:5})
  }
  assert.equal(check(loyal,{loyaltyCampaign:{id:4}}).eligible,false)
  assert.equal(check(loyal,{loyalty_rewards_earned:undefined}).eligible,false)
})
test('guest first wash, login for loyalty, inactive, unsupported and example businesses',()=>{
  assert.equal(discountAccess(first,9,false,false,{loading:false}).eligible,true)
  assert.equal(discountAccess(loyal,9,false,false,{loading:false}).eligible,false)
  assert.equal(discountAccess(first,9,true,true,{status,loading:false,pending:false}).eligible,false)
  assert.equal(check({...first,campaignType:'discount'}).eligible,false)
  assert.equal(check({...first,id:0}).eligible,false)
  assert.equal(check({...first,endDate:new Date(date).toISOString()}).eligible,false)
  assert.equal(check({...first,endDate:'invalid'}).eligible,false)
})
test('happy hour gate follows mobile window and weekdays while package bypasses personal status',()=>{
  const offer={...first,campaignType:'happy_hours',happyHoursStart:'13:00',happyHoursEnd:'15:00',happyHoursDays:['monday']}
  assert.equal(check(offer).eligible,true)
  assert.equal(check({...offer,happyHoursDays:['sunday']}).eligible,false)
  assert.equal(check({...offer,happyHoursStart:'14:00'}).eligible,false)
  assert.equal(check({...first,campaignType:'vip_package'}).eligible,true)
})
test('resolve missing coordinates only by opt-in and preserve zero road distance in sort',()=>{
  const rows=[{id:2},{id:2},{id:3,latitude:NaN,longitude:42},{id:4},{id:-1}]
  const loc={latitude:41,longitude:27}
  assert.deepEqual(roadTargets(loc,rows),[])
  assert.deepEqual(roadTargets(loc,rows,true),[{id:2,key:''},{id:4,key:''}])
  const cards=[{id:1},{id:2,distance:1},{id:3,distance:0}].map(mapDiscountedService)
  assert.deepEqual(filterDiscounted(cards,'all','all','distance').map(s=>s.id),[3,2,1])
  assert.equal(businessCampaigns(mapDiscountedService({id:9,allCampaigns:[null,{id:0},first]}),false).length,1)
})
test('personal discounts route forwards only the session and distinguishes 503, malformed and empty',async()=>{
  for(const [body,status,expected] of [[{},503,503],[{data:{}},200,502],[{success:false,data:[]},200,502],[{data:[]},200,200]]){
    const {GET}=load(appPath('api/campaigns/wash-services/route'),async(url,opts)=>{
      assert.equal(url,'https://mock.invalid/api/wash-home-campaigns/services-with-campaigns')
      assert.equal(opts.headers.Authorization,'Bearer fixture')
      assert.equal(opts.cache,'no-store')
      return Response.json(body,{status})
    })
    const r=await GET(new Request('https://example.invalid/',{headers:{Authorization:'Bearer fixture'}}))
    assert.equal(r.status,expected)
    assert.equal(r.headers.get('cache-control'),'private, no-store')
  }
})
