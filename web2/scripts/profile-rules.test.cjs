const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/profileRules.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const out={}
new Function('exports',code)(out)
const {GENDERS,FUEL_TYPES,phoneDigits,isMobilePhone,phoneChanged,profileError,profilePayload,avatarError,canonicalPlate,vehicleError,ownPlateDuplicate,vehiclePayload}=out
const person={name:'Ay\u015fe',surname:'Y\u0131lmaz',phone:'5321234567',adress:' Ankara ',birthDate:'1990-05-04',gender:'Kad\u0131n'}
const car={brand:'Fiat',model:'Egea',year:'2020',plate:'34 abc 123',mileage:'50000',fuelType:'Benzin&LPG'}

test('gender and fuel lists match the mobile app',()=>{assert.deepEqual(GENDERS,['Kad\u0131n','Erkek','Di\u011fer']);assert.deepEqual(FUEL_TYPES,['Benzin','Benzin&LPG','Dizel','Hibrit','Elektrik'])})
test('phone is compared on its last ten digits',()=>{assert.equal(phoneDigits('+90 (532) 123 45 67'),'5321234567');assert.equal(phoneChanged('05321234567','+905321234567'),false);assert.equal(phoneChanged('5321234568','5321234567'),true);assert.equal(isMobilePhone('0532 123 45 67'),true);assert.equal(isMobilePhone('2121234567'),false);assert.equal(isMobilePhone('532123456'),false)})
test('name and surname are required',()=>{assert.equal(profileError(person),null);for(const patch of [{name:''},{name:'   '},{surname:''},{surname:undefined}])assert.equal(profileError({...person,...patch}),'Ad ve soyad alanlar\u0131 zorunludur.')})
test('gender outside the Strapi enum is rejected, empty is allowed',()=>{assert.match(profileError({...person,gender:'Belirtmek istemiyorum'}),/cinsiyet/);assert.equal(profileError({...person,gender:''}),null);for(const gender of GENDERS)assert.equal(profileError({...person,gender}),null)})
test('birth date must be an ISO date when given',()=>{assert.match(profileError({...person,birthDate:'04.05.1990'}),/do\u011fum tarihi/);assert.equal(profileError({...person,birthDate:''}),null)})
test('a changed phone must be a Turkish mobile number, an unchanged one is left alone',()=>{assert.match(profileError({...person,phone:'2121234567'},'5321234567'),/5XX/);assert.equal(profileError({...person,phone:'0212 123'},'0212 123'),null);assert.equal(profileError({...person,phone:'5321234568'},'5321234567'),null);assert.equal(profileError({...person,phone:''},'5321234567'),null)})
test('profile payload carries fullName and trimmed fields',()=>{assert.deepEqual(profilePayload({...person,name:' Ay\u015fe ',gender:'',birthDate:''}),{fullName:'Ay\u015fe Y\u0131lmaz',name:'Ay\u015fe',surname:'Y\u0131lmaz',phone:'5321234567',adress:'Ankara',birthDate:null,gender:null})})
test('avatar accepts JPEG, PNG and WebP up to 5 MB',()=>{for(const type of ['image/jpeg','image/png','image/webp'])assert.equal(avatarError({type,size:5*1024*1024}),null);assert.ok(avatarError({type:'image/gif',size:10}));assert.ok(avatarError({type:'image/png',size:5*1024*1024+1}));assert.ok(avatarError({type:'image/png',size:0}));assert.ok(avatarError(null))})
test('plate is compared without spaces, dashes and case',()=>{assert.equal(canonicalPlate(' 34 abc-123 '),'34ABC123');assert.equal(canonicalPlate(null),'')})
test('vehicle requires brand, model, year, plate, mileage and fuel type',()=>{assert.equal(vehicleError(car),null);for(const key of ['brand','model','year','plate','mileage','fuelType'])assert.equal(vehicleError({...car,[key]:''}),'L\u00fctfen t\u00fcm zorunlu alanlar\u0131 doldurunuz.')})
test('fuel type outside the mobile list counts as missing',()=>{assert.equal(vehicleError({...car,fuelType:'LPG'}),'L\u00fctfen t\u00fcm zorunlu alanlar\u0131 doldurunuz.');for(const fuelType of FUEL_TYPES)assert.equal(vehicleError({...car,fuelType}),null)})
test('vehicle numbers and dates are checked',()=>{assert.match(vehicleError({...car,mileage:'-5'}),/Kilometre/);assert.match(vehicleError({...car,mileage:'12.5'}),/Kilometre/);assert.equal(vehicleError({...car,mileage:0}),null);assert.match(vehicleError({...car,last_maintenance_mileage:'abc'}),/Son bak\u0131m/);assert.match(vehicleError({...car,inspection_date:'18.12.2026'}),/muayene/);assert.match(vehicleError({...car,year:'1800'}),/model y\u0131l\u0131/);assert.equal(vehicleError({...car,year:2020,mileage:50000,last_maintenance_mileage:40000,inspection_date:'2027-01-15'}),null)})
test('own duplicate plate ignores the vehicle being edited',()=>{const list=[{id:1,plate:'34ABC123'},{id:2,plate:'06 XY 45'}];assert.equal(ownPlateDuplicate('34 abc 123',list),true);assert.equal(ownPlateDuplicate('34 abc 123',list,1),false);assert.equal(ownPlateDuplicate('06-xy-45',list,'1'),true);assert.equal(ownPlateDuplicate('35ABC123',list),false);assert.equal(ownPlateDuplicate('',list),false)})
test('create payload uses the mobile field names only',()=>{assert.deepEqual(vehiclePayload({...car,paket:' 1.4 Fire ',last_maintenance_mileage:'',inspection_date:'2027-01-15'},false),{brand:'Fiat',model:'Egea',paket:'1.4 Fire',year:2020,plate:'34 ABC 123',mileage:50000,last_maintenance_mileage:0,inspection_date:'2027-01-15',fuelType:'Benzin&LPG',chassisNumber:null,countryCode:'TR',isForeign:false})})
test('update payload leaves country fields out, like the mobile app',()=>{const p=vehiclePayload({...car,last_maintenance_mileage:'45000',countryCode:'DE',isForeign:true},true);assert.equal('countryCode' in p,false);assert.equal('isForeign' in p,false);assert.equal(p.last_maintenance_mileage,45000);assert.equal(p.paket,null);assert.equal(p.inspection_date,null);for(const key of ['make','licensePlate','color','transmission','vin'])assert.equal(key in p,false)})
test('create payload keeps a foreign vehicle country',()=>{const p=vehiclePayload({...car,countryCode:'DE',isForeign:true},false);assert.equal(p.countryCode,'DE');assert.equal(p.isForeign,true)})
test('VIN is optional, trimmed, at most 17 characters and sent as chassisNumber on create and update',()=>{assert.equal(vehiclePayload({...car,chassisNumber:' WVWZZZ1JZXW000001 '},false).chassisNumber,'WVWZZZ1JZXW000001');assert.equal(vehiclePayload({...car,chassisNumber:'abc'},true).chassisNumber,'abc');assert.equal(vehiclePayload({...car,chassisNumber:'  '},true).chassisNumber,null);assert.equal(vehicleError({...car,chassisNumber:'WVWZZZ1JZXW000001'}),null);assert.match(vehicleError({...car,chassisNumber:'WVWZZZ1JZXW0000012'}),/17/)})
test('country code must be two capital letters when given',()=>{assert.equal(vehicleError({...car,countryCode:'DE'}),null);assert.equal(vehicleError({...car,countryCode:''}),null);assert.match(vehicleError({...car,countryCode:'de1'}),/\u00fclke/)})

test('garage plate comparison uses Turkish casing and skips the edited vehicle', () => {
  const vehicles = [{id: 12, plate: '34\u0130BC123'}]
  assert.equal(out.garagePlateUpper('i \u0131'), '\u0130 I')
  assert.equal(ownPlateDuplicate('34 ibc-123', vehicles), true)
  assert.equal(ownPlateDuplicate('34 \u0131bc-123', vehicles), false)
  assert.equal(ownPlateDuplicate('34 ibc-123', vehicles, 12), false)
  assert.equal(vehiclePayload({...car, plate: out.garagePlateUpper('34ibc123')}, true).plate, vehicles[0].plate)
})
