const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/discovery.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const out={}
new Function('exports',code)(out)
const {bookingBadge,haversineKm,formatDistance,startingPrice,adilPuan,globalMean,sortServices,ratingLabel,offersWashKey,SORT_PARAMS,campaignContext,campaignEligibility,campaignTimeActive,trSade,hizmetEslesmePuani,hizmetleriAra,matchesQuery,activeWashKeys}=out

const hours={monday:{open:'09:00',close:'18:00'}}
test('booking badge mirrors serviceAvailability: only available=false gets a list badge',()=>{
  assert.deepEqual(bookingBadge({available:false,working_hours:hours}),{state:'not_accepting',bookable:false,badge:'Randevuya kapal\u0131'})
  assert.equal(bookingBadge({available:true,working_hours:null}).state,'no_hours')
  assert.equal(bookingBadge({working_hours:null}).badge,null)
  assert.equal(bookingBadge({working_hours:null,is_open_24_7:true}).bookable,true)
  assert.equal(bookingBadge({}).bookable,true)
  assert.equal(bookingBadge({available:true,working_hours:hours}).bookable,true)
})

const corlu={latitude:41.159,longitude:27.8}
test('haversine distance and unknown coordinates',()=>{
  const km=haversineKm(corlu,'41.159','27.9')
  assert.ok(km>8&&km<9)
  assert.equal(haversineKm(corlu,0,0),undefined)
  assert.equal(haversineKm(corlu,null,'27.9'),undefined)
  assert.equal(haversineKm(null,41,27),undefined)
  assert.equal(formatDistance(0.4),'400 m');assert.equal(formatDistance(8.37),'8.4 km');assert.equal(formatDistance(undefined),'')
})

const pricing={dis_yikama:{otomobil:{price:300,active:true},suv:{price:350,active:true}},ic_temizlik:{otomobil:{price:200,active:true}},motor_yikama:{otomobil:{price:50,active:false}}}
test('starting price is the lowest active otomobil price',()=>{
  assert.equal(startingPrice(pricing),200);assert.equal(startingPrice(pricing,'suv'),350);assert.equal(startingPrice(null),null);assert.equal(startingPrice({}),null)
  assert.deepEqual(activeWashKeys(pricing),['dis_yikama','ic_temizlik'])
})

test('adilPuan is the mobile Bayesian formula',()=>{
  assert.equal(adilPuan(5,1,4),(1*5+3*4)/4);assert.equal(adilPuan(5,0,4),0);assert.equal(adilPuan(0,10,4),0)
  assert.equal(globalMean([{rating:4,rating_count:3},{rating:0,rating_count:5},{rating:null},{rating:2,rating_count:1},{rating:5,rating_count:0}]),3.5)
  assert.equal(globalMean([{rating:5}]),0)
})

const a={id:1,rating:5,rating_count:1,distance:3,car_wash_pricing:{dis_yikama:{otomobil:{price:400,active:true}}}}
const b={id:2,rating:4.8,rating_count:40,distance:undefined,car_wash_pricing:pricing}
const c={id:3,rating:4.2,rating_count:10,distance:1,car_wash_pricing:null}
test('rating sort uses adilPuan so one 5-star review does not beat forty 4.8s',()=>assert.deepEqual(sortServices([a,b,c],'rating').map(s=>s.id),[2,1,3]))
test('distance sort puts unknown distance last',()=>assert.deepEqual(sortServices([a,b,c],'distance').map(s=>s.id),[3,1,2]))
test('price sort uses starting price and puts no price last',()=>assert.deepEqual(sortServices([a,b,c],'price').map(s=>s.id),[2,1,3]))
test('businesses without reviews sort last and show Yeni',()=>{const n={id:9,rating:5,rating_count:0};assert.deepEqual(sortServices([n,c,b],'rating').map(s=>s.id),[2,3,9]);assert.equal(ratingLabel(5,0),'Yeni');assert.equal(ratingLabel(null,3),'Yeni');assert.equal(ratingLabel(4.26,3),'4.3')})
test('discount sort and service key filter',()=>{assert.deepEqual(sortServices([{id:1},{id:2,discountPercent:10},{id:3,discountPercent:30}],'discount').map(s=>s.id),[3,2,1]);assert.equal(offersWashKey(pricing,'dis_yikama'),true);assert.equal(offersWashKey(pricing,'pasta_cila'),false);assert.equal(offersWashKey(null,''),true);assert.equal(SORT_PARAMS.yakinlik,'distance')})
test('reviews sort stays raw',()=>assert.deepEqual(sortServices([a,b,c],'reviews').map(s=>s.id),[2,3,1]))

const ctx=campaignContext([{serviceId:7,totalWashes:2,availableRewards:0},{serviceId:8,totalWashes:0,isFirstWashUsed:true},{id:9,total_washes:4,available_rewards:1}])
const tue1030=new Date(2026,11,15,10,30)
test('campaign context from my-all-service-stats',()=>{
  assert.ok(ctx.firstWashUsed.has(7));assert.ok(ctx.firstWashUsed.has(8));assert.equal(ctx.washCounts.get(9),4);assert.equal(ctx.rewards.get(9),1);assert.equal(ctx.rewards.has(7),false)
})
test('happy hours window incl. midnight wrap and reason text',()=>{
  const hh={campaign_type:'happy_hours',happy_hours_start:'09:00:00.000',happy_hours_end:'12:00',happy_hours_days:['tuesday']}
  assert.equal(campaignTimeActive(hh,tue1030),true)
  assert.equal(campaignTimeActive(hh,new Date(2026,11,16,10,30)),false)
  assert.deepEqual(campaignEligibility({...hh,happy_hours_days:[]},7,null,new Date(2026,11,15,13,0)),{eligible:false,reason:'Kampanya 09:00-12:00 saatleri aras\u0131 ge\u00e7erli'})
  assert.equal(campaignTimeActive({campaign_type:'happy_hours',happy_hours_start:'22:00',happy_hours_end:'02:00'},new Date(2026,11,15,23,0)),true)
  assert.equal(campaignTimeActive({campaign_type:'happy_hours',happy_hours_start:'22:00',happy_hours_end:'02:00'},new Date(2026,11,15,3,0)),false)
  assert.equal(campaignTimeActive({campaign_type:'happy_hours'},tue1030),true)
})
test('guest eligibility',()=>{
  assert.deepEqual(campaignEligibility({campaign_type:'loyalty'},7,null),{eligible:false,reason:'Giri\u015f yapman\u0131z gerekli'})
  assert.equal(campaignEligibility({campaign_type:'first_wash'},7,null).eligible,true)
  assert.equal(campaignEligibility({campaign_type:'vip_package'},7,null).eligible,true)
})
test('first wash used and loyalty progress texts',()=>{
  assert.equal(campaignEligibility({campaign_type:'first_wash'},7,ctx).reason,'Bu serviste ilk y\u0131kama hakk\u0131n\u0131 kulland\u0131n')
  assert.equal(campaignEligibility({campaign_type:'first_wash'},5,ctx).eligible,true)
  assert.deepEqual(campaignEligibility({campaign_type:'loyalty',loyalty_wash_count:5},7,ctx),{eligible:false,reason:'3 y\u0131kama sonra kullanabilirsin'})
  assert.equal(campaignEligibility({campaign_type:'loyalty',loyalty_wash_count:3},7,ctx).eligible,false)
  assert.equal(campaignEligibility({campaign_type:'loyalty',loyalty_wash_count:10},9,ctx).eligible,true)
  assert.equal(campaignEligibility({campaign_type:'loyalty',loyalty_wash_count:0},5,ctx).eligible,false)
})

const labels=[['dis_yikama','D\u0131\u015f Y\u0131kama'],['ic_temizlik','\u0130\u00e7 Temizlik'],['pasta_cila','Pasta/Cila'],['ic_dis_yikama','\u0130\u00e7 + D\u0131\u015f Y\u0131kama']]
test('turkish folding and synonym scoring',()=>{
  assert.equal(trSade('\u0130\u00e7 Y\u0131kama!'),'ic yikama')
  assert.equal(hizmetEslesmePuani('ic_temizlik','\u0130\u00e7 Temizlik','i\u00e7 y\u0131kama'),2)
  assert.equal(hizmetEslesmePuani('ic_temizlik','\u0130\u00e7 Temizlik','temizlik i\u00e7'),3)
  assert.equal(hizmetEslesmePuani('pasta_cila','Pasta/Cila','pasta'),3)
  assert.equal(hizmetEslesmePuani('pasta_cila','Pasta/Cila','polisaj'),2)
  assert.equal(hizmetEslesmePuani('foo_bar','Zzz','foo'),1)
  assert.equal(hizmetEslesmePuani('pasta_cila','Pasta/Cila','x'),0)
  assert.equal(hizmetEslesmePuani('pasta_cila','Pasta/Cila','p'),3)
  assert.deepEqual(hizmetleriAra(labels,'i\u00e7 y\u0131kama').map(x=>x[0]),['ic_dis_yikama','ic_temizlik'])
})
test('search route match: text substring or synonym on offered services',()=>{
  const offered=[['ic_temizlik','\u0130\u00e7 Temizlik'],['dis_yikama','D\u0131\u015f Y\u0131kama']]
  assert.equal(matchesQuery('i\u00e7 y\u0131kama',['Park Oto Y\u0131kama','\u00c7orlu'],offered),true)
  assert.equal(matchesQuery('pasta',['Park Oto Y\u0131kama','\u00c7orlu'],offered),false)
  assert.equal(matchesQuery('PARK',['Park Oto Y\u0131kama'],[]),true)
  assert.equal(matchesQuery('corlu',[null,'\u00c7orlu'],[]),true)
  assert.equal(matchesQuery('',[],[]),true)
})
