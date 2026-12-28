const { appPath, srcPath, srcFile } = require('./_paths.cjs')
const {test} = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')
const path = require('node:path')
const code = new Map()
function load(file, fetch) {
  if (!code.has(file)) code.set(file,ts.transpileModule(fs.readFileSync(srcFile(file),'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  }).outputText)
  const exports={}
  const resolve=name=>name.startsWith('@/')?load(srcPath('src/'+name.slice(2)),fetch):
    name.startsWith('.')?load(path.join(path.dirname(file), name),fetch):require(name)
  new Function('exports','require','fetch','process',code.get(file))(exports,resolve,fetch,{env:{STRAPI_API_URL:'https://fixture.invalid/api'}})
  return exports
}
const service = {name:'İzmir Bakım',address:'Atatürk Bulvarı',location:'Merkez',rating:'4.5',ratingCount:12,
  categories:[{id:3142},{id:9}],latitude:'41.1',longitude:'27.1234567',user:{name:'private'},risk_notes:'private',
  ProfilePicture:{url:'/large.webp',formats:{small:{url:'/small.webp'},thumbnail:{url:'/thumb.webp'}}},
  has_wifi:true,has_parking:true,has_tea_coffee:true,has_waiting_room:true,ornek_isletme:true,
  car_wash_pricing:{a:{otomobil:{active:true,price:350},suv:{active:true,price:1}},b:{otomobil:{active:false,price:5}}}}
const favorite = (id,serviceId,attrs={})=>({id,attributes:{service:{data:{id:serviceId,attributes:{...service,...attrs}}}}})
const sample={data:[favorite(11,51),favorite(12,52,{name:'Isparta Oto',rating:3.5,service_type:'car_wash',
  latitude:41.2,car_wash_pricing:{c:{otomobil:{active:true,price:300}}}}),
  favorite(13,53,{name:'Tüm Araçlar',categories:[],service_type:'all',rating:0,longitude:null,car_wash_pricing:null}),
  favorite(14,54,{name:'Sanayi',categories:[]}),{id:15,attributes:{service:{data:null}}}]}
const {favoriteRows}=load('src/lib/favoriteApi')
const {favoriteView,favoritesForMode,favoriteBookingLink}=load('src/lib/favoriteRules')
const list=favoriteRows(sample)
const wash=favoritesForMode(list,'car_wash')
const ids=rows=>rows.map(f=>f.id)
test('Strapi v4 favorites contain flat nested photos/categories and only selected fields',()=>{
  const row=list[0]
  assert.equal(row.serviceId,51)
  assert.equal(row.photo,'https://fixture.invalid/small.webp')
  assert.deepEqual(row.categoryIds,[3142,9])
  assert.deepEqual(row.amenities,['Wi-Fi','Bekleme salonu','Çay/kahve'])
  assert.equal(row.sample,true)
  assert.equal(row.startingPrice,350)
  assert.equal(row.reviewCount,12)
  assert.equal(JSON.stringify(list).includes('private'),false)
  assert.equal(list[2].point,null)
  assert.equal(list[2].startingPrice,null)
  assert.equal(favoriteBookingLink(row),'/randevu?serviceId=51&fromServiceDetail=true&categoryId=3142&serviceCategoryIds=3142%2C9')
})
test('flat services with nested media and categories work, invalid relations are dropped',()=>{
  const [f]=favoriteRows([{id:8,service:{id:9,categories:{data:[{id:4}]},ProfilePicture:{data:{attributes:{url:'/pic.png'}}}}}])
  assert.deepEqual(f.categoryIds,[4])
  assert.equal(f.photo,'https://fixture.invalid/pic.png')
  assert.deepEqual(favoriteRows([null,{id:3},favorite(0,4),favorite(1,'3?')]),[])
  assert.throws(()=>favoriteRows({data:null}))
})
test('mode includes universal services and category 3142, missing type defaults to industrial',()=>{
  assert.deepEqual(ids(wash),[11,12,13])
  assert.deepEqual(ids(favoritesForMode(list,'industrial')),[11,13,14])
  assert.deepEqual(ids(favoritesForMode(list,'roadside')),[13])
  assert.deepEqual(ids(favoritesForMode(list,'all')),[11,12,13,14])
  assert.deepEqual(ids(favoritesForMode(list,undefined)),[])
})
test('starting price is kept in every mode; the flag is not a parameter',()=>{
  assert.equal(list[0].startingPrice,350)
  assert.equal(favoritesForMode(list,'industrial')[0].startingPrice,350)
  assert.equal(favoritesForMode(list,'car_wash').find(f=>f.id===12).startingPrice,300)
  assert.equal(favoritesForMode.length,2)
  assert.equal(fs.readFileSync('src/lib/favoriteRules.ts','utf8').includes('washOpen'),false)
  const panel=fs.readFileSync(appPath('profilim/favoriler/FavoritePanel.tsx'),'utf8')
  assert.equal(panel.includes('washOpen'),false,'the panel never reads the wash flag')
  assert.ok(panel.includes('go(searchHref(mode))'),'the explore link follows the open mode')
})
test('search matches name, location and address; summary ignores search and unrated rows',()=>{
  const view=q=>favoriteView(wash,q,'yakin',null,new Map())
  assert.deepEqual(ids(view('  izmir ').items),[11])
  assert.deepEqual(ids(view('ısparta').items),[12])
  for(const q of ['bulvarı','Merkez']) assert.equal(view(q).items.length,3)
  const empty=view('Ankara')
  assert.deepEqual(empty.items,[])
  assert.equal(empty.total,3)
  assert.equal(empty.average,4)
  assert.equal(empty.nearest,null)
})
test('sort by active car price and rating; routes override air distances, missing last',()=>{
  const view=(key,roads=[],origin={latitude:41,longitude:27})=>favoriteView(wash,'',key,origin,new Map(roads))
  assert.deepEqual(ids(view('puan').items),[11,12,13])
  assert.deepEqual(ids(view('fiyat').items),[12,11,13])
  assert.deepEqual(ids(view('yakin',[],null).items),[11,12,13])
  assert.equal(view('yakin').nearest.approximate,true)
  const road=view('yakin',[[12,1.65],[11,6.12]])
  assert.deepEqual(ids(road.items),[12,11,13])
  assert.equal(road.nearest.distance,1.65)
  assert.equal(road.nearest.approximate,false)
  assert.deepEqual(ids(wash),[11,12,13])
})
function fixture(route,...answers) {
  const calls=[]
  const handlers=load(appPath('api/'+route+'/route'),async(url,init)=>{
    calls.push({url:new URL(url),...init})
    const reply=answers.shift()
    if (reply instanceof Error) throw reply
    return reply instanceof Response?reply:Response.json(reply)
  })
  async function send(method,query='',body,auth=true){
    const req=new Request('https://web.invalid/api/'+route+query,{method,headers:auth?{Authorization:'Bearer test-only'}:{},
      body:body===undefined?undefined:JSON.stringify(body)})
    const r=await handlers[method](req)
    assert.equal(r.headers.get('cache-control'),'private, no-store')
    for(const c of calls){
      assert.equal(c.headers.Authorization,'Bearer test-only')
      assert.equal(c.redirect,'error')
      assert.equal(c.cache,'no-store')
      assert.ok(c.signal instanceof AbortSignal)
      assert.equal(c.url.origin,'https://fixture.invalid')
    }
    return {status:r.status,body:await r.json()}
  }
  return {calls,send}
}
for(const route of ['user/favorites','favorites']){
  test(route+' refuses unauthorized reads and invalid delete IDs before any request',async()=>{
    const f=fixture(route)
    assert.equal((await f.send('GET','?serviceId=51',undefined,false)).status,401)
    for (const id of ['0','-1','1.2','51&id=1','9007199254740993','1%2F2','2&serviceId=invalid']) {
      assert.equal((await f.send('DELETE','?id='+id)).status,400)
    }
    assert.equal(f.calls.length,0)
  })
  test(route+' never deletes a mismatched service, even if upstream ignores filters',async()=>{
    const f=fixture(route,sample)
    const r=await f.send('DELETE','?id=11&serviceId=52')
    assert.equal(r.status,409)
    assert.equal(f.calls.length,1)
    assert.equal(f.calls[0].url.searchParams.get('filters[service][id][$eq]'),'52')
  })
  test(route+' checks ownership denial, body errors, mismatched IDs, confirmed ID and 204',async()=>{
    for (const [reply,status] of [[new Response(null,{status:403}),403],[new Response(null,{status:404}),404],
      [{data:{id:12}},502],[{data:{id:11},success:false},502],[{data:{id:11}},200],[new Response(null,{status:204}),200]]) {
      const f=fixture(route,sample,reply)
      const result=await f.send('DELETE','?id=11&serviceId=51')
      assert.equal(f.calls.length,2)
      assert.equal(f.calls[1].url.pathname,'/api/favorites/11')
      assert.equal(f.calls[1].method,'DELETE')
      assert.equal(result.status,status)
      assert.equal(result.body.success,status===200)
    }
  })
}
test('detail matches service id instead of trusting the first item',async()=>{
  const f=fixture('favorites',sample,sample)
  assert.equal((await f.send('GET','?serviceId=52')).body.favoriteId,12)
  assert.equal((await f.send('GET','?serviceId=55')).body.isFavorited,false)
})
test('create sends only numeric service and validates new or reused favorite id',async()=>{
  const f=fixture('favorites',{data:{id:19},meta:{reused:true}},{data:{id:22}}, {data:{}})
  for (const id of [[7],0,'07',-1]) assert.equal((await f.send('POST','',{serviceId:id})).status,400)
  const r=await f.send('POST','',{serviceId:'52',user:13,jwt:'ignored'})
  assert.equal(r.body.alreadyExists,true)
  assert.equal(r.body.favoriteId,19)
  assert.deepEqual(JSON.parse(f.calls[0].body),{data:{service:52}})
  assert.equal((await f.send('POST','',{serviceId:53})).body.favoriteId,22)
  assert.equal((await f.send('POST','',{serviceId:54})).status,502)
})
test('a favorite failure without its own message reads "Favori işlemi başarısız oldu" (mobile service-detail.tsx:655)',async()=>{
  const {favoriteFailure}=load('src/lib/favoriteApi')
  assert.deepEqual(await favoriteFailure(502).json(),{success:false,error:'Favori işlemi başarısız oldu'})
  // deleteFavorite: the upstream DELETE answers 200 with another id, so the default message is used (favoriteApi.ts:100).
  const f=fixture('user/favorites',sample,{data:{id:12}})
  const result=await f.send('DELETE','?id=11&serviceId=51')
  assert.equal(result.status,502)
  assert.deepEqual(result.body,{success:false,error:'Favori işlemi başarısız oldu'})
  // The toggle route relies on the same default for a refused upstream (api/favorites/route.ts:26, 29, 32).
  const refused=fixture('favorites',new Response(null,{status:403}))
  const toggle=await refused.send('POST','',{serviceId:51})
  assert.equal(toggle.status,403)
  assert.equal(toggle.body.error,'Favori işlemi başarısız oldu')
  const odd=fixture('favorites',{data:{}})
  const created=await odd.send('POST','',{serviceId:51})
  assert.equal(created.status,502)
  assert.equal(created.body.error,'Favori işlemi başarısız oldu')
  assert.equal(fs.readFileSync(srcFile('src/lib/favoriteApi'),'utf8').includes('Favori işlemi tamamlanamadı.'),false,'the old wording is gone')
})
const distance='user/favorites/distance'
const request={latitude:40.123456,longitude:27.456781,ids:[12,11]}
test('distance uses the caller’s favorite coordinates in requested order and only returns km',async()=>{
  const f=fixture(distance,sample,{durations:[{km:3.2,minutes:5,private:9},null]})
  const result=await f.send('POST','',request)
  assert.deepEqual(result.body.data,[{id:12,km:3.2},{id:11,km:null}])
  const {url}=f.calls[1]
  assert.equal(url.pathname,'/api/distance-matrix')
  assert.equal(url.searchParams.get('origins'),'40.1235,27.4568')
  assert.equal(url.searchParams.get('destinations'),'41.20000,27.12346|41.10000,27.12346')
})
test('distance refuses invalid origins, arbitrary targets, duplicate and oversized batches',async()=>{
  const f=fixture(distance,sample)
  assert.equal((await f.send('POST','',request,false)).status,401)
  for(const extra of [{latitude:95},{longitude:0},{longitude:null},{ids:[]},{ids:['11']},{ids:[11,11]},
    {ids:Array.from({length:26},(_,i)=>i+1)}])assert.equal((await f.send('POST','',{...request,...extra})).status,400)
  assert.equal(f.calls.length,0)
  assert.equal((await f.send('POST','',{...request,ids:[81]})).status,409)
  assert.equal(f.calls.length,1)
})
test('routing failures and misaligned durations cannot silently be assigned to other businesses',async()=>{
  for(const [reply,expected] of [[new Response(null,{status:429}),429],[{durations:[{km:1}]},502],[new Error('offline'),502]]){
    const f=fixture(distance,sample,reply)
    const r=await f.send('POST','',request)
    assert.equal(r.status,expected)
    assert.equal(r.body.success,false)
    assert.equal(f.calls.length,2)
  }
})
test('25 destinations fit one request and travel distances preserve the original favorite ids',async()=>{
  const ids=Array.from({length:25},(_,i)=>i+1)
  const f=fixture(distance,{data:ids.map(id=>favorite(id,200+id))},{durations:ids.map(id=>({km:id/10}))})
  const r=await f.send('POST','',{...request,ids})
  assert.equal(r.status,200)
  assert.equal(f.calls[1].url.searchParams.get('destinations').split('|').length,25)
  assert.deepEqual(r.body.data,ids.map(id=>({id,km:id/10})))
})

// ── P15-B, E49-01: the real panel with the real stored service type, on the page and in the /oto-yikama window ──
const {createRenderer}=require('./_render.cjs')
async function favoritePanel(stored,windowed) {
  const calls=[],listeners={}
  let choice=stored
  const page=createRenderer({
    stubs:{
      'next/link':{default:'a'},'next/image':{default:'img'},'next/navigation':{useRouter:()=>({push(){}})},
      'react-dom':{createPortal:node=>node},
      '@/components/icons':new Proxy({},{get:()=>'svg'}),
      '@/components/layout/NotificationPanel.module.css':{default:{}},
      '@/components/layout/useHomePanel':{useHomePanel:()=>({})},
      '@/components/panel/useGoBack':{useGoBack:()=>()=>{}},
      '@/lib/useFavoriteDistance':{useFavoriteDistance:()=>({origin:null,roads:new Map(),permission:'ready',locate(){}})},
      '@/lib/mobil':{token:()=>'jwt',mobileButton:'',api:async path=>{
        calls.push(path)
        if(path==='service-flags')throw Error('503')
        return {data:list}
      }},
    },
    globals:{localStorage:{getItem:key=>key==='th-service-type-71'?choice:null},
      window:{addEventListener:(name,run)=>{listeners[name]=run},removeEventListener(){}}},
  })
  const {FavoritePanel}=page.load(srcFile('src/app/profilim/favoriler/FavoritePanel'))
  page.set(page.react.createElement(FavoritePanel,{userId:71,dismiss:windowed?()=>{}:undefined}))
  await page.settle()
  return {page,calls,names:()=>page.find(node=>/ detayları$/.test(node.props['aria-label']||'')).map(node=>node.props['aria-label'].replace(' detayları','')).sort(),
    async change(value){choice=value;listeners.storage({key:'th-service-type-71'});await page.settle()}}
}
test('favourites follow the stored service type alone: nothing stored lists every kind, the flags are never read',async()=>{
  for(const windowed of [false,true]){
    const all=await favoritePanel(null,windowed)
    assert.deepEqual(all.names(),['Isparta Oto','Sanayi','Tüm Araçlar','İzmir Bakım'])
    assert.deepEqual(all.calls,['/api/user/favorites'])
    assert.match(all.page.text(),windowed?/Favori Servislerim4 servis/:/Favori Servisler/)
    await all.change('car_wash')
    assert.deepEqual(all.names(),['Isparta Oto','Tüm Araçlar','İzmir Bakım'])
    const stored=await favoritePanel('car_wash',windowed)
    assert.deepEqual(stored.names(),['Isparta Oto','Tüm Araçlar','İzmir Bakım'])
    assert.match(stored.page.text(),windowed?/Favori Yıkamalarım3 oto yıkama/:/Favori Oto Yıkama Servisleri/)
    assert.deepEqual((await favoritePanel('industrial',windowed)).names(),['Sanayi','Tüm Araçlar','İzmir Bakım'])
  }
})
