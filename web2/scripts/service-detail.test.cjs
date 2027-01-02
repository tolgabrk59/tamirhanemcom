const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/serviceAvailability.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const out={}
new Function('exports',code)(out)
const {getServiceBookingInfo,isServiceBookable,ornekIsletmeMi,galleryUrls,campaignsForService,normalizeCampaign,buildUserCampaignContext,isUserEligibleForCampaign,isCampaignTimeActive}=out
const hours={monday:{open:'09:00',close:'18:00'}}

test('available false blocks with the mobile not_accepting texts',()=>{const r=getServiceBookingInfo({available:false,working_hours:hours});assert.equal(r.state,'not_accepting');assert.equal(r.bookable,false);assert.equal(r.badge,'Randevuya kapal\u0131');assert.equal(r.shortLabel,'Kapal\u0131');assert.equal(r.message,'Bu servis ge\u00e7ici olarak yeni randevu kabul etmiyor.')})
test('not accepting wins over missing hours',()=>assert.equal(getServiceBookingInfo({available:false,working_hours:null}).state,'not_accepting'))
test('working_hours null means no_hours',()=>{const r=getServiceBookingInfo({available:true,working_hours:null});assert.equal(r.state,'no_hours');assert.equal(r.coverBadge,'\u00c7ALI\u015eMA SAAT\u0130 YOK');assert.equal(r.shortLabel,'Uygun de\u011fil');assert.equal(r.badge,null)})
test('empty working_hours object without 24/7 is no_hours, 24/7 is bookable',()=>{assert.equal(getServiceBookingInfo({working_hours:{}}).state,'no_hours');assert.equal(getServiceBookingInfo({working_hours:null,is_open_24_7:true}).state,'bookable')})
test('missing working_hours field is optimistic',()=>{assert.equal(getServiceBookingInfo({available:true}).state,'bookable');assert.equal(isServiceBookable({}),true);assert.equal(isServiceBookable(null),true)})
test('being outside opening hours is never a block',()=>{const r=getServiceBookingInfo({available:true,working_hours:{monday:{open:'09:00',close:'09:01'}}});assert.equal(r.bookable,true);assert.equal(r.message,null)})
test('ornek isletme flag is read from flat and attributes shapes',()=>{assert.equal(ornekIsletmeMi({ornek_isletme:true}),true);assert.equal(ornekIsletmeMi({attributes:{ornek_isletme:true}}),true);assert.equal(ornekIsletmeMi({ornekIsletme:true}),true);assert.equal(ornekIsletmeMi({ornek_isletme:false}),false);assert.equal(ornekIsletmeMi(null),false)})

const base='https://api.example'
test('gallery normalises strapi and flat shapes and prefixes relative urls',()=>{assert.deepEqual(galleryUrls({data:[{id:1,attributes:{url:'/a.jpg'}},{id:2,attributes:{formats:{medium:{url:'/m.jpg'}}}},{id:3,attributes:{}}]},base),[base+'/a.jpg',base+'/m.jpg']);assert.deepEqual(galleryUrls([{url:'https://cdn/x.jpg'},{url:'/y.jpg'}],base),['https://cdn/x.jpg',base+'/y.jpg']);assert.deepEqual(galleryUrls(null,base),[]);assert.deepEqual(galleryUrls({data:null},base),[])})

const rounds={data:[{id:'first_wash',campaigns:[{id:1,campaign_type:'first_wash',discount_value:20,service:{id:7}},{id:2,campaign_type:'first_wash',service:{id:8}}]},{id:'loyalty',campaigns:[{id:3,campaign_type:'loyalty',title:'Sadakat',loyalty_wash_count:5,service:{data:{id:7}}}]},{id:'happy_hours',campaigns:[{id:4,campaign_type:'happy_hours',happy_hours_start:'10:00:00.000',happy_hours_end:'12:00:00.000',happy_hours_days:['monday'],service:{id:7}}]}]}
test('campaignsForService filters rounds to this service and normalises snake_case',()=>{const list=campaignsForService(rounds,7);assert.deepEqual(list.map(c=>c.id),[1,3,4]);assert.equal(list[0].title,'\u0130lk Y\u0131kama \u0130ndirimi');assert.equal(list[0].discountValue,20);assert.equal(list[0].discountType,'percentage');assert.equal(list[1].loyaltyWashCount,5);assert.equal(list[2].happyHoursStart,'10:00:00.000');assert.deepEqual(campaignsForService(null,7),[])})
test('normalizeCampaign accepts camelCase too',()=>{const c=normalizeCampaign({id:9,campaignType:'vip_package',discountType:'fixed_amount',discountValue:50,serviceId:3});assert.equal(c.campaignType,'vip_package');assert.equal(c.discountType,'fixed_amount');assert.equal(c.serviceId,3);assert.equal(c.title,'VIP Paket')})

const stats={data:{services:[{serviceId:7,totalWashes:3,isFirstWashUsed:true,availableRewards:0},{serviceId:8,totalWashes:0,isFirstWashUsed:false,availableRewards:2},{id:9,total_washes:1}]}}
test('buildUserCampaignContext mirrors CarWashHome.fetchUserCampaignContext',()=>{const ctx=buildUserCampaignContext(stats);assert.deepEqual([...ctx.firstWashUsedServiceIds],[7,9]);assert.equal(ctx.serviceWashCounts.get(7),3);assert.equal(ctx.loyaltyAvailableRewards.get(8),2);assert.equal(ctx.loyaltyAvailableRewards.has(7),false);assert.equal(buildUserCampaignContext(null).serviceWashCounts.size,0)})

const [first,loyalty,happy]=campaignsForService(rounds,7)
const monday11=new Date(2026,11,21,11,0)
const monday13=new Date(2026,11,21,13,0)
const tuesday11=new Date(2026,11,22,11,0)
test('guest: first_wash ok, loyalty needs login, happy hours by window',()=>{assert.deepEqual(isUserEligibleForCampaign(first,7,null,monday11),{eligible:true,reason:null});assert.equal(isUserEligibleForCampaign(loyalty,7,null,monday11).reason,'Giri\u015f yapman\u0131z gerekli');assert.equal(isUserEligibleForCampaign(happy,7,null,monday11).eligible,true);assert.equal(isUserEligibleForCampaign(happy,7,null,monday13).reason,'Kampanya 10:00-12:00 saatleri aras\u0131 ge\u00e7erli');assert.equal(isUserEligibleForCampaign(happy,7,null,tuesday11).eligible,false)})
test('logged in: first wash used, loyalty remaining and reward',()=>{const ctx=buildUserCampaignContext(stats);assert.equal(isUserEligibleForCampaign(first,7,ctx,monday11).reason,'Bu serviste ilk y\u0131kama hakk\u0131n\u0131 kulland\u0131n');assert.equal(isUserEligibleForCampaign(first,8,ctx,monday11).eligible,true);assert.equal(isUserEligibleForCampaign(loyalty,7,ctx,monday11).reason,'2 y\u0131kama sonra kullanabilirsin');assert.equal(isUserEligibleForCampaign(loyalty,8,ctx,monday11).eligible,true);ctx.serviceWashCounts.set(7,4);assert.equal(isUserEligibleForCampaign(loyalty,7,ctx,monday11).eligible,false)})
test('happy hours window crossing midnight',()=>{const c=normalizeCampaign({id:5,campaign_type:'happy_hours',happy_hours_start:'22:00',happy_hours_end:'02:00'});assert.equal(isCampaignTimeActive(c,new Date(2026,11,21,23,0)),true);assert.equal(isCampaignTimeActive(c,new Date(2026,11,21,1,0)),true);assert.equal(isCampaignTimeActive(c,new Date(2026,11,21,12,0)),false)})
