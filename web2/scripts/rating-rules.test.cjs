const test=require('node:test')
const assert=require('node:assert/strict')
const {jsx}=require('react/jsx-runtime')
const {createRenderer}=require('./_render.cjs')
const {appPath}=require('./_paths.cjs')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/ratingRules.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const r={}
new Function('exports',code)(r)
test('stats round and clamp each value like mobile',()=>{const s=r.ratingStats([5,4.4,0,9,'3',null]);assert.equal(s.total,6);assert.deepEqual(s.distribution,{5:2,4:1,3:1,2:0,1:2});assert.equal(s.average,(5+4+1+5+3+1)/6);assert.deepEqual(r.ratingStats([]),{total:0,average:0,distribution:{5:0,4:0,3:0,2:0,1:0}})})
test('average uses a comma, empty is 0,0',()=>{assert.equal(r.formatAverage(r.ratingStats([5,4])),'4,5');assert.equal(r.formatAverage(r.ratingStats([5])),'5,0');assert.equal(r.formatAverage(r.ratingStats([])),'0,0')})
test('date and empty texts',()=>{assert.equal(r.ratingDate('2026-12-19T09:00:00.000Z'),'19.12.2026');assert.equal(r.ratingDate(''),'Bilinmeyen tarih');assert.equal(r.ratingDate('x'),'Bilinmeyen tarih');assert.deepEqual(r.emptyText('ratings'),{title:'De\u011ferlendirme Yok',subtitle:'Hen\u00fcz oto y\u0131kama de\u011ferlendirmesi yapmad\u0131n\u0131z.'});assert.deepEqual(r.emptyText('likes'),{title:'Be\u011feni Yok',subtitle:'Hen\u00fcz oto y\u0131kama be\u011fenmediniz.'});assert.equal(r.emptyText('likes',false).subtitle,'Hen\u00fcz servis be\u011fenmediniz.')})

// ---- /api/user/likes ----
const jwt='Bearer aaa.bbb.ccc'
const rated=(id,type,more={})=>({id,attributes:{value:4,comment:'İyi',createdAt:'2026-12-19T09:00:00.000Z',helpfulCount:3,reply:'GIZLI-YANIT',replyFrom:'Servis',user:{data:{id:71}},
 service:{data:{id:id+100,attributes:{name:'Servis '+id,location:'Çorlu',service_type:type,ProfilePicture:{data:{attributes:{url:'/uploads/a.png'}}}}}},...more}})
async function likes(query,{auth=jwt,rows=[rated(1,'car_wash'),rated(2,'industrial'),rated(3,'car_wash',{user:{data:{id:99}}})],status=200}={}){
 const calls=[]
 const {GET}=createRenderer({
  stubs:{'next/server':{NextResponse:{json:(body,init)=>Response.json(body,init)}}},
  globals:{process:{env:{STRAPI_API_URL:'https://mock.invalid/api',STRAPI_API_TOKEN:'server-fixture'}},fetch:async(url,options)=>{
   calls.push([new URL(url),options.headers.Authorization])
   return url.endsWith('/users/me')?Response.json({id:71}):Response.json({data:rows},{status})
  }},
 }).load(appPath('api/user/likes/route.ts'))
 const response=await GET({headers:new Headers(auth?{authorization:auth}:{}),nextUrl:new URL('https://web.invalid/api/user/likes?'+query)})
 return {status:response.status,body:await response.json(),calls}
}
test('likes route: every type without tip, only car wash with tip=car_wash, always the own records under the own session',async()=>{
 for(const kind of ['ratings','likes'])for(const [tip,filter,ids] of [['',null,[1,2]],['&tip=car_wash','car_wash',[1]]]){
  const {status,body,calls}=await likes('kind='+kind+tip)
  assert.equal(status,200)
  assert.deepEqual(body.data.map(row=>row.id),ids,kind+tip)
  const url=calls[1][0]
  assert.equal(url.pathname,'/api/'+kind)
  assert.equal(url.searchParams.get('filters[user][id][$eq]'),'71')
  assert.equal(url.searchParams.get('filters[service][service_type][$eq]'),filter)
  assert.ok(calls.every(call=>call[1]===jwt),'never the server token')
  assert.doesNotMatch(JSON.stringify(body),/GIZLI|helpfulCount|reply/)
 }
})
test('P16-10 likes route: a row whose owner is unknown is left out too (the backend always fills user)',async()=>{
 const unknown=[{id:5,attributes:{value:4}},{id:6,attributes:{value:4,user:null}},{id:7,attributes:{value:4,user:{data:null}}},{id:8,attributes:{value:4,user:{}}},{id:9,attributes:{value:4,user:{data:{}}}}]
 for(const kind of ['ratings','likes']){
  const {status,body}=await likes('kind='+kind,{rows:[rated(1,'car_wash'),...unknown]})
  assert.equal(status,200)
  assert.deepEqual(body.data.map(row=>row.id),[1],kind)
 }
})
test('likes route: refused without a session, with an unknown kind or type',async()=>{
 for(const [query,options,status] of [['kind=ratings',{auth:''},401],['kind=users',{},400],['kind=ratings&tip=industrial',{},400],['kind=ratings&tip=',{},400],['kind=ratings&tip=car_wash%26x=1',{},400]]){
  const result=await likes(query,options)
  assert.deepEqual([result.status,result.calls.length],[status,0],query)
 }
})

// ---- The page ----
function open({type='car_wash',profile={name:'Ayşe Yılmaz',avatar:'https://mock.invalid/me.png'},ratings,liked=[]}={}){
 const calls=[],state={type,ratings:ratings??[{id:1,serviceName:'Parlak',serviceLocation:'Çorlu',serviceImage:null,rating:4,comment:'Temiz',createdAt:'2026-12-19T09:00:00.000Z',helpfulCount:3,reply:'Teşekkürler',replyFrom:'Servis'}]}
 const box=({children})=>jsx('main',{children})
 const page=createRenderer({stubs:{
  'next/navigation':{useRouter:()=>({push(){}})},'@/components/panel/PanelPage':{default:box},'@/components/panel/useGoBack':{useGoBack:()=>()=>{}},
  '@/components/ServiceMode':{useStoredServiceType:()=>state.type},
  '@/lib/mobil':{useAccount:()=>({account:{id:71}}),api:async path=>{
   calls.push(path)
   if(path==='/api/auth/profile'){if(!profile)throw Error('500');return {user:profile}}
   if(path.includes('kind=likes'))return {data:liked}
   return {data:state.ratings}
  }},
 }})
 page.set(jsx(page.load(appPath('profilim/degerlendirmeler/page.tsx')).default,{}))
 return Object.assign(page,{calls,state,has:text=>page.text().includes(text)})
}
test('page: the summary shows the person and the figures, without the distribution, helpful count and reply',async()=>{
 const page=open()
 await page.settle()
 const text=page.text()
 for(const part of ['Profil Özeti','Ayşe Yılmaz','Değerlendirme ve Beğeniler','Görüntüle','Değerlendirmeler','Parlak','"Temiz"'])assert.ok(text.includes(part),part)
 assert.equal(page.find(node=>node.type==='img')[0].props.src,'https://mock.invalid/me.png')
 assert.deepEqual(page.find(node=>node.type==='dd').map(node=>page.text(node)),['1','4,0','0'])
 for(const gone of ['faydalı buldu','Yanıt var','Teşekkürler'])assert.ok(!text.includes(gone),gone)
 assert.equal(page.find(node=>node.props.style?.width).length,0,'no 5-1 bars')
 assert.equal(page.find((node,parents)=>'data-photo-placeholder' in node.props&&parents.some(p=>p.type==='article')).length,1,'a service without a photo')
})
test('page: a failed profile leaves "Kullanıcı", the neutral avatar and the list',async()=>{
 const page=open({profile:null})
 await page.settle()
 assert.ok(page.has('Kullanıcı')&&page.has('Parlak'))
 assert.equal(page.find(node=>node.type==='img').length,0)
})
test('page: the stored type decides the request, the subtitle and the empty text; nothing is asked before it is read',async()=>{
 for(const [type,tip,subtitle,empty] of [['car_wash','&tip=car_wash','Oto yıkama değerlendirmeleriniz','Henüz oto yıkama değerlendirmesi yapmadınız.'],['all','','Tüm değerlendirmeleriniz','Henüz servis değerlendirmesi yapmadınız.']]){
  const page=open({type:null,ratings:[]})
  await page.settle()
  assert.deepEqual(page.calls,['/api/auth/profile'])
  page.state.type=type;page.touch()
  await page.settle()
  const asked=page.calls.filter(path=>path.includes('likes?'))
  assert.deepEqual(asked,['/api/user/likes?kind=ratings'+tip,'/api/user/likes?kind=likes'+tip])
  assert.ok(page.has(subtitle)&&page.has(empty))
 }
})
