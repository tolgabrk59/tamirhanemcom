const { appPath, srcPath, srcFile } = require('./_paths.cjs')
// /api/services/search filters a service type by the service's real type (service_type, attached
// category_type) and only then by category name; industrial must neither vanish nor leak other businesses.
// Run: node --test scripts/industrial-search.test.cjs
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const {NextRequest}=require('next/server')
const js=new Map()
function load(file,fetch){
  if(!js.has(file))js.set(file,ts.transpileModule(fs.readFileSync(srcFile(file),'utf8'),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},
  }).outputText)
  const resolve=name=>name.startsWith('.')?load(path.join(path.dirname(file), name),fetch):
    name.startsWith('@/')?load(srcPath('src/'+name.slice(2)),fetch):require(name)
  const out={}
  new Function('exports','require','fetch','process',js.get(file))(out,resolve,fetch,{env:{STRAPI_API_URL:'https://fixture.invalid/api'}})
  return out
}

// Strapi v4 rows: every real-type combination a service can carry.
const cat=(id,name,category_type)=>({id,attributes:{name,category_type}})
// Exact shape of scripts/industrial-search.browser.cjs: every row has an explicit service_type and
// its categories carry only a name (no category_type). `type` defaults to industrial there.
const browserRow=b=>({id:b.id,attributes:{name:b.name,location:'Çorlu',district:'Çorlu',city:'Tekirdağ',service_type:b.type||'industrial',
  categories:{data:[{id:b.category.id,attributes:{name:b.category.name}}]},
  ...(b.pricing?{car_wash_pricing:{dis_yikama:{otomobil:{active:true,price:200,duration:25}}}}:{})}})
const BROWSER=[...[
  {id:501,name:'Çorlu Oto Elektrik Ustası',category:{id:11,name:'Oto Elektrik'}},
  {id:502,name:'Mekanik Atölyesi',category:{id:12,name:'Mekanik'}},
  {id:503,name:'Kaporta Boya Merkezi',category:{id:13,name:'Kaporta'}},
].map(b=>browserRow(b)),...[
  {id:601,name:'Parlak Oto Yıkama',type:'car_wash',category:{id:3142,name:'Oto Yıkama'},pricing:true},
  {id:602,name:'Yol Yardım Çekici',type:'roadside',category:{id:21,name:'Çekici'}},
  {id:603,name:'Güvenli Araç Kiralama',type:'car_rental',category:{id:22,name:'Araç Kiralama'}},
  {id:604,name:'Güven Sigorta Acentesi',type:'insurance',category:{id:23,name:'Sigorta'}},
].map(b=>browserRow(b))]
const rows=[
  {id:1,attributes:{name:'Oto Sanayi Ustası',service_type:'industrial',city:'İstanbul',categories:{data:[cat(10,'Motor Bakım',null)]}}},
  {id:2,attributes:{name:'Genel Servis',categories:{data:[]}}},                                   // no type anywhere → general Oto Servis
  {id:3,attributes:{name:'Parlak Yıkama',service_type:'car_wash',categories:{data:[cat(3142,'Oto Yıkama','car_wash')]}}},
  {id:4,attributes:{name:'İç Temizlik Merkezi',car_wash_pricing:{ic:{price:100}},categories:{data:[cat(11,'İç Temizlik','car_wash')]}}},
  {id:5,attributes:{name:'Kiralık Araç',service_type:'car_rental',categories:{data:[cat(12,'Araç Kiralama','car_rental')]}}},
  {id:6,attributes:{name:'Yol Yardım 7/24',service_type:'roadside'}},                              // typed, no category name to match
  {id:7,attributes:{name:'Güvende Acente',categories:{data:[cat(13,'Kasko','insurance')]}}},
  {id:8,attributes:{name:'Her İş Olan',service_type:'all',categories:{data:[cat(14,'Oto Yıkama','car_wash')]}}},
  {id:9,attributes:{name:'Kaporta Sanayi',categories:{data:[cat(15,'Kaporta Tamir',null)]}}},
  // A wash business whose only category name looks industrial: keywords must not override its type.
  {id:10,attributes:{name:'Yıkama ve Motor Bakım',service_type:'car_wash',car_wash_pricing:{dis:{}},categories:{data:[{id:16,attributes:{name:'Motor Bakım'}}]}}},
  // A category typed 'all' (no service_type) belongs to every main type, like the mobile filter.
  {id:21,attributes:{name:'Her Türlü İş Merkezi',categories:{data:[{id:51,attributes:{name:'Her Türlü İş',category_type:'all'}}]}}},
  // No explicit type, name-only categories: classified by the name, never defaulted to industrial.
  {id:11,attributes:{name:'Hızır Çekici',categories:{data:[{id:21,attributes:{name:'Çekici'}}]}}},          // → roadside
  {id:13,attributes:{name:'Usta Klimacı',categories:{data:[{id:24,attributes:{name:'Klima Gazı'}}]}}},        // no other-type name → Oto Servis (same as /api/categories)
  {id:14,attributes:{name:'Kapısız Yıkama',car_wash_pricing:{dis:{}},categories:{data:[{id:25,attributes:{name:'Hızlı Parlatıcı'}}]}}}, // wash-priced, unclassifiable name → car_wash only
  // Explicit type, no categories at all: must survive a second search that carries category names.
  {id:12,attributes:{name:'Yol Yardım Santral',service_type:'roadside'}},
  // A category that exists under two main types (home link /servis-ara?kategori=Periyodik+Bakım has no tip).
  {id:15,attributes:{name:'Periyodik Bakım Servisi',service_type:'industrial',categories:{data:[{id:31,attributes:{name:'Periyodik Bakım'}}]}}},
  {id:16,attributes:{name:'Yıkama ve Bakım',service_type:'car_wash',categories:{data:[{id:31,attributes:{name:'Periyodik Bakım'}}]}}},
  // Place matching: "Çan" is a district of Çanakkale and must not match "Çanakkale" in any other field.
  {id:17,attributes:{name:'Biga Oto Servis',service_type:'industrial',city:'Çanakkale',district:'Biga',address:'Biga/Çanakkale'}},
  {id:18,attributes:{name:'Çan Tamirhane',service_type:'industrial',city:'Çanakkale',district:'Çan'}},
  {id:19,attributes:{name:'Sahil Oto Servis',service_type:'industrial',address:'Biga Sahil Yolu Çanakkale'}},   // no city/district fields
  {id:20,attributes:{name:'Köy Ustası',service_type:'industrial',address:'Çan köyü merkez, Çanakkale'}},       // no city/district fields
  // Live shape (ids 2, 5, 6 of the production list): untyped, name-only categories, mixed trades.
  {id:202,attributes:{name:'Usta Sanayi Sitesi No 2',categories:{data:[{id:41,attributes:{name:'Motor Onarımı'}},{id:42,attributes:{name:'Periyodik Bakım'}}]}}},
  {id:205,attributes:{name:'Yıldız Oto Tamir No 5',categories:{data:[{id:41,attributes:{name:'Motor Onarımı'}},{id:42,attributes:{name:'Periyodik Bakım'}},{id:21,attributes:{name:'Çekici'}}]}}},
  {id:206,attributes:{name:'Boğaz Oto Servis No 6',categories:{data:[{id:41,attributes:{name:'Motor Onarımı'}},{id:42,attributes:{name:'Periyodik Bakım'}},{id:21,attributes:{name:'Çekici'}}]}}},
  // Live null category_type Oto Servis categories on untyped providers: the page offers them under
  // Oto Servis, so the API must return their providers there too (and on a category-only link).
  {id:3126,attributes:{name:'Yağ Ustası',categories:{data:[cat(3126,'Yağ Değişimi',null)]}}},
  {id:3135,attributes:{name:'Direksiyon Servisi',categories:{data:[cat(3135,'Süspansiyon ve Direksiyon',null)]}}},
  {id:3143,attributes:{name:'Tuning Atölyesi',categories:{data:[cat(3143,'Aksesuar ve Modifikasyon',null)]}}},
  {id:3146,attributes:{name:'Turbo Merkez',categories:{data:[cat(3146,'Turbo ve Performans',null),cat(3126,'Yağ Değişimi',null)]}}},
  // Uncategorized and untyped, but it has a wash price list: a wash business, never an Oto Servis.
  {id:22,attributes:{name:'Kapısız Yıkama',car_wash_pricing:{dis:{otomobil:{active:true,price:200}}}}},
  ...BROWSER,
]
const calls=[]
const fetch=async url=>{
  calls.push(String(url))
  return {ok:true,json:async()=>({data:rows})}
}
const {GET}=load(appPath('api/services/search/route'),fetch)
// Evaluates a TypeScript statement list captured from a source file as a function body.
function evalTS(body,args){
  const js=ts.transpileModule('function __f('+args.join(',')+'){'+body+'}',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText
  return new Function(js+';return __f')()
}
const INDUSTRIAL=[1,2,8,9,13,15,17,18,19,20,21,202,205,206,501,502,503,3126,3135,3143,3146]
const ROADSIDE=[6,8,11,12,21,205,206,602]
const ALL_MODES={car_wash:[3,4,8,10,14,16,21,22,601],roadside:ROADSIDE,car_rental:[5,8,21,603],insurance:[7,8,21,604],industrial:INDUSTRIAL}
const search=async query=>{
  const res=await GET(new NextRequest('https://web.invalid/api/services/search?'+query))
  assert.equal(res.status,200)
  const json=await res.json()
  assert.equal(json.success,true)
  return json.data.map(s=>s.id).sort((a,b)=>a-b)
}

test('industrial with no category names (first search before /api/categories): real types only, nothing leaks',async()=>{
  assert.deepEqual(await search('categoryType=industrial'),INDUSTRIAL)
  assert.ok(calls.at(-1).includes('populate[1]=categories')&&calls.at(-1).includes('sort=rating:desc'))
})
test('industrial with late category names: named match OR real type, wash/rental/roadside/insurance stay out',async()=>{
  assert.deepEqual(await search('categoryType=industrial&categories=' + encodeURIComponent('Motor Bakım,Motor,Kaporta')),INDUSTRIAL)
  assert.deepEqual(await search('categoryType=industrial&categories=' + encodeURIComponent('Oto Yıkama')),INDUSTRIAL,'a wash category name never pulls wash businesses into industrial')
})
test('industrial keeps city/district/q filters and never bypasses them',async()=>{
  assert.deepEqual(await search('categoryType=industrial&city=İstanbul'),[1])
  assert.deepEqual(await search('categoryType=industrial&q=kaporta'),[9,503])
  assert.deepEqual(await search('categoryType=industrial&city=Ankara'),[])
})
test('other modes keep their behaviour and gain the real type where no category name matched',async()=>{
  assert.deepEqual(await search('categoryType=car_wash'),ALL_MODES.car_wash)
  assert.deepEqual(await search('categoryType=car_rental'),ALL_MODES.car_rental)
  assert.deepEqual(await search('categoryType=insurance'),ALL_MODES.insurance)
  assert.deepEqual(await search('categoryType=roadside'),ROADSIDE,'first search, no names: name-only "Çekici" is roadside, not industrial')
  assert.deepEqual(await search('categoryType=car_wash&categories=' + encodeURIComponent('İç Temizlik,Oto Yıkama')),ALL_MODES.car_wash,'the automatic names list never narrows a main-type match')
})
test('first search (no names): untyped name-only categories are classified by the shared rule, wash-priced provider stays out, uncategorized general service stays industrial',async()=>{
  assert.deepEqual(await search('categoryType=industrial'),INDUSTRIAL,'a name-only "Çekici" and a wash-priced provider are not industrial; "Klima Gazı" is an Oto Servis category')
  for (const id of [11,14]) assert.ok(!INDUSTRIAL.includes(id))
  assert.deepEqual(await search('categoryType=industrial&q=klima'),[13])
  assert.deepEqual(await search('categoryType=roadside'),ROADSIDE)
})
test('second search (category names sent): explicit type wins, categoryless typed providers survive, other filters kept',async()=>{
  assert.deepEqual(await search('categoryType=roadside&categories=' + encodeURIComponent('Çekici,Yol Yardım')),ROADSIDE,'explicit roadside providers without categories are not dropped by the names list')
  assert.deepEqual(await search('categoryType=car_rental&categories=' + encodeURIComponent('Araç Kiralama')),ALL_MODES.car_rental)
  assert.deepEqual(await search('categoryType=insurance&categories=' + encodeURIComponent('Sigorta,Kasko')),ALL_MODES.insurance)
  assert.deepEqual(await search('categoryType=car_wash&categories=' + encodeURIComponent('Oto Yıkama')),ALL_MODES.car_wash,'the automatic names list never narrows a main-type match')
  assert.deepEqual(await search('categoryType=roadside&categories=' + encodeURIComponent('Çekici,Yol Yardım')+'&city=Ankara'),[])
  assert.deepEqual(await search('categoryType=roadside&categories=' + encodeURIComponent('Yol Yardım')),ROADSIDE,'an incomplete automatic list ("Yol Yardım" only) keeps the "Çekici"-named and the categoryless providers')
  assert.deepEqual(await search('categoryType=industrial&category=Kaporta'),[9,503],'an explicit subcategory is applied as before')
  assert.deepEqual(await search('categoryType=industrial&category=' + encodeURIComponent('Motor Bakım')),[1],'explicit subcategory ∩ main type: the car_wash business named "Motor Bakım" (10) is excluded')
  assert.deepEqual(await search('category=' + encodeURIComponent('Motor Bakım')),[1,10],'categories-only legacy filter still matches by name')
  assert.deepEqual(await search('category=Kaporta'),[9,503])
  assert.deepEqual(await search('categoryType=roadside&category=' + encodeURIComponent('Motor Bakım')),[])
  assert.deepEqual(await search('categoryType=industrial&categories=' + encodeURIComponent('Klima Gazı,Çekici,Oto Yıkama')),INDUSTRIAL,'ambiguous and other-type names never widen industrial')
})
test('browser fixture shape (name-only categories, explicit service_type): industrial 501–503 only, never 601–604',async()=>{
  assert.deepEqual(await search('categoryType=industrial&sirala=puan'),INDUSTRIAL)
  assert.deepEqual(await search('categoryType=industrial&city=Tekirdağ'),[501,502,503])
  assert.deepEqual(await search('categoryType=industrial&categories=' + encodeURIComponent('Oto Elektrik,Mekanik,Kaporta,Oto Yıkama,Çekici,Araç Kiralama,Sigorta')),INDUSTRIAL,'every category name sent, including the other types\' names: they still stay out')
})
test('no type, unknown type, wash and nearby lists are untouched',async()=>{
  const ALL=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,202,205,206,501,502,503,601,602,603,604,3126,3135,3143,3146]
  assert.deepEqual(await search(''),ALL)
  assert.deepEqual(await search('categoryType=foo'),[],'an unknown type never returns everything')
  assert.deepEqual(await search('categoryType=car_wash'),ALL_MODES.car_wash,'an uncategorized untyped provider with a valid wash price is car_wash')
  assert.ok(!INDUSTRIAL.includes(22))
  const wash=await search('wash=1&vehicleType=otomobil&categoryType=industrial')
  assert.ok(calls.at(-1).includes('/services/car-wash?vehicleType=otomobil'))
  assert.ok(!wash.includes(1)&&!wash.includes(5)&&!wash.includes(6),'mobile wash list keeps its own service_type rule')
  const nearby=await search('categoryType=car_wash&catalog=nearby')
  assert.ok(calls.at(-1).includes('filters[categories][id][$eq]=3142'))
  assert.deepEqual(nearby,ALL,'the nearby list applies no type filter of its own')
})
test('category-only links: the page invents no type; the API keeps the legacy name filter and intersects only when a type is sent',async()=>{
  // The init rule is evaluated from the page source, not retyped here.
  const page=fs.readFileSync(appPath('servis-ara/page.tsx'),'utf8')
  const expr=page.match(/const initialCategoryType = (\(\(\) => \{[\s\S]*?\n  \}\)\(\))/)
  assert.ok(expr,'initialCategoryType is a pure expression over searchParams')
  const initial=new Function('searchParams','return '+expr[1])
  const sp=params=>({get:k=>params[k] ?? null})
  assert.equal(initial(sp({})),'car_wash','bare page keeps the wash default')
  assert.equal(initial(sp({kategori:'Periyodik Bakım'})),'','category-only link: blank type, nothing artificial')
  assert.equal(initial(sp({kategori:'Periyodik Bakım',tip:'all'})),'','explicit all stays all')
  assert.equal(initial(sp({kategori:'Periyodik Bakım',tip:'industrial'})),'industrial','explicit type + category is preserved')
  assert.equal(initial(sp({tip:'roadside'})),'roadside')
  assert.equal(initial(sp({kategori:''})),'car_wash','an empty kategori is not a category link')
  assert.equal(initial(sp({q:'Periyodik'})),'','a free-text link names no type: no forced car_wash')
  assert.equal(initial(sp({q:'Periyodik',tip:'industrial'})),'industrial','explicit type with q is kept')
  assert.equal(initial(sp({q:'motor',hizmet:'ic_temizlik'})),'car_wash','a wash service link stays wash')
  assert.equal(initial(sp({q:'',kategori:''})),'car_wash')
  assert.ok(page.includes("if (selectedCategoryType) params.set('categoryType', selectedCategoryType)"),'a blank type sends no categoryType with the category')
  assert.match(page,/disabled=\{!selectedCategoryType && !selectedCategory\}/,'the retained category stays clearable')
  assert.match(page,/selectedCategory && !filteredCategories\.some\(\(cat\) => cat\.name === selectedCategory\) && \(\s*<option value=\{selectedCategory\}>/,'a category outside the loaded list stays visible')
  assert.ok(page.includes("setSelectedCategoryType(e.target.value)\n                    setSelectedCategory('')")||page.includes("setSelectedCategoryType(e.target.value)"),'picking a main type resets the subcategory as before')
  // API side
  assert.deepEqual(await search('category=' + encodeURIComponent('Periyodik Bakım')),[15,16,202,205,206],'category only: legacy name filter, every provider with that category')
  assert.deepEqual(await search('categoryType=industrial&category=' + encodeURIComponent('Periyodik Bakım')),[15,202,205,206],'type sent: intersection')
  assert.deepEqual(await search('categoryType=car_wash&category=' + encodeURIComponent('Periyodik Bakım')),[16])
  assert.deepEqual(await search('category=' + encodeURIComponent('Periyodik Bakım')+'&city=Ankara'),[])
})
test('free-text link (q only): no default type, no default city/district, no geolocation; explicit filters kept',async()=>{
  const page=fs.readFileSync(appPath('servis-ara/page.tsx'),'utf8')
  const typeExpr=page.match(/const initialCategoryType = (\(\(\) => \{[\s\S]*?\n  \}\)\(\))/)
  const placeExpr=page.match(/const initialPlace = useMemo\(\(\) => \{([\s\S]*?)\n  \}, \[searchParams\]\)/)
  assert.ok(typeExpr&&placeExpr,'init rules are pure expressions over searchParams')
  const initialType=new Function('searchParams','return '+typeExpr[1])
  const place=evalTS(placeExpr[1],['searchParams','trSade','cityList','getDistrictsByCity'])
  const sp=params=>({get:k=>params[k] ?? null})
  // The real Turkish normalisation the page uses (ş/ğ/ç/ü/ö/ı → ascii), so "Kadıköy" and "KADIKÖY" agree.
  const {trSade}=load('src/lib/discovery')
  // "Merkez" exists in both cities: a pair is resolved by its named city, a single name by city order.
  const cityList=['Tekirdağ','İstanbul'], getDistrictsByCity=city=>city==='İstanbul'?['Kadıköy','Kartal','Merkez']:['Çorlu','Merkez']
  const run=params=>{
    const washLink=params.tip==='car_wash'||!!params.hizmet, nearby=params.sirala==='yakinlik'
    return {type:initialType(sp(params)), ...place(sp(params),trSade,cityList,getDistrictsByCity)}
  }
  assert.deepEqual(run({q:'Periyodik'}),{type:'',city:'',district:''},'q only: no type, no Tekirdağ/Çorlu')
  assert.deepEqual(run({}),{type:'car_wash',city:'',district:''},'bare page keeps the wash default and inherits no place')
  assert.deepEqual(run({q:'motor',hizmet:'ic_temizlik'}),{type:'car_wash',city:'',district:''},'wash service link unchanged')
  assert.deepEqual(run({q:'Periyodik',tip:'industrial'}),{type:'industrial',city:'',district:''},'explicit type inherits no place')
  assert.deepEqual(run({q:'Periyodik',konum:'İstanbul'}),{type:'',city:'İstanbul',district:''},'explicit konum is applied')
  assert.deepEqual(run({q:'Periyodik',konum:'Kartal'}),{type:'',city:'İstanbul',district:'Kartal'})
  assert.deepEqual(run({q:'x',sirala:'yakinlik'}),{type:'',city:'',district:''})
  assert.deepEqual(run({kategori:'Periyodik Bakım'}),{type:'',city:'',district:''},'category-only link: blank type, no inherited place')
  assert.deepEqual(run({tip:'all'}),{type:'',city:'',district:''},'all: no inherited place')
})
test('konum: "district, city" is resolved against the named city with Turkish normalisation; single names, duplicates, invalid pairs',()=>{
  const page=fs.readFileSync(appPath('servis-ara/page.tsx'),'utf8')
  const typeExpr=page.match(/const initialCategoryType = (\(\(\) => \{[\s\S]*?\n  \}\)\(\))/)
  const placeExpr=page.match(/const initialPlace = useMemo\(\(\) => \{([\s\S]*?)\n  \}, \[searchParams\]\)/)
  const initialType=new Function('searchParams','return '+typeExpr[1])
  const place=evalTS(placeExpr[1],['searchParams','trSade','cityList','getDistrictsByCity'])
  const {trSade}=load('src/lib/discovery')
  const cityList=['Tekirdağ','İstanbul'], getDistrictsByCity=city=>city==='İstanbul'?['Kadıköy','Kartal','Merkez']:['Çorlu','Merkez']
  const sp=params=>({get:k=>params[k] ?? null})
  const run=params=>{
    const washLink=params.tip==='car_wash'||!!params.hizmet, nearby=params.sirala==='yakinlik'
    return {type:initialType(sp(params)), ...place(sp(params),trSade,cityList,getDistrictsByCity)}
  }
  assert.equal(trSade('Kadıköy'),'kadikoy')
  assert.deepEqual(run({q:'Periyodik',konum:'Kadıköy, İstanbul'}),{type:'',city:'İstanbul',district:'Kadıköy'},'Hero pair: district resolved under its city')
  assert.deepEqual(run({q:'Periyodik',konum:'KADIKÖY,  istanbul'}),{type:'',city:'İstanbul',district:'Kadıköy'},'case / spacing insensitive')
  assert.deepEqual(run({konum:'Çorlu, Tekirdağ'}),{type:'',city:'Tekirdağ',district:'Çorlu'})
  assert.deepEqual(run({konum:'Merkez, İstanbul'}),{type:'',city:'İstanbul',district:'Merkez'},'duplicate district name: named city wins')
  assert.deepEqual(run({konum:'Merkez, Tekirdağ'}),{type:'',city:'Tekirdağ',district:'Merkez'})
  assert.deepEqual(run({konum:'Kadıköy, Tekirdağ'}),{type:'',city:'Tekirdağ',district:''},'invalid pair: the named city is kept, the foreign district dropped')
  assert.deepEqual(run({konum:'Kadıköy, Ankara'}),{type:'',city:'',district:''},'unknown city: nothing resolved')
  assert.deepEqual(run({konum:'İstanbul'}),{type:'',city:'İstanbul',district:''},'single city name kept')
  assert.deepEqual(run({konum:'Kartal'}),{type:'',city:'İstanbul',district:'Kartal'},'single district name kept (first city owning it)')
  assert.deepEqual(run({konum:'Merkez'}),{type:'',city:'Tekirdağ',district:'Merkez'},'single duplicate name: city order, as before')
  assert.deepEqual(run({konum:'İstanbul',tip:'roadside'}),{type:'roadside',city:'İstanbul',district:''},'explicit type kept with a location')
  assert.deepEqual(run({konum:'Nowhere'}),{type:'',city:'',district:''})
  assert.deepEqual(run({}),{type:'car_wash',city:'',district:''},'bare page: no inherited place')
})
test('live shape 2/5/6: mixed untyped providers with "Motor Onarımı", "Periyodik Bakım" and "Çekici" stay in industrial and roadside',async()=>{
  for (const id of [202,205,206]) assert.ok(INDUSTRIAL.includes(id),id+' is industrial')
  assert.deepEqual(await search('categoryType=industrial&category=' + encodeURIComponent('Motor Onarımı')),[202,205,206],'industrial ∩ Motor Onarımı')
  assert.deepEqual(await search('categoryType=industrial&category=' + encodeURIComponent('Periyodik Bakım')),[15,202,205,206],'industrial ∩ Periyodik Bakım (15 explicit industrial, 202/205/206 name-only)')
  assert.deepEqual(await search('categoryType=roadside&category=' + encodeURIComponent('Çekici')),[11,205,206,602],'roadside ∩ Çekici: 11 (name-only), 205/206 (mixed), 602 (explicit); 6/12 have no such category')
  assert.deepEqual(await search('categoryType=roadside&category=' + encodeURIComponent('Motor Onarımı')),[205,206],'roadside ∩ Motor Onarımı: only the mixed providers offer both')
  assert.deepEqual(await search('category=' + encodeURIComponent('Çekici')),[11,205,206,602],'legacy name filter unchanged')
  // No leakage: a Çekici-only provider is not industrial; the mixed ones are not wash.
  assert.ok(!INDUSTRIAL.includes(11),'Çekici-only stays out of industrial')
  assert.ok(!(await search('categoryType=car_wash')).some(id=>[202,205,206].includes(id)),'mixed providers are not wash')
  assert.deepEqual(await search('categoryType=roadside&category=' + encodeURIComponent('Periyodik Bakım')),[205,206],'a mixed provider is also roadside ∩ Periyodik Bakım; a pure industrial one (202) is not roadside')
  assert.deepEqual(await search('categoryType=industrial&category=' + encodeURIComponent('Çekici')),[205,206],'and industrial ∩ Çekici only for the mixed ones')
  assert.deepEqual(await search('categoryType=car_rental&category=' + encodeURIComponent('Çekici')),[],'an unrelated explicit type never crosses')
})
test('page category classification: the shared classifier is used by both sides; explicit type wins, null types read from id/name',()=>{
  const page=fs.readFileSync(appPath('servis-ara/page.tsx'),'utf8')
  const route=fs.readFileSync(appPath('api/services/search/route.ts'),'utf8')
  assert.match(page,/import \{ categoryMatchesType as categoryMatchesTypeShared, classifyCategoryType,[^}]*\} from '@\/lib\/serviceCategory'/,'page imports the shared classifier')
  assert.match(route,/import \{ classifyCategoryType, isServiceCategoryType \} from '@\/lib\/serviceCategory'/,'API imports the same classifier')
  assert.ok(!/CATEGORY_NAME_TYPES|CATEGORY_TYPE_KEYWORDS/.test(page+route),'no private keyword table remains on either side')
  assert.match(page,/const CATEGORY_TYPE_KEY = \(type: string \| null, name = '', id\?: number\): string => classifyCategoryType\(type, name, id\)/)
  assert.match(page,/const categoryMatchesType = \(cat: CategoryItem, type: string\): boolean => categoryMatchesTypeShared\(cat, type\)/)
  const classify=load('src/lib/serviceCategory').classifyCategoryType
  const categoryMatchesType=load('src/lib/serviceCategory').categoryMatchesType
  assert.equal(classify(null,'Çekici ve Yol Yardımı',3144),'roadside','live 3144 is roadside')
  assert.equal(classify(null,'Çekici',21),'roadside','by keyword')
  assert.equal(classify(null,'Oto Kurtarma'),'roadside')
  assert.equal(classify(null,'Oto Yıkama',3142),'car_wash')
  assert.equal(classify(null,'İç Temizlik'),'car_wash')
  assert.equal(classify(null,'Araç Kiralama'),'car_rental')
  assert.equal(classify(null,'Kasko'),'insurance')
  assert.equal(classify(null,'Motor Bakım'),'industrial','industrial null categories stay industrial')
  assert.equal(classify(null,'Periyodik Bakım'),'industrial')
  assert.equal(classify(null,'Klima Gazı'),'industrial')
  assert.equal(classify(null,''),'industrial')
  assert.equal(classify('industrial','Çekici',3144),'industrial','explicit type wins over id and name')
  assert.equal(classify('car_wash','Motor Bakım'),'car_wash')
  assert.equal(classify('roadside',''),'roadside')
  assert.equal(classify('all','Her Türlü İş',51),'all','an all-typed category stays all')
  // Live null-typed Oto Servis categories the page dropdown used to offer but the API dropped.
  for (const [id,name] of [[3126,'Yağ Değişimi'],[3135,'Süspansiyon ve Direksiyon'],[3143,'Aksesuar ve Modifikasyon'],[3146,'Turbo ve Performans']]) {
    assert.equal(classify(null,name,id),'industrial',name+' is an Oto Servis category on the page')
    assert.equal(categoryMatchesType({category_type:null,name,id},'industrial'),true)
    assert.equal(categoryMatchesType({category_type:null,name,id},'car_wash'),false)
  }
  assert.equal(classify('foo','Yağ Değişimi',3126),'industrial','an unknown category_type string is read as missing')
  assert.equal(categoryMatchesType({category_type:'all',name:'Her Türlü İş',id:51},'roadside'),true,'all category under every type')
  assert.equal(categoryMatchesType({category_type:'all',name:'Her Türlü İş',id:51},'car_wash'),true)
  assert.equal(categoryMatchesType({category_type:'industrial',name:'Motor Bakım',id:9},'roadside'),false,'explicit type still narrows')
  assert.equal(categoryMatchesType({category_type:null,name:'Çekici ve Yol Yardımı',id:3144},'roadside'),true,'3144 inference kept')
  assert.equal(categoryMatchesType({category_type:null,name:'Çekici ve Yol Yardımı',id:3144},'industrial'),false)
  assert.equal((page.match(/categoryMatchesType\(c, selectedCategoryType\)/g)||[]).length,1,'handleSearch site')
  assert.equal((page.match(/categoryMatchesType\(cat, selectedCategoryType\)/g)||[]).length,1,'select site')
})
test("'all' is universal: service_type 'all' (8) and a category typed 'all' (21) appear under all five modes, category intersection kept",async()=>{
  for (const [mode, expected] of Object.entries(ALL_MODES)) {
    assert.deepEqual(await search('categoryType=' + mode), expected, mode)
    assert.ok(expected.includes(8) && expected.includes(21), mode + ' includes the all-typed rows')
  }
  assert.deepEqual(await search('categoryType=industrial&category=' + encodeURIComponent('Oto Yıkama')),[8],'all-typed service ∩ a category it carries')
  assert.deepEqual(await search('categoryType=roadside&category=' + encodeURIComponent('Oto Yıkama')),[8])
  assert.deepEqual(await search('categoryType=industrial&category=' + encodeURIComponent('Her Türlü İş')),[21])
  assert.deepEqual(await search('categoryType=roadside&category=' + encodeURIComponent('Çekici')),[11,205,206,602],'8 carries no Çekici category: intersection still by name')
  assert.deepEqual(await search('categoryType=foo'),[],'unknown type guard kept')
  const wash=await search('wash=1&vehicleType=otomobil')
  assert.ok(!wash.includes(8),'mobile wash list keeps its own service_type rule')
})
test('city and district are matched separately and exactly; only an absent field falls back to whole words',async()=>{
  assert.deepEqual(await search('categoryType=industrial&city=Çanakkale&district=Çan'),[18,20],'the district Çan: field equal (18) or whole word in address (20); never Çanakkale (17, 19)')
  assert.deepEqual(await search('categoryType=industrial&district=Çan'),[18,20])
  assert.deepEqual(await search('categoryType=industrial&city=Çanakkale'),[17,18,19,20],'city: field equal, or whole word in address (19, 20)')
  assert.deepEqual(await search('categoryType=industrial&city=canakkale'),[17,18,19,20],'ascii lowercase query equals "Çanakkale"')
  assert.deepEqual(await search('categoryType=industrial&district=Biga'),[17,19])
  assert.deepEqual(await search('categoryType=industrial&city=İstanbul'),[1])
  assert.deepEqual(await search('categoryType=industrial&city=istanbul'),[1],'"istanbul" matches "İstanbul"')
  assert.deepEqual(await search('categoryType=industrial&city=Çan'),[20],'a city query never matches a longer city name; only a provider without a city field whose address has the whole word')
  assert.deepEqual(await search('categoryType=industrial&city=Çanakkale&district=Biga'),[17,19],'both must hold: fields (17) or both whole words in the address (19); 18 (Çan) and 20 (no Biga) drop out')
})
test('free-text link: geolocation stays limited to nearby/wash links and the API filters by text only',async()=>{
  const page=fs.readFileSync(appPath('servis-ara/page.tsx'),'utf8')
  // No search inherits a place: the former Tekirdağ / Çorlu default is gone for tip, category and every other link.
  assert.ok(!page.includes("{city:'Tekirdağ',district:'Çorlu'}"), 'no implicit Tekirdağ / Çorlu')
  assert.ok(!page.includes('freeSearch'), 'the free-text special case is no longer needed')
  assert.match(page,/const initialPlace = useMemo\(\(\) => \{\s*const place = searchParams\.get\('konum'\)\s*if \(!place\) return \{city:'', district:''\}/, 'no konum → nationwide list')
  // oto-sigorta keeps its insurance landing links and offers the general list next to each CTA.
  const sigorta=fs.readFileSync(appPath('oto-sigorta/page.tsx'),'utf8')
  assert.equal((sigorta.match(/href="\/servis-ara\?tip=insurance"/g)||[]).length,2,'both insurance links kept')
  assert.equal((sigorta.match(/href="\/servis-ara\?tip=all"/g)||[]).length,2,'Tüm Hizmetler next to each CTA')
  assert.match(sigorta,/href="\/servis-ara\?tip=insurance"[\s\S]*?Sigorta Noktası Ara[\s\S]*?href="\/servis-ara\?tip=all"[\s\S]*?Tüm Hizmetler/, 'hero CTA pair')
  assert.match(sigorta,/href="\/servis-ara\?tip=insurance"[\s\S]*?Sigorta Tekliflerini Gör[\s\S]*?href="\/servis-ara\?tip=all"[\s\S]*?Tüm Hizmetler/, 'closing CTA pair')
  // Geolocation is requested only for nearby / wash links; a free-text link never asks for it.
  assert.match(page,/if \(nearby\) requestLocation\(\)\s*else if \(washLink\) navigator\.permissions/, 'location request stays limited to nearby and wash links')
  assert.ok(!/const key = trSade\(place\)\s*const city = cityList\.find/.test(page), 'the old single-name-only parser is gone')
  assert.match(page,/if \(selectedCity\.trim\(\)\) params\.set\('city', selectedCity\.trim\(\)\)\s*if \(selectedDistrict\.trim\(\)\) params\.set\('district', selectedDistrict\.trim\(\)\)/,'empty place sends no city/district')
  // API side: a q-only request filters by text only (no type, no place).
  assert.deepEqual(await search('q=Periyodik'),[15,16,202,205,206])
  assert.deepEqual(await search('q=Santral'),[12],'q only: text filter alone, no type or place')
})
test('servis-ara repeats a type search once when categories arrive late; stale requests are aborted',()=>{
  const page=fs.readFileSync(appPath('servis-ara/page.tsx'),'utf8')
  assert.match(page,/const namesRefreshed\s*=\s*useRef\(false\)[\s\S]*?useEffect\(\(\)\s*=>\s*\{\s*if\s*\(namesRefreshed\.current \|\| !categories\.length \|\| !hasSearched \|\| !selectedCategoryType \|\| selectedCategory \|\| washCatalog\)\s*return\s*namesRefreshed\.current\s*=\s*true\s*handleSearch\(\)/)
  assert.ok(page.includes('request.current?.abort()')&&page.includes('signal:controller.signal'),'a new search cancels the previous one')
  assert.ok(page.includes('if (controller.signal.aborted) return'),'late answers of an aborted request are dropped')
  assert.ok(page.includes("params.set('categoryType', selectedCategoryType)"),'the type always reaches the API, with or without names')
  assert.match(page,/if \(selectedCategory\) \{\s*params\.set\('category', selectedCategory\)[\s\S]*?if \(selectedCategoryType\) params\.set\('categoryType', selectedCategoryType\)/,'an explicit subcategory travels with its main type')
})







test('live null-typed Oto Servis categories 3126/3135/3143/3146: category-only link and industrial+category both return their untyped providers',async()=>{
  const cases=[
    [3126,'Yağ Değişimi',[3126,3146]],
    [3135,'Süspansiyon ve Direksiyon',[3135]],
    [3143,'Aksesuar ve Modifikasyon',[3143]],
    [3146,'Turbo ve Performans',[3146]],
  ]
  for (const [id,name,expected] of cases) {
    assert.deepEqual(await search('category=' + encodeURIComponent(name)),expected,name+' category-only')
    assert.deepEqual(await search('categoryType=industrial&category=' + encodeURIComponent(name)),expected,name+' industrial + category')
    assert.ok(INDUSTRIAL.includes(id),name+' provider is listed under Oto Servis')
    for (const mode of ['car_wash','roadside','car_rental','insurance']) {
      assert.deepEqual(await search('categoryType=' + mode + '&category=' + encodeURIComponent(name)),[],name+' never leaks into ' + mode)
    }
  }
  // Explicit types still win over the name: the same category names on a typed wash business stay wash.
  assert.deepEqual(await search('categoryType=industrial&q=yağ'),[3126,3146])
  assert.deepEqual(await search('categoryType=industrial&q=yağ&city=Ankara'),[])
})

test('servis-ara: the result list keeps its per-page entry animation and no longer waits on an exit animation',()=>{
  // A fast page/filter change (1→2→1) under `mode="wait"` could leave the list permanently empty.
  const page=fs.readFileSync(appPath('servis-ara/page.tsx'),'utf8').replace(/\r\n/g,'\n')
  const list=/\n(\s*)<motion\.div\n\s*key=\{currentPage\}\n\s*initial=\{\{ opacity: 0, y: 10 \}\}\n\s*animate=\{\{ opacity: 1, y: 0 \}\}\n\s*transition=\{\{ duration: 0\.3 \}\}\n/.exec(page)
  assert.ok(list,'the list is drawn by a motion.div keyed on the page with its initial/animate/transition')
  const closing=list[1]+'</motion.div>'
  const block=page.slice(list.index,page.indexOf(closing,list.index)+closing.length)
  assert.ok(!/\bexit=/.test(block),'no exit property on the list')
  assert.ok(!page.includes('mode="wait"'),'no wait-mode AnimatePresence on the page')
  assert.ok(!/AnimatePresence/.test(page),'the unused AnimatePresence import is gone')
  assert.match(page,/import \{ motion \} from 'framer-motion'/)
})
