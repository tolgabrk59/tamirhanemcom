const test=require('node:test')
const assert=require('node:assert/strict')
const {createRenderer}=require('./_render.cjs')
const {srcFile}=require('./_paths.cjs')
const out=createRenderer().load(srcFile('src/lib/businessRules'))
const {CAMPAIGN_TYPES,validateCampaign,campaignPayload,defaultCampaignDates,normalizePhone,formatPhoneDisplay,profilePayload,profileFieldPayload,workingHoursPayload,pricingPayload,pricingForAll,pricingWithout,mediaList,galleryAfterAdd,upperTr,parseAmount,amountText,amountInput}=out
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
test('discount value rules',()=>{assert.match(validateCampaign({...ok,discount_value:0},pricing,now),/Ge\u00e7erli bir indirim/);assert.match(validateCampaign({...ok,discount_value:101},pricing,now),/100/);assert.match(validateCampaign({...ok,discount_type:'fixed_amount',discount_value:50,services:['motor_yikama']},pricing,now),/fiyat tan\u0131ml\u0131/);assert.match(validateCampaign({...ok,discount_type:'fixed_amount',discount_value:300},pricing,now),/\(300,00 ₺\) d\u00fc\u015f\u00fck olmal\u0131/);assert.equal(validateCampaign({...ok,discount_type:'fixed_amount',discount_value:299},pricing,now),'')})
test('dates: not before today unless unchanged, end after start',()=>{assert.equal(validateCampaign({...ok,from:'2026-12-17',to:'2027-01-01'},pricing,now),'Ba\u015flang\u0131\u00e7 tarihi bug\u00fcnden \u00f6nce olamaz');assert.equal(validateCampaign({...ok,id:5,from:'2026-12-01',to:'2027-01-01',savedStart:'2026-12-01T00:00:00.000Z'},pricing,now),'');assert.equal(validateCampaign({...ok,to:'2026-12-18'},pricing,now),'Biti\u015f tarihi ba\u015flang\u0131\u00e7 tarihinden sonra olmal\u0131');assert.equal(validateCampaign({...ok,to:'2026-12-19'},pricing,now),'');assert.deepEqual(defaultCampaignDates(now),{from:'2026-12-18',to:'2027-01-17'})})
test('loyalty, happy hours and story rules',()=>{assert.match(validateCampaign({...ok,campaign_type:'loyalty',loyalty_count:'0'},pricing,now),/2 ile 10 aras\u0131nda/);assert.equal(validateCampaign({...ok,campaign_type:'loyalty',loyalty_count:'7'},pricing,now),'');assert.match(validateCampaign({...ok,campaign_type:'happy_hours'},pricing,now),/en az bir g\u00fcn/);assert.match(validateCampaign({...ok,campaign_type:'happy_hours',happy_days:['monday'],happy_end:'10:00'},pricing,now),/ba\u015flang\u0131\u00e7tan sonra/);assert.equal(validateCampaign({...ok,campaign_type:'happy_hours',happy_days:['monday']},pricing,now),'');assert.equal(validateCampaign({...ok,hasStory:false},pricing,now),'Story g\u00f6r\u00fcn\u00fcm\u00fc olu\u015fturun veya g\u00f6rsel y\u00fckleyin')})
test('payload mirrors the mobile campaignData object',()=>{const p=campaignPayload({...ok,campaign_type:'happy_hours',happy_days:['monday'],happy_start:'10:00:00.000',happy_end:'14:00',description:'  ',terms_conditions:' x '},pricing,7);assert.equal(p.service_id,7);assert.equal(p.campaign_type,'happy_hours');assert.equal(p.title,'\u0130LK YIKAMA');assert.equal(p.description,null);assert.equal(p.terms_conditions,'x');assert.equal(p.label,'SAAT');assert.equal(p.subtitle,'F\u0131rsat Saati');assert.equal(p.icon,'clock');assert.equal(p.gradient_start_color,'#11998e');assert.equal(p.gradient_end_color,'#38ef7d');assert.equal(p.is_active,true);assert.equal(p.start_date,new Date(2026,11,18).toISOString());assert.equal(p.end_date,new Date(2027,0,17).toISOString());assert.deepEqual(p.applicable_car_wash_services,['dis_yikama']);assert.equal(p.package_original_price,300);assert.equal(p.package_discount_price,240);assert.deepEqual(p.happy_hours_days,['monday']);assert.equal(p.happy_hours_start,'10:00:00.000');assert.equal(p.happy_hours_end,'14:00:00.000');assert.equal('loyalty_wash_count' in p,false)})
test('payload loyalty count and null prices',()=>{const p=campaignPayload({...ok,campaign_type:'loyalty',loyalty_count:'5',services:['motor_yikama']},pricing,7);assert.equal(p.loyalty_wash_count,5);assert.equal(p.package_original_price,null);assert.equal(p.package_discount_price,null);assert.equal(p.label,'SADAKAT');assert.equal('happy_hours_days' in p,false)})
test('phone normalisation',()=>{assert.equal(normalizePhone('532 123 45 67'),'905321234567');assert.equal(normalizePhone('0532 123 45 67'),'905321234567');assert.equal(normalizePhone('+90 532 123 45 67'),'905321234567');assert.equal(normalizePhone('123'),null);assert.equal(normalizePhone('5321234567890'),null)})
const profile={name:' A ',location:' Adres ',phone:'0532 123 45 67',latitude:'41.01',longitude:'28.97'}
test('general save: only the name is required; the rest is sent, or null',()=>{
  assert.deepEqual(profilePayload(profile),{name:'A',location:'Adres',phone:905321234567,latitude:41.01,longitude:28.97})
  assert.deepEqual(profilePayload({name:'A',location:'',phone:null,latitude:null,longitude:null}),{name:'A',location:'',phone:null,latitude:null,longitude:null})
  assert.equal(profilePayload({...profile,phone:'  '}).phone,null)
  assert.equal(profilePayload({...profile,phone:905321234567}).phone,905321234567)
  assert.throws(()=>profilePayload({...profile,name:' '}),/^Error: Servis adı boş olamaz\.$/)
  for(const phone of ['12','abc',0]) assert.throws(()=>profilePayload({...profile,phone}),/Geçerli bir telefon/)
})
// Mobile EditServiceProfile.tsx:386-398 sends price and rating with every save, but the backend owner filter drops both
// (service.js:6-13 SAHIP_DUZENLEYEBILIR has neither; update :47 keeps only the listed keys). Sending them would be a no-op
// today and could write a stale rating back if that filter ever changed, so the web leaves them out.
test('general save: price and rating are not sent, even when the caller hands them over',()=>{
  const full={name:'A',location:'Adres',phone:905321234567,latitude:41.01,longitude:28.97}
  assert.deepEqual(profilePayload({...profile,price:'150',rating:'4.5'}),full)
  assert.deepEqual(profilePayload({...profile,price:0,rating:4.6}),full)
  assert.equal('price' in profilePayload(profile),false);assert.equal('rating' in profilePayload(profile),false)
})
test('general save: coordinates go as a pair; 0 and texts are places, empty and impossible values are not',()=>{
  const place=(latitude,longitude)=>{const sent=profilePayload({...profile,latitude,longitude});return [sent.latitude,sent.longitude]}
  assert.deepEqual(place(0,0),[0,0])
  assert.deepEqual(place('0','29.5'),[0,29.5])
  assert.deepEqual(place(-90,180),[-90,180])
  for(const [lat,lng] of [['',''],[null,29],[41,undefined],['41',' '],[91,29],[41,-181],['41x','29'],[NaN,29],[Infinity,29]]) assert.deepEqual(place(lat,lng),[null,null],lat+' '+lng)
})
test('edit windows: one field each, with the strict rules',()=>{
  assert.deepEqual(profileFieldPayload('name',{name:' Yeni Ad '}),{name:'Yeni Ad'})
  assert.throws(()=>profileFieldPayload('name',{name:' '}),/Servis adı boş olamaz/)
  assert.deepEqual(profileFieldPayload('phone',{phone:'+90 532 123 45 67'}),{phone:905321234567})
  for(const phone of ['',null,'12']) assert.throws(()=>profileFieldPayload('phone',{phone}),/Geçerli bir telefon/)
  assert.deepEqual(profileFieldPayload('location',{location:' Yeni ',latitude:0,longitude:'29'}),{location:'Yeni',latitude:0,longitude:29})
  assert.throws(()=>profileFieldPayload('location',{location:' ',latitude:41,longitude:29}),/Adres boş olamaz/)
  assert.throws(()=>profileFieldPayload('location',{location:'Yeni',latitude:41,longitude:null}),/"Mevcut Konum" ya da "Haritadan Seç"/)
})
test('phone display like mobile',()=>{
  assert.equal(formatPhoneDisplay('905321234567'),'+90 532 123 45 67')
  assert.equal(formatPhoneDisplay(905321234567),'+90 532 123 45 67')
  assert.deepEqual([null,undefined,'','5321234567'].map(formatPhoneDisplay),['','','','5321234567'])
})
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

test('loyalty wash count: an integer from 2 to 10 (backend schema)',()=>{for(const n of ['1','11','2.5','5abc','0','-2',''])assert.equal(validateCampaign({...ok,campaign_type:'loyalty',loyalty_count:n},pricing,now),'M\u00fcdavim y\u0131kama say\u0131s\u0131 2 ile 10 aras\u0131nda tam say\u0131 olmal\u0131',n);for(const n of ['2','10',' 7 '])assert.equal(validateCampaign({...ok,campaign_type:'loyalty',loyalty_count:n},pricing,now),'',n)})
// One reading of a typed amount for the three screens (prices, service discounts, campaigns).
const AMOUNTS=[['1.500',1500],['1.500,00',1500],['12,5',12.5],['12.5',12.5],['1.234.567',1234567],['1.234.567,89',1234567.89],['12.345',12345],['12.345,',12345],
 ['250.5',250.5],['0.5',0.5],['12.50',12.5],['0.500',0.5],['1.2',1.2],['1234.5',1234.5],['1234.567',1234.567],['999.999',999999],['100.000',100000],['1000.000',1000],
 ['0',0],['00',0],['007',7],['500',500],['2500000',2500000],['1.000.000',1000000],['12.345.678,90',12345678.9],['0,5',0.5],['99,90',99.9],[' 500 ',500],['12,',12]]
const NOT_AMOUNTS=['',' ','-5','-250,5','5-','1,500.00','1,5,0','1,,5',',5','.5','5.','1.','1..5','1.2.3','1.23.456','1.5,2.0','12.34,5','0.500,00','01.500,00','1.5000,00','1.234.56',
 '250,5 TL','abc','1e3','+5','₺500','1 500','Infinity','NaN','9'.repeat(400)]
test('parseAmount: comma is the decimal mark; dots are thousands only as full groups of three after a first group that does not start with 0',()=>{
 for(const [typed,value] of AMOUNTS)assert.equal(parseAmount(typed),value,typed)
})
test('parseAmount: a text that is not an amount is null, never another number',()=>{
 for(const typed of NOT_AMOUNTS)assert.equal(parseAmount(typed),null,JSON.stringify(typed.slice(0,20)))
})
test('amountText: the field keeps the typed text, key by key the same as in one piece; only letters, spaces and signs no amount has are dropped',()=>{
 for(const typed of [...AMOUNTS.map(([text])=>text),...NOT_AMOUNTS,'1.234.567','0.500','1,500.00','-5']){
  let field=''
  for(const key of typed)field=amountText(field+key)
  assert.equal(field,amountText(typed),'key by key = pasted: '+typed.slice(0,20))
  assert.equal(amountText(field),field,'stable: '+typed.slice(0,20))
  assert.equal(parseAmount(field),parseAmount(amountText(typed)),typed.slice(0,20))
 }
 assert.deepEqual(['1.234.567','0.500','1,500.00','-5','250,5 TL','1 500 ₺','abc'].map(amountText),['1.234.567','0.500','1,500.00','-5','250,5','1500',''])
 assert.deepEqual(['1.234.567','0.500','1,500.00','-5'].map(text=>parseAmount(amountText(text))),[1234567,0.5,null,null],'the four reported texts')
})
test('amountInput: a saved amount comes back as the same number, with a comma so that 1.234 is not read as 1234',()=>{
 for(const saved of [0,7,250.5,1.234,1500,1500.5,99.9,1234567.89,12345,0.5,1000000,2500000.75])assert.equal(parseAmount(amountInput(saved)),saved,String(saved))
 assert.deepEqual([amountInput(1.234),amountInput('1500.00'),amountInput('20.50'),amountInput(null),amountInput(undefined),amountInput(''),amountInput('abc')],['1,234','1500','20,5','','','',''])
})
