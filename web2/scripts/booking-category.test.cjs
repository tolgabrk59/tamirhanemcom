const { appPath, srcPath, srcFile } = require('./_paths.cjs')
// /randevu reads a category's type through the SAME classifier as /servis-ara and the search API:
// a null category_type (live 3144 "Çekici ve Yol Yardımı", null-typed wash categories) must not
// collapse to industrial, the wash key restriction stays, and the booking flow keeps going.
// Run: node --test scripts/booking-category.test.cjs
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),ts=require('typescript')
function load(file){
  const js=ts.transpileModule(fs.readFileSync(srcFile(file),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
  const resolve=name=>name==='@/lib/rate-limit'?{rateLimit:async()=>null}:name.startsWith('@/')?load(srcPath('src/'+name.slice(2))):require(name)
  const out={}
  new Function('exports','require',js)(out,resolve)
  return out
}
const page=fs.readFileSync(appPath('randevu/page.tsx'),'utf8')
const {classifyCategoryType,categoryMatchesType}=load('src/lib/serviceCategory')
const {keyOf,SERVICE_LABELS}=load('src/lib/washCatalog')
const {awaitsFlags,bookableModes,enabledModes:openModes,serviceModes}=load('src/lib/serviceMode')
// The campaign route of the detail page (P20): the access check and the open type come first and return before
// anything else; the click and the way to /randevu live in `go`, reached only after the server's decision.
const CAMPAIGN_GUARD = /if \(!bookingAccess\.allow\(\) \|\| !typeOpen\) \{ setDiscountKey\(undefined\); return \}\s+const go = async \(\) => \{\s+(?:\/\/[^\n]*\n\s+)*setDiscountKey\(undefined\)\s+await api\(`wash-home-campaigns\/[\s\S]*?router\.push\(`\/randevu\?serviceId=/

test('awaitsFlags: only an offered non-wash type without a wash key waits, and only until the flags are in',()=>{
  const multi=['industrial','car_wash']
  assert.equal(awaitsFlags(undefined,'industrial',multi,''),true)
  assert.equal(awaitsFlags(undefined,'industrial',['industrial'],undefined),true)
  for (const tip of [null,undefined,'','all','car_wash']) assert.equal(awaitsFlags(undefined,tip,multi,''),false,'no wait: '+tip)
  assert.equal(awaitsFlags(undefined,'industrial',multi,'dis_yikama'),false,'a wash key names wash')
  assert.equal(awaitsFlags(undefined,'roadside',multi,''),false,'a type the business does not offer')
  assert.equal(awaitsFlags(undefined,'industrial',undefined,''),false)
  for (const flags of [[],['car_wash'],['industrial'],openModes(null)]) assert.equal(awaitsFlags(flags,'industrial',multi,''),false,'answered (also the outage fallback): '+flags)
  for (const file of [appPath('servis-ara/[id]/page.tsx'),'src/components/service-search/ServiceDetailPanel.tsx'])
    assert.equal(fs.readFileSync(file,'utf8').split('awaitsFlags(').length,2,file+' uses the one rule')
})

test('bookable modes (D1): wash is always open, also while the flags are pending or off; other types follow their flag',()=>{
  assert.deepEqual(bookableModes(undefined),['car_wash'],'pending: wash only, no waiting')
  assert.deepEqual(bookableModes([]),['car_wash'],'everything off: wash only')
  assert.deepEqual(bookableModes(['industrial']),['car_wash','industrial'],'wash off: wash stays, first')
  assert.deepEqual(bookableModes(['industrial','car_wash']),['car_wash','industrial'],'no duplicate')
  assert.deepEqual(bookableModes(openModes(['industrial'])),serviceModes.filter(mode=>mode!=='industrial'),'a closed non-wash type stays closed')
  assert.deepEqual(bookableModes(openModes([])),serviceModes)
  // One rule: each surface calls the helper, none spells it out again.
  for (const file of [appPath('servis-ara/page.tsx'),appPath('servis-ara/[id]/page.tsx'),appPath('randevu/page.tsx'),'src/components/service-search/ServiceDetailPanel.tsx']) {
    const src=fs.readFileSync(file,'utf8')
    assert.equal(src.split('bookableModes(').length,2,file+' uses the helper once')
    assert.ok(!src.includes('new Set<ServiceMode>'),file+' has no copy of the rule')
  }
  assert.match(fs.readFileSync(appPath('servis-ara/page.tsx'),'utf8'),/view === 'search' \? flags : bookableModes\(flags\)/,'the search view keeps the raw flags')
})
assert.match(page,/const CATEGORY_TYPE_KEY = \(cat: CategoryItem\): string => classifyCategoryType\(cat\.category_type, cat\.name, cat\.id\)/,'booking classifies through the shared classifier with type, name and id')
assert.match(page,/import \{ categoryMatchesType, classifyCategoryType \} from '@\/lib\/serviceCategory'/)
assert.ok(!/type \|\| 'industrial'/.test(page),'the raw "null → industrial" fallback is gone')
const CATEGORY_TYPE_KEY=cat=>classifyCategoryType(cat.category_type,cat.name,cat.id)
const evalTS=(body,args)=>new Function(ts.transpileModule('function __f('+args.join(',')+'){'+body+'}',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText+';return __f')()
const filterBody=page.match(/const filteredCategories = useMemo\(\(\) => \{([\s\S]*?)\n  \}, \[categories, selectedCategoryType\]\)/)
assert.ok(filterBody,'filteredCategories is a pure expression over the loaded categories')
const filteredCategories=((...a)=>evalTS(filterBody[1],['categories','selectedCategoryType','categoryMatchesType','SERVICE_LABELS','keyOf'])(...a,categoryMatchesType,SERVICE_LABELS,keyOf))
const wantedExpr=page.match(/const values = wanted\.map\(key => categories\.find\((c => [^\n]+?)\)\)/)
assert.ok(wantedExpr,'hizmet keys resolve through the classifier')
const resolveWanted=((...a)=>evalTS('return wanted.map(key => categories.find('+wantedExpr[1]+'))',['wanted','categories','CATEGORY_TYPE_KEY','keyOf'])(...a,CATEGORY_TYPE_KEY,keyOf))
const typeCatsExpr=page.match(/const typeCategories = categories\s*\n\s*\.filter\(\(c\) => categoryMatchesType\(c, selectedCategoryType\)\)\s*\n\s*\.map\(\(c\) => c\.name\)\s*\n\s*\.filter\(\(n\) => n !== 'Tüm Kategoriler' && n !== 'Diğer'\)/)
assert.ok(typeCatsExpr,'the type search sends the categories of the selected type')
const typeCategories=((...a)=>evalTS(typeCatsExpr[0].replace('const typeCategories = ','return '),['categories','selectedCategoryType','categoryMatchesType'])(...a,categoryMatchesType))

// Live shapes: Strapi categories with category_type null (only a name), plus explicit ones.
const cat=(id,name,category_type,slug)=>({id,name,category_type,slug:slug||String(name).toLowerCase().replace(/[^a-z0-9]+/g,'-')})
const CATEGORIES=[
  cat(3144,'Çekici ve Yol Yardımı',null),
  cat(3142,'Oto Yıkama',null,'dis-yikama'),
  cat(10,'Motor Bakım','industrial'),
  cat(3126,'Yağ Değişimi',null),
  cat(51,'Her Türlü İş','all'),
  cat(23,'Sigorta','insurance'),
  cat(99,'Kapıda Yıkama',null,'kapida-yikama'),            // null-typed wash name without a pricing key
  cat(98,'Diğer',null),
  cat(97,'Tüm Kategoriler',null),
]
const names=list=>list.map(c=>c.name)

test('classifier: null 3144 is roadside, explicit types and all win, unknown type strings read as missing',()=>{
  assert.equal(classifyCategoryType(null,'Çekici ve Yol Yardımı',3144),'roadside')
  assert.equal(classifyCategoryType('industrial','Çekici ve Yol Yardımı',3144),'industrial','explicit type wins over id and name')
  assert.equal(classifyCategoryType(null,'Oto Yıkama',3142),'car_wash')
  assert.equal(classifyCategoryType(null,'Yağ Değişimi',3126),'industrial')
  assert.equal(classifyCategoryType('all','Her Türlü İş',51),'all')
  assert.equal(classifyCategoryType('foo','Yağ Değişimi',3126),'industrial')
})
test('roadside dropdown offers the null-typed 3144 category so the booking can continue',()=>{
  assert.deepEqual(names(filteredCategories(CATEGORIES,'roadside')),['Çekici ve Yol Yardımı','Her Türlü İş'])
  // Null-typed placeholder names ('Diğer', 'Tüm Kategoriler') read as Oto Servis exactly as before; the type search drops them below.
  assert.deepEqual(names(filteredCategories(CATEGORIES,'industrial')),['Motor Bakım','Yağ Değişimi','Her Türlü İş','Diğer','Tüm Kategoriler'],'3144 is not offered under Oto Servis')
  assert.deepEqual(names(filteredCategories(CATEGORIES,'insurance')),['Her Türlü İş','Sigorta'])
  assert.deepEqual(names(filteredCategories(CATEGORIES,'car_rental')),['Her Türlü İş'],'an all-typed category appears under every type')
  assert.deepEqual(filteredCategories(CATEGORIES,''),[])
  // The provider search for a chosen type carries the same list (minus the placeholder names).
  assert.deepEqual(typeCategories(CATEGORIES,'roadside'),['Çekici ve Yol Yardımı','Her Türlü İş'])
  assert.deepEqual(typeCategories(CATEGORIES,'car_rental'),['Her Türlü İş'])
  // Roadside booking flow: type → category → the page's own chosen-categories branch and request label.
  const chosen=filteredCategories(CATEGORIES,'roadside').find(c=>c.id===3144)
  assert.ok(chosen,'3144 is selectable')
  const chosenBranch=page.match(/\}else if \(selectedCategories\.length > 0\) \{([\s\S]*?)\n    \} else if \(selectedCategoryType\) \{/)
  assert.ok(chosenBranch,'the chosen-categories search branch is found')
  const chosenParams=evalTS('const params=new URLSearchParams()'+chosenBranch[1]+'; return params',['selectedCategories','selectedCategoryType'])
  const sent=chosenParams([chosen.name],'roadside')
  assert.equal(sent.toString(),'categoryType=roadside&selected='+encodeURIComponent('Çekici ve Yol Yardımı').replace(/%20/g,'+'),'the null-typed 3144 travels as type + selected name')
  assert.equal(sent.get('categories'),null,'a chosen name never rides the automatic list param')
  const activeExpr=page.match(/const activeCategories = ([\s\S]*?)\r?\n\r?\n/)[1]
  assert.equal(evalTS('return '+activeExpr,['selectedCategories','selectedCategoryType','CATEGORY_TYPES'])([chosen.name],'roadside',[]),'Çekici ve Yol Yardımı','the booking request names the chosen 3144 category')
})
test('wash keeps the pricing-key restriction: only null-typed or typed wash categories with a real key are offered',()=>{
  const wash=names(filteredCategories(CATEGORIES,'car_wash'))
  assert.deepEqual(wash,['Oto Yıkama'],'no key → not offered; other-type names never leak in')
  const values=resolveWanted(['dis_yikama'],CATEGORIES)
  assert.equal(values[0]&&values[0].id,3142,'a null-typed wash category resolves from the hizmet key')
  // The page still rejects a resolved key that has no price label (unchanged guard at the hizmet link).
  assert.ok(page.includes('!c || !Object.hasOwn(SERVICE_LABELS,wanted[i])'),'a hizmet key without a price label is rejected')
  assert.equal(resolveWanted(['dis_yikama'],[cat(5,'Oto Yıkama','industrial','dis-yikama')])[0],undefined,'an explicitly non-wash category is not a wash service')
})

// ─── Non-wash booking search: main type AND the explicitly chosen names ───────────────
function loadWithFetch(file,fetchImpl){
  const path=require('node:path')
  const js=ts.transpileModule(fs.readFileSync(srcFile(file),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText
  const resolve=name=>name==='@/lib/rate-limit'?{rateLimit:async()=>null}:name.startsWith('@/')?loadWithFetch('src/'+name.slice(2),fetchImpl):name.startsWith('.')?loadWithFetch(path.join(path.dirname(file), name),fetchImpl):require(name)
  const out={}
  new Function('exports','require','fetch','process',js)(out,resolve,fetchImpl,{env:{STRAPI_API_URL:'https://fixture.invalid/api'}})
  return out
}
const {NextRequest}=require('next/server')
const row=(id,type,names)=>({id,attributes:{name:'S '+id,service_type:type,categories:{data:names.map((n,i)=>({id:id*10+i,attributes:{name:n,category_type:null}}))}}})
// 5 is untyped with name-only categories: a mixed provider (Periyodik Bakım + Çekici) is industrial AND roadside.
const SEARCH_ROWS=[row(1,'roadside',['Çekici']),row(2,'roadside',['Yol Yardım']),row(3,'industrial',['Periyodik Bakım']),row(4,'industrial',['Motor Onarımı']),row(5,null,['Periyodik Bakım','Çekici'])]
const seen=[]
const searchApi=loadWithFetch(appPath('api/services/search/route'),async url=>{seen.push(String(url));return {ok:true,json:async()=>({data:SEARCH_ROWS})}})
const searchIds=async query=>{const res=await searchApi.GET(new NextRequest('https://web.invalid/api/services/search?'+query));assert.equal(res.status,200);return (await res.json()).data.map(s=>s.id).sort((a,b)=>a-b)}

test('search API: `selected` = main type AND chosen names; the automatic `categories` list still never narrows',async()=>{
  assert.deepEqual(await searchIds('categoryType=roadside&selected='+encodeURIComponent('Çekici')),[1,5],'only roadside providers carrying the chosen name')
  assert.deepEqual(await searchIds('categoryType=industrial&selected='+encodeURIComponent('Periyodik Bakım')),[3,5],'a typed industrial provider without the chosen name is out')
  assert.deepEqual(await searchIds('categoryType=industrial&selected='+encodeURIComponent('Periyodik Bakım,Motor Onarımı')),[3,4,5],'several chosen names: any of them')
  assert.deepEqual(await searchIds('categoryType=industrial&categories='+encodeURIComponent('Periyodik Bakım')),[3,4,5],'auto list keeps the general search behaviour')
  assert.deepEqual(await searchIds('categoryType=industrial'),[3,4,5])
  assert.deepEqual(await searchIds('selected='+encodeURIComponent('Periyodik Bakım')),[3,5],'no type: legacy name filter')
})
test('randevu search params: chosen categories send categoryType + selected; the type-only search keeps the automatic categories list',()=>{
  const params=page.match(/const params = new URLSearchParams\(\)([\s\S]*?)\n    let active = true/)[1]
  assert.match(params,/if \(selectedCategoryType\) params\.set\('categoryType', selectedCategoryType\)\s*\n\s*params\.set\('selected', selectedCategories\.join\(','\)\)/)
  assert.ok(!/params\.set\('categories', selectedCategories\.join/.test(params),'the chosen names are never sent through the auto list param')
  assert.match(params,/params\.set\('categories', typeCategories\.join\(','\)\)/)
  assert.match(page,/categoryType: selectedCategoryType \|\| undefined/,'the booking request names the main type')
})
test('appointmentCategories: strict parsing, individual resolution, canonical names, first id, no throw',async()=>{
  const api=loadWithFetch('src/lib/appointmentCategories',async()=>({ok:true,json:async()=>({})}))
  const {resolveAppointmentCategories,parseAppointmentCategories,MAX_APPOINTMENT_CATEGORIES}=api
  assert.equal(MAX_APPOINTMENT_CATEGORIES,20)
  assert.deepEqual(parseAppointmentCategories(['A','a ','', 'B']),{names:[],error:'Geçersiz kategori seçimi.'},'blank entries are malformed')
  assert.deepEqual(parseAppointmentCategories(['A',1]),{names:[],error:'Geçersiz kategori seçimi.'})
  assert.deepEqual(parseAppointmentCategories(5),{names:[],error:'Geçersiz kategori seçimi.'})
  assert.deepEqual(parseAppointmentCategories(Array.from({length:21},(_, i)=>'c'+i)),{names:[],error:'Çok fazla kategori seçildi.'})
  assert.deepEqual(parseAppointmentCategories('Tek Kategori'),{names:['Tek Kategori']},'legacy single name')
  assert.deepEqual(parseAppointmentCategories(['A','A ']),{names:['A']},'deduped')
  assert.deepEqual(parseAppointmentCategories([]),{names:[],error:'Geçersiz kategori seçimi.'},'an explicit empty array is malformed, not a missing selection')
  assert.deepEqual(await resolveAppointmentCategories(['A',1],{},async()=>{throw new Error('must not fetch')}),{names:[],canonicalNames:[],primaryId:null,resolved:0,error:'Geçersiz kategori seçimi.'})
  const calls=[]
  const headers={Authorization:'Bearer x'}
  const fake=async url=>{calls.push(String(url))
    if(url.includes('/categories')) return {ok:true,json:async()=>({data:[{id:3144,attributes:{name:'Çekici ve Yol Yardımı'}},{id:31,attributes:{name:'Periyodik Bakım'}}]})}
    return {ok:false,json:async()=>({})}
  }
  const out=await resolveAppointmentCategories(['Çekici ve Yol Yardımı','Periyodik bakım'],headers,fake)
  assert.equal(calls.length,1)
  const query=decodeURIComponent(calls[0]).replace(/\+/g,' ')
  assert.match(query,/filters\[name\]\[\$in\]\[0\]=Çekici ve Yol Yardımı/)
  assert.match(query,/filters\[name\]\[\$in\]\[1\]=Periyodik bakım/,'one bounded $in lookup, not a joined name')
  assert.ok(!query.includes('[ $eq]')&&!query.includes('$eq'),'the joined $eq lookup that returned null is gone')
  assert.deepEqual(out,{names:['Çekici ve Yol Yardımı','Periyodik bakım'],canonicalNames:['Çekici ve Yol Yardımı','Periyodik Bakım'],primaryId:3144,resolved:2},'first resolved id is the relation; Strapi canonical spellings for the note')
  // Partial: one name unknown → no id, resolved < names so the route refuses it.
  const partial=await resolveAppointmentCategories(['Çekici ve Yol Yardımı','Bilinmeyen'],headers,fake)
  assert.deepEqual(partial,{names:['Çekici ve Yol Yardımı','Bilinmeyen'],canonicalNames:['Çekici ve Yol Yardımı','Bilinmeyen'],primaryId:null,resolved:1})
  // Failure paths never throw and never yield an id.
  assert.deepEqual(await resolveAppointmentCategories(['A'],headers,async()=>({ok:false,json:async()=>({})})),{names:['A'],canonicalNames:[],primaryId:null,resolved:0})
  assert.deepEqual(await resolveAppointmentCategories(['A'],headers,async()=>{throw new Error('network')}),{names:['A'],canonicalNames:[],primaryId:null,resolved:0})
  assert.deepEqual(await resolveAppointmentCategories(['A'],headers,async()=>({ok:true,json:async()=>({data:[]})})),{names:['A'],canonicalNames:['A'],primaryId:null,resolved:0})
  let n=0;const count=async()=>{n++;return {ok:true,json:async()=>({data:[]})}}
  assert.deepEqual(await resolveAppointmentCategories([],headers,count),{names:[],canonicalNames:[],primaryId:null,resolved:0,error:'Geçersiz kategori seçimi.'});assert.equal(n,0,'no request for an empty selection')
})

test('randevu-talebi POST: malformed, oversized and partial non-wash categories fail before any Strapi write; a full selection stores first id + all canonical names in the note',async()=>{
  const talebi=fs.readFileSync(appPath('api/randevu-talebi/route.ts'),'utf8')
  assert.match(talebi,/import \{ resolveAppointmentCategories \} from '@\/lib\/appointmentCategories'/)
  assert.ok(!/export async function resolveAppointmentCategories/.test(talebi),'the route file exports only the Next handlers')
  assert.match(talebi,/category: categoryId,/)
  assert.match(talebi,/note: \[\s*`\$\{city\}\$\{district \? ' \/ ' \+ district : ''\}`,\s*categoryNames\.length \? 'Kategoriler: ' \+ categoryNames\.join\(', '\) : '',\s*\]\.filter\(Boolean\)\.join\(' \| '\)/)
  assert.match(talebi,/faultDescription: notes \|\| null,/,'the customer fault description is preserved untouched')
  const writes=talebi.slice(talebi.indexOf('/appointments`'),talebi.indexOf('/appointments`')+900)
  assert.ok(!/selected_services:/.test(writes),'selected_services stays wash-only')
  // Drive the real POST with stubbed libs: every fetch is recorded; only users/me + categories are read.
  const calls=[]
  let lastAppointmentBody
  const fetchImpl=async (url,init={})=>{ calls.push({url:String(url),method:(init.method||'GET').toUpperCase()}); if(String(url).endsWith('/appointments')&&(init.method||'')==='POST') lastAppointmentBody=JSON.parse(init.body)
    if(String(url).endsWith('/users/me')) return {ok:true,json:async()=>({id:7})}
    if(String(url).includes('/categories?')) return {ok:true,json:async()=>({data:[{id:3144,attributes:{name:'Çekici ve Yol Yardımı'}},{id:31,attributes:{name:'Periyodik Bakım'}}]})}
    if(String(url).includes('/vehicles?')) return {ok:true,json:async()=>({data:[{id:55,attributes:{plate:'34ABC123',brand:'X',model:'Y'}}]})}
    return {ok:true,json:async()=>({data:{id:999}})}
  }
  const {POST}=loadWithFetch(appPath('api/randevu-talebi/route'),fetchImpl)
  const base={jwt:'t',userId:7,phone:'555',name:'A',city:'Çorlu',district:'Çorlu',brand:'X',model:'Y',plate:'34ABC123',year:'2020',fuelType:'benzin',wash:false,notes:'Fren ses yapıyor',categoryType:'roadside'}
  const run=async body=>{calls.length=0;const res=await POST(new NextRequest('https://web.invalid/api/randevu-talebi',{method:'POST',body:JSON.stringify({...base,...body}),headers:{'Content-Type':'application/json'}}));return {status:res.status,json:await res.json()}}
  const writesMade=()=>calls.filter(c=>c.method!=='GET').map(c=>c.url)
  // Partial: one of two names unknown → 502, nothing written.
  let r=await run({categories:['Çekici ve Yol Yardımı','Bilinmeyen'],category:'Çekici ve Yol Yardımı, Bilinmeyen'})
  assert.equal(r.status,502);assert.match(r.json.error,/doğrulanamadı/);assert.deepEqual(writesMade(),[],'no vehicle/appointment write on partial resolution')
  // Malformed / oversized → 400, no category lookup and no write.
  r=await run({categories:['A',1],category:'A'});assert.equal(r.status,400);assert.deepEqual(writesMade(),[])
  r=await run({categories:'Çekici ve Yol Yardımı',category:'Çekici ve Yol Yardımı'});assert.equal(r.status,400);assert.deepEqual(writesMade(),[])
  r=await run({categories:Array.from({length:21},(_,i)=>'c'+i),category:'c0'});assert.equal(r.status,400);assert.match(r.json.error,/Çok fazla/);assert.deepEqual(writesMade(),[])
  r=await run({categories:[' '],category:' '});assert.equal(r.status,400);assert.deepEqual(writesMade(),[])
  r=await run({categories:[],category:'Çekici ve Yol Yardımı'});assert.equal(r.status,400,'categories:[] is rejected even when a legacy name is present');assert.deepEqual(writesMade(),[])
  // Failed lookup (Strapi down) → 502, no write.
  const savedCategories=calls; const broken=async (url,init={})=>{calls.push({url:String(url),method:(init.method||'GET').toUpperCase()});return String(url).endsWith('/users/me')?{ok:true,json:async()=>({id:7})}:{ok:false,json:async()=>({})}}
  const {POST:POST2}=loadWithFetch(appPath('api/randevu-talebi/route'),broken)
  calls.length=0
  const res2=await POST2(new NextRequest('https://web.invalid/api/randevu-talebi',{method:'POST',body:JSON.stringify({...base,categories:['Çekici ve Yol Yardımı'],category:'Çekici ve Yol Yardımı'}),headers:{'Content-Type':'application/json'}}))
  assert.equal(res2.status,502);assert.deepEqual(calls.filter(c=>c.method!=='GET'),[])
  // Full selection → the appointment write carries the first real id and all canonical names in the note.
  r=await run({categories:['Çekici ve Yol Yardımı','periyodik bakım'],category:'Çekici ve Yol Yardımı, periyodik bakım'})
  assert.equal(r.status,200,JSON.stringify(r.json))
  const appt=calls.find(c=>c.url.endsWith('/appointments')&&c.method==='POST')
  assert.ok(appt,'appointment created')
  assert.ok(!calls.some(c=>c.method==='POST'&&!c.url.endsWith('/appointments')&&!c.url.includes('/vehicles')),'no other write besides vehicle lookup/creation')
  const created=lastAppointmentBody; assert.equal(created.data.category,3144);assert.equal(created.data.note,'Çorlu / Çorlu | Kategoriler: Çekici ve Yol Yardımı, Periyodik Bakım');assert.equal(created.data.faultDescription,'Fren ses yapıyor')
  // Legacy single name still resolves.
  r=await run({category:'Periyodik Bakım'});assert.equal(r.status,200,JSON.stringify(r.json));assert.equal(lastAppointmentBody.data.category,31)
})

test('randevu search params: the automatic type branch also sends categoryType; chosen categories send categoryType + selected',()=>{
  const params=page.match(/const params = new URLSearchParams\(\)([\s\S]*?)\n    let active = true/)[1]
  assert.match(params,/if \(selectedCategoryType\) params\.set\('categoryType', selectedCategoryType\)\s*\n\s*params\.set\('selected', selectedCategories\.join\(','\)\)/)
  assert.ok(!/params\.set\('categories', selectedCategories\.join/.test(params),'the chosen names are never sent through the auto list param')
  // The automatic branch sets categoryType BEFORE the category names are known: the first (city-only)
  // provider fetch is already a typed search; once the categories arrive the names join it.
  const autoBranch=params.slice(params.indexOf('} else if (selectedCategoryType) {'))
  assert.ok(autoBranch.indexOf("params.set('categoryType', selectedCategoryType)") < autoBranch.indexOf('const typeCategories = categories'), 'categoryType precedes the category list')
  const autoParams=evalTS(autoBranch.replace('} else if (selectedCategoryType) {','').replace(/\}\s*$/,'')+ '; return params',['params','selectedCategoryType','categories','categoryMatchesType'])
  const empty=new URLSearchParams(); autoParams(empty,'industrial',[],categoryMatchesType)
  assert.equal(empty.toString(),'categoryType=industrial','before the categories answer: typed search only')
  const loaded=new URLSearchParams(); autoParams(loaded,'industrial',[{id:31,name:'Periyodik Bakım',category_type:null},{id:98,name:'Diğer',category_type:null},{id:3144,name:'Çekici ve Yol Yardımı',category_type:null}],categoryMatchesType)
  assert.equal(loaded.toString(),'categoryType=industrial&categories=Periyodik+Bak%C4%B1m','with categories: type + matching names, placeholders and other types dropped')
  const none=new URLSearchParams(); autoParams(none,'roadside',[{id:31,name:'Periyodik Bakım',category_type:null}],categoryMatchesType)
  assert.equal(none.toString(),'categoryType=roadside','no matching names: still a typed search')
  assert.match(page,/categoryType: selectedCategoryType \|\| undefined/,'the booking request names the main type')
})

test('both pages read the shared service flags: selectors list enabled modes only, disabled or unresolved types block search and booking',()=>{
  const ara=fs.readFileSync(appPath('servis-ara/page.tsx'),'utf8')
  const rndPage=fs.readFileSync(appPath('randevu/page.tsx'),'utf8')
  for (const [name,src,call] of [['servis-ara',ara,"useServiceMode(useAccount().account?.id || 0)"],['randevu',rndPage,'useServiceMode(0)']]) {
    assert.match(src,/import \{ useServiceMode \} from '@\/components\/ServiceMode'/,name+' imports the shared hook')
    assert.ok(src.includes(call),name+' reads the flags through the shared hook')
  }
  assert.match(ara,/CATEGORY_TYPES\.filter\(\((t|type)\) => !!enabledModes\?\.includes\((t|type)\.key\)\)\.map/,'servis-ara selector offers enabled modes only and nothing while the flags are pending')
  assert.match(ara,/const typeAllowed = !!enabledModes &&/,'servis-ara: nothing typed is allowed before the flags resolve')
  // randevu (D1): the selector and the type gate read the bookable modes, so wash is offered and allowed at once.
  assert.match(rndPage,/const enabledModes = bookableModes\(typeFlags\)\s*const typeAllowed = \(enabledModes as string\[\]\)\.includes\(selectedCategoryType\)/)
  const offered=flags=>evalTS('return '+rndPage.match(/\{(CATEGORY_TYPES\.filter\(\(t\) => enabledModes\.includes\(t\.key\)\))\.map/)[1],['CATEGORY_TYPES','enabledModes'])(['industrial','car_wash','roadside'].map(key=>({key})),bookableModes(flags)).map(t=>t.key)
  assert.deepEqual([offered(undefined),offered(['industrial']),offered(['car_wash'])],[['car_wash'],['industrial','car_wash'],['car_wash']],'pending: wash only; wash off: wash + industrial; industrial closed: not offered')
  // servis-ara: the search is parked while unresolved and refuses a disabled type / an all-off state.
  assert.match(ara,/if \(!typeAllowed\) \{\s*(\/\/[^\n]*\n\s*)*if \(enabledModes\) setError\(selectedCategoryType \? 'Bu hizmet şu anda açık değil\.' : 'Şu anda açık hizmet yok\.'\)\s*else waitingForFlags\.current = true\s*setLoading\(false\)\s*return\s*\}/)
  // Resolved flags, type not allowed: the parked request is aborted and forgotten BEFORE anything else.
  assert.match(ara,/request\.current\?\.abort\(\)\s*waitingForFlags\.current = false\s*setLoading\(false\)\s*\/\/ "all" enabled[\s\S]*?if \(allOff\) \{[\s\S]*?setError\('Şu anda açık hizmet yok\.'\)/)
  // All off is an empty flag list, NOT an enabled "all" (whose default is ''); a closed explicit link
  // with "all" on still gets the closed notice and never an unfiltered search.
  assert.match(ara,/const allOff = enabledModes\.length === 0\s*const explicitTip = searchParams\.get\('tip'\) !== null \|\| !!searchParams\.get\('hizmet'\)\s*if \(allOff\) \{\s*setHasSearched\(false\)\s*setError\('Şu anda açık hizmet yok\.'\)\s*if \(selectedCategoryType\) setSelectedCategoryType\(''\)\s*return\s*\}/)
  // No explicit tip while "all" is off (q / konum / kategori link): switch to the default and replay once.
  // An explicit tip=all is NOT implicit: with "all" off it takes the closed-link path (no replay).
  assert.match(ara,/if \(!selectedCategoryType && !explicitTip\) \{[\s\S]*?setWashKey\(''\)\s*setSelectedBrand\(''\)\s*replayOnDefault\.current = true\s*setError\(''\)\s*setSelectedCategoryType\(defaultType\)\s*return\s*\}/)
  // Explicit mode closed: no automatic search, accurate notice, the default is displayed for a manual search.
  assert.match(ara,/\/\/ Explicit mode closed \(tip=<mode>, hizmet, or an explicit tip=all while "all" is off\): no[\s\S]*?setHasSearched\(false\)\s*setError\('Bu hizmet şu anda açık değil\.'\)\s*setWashKey\(''\)\s*setSelectedBrand\(''\)\s*setSelectedCategoryType\(defaultType\)/)
  assert.match(ara,/if \(waitingForFlags\.current \|\| replayOnDefault\.current\) \{\s*waitingForFlags\.current = false\s*replayOnDefault\.current = false\s*handleSearch\(\)\s*\}/,'only a parked or default-replay query restarts, once')
  // The flag effect uses the SAME allowance as the search guard, so a free-text query parked while
  // the flags were pending replays once they resolve with several open modes (no type switch, no loop).
  const flagEffect=ara.slice(ara.indexOf('if (!enabledModes) return'), ara.indexOf('// Auto-search if URL has params'))
  assert.match(flagEffect,/if \(typeAllowed\) \{\s*\/\/ A parked link search restarts[\s\S]*?handleSearch\(\)\s*\}\s*return\s*\}/)
  assert.ok(!/includes\(selectedCategoryType \|\| 'all'\)/.test(flagEffect),'the old includes(selected||all) test is gone')
  assert.match(flagEffect,/\}, \[enabledModes, typeAllowed, handleSearch\]\)/)
  // An explicit tip=all while "all" is off: typeAllowed is false and the explicit branch keeps it closed.
  assert.match(flagEffect,/if \(!selectedCategoryType && !explicitTip\) \{/, 'only a tip-less link takes the replay/default path')
  // The default: "all" when on, else wash, else the first open mode; nothing while pending or off.
  const dt=ara.match(/const defaultType = (enabledModes\r?\n[\s\S]*?)\r?\n  \/\/ A query parked/)[1].replace(/\r\n/g,'\n')
  const multi= modes => !!modes && !modes.includes('all') && modes.length > 1
  const defaultType=(modes)=>evalTS('return '+dt,['enabledModes','multiType'])(modes,multi(modes))
  assert.equal(defaultType(['car_wash','roadside','insurance','car_rental','industrial','all']),'')
  assert.equal(defaultType(['car_wash','roadside']),'','several open modes → every open mode (free text), not wash')
  assert.equal(defaultType(['car_wash','industrial']),'','wash+industrial, all off → free text covers both')
  assert.equal(defaultType(['roadside']),'roadside','single open mode → that mode')
  assert.equal(defaultType(['car_wash']),'car_wash','outage wash-only → wash')
  assert.equal(defaultType([]),'','all off')
  assert.equal(defaultType(undefined),'')
  assert.match(ara,/setSelectedCategoryType\(enabledModes \? defaultType : ''\)/,'clearing filters lands on the same default')
  // Wash+industrial, "all" off: a free-text search is allowed ("Ana Kategori"), runs once, and the
  // closed modes are dropped from the API answer by serviceTypes; a single open mode keeps the
  // outage default and closed links stay closed.
  assert.match(ara,/const multiType = !!enabledModes && !enabledModes\.includes\('all'\) && enabledModes\.length > 1/)
  assert.match(ara,/const typeAllowed = !!enabledModes && \(selectedCategoryType\s*\? \(enabledModes as string\[\]\)\.includes\(selectedCategoryType\)\s*: enabledModes\.includes\('all'\) \|\| !!multiType\)/)
  assert.match(ara,/const list = !selectedCategoryType && modes\s*\? data\.data\.filter\(\(s: ServiceResult\) => keepFreeResult\(s\.serviceTypes \|\| \[\], modes\)\)\s*: data\.data\s*setServices\(list\)/,'free-text results keep open modes only (multi and all+wash)')
  assert.match(ara,/nearby, washLink, searchParams, enabledModes, typeAllowed\]\)/)
  // The booking link carries the matching tip: the selected type, else the service's first enabled type.
  assert.match(ara,/bookingTip=\{bookingTipFor\(service\.serviceTypes, enabledModes, selectedCategoryType \|\| null, washKey\)\}/,'D1: the raw wash key feeds the tip, no flag-derived key')
  assert.match(ara,/href=\{'\/randevu\?serviceId='\+service\.id\+\(bookingTip\?('&|')&tip='\+encodeURIComponent\(bookingTip\):''\)\+\(washKey\?('&|')&hizmet='\+encodeURIComponent\(washKey\):''\)\}/,'tip precedes the wash key in the booking link')
  // /randevu initialises the enabled tip; the linked business and the wash key are kept.
  const rndTip=fs.readFileSync(appPath('randevu/page.tsx'),'utf8')
  assert.match(rndTip,/const tipParam = searchParams\.get\('tip'\)\s*const \[selectedCategoryType, setSelectedCategoryType\] = useState\(\s*tipParam && tipParam !== 'all' \? tipParam : 'car_wash'\)/,'tip from the link initialises the type; "all" falls back to the wash default')
  assert.match(rndTip,/if \(!typeFlags \|\| \(enabledModes as string\[\]\)\.includes\(selectedCategoryType\)\) return\s*const firstOpen = enabledModes\.find\(\(mode\) => mode !== 'all'\) \?\? ''/,'a disabled non-wash tip is replaced by the first open type once the flags are in')
  assert.match(rndTip,/setSelectedCategoryType\('car_wash'\)[\s\S]*?const single = categories\.find\(c => keyOf\(c\.slug\) === incoming\?\.single\)/,'legacy hizmet/campaign links still open on wash')
  assert.match(ara,/\{!\(enabledModes && !enabledModes\.includes\('all'\) && !multiType\) && <option value="">Ana Kategori<\/option>\}/,'the free-text entry is hidden only when a single mode is open')
  // randevu: closed non-wash type → first open type; submit is disabled until the type is allowed.
  assert.match(rndPage,/const firstOpen = enabledModes\.find\(\(mode\) => mode !== 'all'\) \?\? ''/)
  assert.match(rndPage,/'form-services': typeAllowed && !!selectedCategoryType && selectedCategories\.length > 0/)
  // The provider search effect is gated before the wash fetch (and before the locked/incoming branch).
  const effect=rndPage.slice(rndPage.indexOf('  // Fetch services'))
  assert.match(effect,/useEffect\(\(\) => \{\s*setSearchFailed\(false\)\s*if \(!typeAllowed\) \{[\s\S]*?setServicesLoading\(false\)\s*setServices\(\[\]\)\s*setSelectedService\(''\)\s*return\s*\}\s*if \(fixedRight \|\| incoming\) \{/)
  assert.ok(effect.indexOf('if (!typeAllowed)')<effect.indexOf("params.set('wash','1')"),'the gate precedes the wash fetch')
  assert.match(effect,/signedIn, jwt, typeAllowed\]\)/)
})

test('free results and booking tips: concrete open types only (also all+wash), general access kept, tip carried through panel, detail and calendar', () => {
  const lib = load('src/lib/serviceCategory')
  const allModes = ['car_wash','industrial','roadside','car_rental','insurance','all']
  const washAll = ['car_wash','all']
  // serviceMainTypes mirrors the search API rule (explicit type, populated types, wash price, names).
  assert.deepEqual(lib.serviceMainTypes({ service_type: 'all', categories: { data: [] } }), ['car_wash','roadside','car_rental','insurance','industrial'])
  assert.deepEqual(lib.serviceMainTypes({ service_type: 'roadside' }), ['roadside'])
  assert.deepEqual(lib.serviceMainTypes({ categories: { data: [{ id: 10, attributes: { name: 'Motor Bakım', category_type: null } }] } }), ['industrial'])
  assert.deepEqual(lib.serviceMainTypes({ categories: { data: [{ id: 21, attributes: { name: 'Çekici' } }, { id: 41, attributes: { name: 'Motor Onarımı' } }] } }), ['roadside','industrial'], 'mixed untyped provider matches both')
  assert.deepEqual(lib.serviceMainTypes({ categories: { data: [{ id: 3144, attributes: { name: 'Çekici ve Yol Yardımı' } }] } }), ['roadside'])
  assert.deepEqual(lib.serviceMainTypes({ categories: { data: [{ id: 11, attributes: { name: 'İç Temizlik', category_type: 'car_wash' } }] } }), ['car_wash'])
  assert.deepEqual(lib.serviceMainTypes({ categories: { data: [{ id: 16, attributes: { name: 'Motor Bakım' } }] }, car_wash_pricing: { dis: {} } }), ['car_wash'], 'wash price list wins over a name-only category')
  assert.deepEqual(lib.serviceMainTypes({ car_wash_pricing: { dis: {} } }), ['car_wash'])
  assert.deepEqual(lib.serviceMainTypes({}), ['industrial'], 'uncategorized untyped = Oto Servis')
  assert.deepEqual(lib.serviceMainTypes({ categories: { data: [{ id: 51, attributes: { name: 'Her Türlü İş', category_type: 'all' } }] } }), ['car_wash','roadside','car_rental','insurance','industrial'])
  // keepFreeResult: all-on and all-only keep everything; all+wash keeps wash and general rows, drops closed concrete rows.
  for (const types of [['industrial'], ['car_wash'], [], ['roadside','car_rental']]) assert.equal(lib.keepFreeResult(types, allModes), true, 'all on: ' + types)
  for (const types of [['industrial'], [], ['roadside']]) assert.equal(lib.keepFreeResult(types, ['all']), true, 'all only: ' + types)
  assert.equal(lib.keepFreeResult(['car_wash'], washAll), true)
  assert.equal(lib.keepFreeResult(['industrial'], washAll), false, '"all" + wash hides a closed industrial-only service')
  assert.equal(lib.keepFreeResult(['industrial','car_wash'], washAll), true, 'a mixed service stays (wash part is open)')
  assert.equal(lib.keepFreeResult([], washAll), true, 'a service with no concrete type keeps general access while "all" is on')
  assert.equal(lib.keepFreeResult([], ['car_wash','industrial']), false, 'without "all" a typeless service is not a match')
  assert.equal(lib.keepFreeResult(['insurance'], ['car_wash','industrial']), false)
  // bookingTipFor: selected open type, else the service's first open type in flag order, never "all".
  assert.equal(lib.bookingTipFor(['industrial','car_wash'], undefined), '', 'flags unresolved: no invented tip')
  assert.equal(lib.bookingTipFor(['industrial','car_wash'], ['car_wash','industrial']), 'car_wash')
  assert.equal(lib.bookingTipFor(['industrial','car_wash'], ['car_wash','industrial'], 'industrial'), 'industrial', 'selected open type wins')
  assert.equal(lib.bookingTipFor(['industrial'], ['car_wash','industrial'], 'roadside'), 'industrial', 'a closed selected type is ignored')
  assert.equal(lib.bookingTipFor(['industrial'], washAll), '', '"all" is never a booking tip and a closed type is never carried')
  assert.equal(lib.bookingTipFor(['car_wash','industrial'], washAll), 'car_wash')
  assert.equal(lib.bookingTipFor(undefined, ['car_wash']), '')
  // Sources: the panel, the detail page (CTA, calendar slot, campaign) and the detail API use the helpers.
  const panel=fs.readFileSync('src/components/service-search/ServiceDetailPanel.tsx','utf8')
  assert.match(panel,/import \{ useServiceMode \} from '@\/components\/ServiceMode'\s*import \{ bookingTipFor \} from '@\/lib\/serviceCategory'/)
  assert.match(panel,/const \{ enabled \} = useServiceMode\(0\)[\s\S]*?const flags = bookableModes\(enabledModes \?\? enabled\)\s*const activeWashKey = washKey \?\? ''[\s\S]*?const bookingTip = waiting && selectedTip \? selectedTip : bookingTipFor\(service\?\.serviceTypes, flags, selectedTip \?\? null, activeWashKey\)/,'D1: the panel honours the wash key unconditionally; the flags only decide the non-wash tip')
  assert.ok(!/\bwashOpen\b/.test(panel),'the panel never reads the wash flag')
  assert.ok(panel.includes("&servis_id=${service.id}`+(bookingTip ? '&tip='+encodeURIComponent(bookingTip) : '')+(selected ? '&'+selected : '')"), 'panel booking link: serviceId + tip + wash key')
  assert.match(panel,/\{!sample && booking\.bookable && typeOpen \? <BookingLink/,'a closed-only provider gets no panel booking link')
  assert.ok(panel.includes("href={'/servis-ara/'+service.id+(bookingTip ? '?tip='+encodeURIComponent(bookingTip) : '')"), 'panel detail link carries the tip')
  const detail=fs.readFileSync(appPath('servis-ara/[id]/page.tsx'),'utf8')
  assert.match(detail,/import \{ useServiceMode \} from '@\/components\/ServiceMode'\s*import \{ bookingTipFor, serviceMainTypes \} from '@\/lib\/serviceCategory'/)
  assert.match(detail,/const serviceTypes: string\[\] = attrs\.serviceTypes \|\| serviceMainTypes\(attrs\)\s*[\s\S]*?const bookingTip = bookingTipFor\(serviceTypes, enabled, wantedTip, choices\.join\(','\)\)/,'detail reads attributes.serviceTypes first, else the attributes fallback, and honours an explicit tip')
  assert.ok(detail.includes("&serviceId=${service.id}`+(bookingTip ? '&tip='+encodeURIComponent(bookingTip) : '')+washQuery"), 'CTA: serviceId + tip + wash key')
  assert.ok(detail.includes("const slotUrl = `/randevu?date=${selectedCalDay}&time=${slot}&serviceId=${params.id}`+(bookingTip ? '&tip='+encodeURIComponent(bookingTip) : '')+washQuery"), 'calendar slot: date + time + serviceId + tip + wash key')
  assert.ok(detail.includes("router.push(`/randevu?serviceId=${params.id}`+(bookingTip ? '&tip='+encodeURIComponent(bookingTip) : '')+`&campaign=${campaign.id}`)"), 'campaign path carries the tip too')
  const api=fs.readFileSync(appPath('api/services/[id]/route.ts'),'utf8')
  assert.match(api,/import \{ serviceMainTypes \} from '@\/lib\/serviceCategory'/)
  assert.match(api,/serviceTypes: serviceMainTypes\(data\),/,'the detail API reports the same main types as the search API')
})

test('selected enabled type survives card detail link, panel (detail link + booking CTA) and the detail page (CTA, calendar, campaign) for a multi-type provider', () => {
  const {bookingTipFor}=load('src/lib/serviceCategory')
  const ara=fs.readFileSync(appPath('servis-ara/page.tsx'),'utf8')
  const panel=fs.readFileSync('src/components/service-search/ServiceDetailPanel.tsx','utf8')
  const detail=fs.readFileSync(appPath('servis-ara/[id]/page.tsx'),'utf8')
  const modes=['car_wash','industrial']            // wash + oto servis open, "all" off
  const multi=['industrial','car_wash']            // the provider offers both
  // The one rule: an enabled selected type wins over the service's first type; a closed or "all"
  // selection is never carried and only then does the first open type apply; unresolved flags give nothing.
  assert.equal(bookingTipFor(multi,modes,'industrial'),'industrial')
  assert.equal(bookingTipFor(multi,modes,'car_wash'),'car_wash')
  assert.equal(bookingTipFor(multi,modes,null),'car_wash','no selection: the service\'s first open type (unchanged rule)')
  assert.equal(bookingTipFor(multi,modes,'roadside'),'car_wash','a closed selected type is not carried')
  assert.equal(bookingTipFor(multi,modes,'all'),'car_wash','"all" is never a tip')
  assert.equal(bookingTipFor(multi,undefined,'industrial'),'','unresolved flags: no tip is invented')
  assert.equal(bookingTipFor(['roadside'],modes,'industrial'),'industrial','the selection is validated against the flags, not the service list (the list already filtered by it)')
  // Card: the list computes the tip with the selected type AND the active wash key (a key names car_wash);
  // the detail link carries the tip before the wash key.
  assert.match(ara,/bookingTip=\{bookingTipFor\(service\.serviceTypes, enabledModes, selectedCategoryType \|\| null, washKey\)\}/,'the cards get the wash key as the tip\'s fourth argument')
  const cardDetail=(...a)=>evalTS('return '+ara.match(/const detail = ([^\r\n]+)/)[1],['service','bookingTip','washKey','encodeURIComponent'])(...a,encodeURIComponent)
  assert.equal(cardDetail({id:5},'industrial',''),'/servis-ara/5?tip=industrial')
  assert.equal(cardDetail({id:5},'car_wash','dis_yikama'),'/servis-ara/5?tip=car_wash&hizmet=dis_yikama','tip precedes the wash key; a key-carrying link is booked as car_wash')
  assert.equal(cardDetail({id:5},'','dis_yikama'),'/servis-ara/5?hizmet=dis_yikama')
  assert.equal(cardDetail({id:5},'',''),'/servis-ara/5')
  assert.equal(cardDetail({id:5},'car_wash','iç yıkama'),'/servis-ara/5?tip=car_wash&hizmet=i%C3%A7%20y%C4%B1kama','both params are encoded')
  // Panel: the list hands over its resolved flags and the selected type; a closed selection falls back.
  assert.match(ara,/<ServiceDetailPanel\s*service=\{selectedService\}\s*washKey=\{washKey\}\s*selectedTip=\{selectedCategoryType \|\| null\}\s*enabledModes=\{enabledModes\}\s*isOpen=/,'D1: the panel gets the raw wash key')
  assert.match(panel,/selectedTip\?: string \| null/,'the selected type is an optional prop')
  assert.match(panel,/enabledModes\?: ServiceMode\[\]/,'the list flags are an optional prop')
  const panelTip=(...a)=>evalTS('const flags = '+panel.match(/const flags = ([^\r\n]+)/)[1]+'; const activeWashKey='+panel.match(/const activeWashKey = ([^\r\n]+)/)[1]+'; const waiting = '+panel.match(/const waiting = ([^\r\n]+)/)[1]+'; return '+panel.match(/const bookingTip = ([^\r\n]+)/)[1],['service','enabledModes','enabled','selectedTip','washKey','bookingTipFor','bookableModes','awaitsFlags'])(...a,bookingTipFor,bookableModes,awaitsFlags)
  assert.equal(panelTip({serviceTypes:multi},modes,undefined,'industrial',undefined),'industrial','selected type wins (no key: unchanged)')
  assert.equal(panelTip({serviceTypes:multi},modes,undefined,'roadside',undefined),'car_wash','closed selection ignored')
  assert.equal(panelTip({serviceTypes:multi},undefined,modes,'industrial',undefined),'industrial','the panel\'s own flags are the fallback')
  assert.equal(panelTip({serviceTypes:multi},undefined,undefined,'industrial',undefined),'industrial','pending flags: the selection is kept for the detail link; booking waits')
  assert.equal(panelTip({serviceTypes:multi},undefined,undefined,null,undefined),'car_wash','pending flags, no selection: wash is already open (D1)')
  assert.equal(panelTip({serviceTypes:['industrial']},undefined,undefined,null,undefined),'','pending flags: no tip for a non-wash provider')
  assert.equal(panelTip({serviceTypes:multi},['car_wash'],undefined,'industrial',undefined),'car_wash','closed selected type: the open wash type is carried')
  assert.equal(panelTip({serviceTypes:['industrial']},['car_wash'],undefined,null,undefined),'','closed-only provider: no tip')
  // A wash key in the panel's links names the wash type too (D1: whatever the flags say about wash).
  assert.equal(panelTip({serviceTypes:multi},modes,undefined,'industrial','dis_yikama'),'car_wash','wash open + key: car_wash, whatever the selected type')
  assert.equal(panelTip({serviceTypes:multi},['industrial'],undefined,'industrial','dis_yikama'),'car_wash','wash closed in the flags: the key still names wash (D1)')
  assert.equal(panelTip({serviceTypes:multi},undefined,undefined,'industrial','dis_yikama'),'car_wash','pending flags: the key names wash (D1)')
  assert.equal(panelTip({serviceTypes:multi},modes,undefined,'car_wash',undefined),'car_wash','no key: unchanged')
  // The panel's own flags are still read so the component works without the list.
  assert.match(panel,/const \{ enabled \} = useServiceMode\(0\)/)
  // Detail page: the tip comes from the link, else wash for a wash-key link; nothing else is invented.
  const wantedTip=(wanted,tip)=>evalTS('return '+detail.match(/const wantedTip = ([^\r\n]+)/)[1],['wanted','useSearchParams'])(wanted,()=>({get:k=>k==='tip'?tip:null}))
  assert.match(detail,/const wantedTip = useSearchParams\(\)\.get\('tip'\) \|\| \(wanted \? 'car_wash' : null\)/)
  assert.equal(wantedTip('dis_yikama',null),'car_wash','a wash-key link without a tip books as wash')
  assert.equal(wantedTip('',null),null,'a bare detail link invents no type')
  assert.equal(wantedTip('','industrial'),'industrial','an explicit tip is kept')
  assert.equal(wantedTip('dis_yikama','all'),'all','an explicit tip=all is left for bookingTipFor to drop')
  assert.match(detail,/const bookingTip = bookingTipFor\(serviceTypes, enabled, wantedTip, choices\.join\(','\)\)/,'the detail validates the tip against the enabled modes (and lets a chosen wash service name the type)')
  assert.equal(bookingTipFor(multi,modes,wantedTip('','industrial')),'industrial','multi-type provider: CTA, calendar slot and campaign all read this one value')
  assert.equal(bookingTipFor(multi,modes,wantedTip('','roadside')),'car_wash','a closed tip from the link is dropped and the first open type applies')
  assert.equal(bookingTipFor(multi,modes,wantedTip('dis_yikama',null)),'car_wash','a wash-key link books as wash on a multi-type provider')
 })

test('map keeps the tip; wash choices, prices, campaigns and hizmet stay available whatever the wash flag says (D1); closed-only providers get no booking action', () => {
  const ara=fs.readFileSync(appPath('servis-ara/page.tsx'),'utf8')
  const map=fs.readFileSync('src/components/service-search/ServiceMap.tsx','utf8')
  const detail=fs.readFileSync(appPath('servis-ara/[id]/page.tsx'),'utf8')
  const panel=fs.readFileSync('src/components/service-search/ServiceDetailPanel.tsx','utf8')
  const {bookingTipFor}=load('src/lib/serviceCategory')
  const multi=['industrial','car_wash']
  const flagsOf=(...a)=>evalTS('return ('+ara.match(/tipOf=\{(id => [^\r\n]+?)\}\s*washKey=/)[1]+')(id, processedServices, enabledModes, selectedCategoryType, washKey, bookingTipFor)',['id','processedServices','enabledModes','selectedCategoryType','washKey','bookingTipFor'])(...a,bookingTipFor)
  const list=[{id:1,serviceTypes:multi},{id:2,serviceTypes:['industrial']},{id:3}]
  assert.match(ara,/<ServiceMap services=\{processedServices\} origin=\{userLocation\}\s*tipOf=\{id => bookingTipFor\(processedServices\.find\(s => s\.id === id\)\?\.serviceTypes, enabledModes, selectedCategoryType \|\| null, washKey\)\}\s*washKey=\{washKey\}\/>/,'the list hands the map the same per-service tip (selected type + wash key) and the wash key the cards use')
  assert.equal(flagsOf(1,list,['car_wash','industrial'],'industrial',''),'industrial')
  assert.equal(flagsOf(1,list,['car_wash','industrial'],'',''),'car_wash','free-text list: the service\'s first open type, as the cards do')
  assert.equal(flagsOf(2,list,['car_wash'],null,''),'','closed-only provider: no tip')
  assert.equal(flagsOf(3,list,['car_wash','industrial'],'industrial',''),'industrial','a service without reported types still carries the selection')
  assert.equal(flagsOf(1,list,undefined,'industrial',''),'','pending flags: no tip')
  // The map's tip resolver reads the active key exactly like the cards: a key names car_wash.
  assert.equal(flagsOf(1,list,['car_wash','industrial'],'industrial','dis_yikama'),'car_wash','wash open + key (tip=industrial&hizmet=… link): car_wash')
  assert.equal(flagsOf(1,list,['car_wash','industrial'],'','dis_yikama'),'car_wash')
  assert.equal(flagsOf(1,list,['industrial'],'industrial','dis_yikama'),'car_wash','wash closed in the flags: the key still names wash (D1)')
  assert.equal(flagsOf(1,list,undefined,'industrial','dis_yikama'),'','pending flags: no tip')
  // Map: the "Detayları Gör" link carries that tip (encoded), never anything else.
  assert.match(map,/tipOf\?:\(id:number\)=>string; washKey\?:string/,'the map takes a per-service tip resolver and the wash key')
  const tipExpr=map.match(/const bookingTip = ([^\r\n]+)/)[1].replace(/;$/,'')
  const hrefExpr=map.match(/href=\{'\/servis-ara\/'\+selected\.id([^\r\n]+?)\}>Detayları Gör/)[1]
  // The href expression is byte-identical to the card's (tip first, then the wash key).
  const cardExpr=ara.match(/const detail = '\/servis-ara\/'\+service\.id([^\r\n]+)/)[1].replace(/;$/,'')
  assert.equal(hrefExpr,cardExpr,'map detail link = card detail link')
  const mapHref=(id,tipOf,washKey)=>evalTS("const bookingTip = "+tipExpr+"; return '/servis-ara/'+selected.id"+hrefExpr,['selected','tipOf','washKey','encodeURIComponent'])({id},tipOf,washKey,encodeURIComponent)
  assert.equal(mapHref(7,undefined,''),'/servis-ara/7')
  assert.equal(mapHref(7,()=> 'industrial',''),'/servis-ara/7?tip=industrial')
  assert.equal(mapHref(7,()=> '',''),'/servis-ara/7')
  assert.equal(mapHref(7,undefined,'dis_yikama'),'/servis-ara/7?hizmet=dis_yikama','wash key without a tip')
  assert.equal(mapHref(7,()=> 'car_wash','dis_yikama'),'/servis-ara/7?tip=car_wash&hizmet=dis_yikama','tip precedes the wash key, exactly like the card')
  assert.equal(mapHref(7,()=> 'car_wash','iç yıkama'),'/servis-ara/7?tip=car_wash&hizmet=i%C3%A7%20y%C4%B1kama')
  assert.equal(mapHref(7,()=> 'industrial','dis_yikama'),'/servis-ara/7?tip=industrial&hizmet=dis_yikama','the map passes both values through untouched (the list never hands it a non-wash tip with a key)')
  assert.match(map,/\{open && <FullMap pins=\{pins\} origin=\{origin\} close=\{\(\)=>show\(false\)\} tipOf=\{tipOf\} washKey=\{washKey\}\//,'the full map receives the resolver and the wash key')
  // Detail page (D1): the wash campaign fetch, the rail, the choices and the prices never read the wash flag;
  // the campaign CTA needs the bookable state (an open non-wash type), so no enabled-looking button for a closed provider.
  const fetchEffect=detail.slice(detail.indexOf('// Mobile service-detail.tsx: /wash-home-campaigns/grouped'), detail.indexOf('// Mobile CarWashHome.fetchUserCampaignContext'))
  assert.match(fetchEffect,/if \(!params\.id\) \{ setWashCampaigns\(\[\]\); return \}/,'no business: no campaign fetch, stale campaigns cleared')
  assert.match(fetchEffect,/\}, \[params\.id, reload\]\)/,'the fetch reruns on the business and "Tekrar dene" only: the wash flag is no dependency')
  assert.ok(!/\bwashOpen\b/.test(detail),'the detail page never defines the wash flag')
  assert.match(detail,/\{washCampaigns\.length > 0 && \(/,'the wash campaign rail needs campaigns only: a not-yet-bookable wash business keeps its cards')
  assert.ok(!/\{washOpen && canBook && washCampaigns/.test(detail),'bookability is not part of the rail gate (HEAD behaviour); the CTA alone is disabled')
  assert.match(detail,/const ctaEnabled = canBook && !ornekIsletme && eligibility\.eligible/,'a campaign CTA is enabled only while the provider is bookable')
  assert.match(detail,/const \{ enabled: flags \} = useServiceMode\(0\)\s*\/\/[^\n]*\n\s*\/\/[^\n]*\n\s*const enabled = bookableModes\(flags\)\s*\/\/ The type the visitor came with/,'the flags are read for the type gate only, before the fetch effects')
  const typeOpen=(flags,types)=>evalTS('const serviceTypes=types; return '+detail.match(/const typeOpen = ([^\r\n]+)/)[1],['enabled','types','waiting'])(bookableModes(flags),types,false)
  assert.equal(typeOpen(['industrial'],multi),true,'multi provider stays bookable on its open type when wash is closed')
  assert.equal(typeOpen(['car_wash'],['industrial']),false,'closed-only provider is not bookable')
  assert.equal(typeOpen(undefined,['industrial']),false,'pending flags: a non-wash provider fails closed')
  assert.equal(typeOpen(undefined,multi),true,'pending flags: a provider with wash is bookable at once (D1)')
  assert.equal(typeOpen(['industrial'],['car_wash']),true,'wash off in the flags: a wash provider stays bookable (D1)')
  assert.equal(typeOpen(['car_wash','roadside','car_rental','insurance','industrial','all'],multi),true)
  const choicesExpr=detail.match(/const choices = ([^\r\n]+(?:\r?\n[^\r\n]+)*?)\r?\n  const washQuery/)[1].replace(/;$/,'')
  const choicesOf=(enabled,draft,wanted,pricing)=>evalTS('const serviceSource="5/x"; const draftServices='+JSON.stringify(draft)+'; const attrs={car_wash_pricing:'+JSON.stringify(pricing)+'}; return '+choicesExpr,['wanted','offersWashKey'])(wanted,(p,k)=>!!p?.[k])
  assert.deepEqual(choicesOf(['car_wash','industrial'],undefined,'dis_yikama',{dis_yikama:{}}),['dis_yikama'],'wash open: the linked key is chosen')
  assert.deepEqual(choicesOf(['industrial'],undefined,'dis_yikama',{dis_yikama:{}}),['dis_yikama'],'wash closed in the flags: the linked hizmet is kept (D1)')
  assert.deepEqual(choicesOf(undefined,undefined,'dis_yikama',{dis_yikama:{}}),['dis_yikama'],'pending flags: the linked hizmet is kept (D1)')
  assert.deepEqual(choicesOf(['industrial'],{source:'5/x',keys:['dis_yikama']},'',{dis_yikama:{}}),['dis_yikama'],'earlier draft choices come back whatever the flags say (D1)')
  assert.deepEqual(choicesOf(['car_wash','industrial'],{source:'5/x',keys:['ic_temizlik']},'',{dis_yikama:{}}),['ic_temizlik'],'wash open: draft choices are kept')
  // Every wash surface and the booking actions read the gates.
  assert.match(detail,/const canBook = bookingInfo\.bookable && typeOpen/,'CTA and calendar slots need an open type')
  assert.match(detail,/<ServiceChoices [^>]*bookable=\{canBook && !ornekIsletme\}/,'wash choices only while the provider is bookable (no wash flag)')
  assert.match(detail,/\{rows\.length > 0 \? <div className=\{panel \+ ' lg:p-5'\}>\s*<ServiceChoices/,'wash prices always (no wash flag, no bookable gate)')
  assert.match(detail,CAMPAIGN_GUARD,'a wash campaign never reaches /randevu while the provider is closed')
  assert.match(detail,/const clickable = !busy && canBook && !ornekIsletme/,'calendar slots follow canBook')
  assert.match(detail,/const ctaLabel = ornekIsletme \? 'Örnek İşletme' : waiting \? 'Yükleniyor…' : !typeOpen \? 'Şu anda açık değil' : bookingInfo\.shortLabel \|\| 'Uygun değil'/,'the disabled CTA names the closed state; a non-wash visitor sees a neutral label while the flags are pending')
  // Panel: the same type gate; the hizmet key rides along unconditionally.
  const pOpen=(flags,types)=>evalTS('return '+panel.match(/const typeOpen = ([^\r\n]+)/)[1],['flags','service','waiting'])(bookableModes(flags),{serviceTypes:types},false)
  assert.deepEqual([pOpen(['car_wash'],multi),pOpen(['car_wash'],['industrial']),pOpen(undefined,['industrial']),pOpen(['car_wash'],undefined)],[true,false,false,false],'open type / closed-only / pending non-wash / no reported types')
  assert.deepEqual([pOpen(undefined,multi),pOpen(['industrial'],['car_wash'])],[true,true],'wash is open while pending and with its flag off (D1)')
  const pSel=(washKey,flags)=>evalTS('const activeWashKey='+panel.match(/const activeWashKey = ([^\r\n]+)/)[1]+'; return '+panel.match(/const selected = ([^\r\n]+)/)[1],['washKey','flags','encodeURIComponent'])(washKey,flags,encodeURIComponent)
  assert.equal(pSel('dis_yikama',['car_wash']),'hizmet=dis_yikama')
  assert.equal(pSel('dis_yikama',['industrial']),'hizmet=dis_yikama','wash closed in the flags: the panel link still carries the hizmet (D1)')
  assert.equal(pSel('dis_yikama',undefined),'hizmet=dis_yikama','pending flags: the panel link still carries the hizmet (D1)')
 })

test('list page: the raw wash key feeds cards, map, panel, chip and filter directly; no wash-flag derivation exists, so the key rides along in every flag state (D1)', () => {
  const ara=fs.readFileSync(appPath('servis-ara/page.tsx'),'utf8')
  const map=fs.readFileSync('src/components/service-search/ServiceMap.tsx','utf8')
  const panel=fs.readFileSync('src/components/service-search/ServiceDetailPanel.tsx','utf8')
  const {bookingTipFor}=load('src/lib/serviceCategory')
  assert.ok(!/\bwashOpen\b/.test(ara) && !/activeWashKey/.test(ara),'the list derives no wash flag and no gated key')
  assert.match(ara,/const \[washKey, setWashKey\] = useState\(\(\) => \{ const k = searchParams\.get\('hizmet'\) \|\| ''; return SERVICE_LABELS\[k\] \? k : '' \}\)/,'the raw state keeps the link value')
  // Every wash surface reads the raw key.
  assert.match(ara,/<ServiceMap services=\{processedServices\} origin=\{userLocation\}\s*tipOf=\{id => bookingTipFor\(processedServices\.find\(s => s\.id === id\)\?\.serviceTypes, enabledModes, selectedCategoryType \|\| null, washKey\)\}\s*washKey=\{washKey\}\/>/,'the map gets the key, as the tip\'s fourth argument and as the key')
  assert.match(ara,/<ServiceCard service=\{service\} openStatus=\{openStatus\} viewMode=\{viewMode\} onDetailClick=\{setSelectedService\}\s*washKey=\{washKey\} favorite=\{favorite\} showWash=\{selectedCategoryType==='car_wash'\}\s*bookingTip=\{bookingTipFor\(service\.serviceTypes, enabledModes, selectedCategoryType \|\| null, washKey\)\}\/>/,'the cards get the key, as the tip\'s fourth argument and as the key')
  assert.match(ara,/<ServiceDetailPanel\s*service=\{selectedService\}\s*washKey=\{washKey\}\s*selectedTip=\{selectedCategoryType \|\| null\}\s*enabledModes=\{enabledModes\}/,'the panel gets the same key')
  assert.match(ara,/\{washKey && \(\s*<button type="button" onClick=\{\(\) => setWashKey\(''\)\} aria-label=\{SERVICE_LABELS\[washKey\] \+ ' filtresini kaldır'\}[\s\S]*?\{SERVICE_LABELS\[washKey\]\} ×\s*<\/button>\s*\)\}/,'the wash filter chip follows the key')
  assert.match(ara,/const targets = useMemo\(\(\) => services\.filter\(s => \{\s*if \(source === 'nearby' && !validPoint\(s\)\) return false\s*if \(!washKey\) return true\s*if \(source === 'wash' && s\.availableServiceKeys\?\.length\) return s\.availableServiceKeys\.includes\(washKey\)\s*return offersWashKey\(s\.car_wash_pricing, washKey\)\s*\}\),\[services,source,washKey\]\)/,'the list filter follows the key')
  assert.match(ara,/onlyDiscount \|\| washKey \|\| userLocation/,'the key is an active filter')
  assert.match(ara,/\[onlyDiscount,showOpenOnly,showOfficialOnly,sortBy,washKey\]/,'the page resets when the key changes')
  const cardDetail=(...a)=>evalTS('return '+ara.match(/const detail = ([^\r\n]+)/)[1],['service','bookingTip','washKey','encodeURIComponent'])(...a,encodeURIComponent)
  const cardBooking=(...a)=>evalTS("return '/randevu?serviceId='+service.id"+ara.match(/<BookingLink href=\{'\/randevu\?serviceId='\+service\.id([^\r\n]+?)\} className=/)[1],['service','bookingTip','washKey','encodeURIComponent'])(...a,encodeURIComponent)
  const mixed={id:5,serviceTypes:['industrial','car_wash']}
  const listTip=(service,modes,selected,key)=>bookingTipFor(service.serviceTypes,modes,selected||null,key)
  const modes=['car_wash','industrial']
  const key='dis_yikama'
  // Every flag state: the key survives untouched and names car_wash as soon as the flags resolve; pending flags
  // give no tip but the key still rides along.
  assert.equal(listTip(mixed,modes,'industrial',key),'car_wash','wash open: car_wash')
  assert.equal(listTip(mixed,['industrial'],'industrial',key),'car_wash','wash closed in the flags: still car_wash (D1)')
  assert.equal(listTip(mixed,undefined,'industrial',key),'','pending: no tip invented (the type flags are a separate gate)')
  for (const [state,label] of [[modes,'wash open'],[['industrial'],'wash closed in the flags']]) {
    const tip=listTip(mixed,state,'industrial',key)
    assert.equal(cardDetail(mixed,tip,key),'/servis-ara/5?tip=car_wash&hizmet=dis_yikama',label+': the card detail link names car_wash')
    assert.equal(cardBooking(mixed,tip,key),'/randevu?serviceId=5&tip=car_wash&hizmet=dis_yikama',label+': the card booking link names car_wash')
  }
  assert.equal(cardDetail(mixed,'',key),'/servis-ara/5?hizmet=dis_yikama','pending: the card detail link carries the key without a tip')
  assert.equal(cardBooking(mixed,'',key),'/randevu?serviceId=5&hizmet=dis_yikama','pending: the card booking link carries the key without a tip')
  // No key → the incoming tip is kept.
  assert.equal(listTip(mixed,modes,'industrial',''),'industrial','no key: the incoming tip is kept')
  assert.equal(cardDetail(mixed,listTip(mixed,modes,'industrial',''),''),'/servis-ara/5?tip=industrial')
  assert.equal(cardDetail(mixed,listTip(mixed,modes,'car_wash','iç yıkama'),'iç yıkama'),'/servis-ara/5?tip=car_wash&hizmet=i%C3%A7%20y%C4%B1kama')
  // Map: the same resolver value and the same key through the untouched link expression; card link = map link.
  const tipExpr=map.match(/const bookingTip = ([^\r\n]+)/)[1].replace(/;$/,'')
  const hrefExpr=map.match(/href=\{'\/servis-ara\/'\+selected\.id([^\r\n]+?)\}>Detayları Gör/)[1]
  const mapHref=(id,tip,key)=>evalTS("const bookingTip = "+tipExpr+"; return '/servis-ara/'+selected.id"+hrefExpr,['selected','tipOf','washKey','encodeURIComponent'])({id},()=>tip,key,encodeURIComponent)
  const cardAndMap=(state,selected,key)=>{const tip=listTip(mixed,state,selected,key);return {card:cardDetail(mixed,tip,key),map:mapHref(5,tip,key)}}
  assert.deepEqual(cardAndMap(modes,'industrial',key),{card:'/servis-ara/5?tip=car_wash&hizmet=dis_yikama',map:'/servis-ara/5?tip=car_wash&hizmet=dis_yikama'},'a key-carrying list: card link = map link, both car_wash')
  assert.deepEqual(cardAndMap(['industrial'],'industrial',key),{card:'/servis-ara/5?tip=car_wash&hizmet=dis_yikama',map:'/servis-ara/5?tip=car_wash&hizmet=dis_yikama'},'wash closed in the flags: card = map, both car_wash (D1)')
  assert.deepEqual(cardAndMap(undefined,'industrial',key),{card:'/servis-ara/5?hizmet=dis_yikama',map:'/servis-ara/5?hizmet=dis_yikama'},'pending: card = map, the key without a tip')
  assert.deepEqual(cardAndMap(modes,'',''),{card:'/servis-ara/5?tip=car_wash',map:'/servis-ara/5?tip=car_wash'},'free-text list without a key: unchanged')
  // Panel: the same key and the same tip; its detail link equals the card's.
  const pActive=panel.match(/const activeWashKey = ([^\r\n]+)/)[1]
  const pSel=(washKey)=>evalTS('const activeWashKey='+pActive+'; return '+panel.match(/const selected = ([^\r\n]+)/)[1],['washKey','encodeURIComponent'])(washKey,encodeURIComponent)
  const panelHrefExpr=panel.match(/href=\{'\/servis-ara\/'\+service\.id([^\r\n]+?)\}\s*className=/)[1]
  const panelDetail=(flags,selectedTip,washKey)=>evalTS('const activeWashKey='+pActive+'; const waiting=false; const bookingTip='+panel.match(/const bookingTip = ([^\r\n]+)/)[1]+'; const selected='+panel.match(/const selected = ([^\r\n]+)/)[1]+"; return '/servis-ara/'+service.id"+panelHrefExpr,['service','flags','selectedTip','washKey','bookingTipFor','encodeURIComponent'])(mixed,bookableModes(flags),selectedTip,washKey,bookingTipFor,encodeURIComponent)
  assert.equal(panelDetail(modes,'industrial','dis_yikama'),'/servis-ara/5?tip=car_wash&hizmet=dis_yikama','panel: wash open + key → car_wash, the same link as the card and the map')
  assert.equal(panelDetail(modes,'industrial',''),'/servis-ara/5?tip=industrial','panel: no key → unchanged')
  assert.equal(panelDetail(['industrial'],'industrial','dis_yikama'),'/servis-ara/5?tip=car_wash&hizmet=dis_yikama','panel: wash closed in the flags → still car_wash + hizmet (D1)')
  assert.equal(panelDetail(undefined,'industrial','dis_yikama'),'/servis-ara/5?tip=car_wash&hizmet=dis_yikama','panel: pending → car_wash + hizmet at once (D1)')
  assert.equal(pSel('dis_yikama'),'hizmet=dis_yikama','the panel link always carries the hizmet')
  assert.equal(pSel(''),'','no key: nothing invented')
})

test('detail page: a chosen wash service books as car_wash whatever tip the link came with and whatever the flags say, no choice keeps the incoming tip; the campaign context follows the session only (D1)', async () => {
  const {bookingTipFor}=load('src/lib/serviceCategory')
  const {buildUserCampaignContext}=load('src/lib/serviceAvailability')
  const detail=fs.readFileSync(appPath('servis-ara/[id]/page.tsx'),'utf8')
  const modes=['car_wash','industrial'], multi=['industrial','car_wash']
  // The rule (D1): the link's wash key names the type, unconditionally; callers passing no key are unchanged.
  assert.equal(bookingTipFor(multi,modes,'industrial','dis_yikama'),'car_wash','tip=industrial + a chosen wash service → car_wash')
  assert.equal(bookingTipFor(multi,modes,'industrial','dis_yikama,ic_temizlik'),'car_wash','several keys')
  assert.equal(bookingTipFor(multi,modes,null,'dis_yikama'),'car_wash','a bare hizmet link books as wash')
  assert.equal(bookingTipFor(multi,modes,'industrial',''),'industrial','no choice: the incoming tip is kept')
  assert.equal(bookingTipFor(multi,modes,'industrial',undefined),'industrial','callers passing no key are unchanged')
  assert.equal(bookingTipFor(multi,modes,'industrial',null),'industrial')
  assert.equal(bookingTipFor(multi,modes,null,undefined),'car_wash','no key, no tip: first open type (unchanged)')
  assert.equal(bookingTipFor(multi,['industrial'],'industrial','dis_yikama'),'car_wash','wash closed in the flags: the key still names wash (D1)')
  assert.equal(bookingTipFor(multi,undefined,'industrial','dis_yikama'),'','pending flags: no tip')
  assert.match(detail,/const bookingTip = bookingTipFor\(serviceTypes, enabled, wantedTip, choices\.join\(','\)\)/,'the tip reads the wash keys the link will carry')
  // choices → washQuery → tip → link, evaluated end to end from the page source.
  const choicesExpr=detail.match(/const choices = ([^\r\n]+(?:\r?\n[^\r\n]+)*?)\r?\n  const washQuery/)[1].replace(/;$/,'')
  const washQueryExpr=detail.match(/const washQuery = ([^\r\n]+)/)[1].replace(/;$/,'')
  const wantedTipExpr=detail.match(/const wantedTip = ([^\r\n]+)/)[1]
  const ctaExpr=detail.match(/<BookingLink href=\{`\/randevu\?servis=\$\{encodeURIComponent\(attrs\.name\)\}&serviceId=\$\{service\.id\}`\+([^\r\n]+?)\} className=/)[1]
  assert.equal(ctaExpr,"(bookingTip ? '&tip='+encodeURIComponent(bookingTip) : '')+washQuery",'CTA: serviceId + tip + wash key')
  const bookingHref=(flags,wanted,tip,draft)=>evalTS('const serviceSource="5/"+(wanted||""); const draftServices='+JSON.stringify(draft)+'; const attrs={car_wash_pricing:{dis_yikama:{}}}; const choices='+choicesExpr+'; const washQuery='+washQueryExpr+'; const wantedTip='+wantedTipExpr+'; const serviceTypes='+JSON.stringify(multi)+'; const bookingTip=bookingTipFor(serviceTypes, enabled, wantedTip, choices.join(",")); return "/randevu?serviceId=5"+'+ctaExpr,['enabled','wanted','useSearchParams','offersWashKey','bookingTipFor','encodeURIComponent'])(bookableModes(flags),wanted,()=>({get:k=>k==='tip'?tip:null}),(p,k)=>!!p?.[k],bookingTipFor,encodeURIComponent)
  assert.equal(bookingHref(modes,'','industrial',undefined),'/randevu?serviceId=5&tip=industrial','?tip=industrial, nothing chosen: the incoming tip (MIXED-G / WASH-ON industrial)')
  assert.equal(bookingHref(modes,'','industrial',{source:'5/',keys:['dis_yikama']}),'/randevu?serviceId=5&tip=car_wash&hizmet=dis_yikama','?tip=industrial, "Dış Yıkama" chosen on the page → car_wash')
  assert.equal(bookingHref(modes,'dis_yikama','industrial',undefined),'/randevu?serviceId=5&tip=car_wash&hizmet=dis_yikama','?tip=industrial&hizmet=dis_yikama → car_wash')
  assert.equal(bookingHref(modes,'dis_yikama',null,undefined),'/randevu?serviceId=5&tip=car_wash&hizmet=dis_yikama','MIXED-H / WASH-ON wash: unchanged')
  assert.equal(bookingHref(modes,'',null,undefined),'/randevu?serviceId=5&tip=car_wash','bare link: first open type (unchanged)')
  assert.equal(bookingHref(modes,'','industrial',{source:'5/ic_temizlik',keys:['dis_yikama']}),'/randevu?serviceId=5&tip=industrial','a draft from another link is ignored')
  assert.equal(bookingHref(modes,'','all',{source:'5/',keys:['dis_yikama']}),'/randevu?serviceId=5&tip=car_wash&hizmet=dis_yikama','tip=all + choice → car_wash')
  assert.equal(bookingHref(['industrial'],'dis_yikama','industrial',undefined),'/randevu?serviceId=5&tip=car_wash&hizmet=dis_yikama','wash closed in the flags (WASH-OFF): the key is kept and names car_wash (D1)')
  assert.equal(bookingHref(undefined,'dis_yikama','industrial',undefined),'/randevu?serviceId=5&tip=car_wash&hizmet=dis_yikama','pending flags: car_wash + key at once (D1)')
  // The campaign context (D1): the session alone decides; the flags are never read.
  const ctx=detail.slice(detail.indexOf('// Mobile CarWashHome.fetchUserCampaignContext'), detail.indexOf('const favoriteVersion'))
  assert.match(ctx,/if \(!currentUser\?\.jwt\) \{ setUserCampaignContext\(null\); return \}/,'no jwt: no request and a stale context is cleared')
  assert.match(ctx,/\}, \[currentUser\?\.jwt, reload\]\)/,'the effect reruns on the session and "Tekrar dene" only: the wash flag is no dependency')
  assert.ok(!/\bwashOpen\b/.test(ctx),'the context fetch never reads the wash flag')
  const ctxBody=ctx.match(/useEffect\(\(\) => \{([\s\S]*?)\n  \}, \[currentUser\?\.jwt, reload\]\)/)[1]
  const runCtx=(user)=>new Promise(resolve=>{const calls=[],sets=[]
    const api=(...a)=>{calls.push(a);return Promise.resolve({data:{}})}
    const cleanup=evalTS(ctxBody,['currentUser','api','setUserCampaignContext','buildUserCampaignContext'])(user,api,v=>sets.push(v),buildUserCampaignContext)
    setTimeout(()=>resolve({calls,sets,cleanup}),0)})
  let r=await runCtx(null);assert.deepEqual(r.calls,[],'guest: no request');assert.deepEqual(r.sets,[null],'a stale context is cleared')
  r=await runCtx({jwt:'t'})
  assert.deepEqual(r.calls,[['service-user-wash-counts/my-all-service-stats','GET',undefined,'t']],'signed in: the one request, with the session token, whatever the flags say')
  assert.equal(r.sets.length,1,'the context is set from the answer');assert.equal(typeof r.cleanup,'function')
  assert.match(detail,/\{washCampaigns\.length > 0 && \(/,'the only reader of the context (campaign eligibility) renders on the campaigns alone')
  assert.match(detail,/\{washCampaigns\.length > 0 && \(\s*<ServiceDiscounts [\s\S]*?isUserEligibleForCampaign\(campaign, Number\(params\.id\), userCampaignContext\)/,'the discount sheet reads the context')
})

test('disabled booking CTA is never empty: a closed or unresolved type shows "Şu anda açık değil" on the detail page and the panel; booking states keep their labels; no wash-flag label is left', () => {
  const detail=fs.readFileSync(appPath('servis-ara/[id]/page.tsx'),'utf8')
  const panel=fs.readFileSync('src/components/service-search/ServiceDetailPanel.tsx','utf8')
  const detailExpr=detail.match(/const ctaLabel = ([^\r\n]+)/)[1]
  assert.equal(detailExpr,"ornekIsletme ? 'Örnek İşletme' : waiting ? 'Yükleniyor…' : !typeOpen ? 'Şu anda açık değil' : bookingInfo.shortLabel || 'Uygun değil'")
  // 2026-12-28 phone view: the bar's buttons are 52px high with a 16px radius and 20px icons (the mobile set) below lg (mobile fabContainer); from lg the card's 48px, 12px and 16px.
  assert.match(detail,/<button type="button" disabled aria-disabled="true" title=\{[^\r\n]*?\} className="flex min-h-\[52px\] lg:min-h-12 items-center justify-center gap-2 lg:gap-1\.5 lg:px-2 py-3 rounded-2xl lg:rounded-xl font-bold text-sm lg:text-base lg:leading-tight bg-th-overlay\/20 text-th-fg-muted cursor-not-allowed"><MciCalendarRemoveOutline className="w-5 h-5 lg:w-4 lg:h-4 lg:shrink-0" aria-hidden \/>\{ctaLabel\}<\/button>/,'the disabled detail CTA renders the label; the flag-pending busy state is gone with the wash gate')
  const detailLabel=(...a)=>evalTS('return '+detailExpr,['ornekIsletme','typeOpen','bookingInfo','waiting'])(...a)
  const bookable={bookable:true,shortLabel:null}
  assert.equal(detailLabel(false,false,bookable),'Şu anda açık değil','unresolved or closed type: the closed label')
  assert.equal(detailLabel(false,true,bookable),'Uygun değil','bookable and open: the link renders instead; the label can never be empty')
  assert.equal(detailLabel(false,true,{bookable:false,shortLabel:'Kapalı'}),'Kapalı')
  assert.equal(detailLabel(false,true,{bookable:false,shortLabel:'Uygun değil'}),'Uygun değil')
  assert.equal(detailLabel(false,true,{bookable:false,shortLabel:''}),'Uygun değil','an empty booking label falls back')
  assert.equal(detailLabel(false,false,{bookable:false,shortLabel:'Kapalı'}),'Şu anda açık değil','the closed type still wins over the booking state, as before')
  assert.equal(detailLabel(true,false,bookable),'Örnek İşletme')
  assert.match(detail,/const canBook = bookingInfo\.bookable && typeOpen/,'nothing is bookable while the type is unresolved: the button stays disabled')
  // The same on the panel, through the list's flags or its own read.
  const panelExpr=panel.match(/const ctaLabel = ([^\r\n]+)/)[1]
  assert.equal(panelExpr,"sample ? 'Örnek İşletme' : waiting ? 'Yükleniyor…' : !typeOpen ? 'Şu anda açık değil' : booking.shortLabel || 'Uygun değil'")
  assert.match(panel,/<button disabled className="w-full rounded-xl bg-th-overlay\/5 px-3 py-4 font-semibold text-th-fg-sub">\s*\{ctaLabel\}\s*<\/button>/,'the disabled panel CTA renders the label; the flag-pending busy state is gone')
  assert.match(panel,/\{!sample && booking\.bookable && typeOpen \? <BookingLink/,'the link still needs a bookable provider with an open type')
  const panelLabel=(...a)=>evalTS('return '+panelExpr,['sample','typeOpen','booking','waiting'])(...a)
  assert.deepEqual([detailLabel(false,false,bookable,true),panelLabel(false,false,bookable,true),detailLabel(true,false,bookable,true)],['Yükleniyor…','Yükleniyor…','Örnek İşletme'],'waiting for the flags: neutral, never "closed"')
  assert.equal(panelLabel(false,false,bookable),'Şu anda açık değil','unresolved or closed type: visible label')
  assert.equal(panelLabel(false,true,bookable),'Uygun değil')
  assert.equal(panelLabel(false,true,{bookable:false,shortLabel:'Kapalı'}),'Kapalı')
  assert.equal(panelLabel(false,true,{bookable:false,shortLabel:''}),'Uygun değil')
  assert.equal(panelLabel(true,false,bookable),'Örnek İşletme')
  // With the list's resolved flags the panel never shows "loading" while its own read is still pending.
  assert.match(panel,/const flags = bookableModes\(enabledModes \?\? enabled\)/,'the list flags win over the panel\'s own read')
})

test('detail page: the wash campaign rail needs campaigns only — a wash business that cannot be booked now keeps its cards with a disabled CTA; no wash flag (D1)', () => {
  const detail=fs.readFileSync(appPath('servis-ara/[id]/page.tsx'),'utf8')
  const railExpr=detail.match(/\{(washCampaigns\.length > 0) && \(/)[1]
  assert.ok(!/\bwashOpen\b/.test(detail),'no wash flag on the page')
  const shown=(count)=>evalTS('return '+railExpr,['washCampaigns'])({length:count})
  assert.deepEqual([shown(1),shown(0)],[true,false],'campaigns: shown; none: hidden — the flags play no part')
  assert.ok(!/\{washOpen && canBook && washCampaigns/.test(detail),'bookability is not part of the rail gate any more')
  // P20: also disabled while the server is being asked for this click, and after its refusal of the campaign.
  assert.match(detail,/const ctaEnabled = canBook && !ornekIsletme && eligibility\.eligible && campaignGate\.busy == null && !refused/,'the CTA alone follows bookability')
  const cta=(canBook,ornekIsletme,eligible,gate={busy:null},refused=null)=>evalTS('const campaignGate='+JSON.stringify(gate)+'; const refused='+JSON.stringify(refused)+'; return '+detail.match(/const ctaEnabled = ([^\r\n]+)/)[1],['canBook','ornekIsletme','eligibility'])(canBook,ornekIsletme,{eligible})
  assert.deepEqual([cta(false,false,true),cta(true,false,true),cta(true,true,true),cta(true,false,false)],[false,true,false,false],'not bookable now (available false / no hours / closed type) → cards visible, CTA disabled; bookable → enabled')
  assert.deepEqual([cta(true,false,true,{busy:1}),cta(true,false,true,{busy:null},'Bu serviste ilk yıkama hakkını kullandın'),cta(true,false,true,{busy:null},null)],[false,false,true],'the server being asked, or its refusal, disables the CTA; otherwise the local rule decides')
  // canBook itself: the booking state AND an open type (unresolved flags fail closed for every type but wash).
  const canBook=(bookable,types,flags)=>evalTS('const bookingInfo={bookable}; const serviceTypes=types; const typeOpen='+detail.match(/const typeOpen = ([^\r\n]+)/)[1]+'; return '+detail.match(/const canBook = ([^\r\n]+)/)[1],['enabled','types','bookable','waiting'])(bookableModes(flags),types,bookable,false)
  assert.deepEqual([canBook(false,['car_wash'],['car_wash']),canBook(true,['industrial'],undefined),canBook(true,['industrial'],['car_wash']),canBook(true,['car_wash','industrial'],['car_wash'])],[false,false,false,true],'available false / pending non-wash / closed type → not bookable; open type → bookable')
  assert.deepEqual([canBook(true,['car_wash'],undefined),canBook(true,['car_wash'],['industrial']),canBook(false,['car_wash'],['industrial'])],[true,true,false],'wash: bookable while pending and with its flag off (D1), never past the booking state')
  // The campaign route stays guarded: a closed type never reaches /randevu from a card.
  assert.match(detail,/if \(!params\.id\) \{ setWashCampaigns\(\[\]\); return \}/,'campaigns are fetched for every business')
  assert.match(detail,CAMPAIGN_GUARD)
  // The wash choices (they drive the booking) keep their bookable gate; only the display rail dropped it.
  assert.match(detail,/<ServiceChoices [^>]*bookable=\{canBook && !ornekIsletme\}/,'wash choices only while bookable')
})

test('a key-carrying list link books as car_wash on every surface: list cards, map, panel and the detail page agree', () => {
  const ara=fs.readFileSync(appPath('servis-ara/page.tsx'),'utf8')
  const panel=fs.readFileSync('src/components/service-search/ServiceDetailPanel.tsx','utf8')
  const detail=fs.readFileSync(appPath('servis-ara/[id]/page.tsx'),'utf8')
  const {bookingTipFor}=load('src/lib/serviceCategory')
  const modes=['car_wash','industrial'], multi=['industrial','car_wash'], chosenWash = 'dis' + '_yikama'
  // All four call sites pass the effective wash key as the fourth argument; the map and the panel as well as the detail page.
  assert.match(ara,/tipOf=\{id => bookingTipFor\(processedServices\.find\(s => s\.id === id\)\?\.serviceTypes, enabledModes, selectedCategoryType \|\| null, washKey\)\}/,'map: selected type + key')
  assert.match(ara,/bookingTip=\{bookingTipFor\(service\.serviceTypes, enabledModes, selectedCategoryType \|\| null, washKey\)\}/,'cards: selected type + key')
  assert.match(panel,/const bookingTip = waiting && selectedTip \? selectedTip : bookingTipFor\(service\?\.serviceTypes, flags, selectedTip \?\? null, activeWashKey\)/,'panel: selected type + its key (the washKey prop, ungated)')
  assert.match(detail,/const bookingTip = bookingTipFor\(serviceTypes, enabled, wantedTip, choices\.join\(','\)\)/,'detail: incoming tip + its choices')
  // The detail page's own rule: a tip=car_wash link (what the list now produces) stays car_wash.
  const wantedTip=(wanted,tip)=>evalTS('return '+detail.match(/const wantedTip = ([^\r\n]+)/)[1],['wanted','useSearchParams'])(wanted,()=>({get:k=>k==='tip'?tip:null}))
  assert.equal(bookingTipFor(multi,modes,wantedTip(chosenWash,'car_wash'),chosenWash),'car_wash','card/map/panel link → detail → /randevu: car_wash all the way')
  // The hand-built tip=industrial&hizmet=dis_yikama link: every surface now says car_wash, so the business no longer opens
  // on industrial on the list and on car_wash on its detail page.
  assert.equal(bookingTipFor(multi,modes,'industrial',chosenWash),'car_wash')
  // Empty key: identical to the three-argument rule at every call site.
  for (const [types,selected] of [[multi,'industrial'],[multi,'car_wash'],[multi,null],[['industrial'],'industrial'],[multi,'roadside']]) {
    assert.equal(bookingTipFor(types,modes,selected,''),bookingTipFor(types,modes,selected),'empty key = no key: '+JSON.stringify([types,selected]))
    assert.equal(bookingTipFor(types,modes,selected,undefined),bookingTipFor(types,modes,selected))
  }
  assert.equal(bookingTipFor(multi,undefined,'industrial',chosenWash),'','pending flags: no tip anywhere')
  assert.equal(bookingTipFor(multi,['industrial'],'industrial',chosenWash),'car_wash','wash closed in the flags: the key still names wash (D1)')
})
