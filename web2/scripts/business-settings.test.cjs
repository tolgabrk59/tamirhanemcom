const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/businessRules.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const out={}
new Function('exports',code)(out)
const {CAMPAIGN_TYPES,validateCampaign,campaignPayload,defaultCampaignDates,normalizePhone,profilePayload,workingHoursPayload,pricingPayload,pricingForAll,pricingWithout,mediaList,galleryAfterAdd,upperTr}=out
const now=new Date(2026,11,18,12,0,0).getTime()
const pricing={dis_yikama:{otomobil:{price:300,duration:30,active:true}},ic_temizlik:{otomobil:{price:0,duration:30,active:false},suv:{price:200,duration:40,active:true}},motor_yikama:{}}
const ok={id:0,campaign_type:'first_wash',title:'ilk yıkama',description:'',terms_conditions:'',discount_type:'percentage',discount_value:20,from:'2026-12-18',to:'2027-01-17',services:['dis_yikama'],loyalty_count:'5',happy_days:[],happy_start:'10:00',happy_end:'14:00',hasStory:true}

test('campaign types mirror the mobile list without discount',()=>{assert.deepEqual(CAMPAIGN_TYPES.map(t=>t[0]),['first_wash','loyalty','happy_hours','vip_package']);assert.equal(CAMPAIGN_TYPES[3][1],'Genel \u0130ndirim')})
test('valid campaign passes',()=>assert.equal(validateCampaign(ok,pricing,now),''))
test('title and description limits with turkish upper case',()=>{assert.equal(upperTr('ilk yıkama'),'\u0130LK YIKAMA');assert.equal(validateCampaign({...ok,title:'  '},pricing,now),'\u0130ndirim ba\u015fl\u0131\u011f\u0131 gerekli');assert.match(validateCampaign({...ok,title:'a'.repeat(36)},pricing,now),/35/);assert.match(validateCampaign({...ok,description:'a'.repeat(81)},pricing,now),/80/)})
test('service selection limit applies when adding, not when retaining existing services',()=>{
  assert.match(validateCampaign({...ok,services:[]},pricing,now),/en az bir hizmet/)
  for(const kind of ['first_wash','happy_hours','loyalty','discount']){
    assert.equal(out.canAddCampaignService(kind,2),true)
    assert.equal(out.canAddCampaignService(kind,3),false)
    assert.equal(out.canAddCampaignService(kind,4),false)
  }
  assert.equal(out.canAddCampaignService('vip_package',4),true)
  const services=['a','b','c','d']
  assert.equal(validateCampaign({...ok,services},pricing,now),'')
  assert.equal(validateCampaign({...ok,campaign_type:'vip_package',services},pricing,now),'')
})
test('campaign hours normalize existing values and preserve the supplied fallback',()=>{
  assert.equal(out.campaignTime('9:5:00','10:00'),'09:05')
  assert.equal(out.campaignTime('00:00:00.000','10:00'),'00:00')
  assert.equal(out.campaignTime(undefined,'14:00'),'14:00')
  assert.equal(out.campaignTime('99:77','10:00'),'10:00')
})
test('discount value rules',()=>{assert.match(validateCampaign({...ok,discount_value:0},pricing,now),/Ge\u00e7erli bir indirim/);assert.match(validateCampaign({...ok,discount_value:101},pricing,now),/100/);assert.match(validateCampaign({...ok,discount_type:'fixed_amount',discount_value:50,services:['motor_yikama']},pricing,now),/fiyat tan\u0131ml\u0131/);assert.match(validateCampaign({...ok,discount_type:'fixed_amount',discount_value:300},pricing,now),/300 TL\) d\u00fc\u015f\u00fck olmal\u0131/);assert.equal(validateCampaign({...ok,discount_type:'fixed_amount',discount_value:299},pricing,now),'')})
test('dates: not before today unless unchanged, end after start',()=>{assert.equal(validateCampaign({...ok,from:'2026-12-17',to:'2027-01-01'},pricing,now),'Ba\u015flang\u0131\u00e7 tarihi bug\u00fcnden \u00f6nce olamaz');assert.equal(validateCampaign({...ok,id:5,from:'2026-12-01',to:'2027-01-01',savedStart:'2026-12-01T00:00:00.000Z'},pricing,now),'');assert.equal(validateCampaign({...ok,to:'2026-12-18'},pricing,now),'Biti\u015f tarihi ba\u015flang\u0131\u00e7 tarihinden sonra olmal\u0131');assert.equal(validateCampaign({...ok,to:'2026-12-19'},pricing,now),'');assert.deepEqual(defaultCampaignDates(now),{from:'2026-12-18',to:'2027-01-17'})})
test('loyalty, happy hours and story rules',()=>{assert.match(validateCampaign({...ok,campaign_type:'loyalty',loyalty_count:'0'},pricing,now),/1 veya daha b\u00fcy\u00fck/);assert.equal(validateCampaign({...ok,campaign_type:'loyalty',loyalty_count:'7'},pricing,now),'');assert.match(validateCampaign({...ok,campaign_type:'happy_hours'},pricing,now),/en az bir g\u00fcn/);assert.match(validateCampaign({...ok,campaign_type:'happy_hours',happy_days:['monday'],happy_end:'10:00'},pricing,now),/ba\u015flang\u0131\u00e7tan sonra/);assert.equal(validateCampaign({...ok,campaign_type:'happy_hours',happy_days:['monday']},pricing,now),'');assert.equal(validateCampaign({...ok,hasStory:false},pricing,now),'Story g\u00f6r\u00fcn\u00fcm\u00fc olu\u015fturun veya g\u00f6rsel y\u00fckleyin')})
test('payload mirrors the mobile campaignData object',()=>{const p=campaignPayload({...ok,campaign_type:'happy_hours',happy_days:['monday'],happy_start:'10:00:00.000',happy_end:'14:00',description:'  ',terms_conditions:' x '},pricing,7);assert.equal(p.service_id,7);assert.equal(p.campaign_type,'happy_hours');assert.equal(p.title,'\u0130LK YIKAMA');assert.equal(p.description,null);assert.equal(p.terms_conditions,'x');assert.equal(p.label,'SAAT');assert.equal(p.subtitle,'F\u0131rsat Saati');assert.equal(p.icon,'clock');assert.equal(p.gradient_start_color,'#11998e');assert.equal(p.gradient_end_color,'#38ef7d');assert.equal(p.is_active,true);assert.equal(p.start_date,new Date(2026,11,18).toISOString());assert.equal(p.end_date,new Date(2027,0,17).toISOString());assert.deepEqual(p.applicable_car_wash_services,['dis_yikama']);assert.equal(p.package_original_price,300);assert.equal(p.package_discount_price,240);assert.deepEqual(p.happy_hours_days,['monday']);assert.equal(p.happy_hours_start,'10:00:00.000');assert.equal(p.happy_hours_end,'14:00:00.000');assert.equal('loyalty_wash_count' in p,false)})
test('payload loyalty count and null prices',()=>{const p=campaignPayload({...ok,campaign_type:'loyalty',loyalty_count:'5',services:['motor_yikama']},pricing,7);assert.equal(p.loyalty_wash_count,5);assert.equal(p.package_original_price,null);assert.equal(p.package_discount_price,null);assert.equal(p.label,'SADAKAT');assert.equal('happy_hours_days' in p,false)})
test('phone normalisation',()=>{assert.equal(normalizePhone('532 123 45 67'),'905321234567');assert.equal(normalizePhone('0532 123 45 67'),'905321234567');assert.equal(normalizePhone('+90 532 123 45 67'),'905321234567');assert.equal(normalizePhone('123'),null);assert.equal(normalizePhone('5321234567890'),null)})
test('profile payload sends integer phone and coordinates',()=>{const p=profilePayload({name:' A ',location:'Adres',phone:'0532 123 45 67',latitude:'41.01',longitude:'28.97'},{});assert.deepEqual(p,{name:'A',location:'Adres',phone:905321234567,latitude:41.01,longitude:28.97});assert.throws(()=>profilePayload({name:'A',location:'Adres',phone:'12',latitude:'',longitude:''},{}),/Ge\u00e7erli bir telefon/);assert.throws(()=>profilePayload({name:'',location:'Adres',phone:'5321234567',latitude:'',longitude:''},{}),/Servis ad\u0131/)})
test('address without coordinates is blocked unless unchanged with saved coordinates',()=>{assert.throws(()=>profilePayload({name:'A',location:'Yeni',phone:'5321234567',latitude:'',longitude:''},{location:'Eski',latitude:41,longitude:29}),/Konum gerekli/);assert.throws(()=>profilePayload({name:'A',location:'Eski',phone:'5321234567',latitude:'',longitude:''},{location:'Eski',latitude:null,longitude:null}),/Konum gerekli/);const p=profilePayload({name:'A',location:'Eski ',phone:'5321234567',latitude:'',longitude:''},{location:'Eski',latitude:41,longitude:29});assert.equal('latitude' in p,false);assert.equal(p.location,'Eski')})
const day=(key,open,close,closed=false)=>({key,label:key,open,close,closed})
test('working hours: one open day required, overnight allowed, equal rejected',()=>{assert.throws(()=>workingHoursPayload([day('monday','09:00','18:00',true)]),/En az bir g\u00fcn a\u00e7\u0131k/);assert.throws(()=>workingHoursPayload([day('monday','09:00','09:00')]),/ayn\u0131 olamaz/);assert.throws(()=>workingHoursPayload([day('monday','','18:00')]),/bi\u00e7imi ge\u00e7ersiz/);assert.deepEqual(workingHoursPayload([day('monday','22:00','01:00'),day('tuesday','09:00','18:00',true)]),{monday:{open:'22:00:00.000',close:'01:00:00.000',closed:false},tuesday:{open:null,close:null,closed:true}})})
test('pricing: active derived from price, duration default 30, min 1',()=>{const p=pricingPayload(pricing,[{type:'suv',key:'dis_yikama',price:'350',duration:''},{type:'suv',key:'motor_yikama',price:'0',duration:''},{type:'otomobil',key:'dis_yikama',price:'0',duration:'45'}]);assert.deepEqual(p.dis_yikama.suv,{price:350,duration:30,active:true});assert.deepEqual(p.dis_yikama.otomobil,{price:0,duration:45,active:false});assert.equal('suv' in p.motor_yikama,false);assert.deepEqual(p.ic_temizlik,pricing.ic_temizlik);assert.throws(()=>pricingPayload(pricing,[{type:'suv',key:'a',price:'10',duration:'0'}]),/1 dk/);assert.throws(()=>pricingPayload(pricing,[{type:'suv',key:'a',price:'-1',duration:'10'}]),/negatif/)})
test('apply otomobil price to all vehicle types and delete a service key',()=>{const types=['otomobil','suv','minibus','pickup'];const p=pricingForAll(pricing,'dis_yikama',types);for(const t of types)assert.deepEqual(p.dis_yikama[t],{price:300,duration:30,active:true});assert.throws(()=>pricingForAll(pricing,'ic_temizlik',types),/\u00d6nce otomobil/);assert.deepEqual(Object.keys(pricingWithout(pricing,'dis_yikama')),['ic_temizlik','motor_yikama'])})
test('media helpers read strapi shapes and cap gallery at 30',()=>{assert.deepEqual(mediaList({data:[{id:1,attributes:{url:'/a.jpg'}}]}).map(m=>m.id),[1]);assert.deepEqual(mediaList([{id:2,url:'/b.jpg'}]).map(m=>m.id),[2]);assert.deepEqual(mediaList({data:null}),[]);assert.deepEqual(galleryAfterAdd([{id:1},{id:2}],[3]),[1,2,3]);assert.throws(()=>galleryAfterAdd(Array.from({length:28},(_,i)=>({id:i+1})),[90,91,92]),/30/)})

test('campaign edits preserve both saved instants and display the local calendar day',()=>{
  const start=new Date(2026,11,1,0,10).toISOString()
  const end=new Date(2027,0,2,23,45).toISOString()
  const input={...ok,id:71,from:'2026-12-01',to:'2027-01-02',savedStart:start,savedEnd:end}
  assert.equal(out.campaignDay(start),input.from)
  assert.equal(out.campaignDay(end),input.to)
  assert.equal(out.campaignDay('2027-01-02'),input.to)
  assert.equal(validateCampaign(input,pricing,now),'')
  const data=campaignPayload(input,pricing,12)
  assert.equal(data.start_date,start)
  assert.equal(data.end_date,end)
  const changed=campaignPayload({...input,to:'2027-01-03'},pricing,12)
  assert.equal(changed.start_date,start)
  assert.equal(changed.end_date,new Date(2027,0,3).toISOString())
})

test('inactive status takes precedence over expiration as on mobile',()=>{
 const c={is_active:true,end_date:new Date(now).toISOString()}
 assert.equal(out.campaignStatus(c,now),'Aktif')
 assert.equal(out.campaignStatus(c,now+1),'Süresi Doldu')
 assert.equal(out.campaignStatus({...c,is_active:false},now+1),'Pasif')
})

test('apply uses the edited car price and duration without saving other service drafts',()=>{
  const draft={'otomobil.dis_yikama':{price:'425',duration:'45'},'suv.dis_yikama':{price:'999'},'suv.ic_temizlik':{price:'280'}}
  const template=out.editedPricing(pricing,draft,{},'otomobil.dis_yikama')
  const copied=pricingForAll(template,'dis_yikama',['otomobil','suv','minibus','pickup'])
  for(const item of Object.values(copied.dis_yikama))assert.deepEqual(item,{price:425,duration:45,active:true})
  assert.equal(copied.ic_temizlik.suv.price,200)
  const remaining=out.withoutServiceDraft(draft,'dis_yikama')
  const saved=out.editedPricing(pricingWithout(copied,'dis_yikama'),remaining,{})
  assert.equal(saved.ic_temizlik.suv.price,280)
  assert.equal(saved.dis_yikama,undefined)
  assert.equal(pricing.dis_yikama.otomobil.price,300)
})
test('row edits reject invalid price and fractional duration',()=>{
  for(const value of [{price:'Infinity'},{duration:'1.5'}])assert.throws(()=>out.editedPricing(pricing,{'otomobil.dis_yikama':value},{}))
})
