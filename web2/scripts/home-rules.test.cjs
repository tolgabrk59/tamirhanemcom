const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const fs=require('fs')
// homeRules imports two sibling libs; load them the same way.
function load(name){
  const code=ts.transpileModule(fs.readFileSync('src/lib/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
  const exports={}
  new Function('exports','require',code)(exports,(id)=>load(id.replace('./','')))
  return exports
}
const r=load('homeRules')
const price=(p,active=true)=>({price:p,duration:30,active})

test('rating shows "Yeni" without reviews and a Turkish decimal otherwise',()=>{
  assert.equal(r.ratingText(4.5,0),'Yeni');assert.equal(r.ratingText(0,null),'Yeni');assert.equal(r.ratingText(3.8,8),'3,8');assert.equal(r.ratingText(4,1),'4,0');assert.equal(r.ratingText(null,2),'-')
})
test('money and distance formats',()=>{
  assert.equal(r.formatMoney(300),'300,00 ₺');assert.equal(r.formatMoney(1234.5),'1.234,50 ₺');assert.equal(r.formatMoney(undefined),'0,00 ₺')
  assert.equal(r.formatDistance(0.42),'420 m');assert.equal(r.formatDistance(1.64),'1,6 km');assert.equal(r.formatDistance(0.0001),'1 m')
  assert.equal(r.distanceText(2),'≈ 2,0 km');assert.equal(r.distanceText(undefined),'')
})
test('distance needs a location and real coordinates',()=>{
  const me={latitude:41.16,longitude:27.8}
  assert.equal(r.haversineKm(null,41,27),undefined);assert.equal(r.haversineKm(me,0,27),undefined);assert.equal(r.haversineKm(me,'x',27),undefined)
  assert.equal(r.haversineKm(me,41.16,27.8),0);const d=r.haversineKm(me,'41.17','27.8');assert.ok(d>1.0&&d<1.2)
})
test('nearest: six closest, unknown distance last, list order kept without a location',()=>{
  const list=[{id:1,distance:5},{id:2},{id:3,distance:1},{id:4,distance:3},{id:5,distance:2},{id:6,distance:9},{id:7,distance:4},{id:8,distance:0.5}]
  assert.deepEqual(r.nearestServices(list).map(s=>s.id),[8,3,5,4,7,1])
  assert.deepEqual(r.nearestServices([{id:1},{id:2,distance:3},{id:3}]).map(s=>s.id),[2,1,3])
  assert.deepEqual(r.nearestServices(list.map(s=>({id:s.id}))).map(s=>s.id),[1,2,3,4,5,6])
  const located=r.withDistances([{id:1,latitude:41.2,longitude:27.8},{id:2,latitude:41.161,longitude:27.8},{id:3}],{latitude:41.16,longitude:27.8})
  assert.deepEqual(r.nearestServices(located).map(s=>s.id),[2,1,3]);assert.equal(located[2].distance,undefined)
})
test('top rated: 4.0 and above, highest first, ten at most',()=>{
  const list=[{id:1,rating:3.9},{id:2,rating:4},{id:3,rating:null},{id:4,rating:4.8},{id:5,rating:0}]
  assert.deepEqual(r.topRatedServices(list).map(s=>s.id),[4,2])
  assert.equal(r.topRatedServices(Array.from({length:14},(_,i)=>({id:i,rating:4+i/100}))).length,10)
})
test('category starting price is the lowest active price of any business and vehicle type',()=>{
  const services=[{pricing:{dis_yikama:{otomobil:price(300),suv:price(350)},ic_temizlik:{otomobil:price(350)}}},{pricing:{dis_yikama:{otomobil:price(250,false),suv:price(280)},motor_yikama:{otomobil:price(0)}}},{pricing:null},{}]
  assert.equal(r.categoryStartingPrice(services,'dis_yikama'),280);assert.equal(r.categoryStartingPrice(services,'ic_temizlik'),350)
  assert.equal(r.categoryStartingPrice(services,'motor_yikama'),null);assert.equal(r.categoryStartingPrice(services,'pasta_cila'),null)
  assert.equal(r.categoryStartingPrice([{pricing:{dis_yikama:{otomobil:{price:200}}}}],'dis_yikama'),200)
})
test('categories keep the fixed order, use server names and icons, and carry real prices only',()=>{
  assert.equal(r.HOME_CATEGORIES.length,15);assert.deepEqual(r.HOME_CATEGORIES[7],{id:3157,key:'jant_temizligi',name:'Jant Temizliği/Parlatma'})
  const cats=r.homeCategories([{id:3151,name:'İç Temizlik',icon:'https://x/i.png'},{id:3150,name:'Dış Yıkama',icon:null}],[{pricing:{dis_yikama:{otomobil:price(300)}}}])
  assert.deepEqual(cats,[{id:3150,key:'dis_yikama',name:'Dış Yıkama',icon:null,startingPrice:300},{id:3151,key:'ic_temizlik',name:'İç Temizlik',icon:'https://x/i.png',startingPrice:null}])
  assert.equal(r.homeCategories([],[]).length,15)
})
test('a category without a pricing key is never linked; when no id is known the 15 defaults are shown',async()=>{
  const services=[{pricing:{dis_yikama:{otomobil:price(200)}}}]
  // The three categories of the Strapi fixture in wash-entry.browser.cjs.
  const foreign=[{id:3144,name:'Çekici ve Yol Yardım',icon:null},{id:14,name:'Motor Bakım',icon:null},{id:3142,name:'Oto Yıkama',icon:null}]
  const cats=r.homeCategories(foreign,services)
  assert.deepEqual(cats,r.homeCategories([],services))
  assert.deepEqual(cats.map(c=>[c.id,c.key,c.name]),r.HOME_CATEGORIES.map(c=>[c.id,c.key,c.name]))
  assert.equal(cats[0].startingPrice,200)
  assert.deepEqual(r.homeCategories([...foreign,{id:3151,name:'İç Temizlik'}],services).map(c=>c.key),['ic_temizlik'],'an unknown id beside a known one is left out')
  const React=require('react')
  const view=require('./_render.cjs').createRenderer({stubs:{
    'next/link':{default:({children,...props})=>React.createElement('a',props,children)},
    '@/components/DiscountPanel':{default:()=>null},'@/lib/mobil':{api:()=>{}},'./HomeCards':{ghostButton:''},
  }})
  view.set(React.createElement(view.load(require('./_paths.cjs').appPath('oto-yikama/HomeFeed.tsx')).Categories,{categories:cats}))
  await view.settle()
  assert.deepEqual(view.find(n=>n.type==='a').map(n=>n.props.href),r.HOME_CATEGORIES.map(c=>'/servis-ara?tip=car_wash&hizmet='+c.key))
  assert.match(view.text(),/^Hizmetler15/)
})
const camp=(o)=>r.normalizeCampaign({id:1,title:'K',...o})
test('campaign payloads normalize from both spellings',()=>{
  const a=r.normalizeCampaign({id:7,title:'A',campaign_type:'happy_hours',discount_type:'fixed_amount',discount_value:50,applicable_car_wash_services:['dis_yikama'],happy_hours_days:['monday'],happy_hours_start:'10:00:00.000',happy_hours_end:'12:00:00.000',end_date:'2027-01-01'})
  assert.equal(a.campaignType,'happy_hours');assert.equal(a.discountType,'fixed_amount');assert.equal(a.discountValue,50);assert.deepEqual(a.applicableServices,['dis_yikama']);assert.equal(a.endDate,'2027-01-01')
  const b=r.normalizeCampaign({id:8,title:'B',campaignType:'loyalty',discountValue:20,applicableServices:null,loyaltyWashCount:5})
  assert.equal(b.discountType,'percentage');assert.deepEqual(b.applicableServices,[]);assert.equal(b.loyaltyWashCount,5)
  assert.equal(r.normalizeCampaign({id:9}).campaignType,'discount')
})
test('campaign eligibility follows the mobile rules',()=>{
  const ctx=r.campaignContext([{serviceId:12,totalWashes:3,availableRewards:0},{serviceId:13,totalWashes:0},{serviceId:14,totalWashes:1,availableRewards:2}])
  assert.equal(r.campaignEligibility(camp({campaignType:'first_wash'}),12,ctx).eligible,false)
  assert.equal(r.campaignEligibility(camp({campaignType:'first_wash'}),12,ctx).reason,'Bu serviste ilk yıkama hakkını kullandın')
  assert.equal(r.campaignEligibility(camp({campaignType:'first_wash'}),13,ctx).eligible,true)
  assert.equal(r.campaignEligibility(camp({campaignType:'first_wash'}),12,null).eligible,true)
  assert.deepEqual(r.campaignEligibility(camp({campaignType:'loyalty',loyaltyWashCount:5}),12,null),{eligible:false,reason:'Giriş yapmanız gerekli'})
  assert.deepEqual(r.campaignEligibility(camp({campaignType:'loyalty',loyaltyWashCount:5}),12,ctx),{eligible:false,reason:'2 yıkama sonra kullanabilirsin'})
  assert.equal(r.campaignEligibility(camp({campaignType:'loyalty',loyaltyWashCount:4}),12,ctx).eligible,false)
  assert.equal(r.campaignEligibility(camp({campaignType:'loyalty',loyaltyWashCount:9}),14,ctx).eligible,true)
  const happy=camp({campaignType:'happy_hours',happyHoursDays:['monday'],happyHoursStart:'10:00',happyHoursEnd:'12:00'})
  assert.equal(r.campaignEligibility(happy,12,ctx,new Date(2026,11,21,11,0)).eligible,true)
  assert.deepEqual(r.campaignEligibility(happy,12,ctx,new Date(2026,11,21,13,0)),{eligible:false,reason:'Kampanya 10:00-12:00 saatleri arası geçerli'})
  assert.equal(r.campaignEligibility(happy,12,ctx,new Date(2026,11,22,11,0)).eligible,false)
  const night=camp({campaignType:'happy_hours',happyHoursStart:'22:00',happyHoursEnd:'02:00'})
  assert.equal(r.campaignTimeActive(night,new Date(2026,11,21,23,30)),true);assert.equal(r.campaignTimeActive(night,new Date(2026,11,21,1,0)),true);assert.equal(r.campaignTimeActive(night,new Date(2026,11,21,12,0)),false)
})
test('discount is applied per service with cap and minimum order',()=>{
  const pricing={dis_yikama:{otomobil:price(300)},ic_temizlik:{otomobil:price(200)},motor_yikama:{otomobil:price(100,false)}}
  assert.deepEqual(r.applyCampaign(camp({discountValue:20,applicableServices:['dis_yikama']}),['dis_yikama','ic_temizlik','motor_yikama'],pricing,'otomobil'),{original:500,final:440,savings:60})
  assert.deepEqual(r.applyCampaign(camp({discountType:'fixed_amount',discountValue:100}),['dis_yikama','ic_temizlik'],pricing,'otomobil'),{original:500,final:400,savings:100})
  assert.deepEqual(r.applyCampaign(camp({discountType:'fixed_amount',discountValue:900,applicableServices:['ic_temizlik']}),['dis_yikama','ic_temizlik'],pricing,'otomobil'),{original:500,final:300,savings:200})
  assert.deepEqual(r.applyCampaign(camp({discountValue:50,maxDiscountAmount:40}),['dis_yikama'],pricing,'otomobil'),{original:300,final:260,savings:40})
  assert.deepEqual(r.applyCampaign(camp({discountValue:50,minOrderAmount:400}),['dis_yikama'],pricing,'otomobil'),{original:300,final:300,savings:0})
  assert.deepEqual(r.applyCampaign(camp({discountValue:50,applicableServices:['pasta_cila']}),['dis_yikama'],pricing,'otomobil'),{original:300,final:300,savings:0})
})
test('discounted card starting price uses exterior wash for a car and the best usable campaign',()=>{
  const pricing={dis_yikama:{otomobil:price(300),suv:price(350)},ic_dis_yikama:{otomobil:price(600)}}
  const first=camp({id:1,campaignType:'first_wash',discountValue:30}),loyal=camp({id:2,campaignType:'loyalty',discountValue:20,applicableServices:['dis_yikama'],loyaltyWashCount:5})
  const other=camp({id:3,campaignType:'first_wash',discountValue:20,applicableServices:['ic_dis_yikama']}),suv=camp({id:4,discountValue:90,applicableVehicleTypes:['suv']})
  assert.deepEqual(r.discountedStartingFrom(pricing,[first,loyal],11,null),{original:300,final:210})
  const used=r.campaignContext([{serviceId:11,totalWashes:9,availableRewards:1}])
  assert.deepEqual(r.discountedStartingFrom(pricing,[first,loyal],11,used),{original:300,final:240})
  const early=r.campaignContext([{serviceId:11,totalWashes:1}])
  assert.deepEqual(r.discountedStartingFrom(pricing,[first,loyal],11,early),{original:300,final:300})
  assert.deepEqual(r.discountedStartingFrom(pricing,[other,suv],11,null),{original:300,final:300})
  assert.equal(r.discountedStartingFrom(pricing,[],11,null),null)
  assert.equal(r.discountedStartingFrom({dis_yikama:{otomobil:price(300,false)}},[first],11,null),null)
  assert.equal(r.discountedStartingFrom(null,[first],11,null),null)
})
test('discount badge and campaign texts',()=>{
  const item=(o)=>({discountPercentage:0,discountAmount:0,campaignCount:1,campaigns:[],...o})
  assert.equal(r.discountBadge(item({discountType:'percentage',discountPercentage:20,campaignCount:2,campaigns:[camp({discountValue:20}),camp({discountValue:35})]})),'2 fırsat · en çok %35')
  assert.equal(r.discountBadge(item({discountType:'percentage',discountPercentage:15})),'%15 indirim')
  assert.equal(r.discountBadge(item({discountType:'fixed_amount',discountAmount:50,campaigns:[camp({discountType:'fixed_amount',discountValue:75})]})),'75,00 ₺ indirim')
  assert.equal(r.campaignTypeLabel('first_wash'),'İlk Yıkama Fırsatı');assert.equal(r.campaignTypeLabel('loyalty'),'Müdavim İndirimi');assert.equal(r.campaignTypeLabel('happy_hours'),'Fırsat Saati');assert.equal(r.campaignTypeLabel('vip_package'),'Hizmet İndirimi');assert.equal(r.campaignTypeLabel('x'),'Özel İndirim')
  assert.equal(r.discountText(camp({discountValue:20})),'%20');assert.equal(r.discountText(camp({discountType:'fixed_amount',discountValue:50})),'50,00 ₺')
  assert.equal(r.happyWindow(camp({campaignType:'happy_hours',happyHoursDays:['monday','tuesday'],happyHoursStart:'14:00:00.000',happyHoursEnd:'16:00:00.000'})),'Pzt, Sal 14:00-16:00')
  assert.equal(r.happyWindow(camp({campaignType:'happy_hours',happyHoursStart:'10:00',happyHoursEnd:'12:00'})),'Her gün 10:00-12:00')
  assert.equal(r.happyWindow(camp({campaignType:'happy_hours'})),null);assert.equal(r.happyWindow(camp({campaignType:'loyalty',happyHoursStart:'10:00'})),null)
  assert.equal(r.serviceNames(['dis_yikama','ic_dis_yikama']),'Dış Yıkama, İç + Dış Yıkama');assert.equal(r.serviceNames(undefined),'')
})
test('campaign rounds use fixed texts and fall back to the four types',()=>{
  assert.deepEqual(r.displayRounds([]).map(x=>[x.type,x.subtitle,x.campaignCount]),[['first_wash','İlk Yıkama',0],['loyalty','Müdavim',0],['happy_hours','Fırsat Saati',0],['vip_package','İndirimler',0]])
  assert.deepEqual(r.displayRounds([{id:'vip_package',type:'vip_package',label:'%',subtitle:'x',campaignCount:3}]),[{id:'vip_package',type:'vip_package',label:'İNDİRİM',subtitle:'İndirimler',campaignCount:3}])
})
const weather=(o)=>({temperature:15,humidity:50,windSpeed:10.4,weatherCode:3,isGoodForWash:true,precipitationProbability:0,washMessageTitle:'Yıkama Günü!',washMessageSubtitle:'Hava güzel',washButtonText:'',recommendedServices:[],forecast:[],...o})
test('weather: good weather keeps the server texts',()=>{
  const now=new Date(2026,11,19,12,0)
  assert.equal(r.washAdvice(weather({}),now),null)
  const card=r.weatherCard(weather({recommendedServices:['ic_temizlik','koku_giderme'],washButtonText:'İç Temizlik',precipitationProbability:25}),now)
  assert.deepEqual(card,{emoji:'☀️',temperature:'15°',title:'Yıkama Günü!',subtitle:'Hava güzel',button:'İç Temizlik',services:['ic_temizlik','koku_giderme'],humidity:'%50',wind:'10 km/s',precipitation:'%25 yağış'})
  assert.equal(r.weatherCard(weather({}),now).button,'Randevu Al');assert.equal(r.weatherCard(weather({}),now).precipitation,null);assert.deepEqual(r.weatherCard(weather({}),now).services,['dis_yikama'])
})
test('weather: bad weather points to the next good day or to interior cleaning',()=>{
  const now=new Date(2026,11,19,12,0) // Saturday
  const bad=(forecast)=>weather({isGoodForWash:false,precipitationProbability:80,weatherCode:63,forecast})
  assert.deepEqual(r.washAdvice(bad([{date:'2026-12-19',isGoodForWash:true},{date:'2026-12-20',isGoodForWash:true}]),now),{title:'Yarın Yıkama Günü!',subtitle:'Bugün yağış var, aracını yarın pırıl pırıl yap',button:'Randevu Al',services:['dis_yikama']})
  assert.deepEqual(r.washAdvice(bad([{date:'2026-12-20',isGoodForWash:false},{date:'2026-12-22',isGoodForWash:true}]),now),{title:'Salı Yıkama Günü!',subtitle:'Bugün yağış var, aracını salı pırıl pırıl yap',button:'Randevu Al',services:['dis_yikama']})
  assert.deepEqual(r.washAdvice(bad([{date:'2026-12-19',isGoodForWash:true},{date:'2026-12-20',isGoodForWash:false}]),now),{title:'İç Temizlik Zamanı!',subtitle:'Yağışlı günlerde nem ve çamur iç mekanı yıpratır',button:'İç Temizlik',services:['ic_temizlik']})
  const card=r.weatherCard(bad([]),now);assert.equal(card.title,'İç Temizlik Zamanı!');assert.deepEqual(card.services,['ic_temizlik']);assert.equal(card.emoji,'🌧️')
})
test('weather: service suggestion and emoji fallbacks',()=>{
  assert.deepEqual(r.recommendedServices(weather({temperature:2})),['dis_yikama','motor_yikama','jant_temizligi'])
  assert.deepEqual(r.recommendedServices(weather({weatherCode:63})),['detayli_temizlik']);assert.deepEqual(r.recommendedServices(weather({precipitationProbability:60})),['pasta_cila','dis_yikama'])
  assert.deepEqual(r.recommendedServices(weather({weatherCode:48})),['dis_yikama']);assert.deepEqual(r.recommendedServices(weather({temperature:33})),['pasta_cila','dis_yikama'])
  assert.deepEqual(r.recommendedServices(weather({humidity:74})),['ic_temizlik','koku_giderme']);assert.deepEqual(r.recommendedServices(weather({recommendedServices:['cam_filmi']})),['cam_filmi'])
  assert.equal(r.weatherEmoji(weather({temperature:-2})),'❄️');assert.equal(r.weatherEmoji(weather({temperature:5})),'🌡️');assert.equal(r.weatherEmoji(weather({isGoodForWash:false,weatherCode:45})),'🌫️')
  assert.equal(r.weatherEmoji(weather({isGoodForWash:false})),'📅');assert.equal(r.weatherEmoji(weather({humidity:74})),'💧');assert.equal(r.weatherEmoji(weather({temperature:11,humidity:74})),'💧')
})
test('review name is "Ad S." cut at 14 characters',()=>{
  assert.equal(r.reviewName('Tolga','berk'),'Tolga B.');assert.equal(r.reviewName('Ayşe',' ışık '),'Ayşe I.');assert.equal(r.reviewName('Ali','ince'),'Ali İ.')
  assert.equal(r.reviewName('Abdurrahmangazi','Yılmaz'),'Abdurrahmangaz…');assert.equal(r.reviewName('Muhammed Emin','Kaya'),'Muhammed Emin …');assert.equal(r.reviewName('Mehmet Akif','Öz'),'Mehmet Akif Ö.')
  assert.equal(r.reviewName('Tolga',''),'Tolga');assert.equal(r.reviewName('',''),'Kullanıcı');assert.equal(r.reviewName(null,undefined),'Kullanıcı')
})
test('review age text',()=>{
  const now=Date.parse('2026-12-19T12:00:00Z'),ago=(ms)=>r.reviewAge(new Date(now-ms).toISOString(),now),m=60000,h=60*m,d=24*h
  assert.equal(ago(5*m),'5 dk önce');assert.equal(ago(3*h),'3 saat önce');assert.equal(ago(30*h),'Dün');assert.equal(ago(4*d),'4 gün önce');assert.equal(ago(15*d),'2 hafta önce');assert.equal(ago(95*d),'3 ay önce')
})
const apt=(o)=>({id:1,ownerId:14,status:'Onaylandı',serviceType:'car_wash',serviceName:'S',serviceNames:[],vehicleLabel:null,matchedDate:[{date:'2026-12-19',timeSlot:'13:30-14:00'}],estimatedDuration:null,processStartedAt:null,estimatedCompletionTime:null,durationExtendedMinutes:0,vehicleReceivedAt:null,vehicleReadyAt:null,vehicleDelivered:false,customerClaimedDelivery:false,...o})
test('appointment time reads the first matched slot',()=>{
  assert.equal(r.appointmentTime([{date:'2026-12-19',timeSlot:'13:30-14:00'}]).getTime(),new Date(2026,11,19,13,30).getTime())
  assert.equal(r.appointmentTime({date:'2026-12-19T00:00:00.000Z'}).getTime(),new Date(2026,11,19,9,0).getTime())
  assert.equal(r.appointmentTime('[{"date":"2026-12-20","timeSlot":"08:00-08:30"}]').getTime(),new Date(2026,11,20,8,0).getTime())
  assert.equal(r.appointmentTime(null),null);assert.equal(r.appointmentTime([]),null);assert.equal(r.appointmentTime('x'),null)
})
test('live card list: own running car-wash appointments, most advanced first',()=>{
  const items=[apt({id:1,status:'Beklemede'}),apt({id:2,status:'Onaylandı',matchedDate:[{date:'2026-12-19',timeSlot:'14:30-15:00'}]}),apt({id:3,status:'Onaylandı'}),apt({id:4,status:'Araç Hazır'}),apt({id:5,status:'İşlem Başladı'}),apt({id:6,status:'Tarih Belirlendi'}),
    apt({id:7,status:'Tamamlandı'}),apt({id:8,ownerId:99,status:'Araç Hazır'}),apt({id:9,hidden:true}),apt({id:10,archived:true}),apt({id:11,serviceType:'industrial'}),apt({id:12,serviceType:null,carWashCategory:true,matchedDate:null}),apt({id:13,serviceType:'all',status:'İptal'})]
  assert.deepEqual(r.activeAppointments(items,'14').map(a=>a.id),[4,5,3,2,12,6,1])
  assert.deepEqual(r.activeAppointments(items,null),[]);assert.deepEqual(r.activeAppointments(items,99).map(a=>a.id),[8])
})
test('countdown text',()=>{
  assert.equal(r.clockText(0),'00:00');assert.equal(r.clockText(-5),'00:00');assert.equal(r.clockText(59999),'00:59');assert.equal(r.clockText(65000),'01:05')
  assert.equal(r.clockText(3600000),'1:00:00');assert.equal(r.clockText(3725000),'1:02:05');assert.equal(r.clockText(86400000+3725000),'1 gün 01:02:05');assert.equal(r.clockText(2*86400000+59000),'2 gün 00:00:59')
})
test('live card texts per status',()=>{
  const now=new Date(2026,11,19,12,0,0).getTime()
  assert.deepEqual(r.liveCard(apt({status:'Beklemede'}),now),{tone:'#E88D2A',badge:'ONAY BEKLENİYOR',timeLabel:'Bugün 13:30',message:'İşletme onaylayınca haber vereceğiz'})
  assert.deepEqual(r.liveCard(apt({status:'Tarih Belirlendi',matchedDate:[{date:'2026-12-20',timeSlot:'09:00-09:30'}]}),now),{tone:'#3B82F6',badge:'TARİH ÖNERİSİ',timeLabel:'Yarın 09:00',message:'İşletme yeni bir saat önerdi, yanıtla'})
  assert.deepEqual(r.liveCard(apt({}),now),{tone:'#4B83D1',badge:'YAKLAŞIYOR',timeLabel:'Bugün 13:30',message:'Randevun yaklaşıyor',countdown:{label:'Randevuna kalan',value:'1:30:00'}})
  assert.equal(r.liveCard(apt({matchedDate:[{date:'2026-12-23',timeSlot:'10:15-10:45'}]}),now).timeLabel,'23 Ara Çar 10:15')
  assert.equal(r.liveCard(apt({}),new Date(2026,11,19,13,30).getTime()).badge,'İŞLEM BEKLİYOR');assert.equal(r.liveCard(apt({}),new Date(2026,11,19,14,0).getTime()).message,'Randevu saatin geldi, aracını teslim et')
  assert.equal(r.liveCard(apt({customerClaimedDelivery:true}),now).badge,'ARAÇ İŞLETMEDE');assert.equal(r.liveCard(apt({vehicleDelivered:true}),now).countdown,undefined)
  const started=new Date(2026,11,19,11,45).toISOString()
  assert.deepEqual(r.liveCard(apt({status:'İşlem Başladı',processStartedAt:started,estimatedDuration:30,durationExtendedMinutes:10}),now),{tone:'#0EA5A5',badge:'İŞLEMDE',timeLabel:'Bitiş ~12:15',message:'Bitince haber vereceğiz',countdown:{label:'Bitişe kalan',value:'15:00'},extendedMinutes:10})
  const late=r.liveCard(apt({status:'İşlem Başladı',estimatedCompletionTime:new Date(2026,11,19,11,50).toISOString()}),now)
  assert.equal(late.message,'Birazdan hazır');assert.equal(late.countdown,undefined);assert.equal(late.timeLabel,'Bitiş ~11:50')
  const unknown=r.liveCard(apt({status:'İşlem Başladı'}),now);assert.equal(unknown.timeLabel,null);assert.equal(unknown.message,'Bitince haber vereceğiz');assert.equal(unknown.extendedMinutes,undefined)
  assert.deepEqual(r.liveCard(apt({status:'Araç Hazır',vehicleReadyAt:new Date(2026,11,19,11,28).toISOString()}),now),{tone:'#0EA5E9',badge:'ARAÇ HAZIR',timeLabel:'Hazır 11:28',message:'Aracın hazır, teslim alabilirsin'})
  assert.deepEqual(r.liveCard(apt({status:'Araç Hazır',vehicleReceivedAt:new Date(2026,11,19,11,40).toISOString()}),now),{tone:'#0EA5E9',badge:'TESLİM ALDIN',timeLabel:'Teslim 11:40',message:'Hizmeti onaylaman bekleniyor'})
})
const services=[{id:11,name:'Parlak Oto Yıkama',address:'Çorlu Merkez',keys:['dis_yikama','ic_temizlik']},{id:12,name:'Işıltı Oto Yıkama',address:'',keys:['dis_yikama','pasta_cila']},{id:13,name:'Temiz Oto',address:'Parlak Sokak',keys:[]}]
const campaigns=[{id:1,title:'İlk Yıkama Kampanyası',description:'İç dış yıkamada indirim',serviceName:'',applicable:['ic_dis_yikama'],serviceId:13},{id:2,title:'Müdavim',description:'',serviceName:'Parlak',applicable:[],serviceId:null},{id:3,title:'Cila günü',applicable:['pasta_cila'],serviceId:12}]
test('home search groups: wash services, businesses for signed-in users, campaigns',()=>{
  const a=r.searchHome('iç yıkama',services,campaigns,true)
  assert.deepEqual(a.categories.map(c=>c.id),['ic_dis_yikama','ic_temizlik']);assert.deepEqual(a.categories[1],{id:'ic_temizlik',title:'İç Temizlik',subtitle:'Oto Yıkama Hizmeti',href:'/servis-ara?hizmet=ic_temizlik'})
  assert.deepEqual(a.services,[{id:'11',title:'Parlak Oto Yıkama',subtitle:'İç Temizlik hizmeti sunar',href:'/servis-ara/11',image:undefined}])
  assert.deepEqual(a.campaigns.map(c=>[c.id,c.href]),[['1','/servis-ara/13'],['2','/firsatlar/indirimler']])
  const b=r.searchHome('parlak',services,campaigns,true)
  assert.deepEqual(b.categories,[]);assert.deepEqual(b.services.map(s=>[s.id,s.subtitle]),[['11','Çorlu Merkez'],['13','Parlak Sokak']]);assert.deepEqual(b.campaigns.map(c=>[c.id,c.subtitle]),[['2','Parlak']])
  assert.deepEqual(r.searchHome('parlak',services,campaigns,false).services,[])
  assert.deepEqual(r.searchHome('ışıltı',services,campaigns,true).services.map(s=>s.id),['12']);assert.deepEqual(r.searchHome('ISILTI oto',services,campaigns,true).services.map(s=>s.id),['12'])
  assert.deepEqual(r.searchHome('?!',services,campaigns,true),{categories:[],services:[],campaigns:[]})
  const c=r.searchHome('cila',services,campaigns,true)
  assert.deepEqual(c.categories.map(x=>x.id),['pasta_cila']);assert.deepEqual(c.services.map(s=>[s.id,s.subtitle]),[['12','Pasta/Cila hizmeti sunar']]);assert.deepEqual(c.campaigns.map(x=>x.id),['2','3'])
  assert.deepEqual(r.searchHome('   ',services,campaigns,true),{categories:[],services:[],campaigns:[]})
  assert.deepEqual(r.searchHome('zzzz',services,campaigns,true),{categories:[],services:[],campaigns:[]})
})
test('home search limits: 8 businesses, 5 campaigns',()=>{
  const many=Array.from({length:12},(_,i)=>({id:i+1,name:'Yıkama '+i,address:'',keys:[]}))
  const offers=Array.from({length:9},(_,i)=>({id:i+1,title:'Yıkama fırsatı '+i,applicable:['x'],serviceId:null}))
  const out=r.searchHome('yıkama',many,offers,true);assert.equal(out.services.length,8);assert.equal(out.campaigns.length,5)
})
test('broad wash searches name a service actually offered and keep address matches ahead of key hits',()=>{
  const rows=[
    {id:15,name:'Pırıl',address:'Konak',keys:['motor_yikama']},
    {id:16,name:'Güneş',address:'Yıkama Sokak',keys:[]},
    {id:15,name:'Pırıl',address:'Konak',keys:['motor_yikama']},
  ]
  const result=r.searchHome('yıkama',rows,[],true)
  assert.deepEqual(result.services.map(s=>[s.id,s.subtitle]),[['16','Yıkama Sokak'],['15','Motor Yıkama hizmeti sunar']])
  assert.deepEqual(r.searchHome('yıkama',rows,[],false).services,[])
})
test('gift wash bubble texts and remembered dismissal key',()=>{
  const info=r.loyaltyInfo({totalWashes:66,rewardsEarned:13,rewardsUsed:4,availableRewards:9,currentCycleWashes:1,targetWashes:5,washesUntilNextReward:4,progress:20,hasAvailableReward:true})
  assert.deepEqual(info,{currentWashes:1,targetWashes:5,totalWashes:66,availableRewards:9,progress:20,totalRewardsEarned:13,washesUntilReward:4,hasReward:true})
  assert.deepEqual(r.loyaltyBubble(info),{title:'9 hediye yıkama',subtitle:'Kullanmak için dokun',dismissKey:'reward:9'})
  const none=r.loyaltyInfo({totalWashes:7,targetWashes:5})
  assert.equal(none.currentWashes,2);assert.equal(none.progress,40);assert.equal(none.washesUntilReward,3);assert.equal(none.hasReward,false)
  assert.deepEqual(r.loyaltyBubble(none),{title:'Hediyeye 3 yıkama',subtitle:'2/5 tamamlandı',dismissKey:'progress:2/5'})
  assert.deepEqual(r.loyaltyInfo(null),{currentWashes:0,targetWashes:5,totalWashes:0,availableRewards:0,progress:0,totalRewardsEarned:0,washesUntilReward:5,hasReward:false})
})
test('connection error retry waits 4, 8, 15 and then 30 seconds',()=>{
  assert.deepEqual([0,1,2,3,4,9].map(r.retryDelay),[4000,8000,15000,30000,30000,30000])
  assert.equal(r.ERROR_TEXTS.network.title,'İnternet Bağlantısı Yok');assert.equal(r.ERROR_TEXTS.server.title,'Sunucuya Ulaşılamıyor');assert.equal(r.ERROR_TEXTS.unknown.title,'Bir Sorun Oluştu')
})
