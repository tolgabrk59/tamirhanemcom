const { appPath, srcPath } = require('./_paths.cjs')
const test = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
function load(path, fetch) {
  const code = ts.transpileModule(require('fs').readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText
  const out = {}
  new Function('exports','require','fetch',code)(out, k => {
    if (['@/lib/serviceMode','@/lib/notification-actions','@/lib/telafi','@/lib/pastOffer','@/lib/inbox-request','@/lib/dateProposal'].includes(k)) return load(srcPath('src/'+k.slice(2)+'.ts'),fetch)
    if (k === '@/lib/rate-limit') return {rateLimit:async()=>null}
    if (k === '@/lib/auth') return {getJwtFromRequest:()=> 'mock'}
    return require(k)
  }, fetch)
  return out
}
const {ownerReviewChecks} = load('src/lib/review-checks.ts')
test('batch limits and explicit permissions',async()=>{
  const sizes=[]
  const result=await ownerReviewChecks(Array.from({length:101},(_,i)=>i+1), async p=>{
    sizes.push(p.split(',').length)
    return {reviewable:[1,101,999]}
  },()=>true)
  assert.deepEqual(sizes,[100,1])
  assert.deepEqual(Object.keys(result).filter(k=>result[k]),['1','101'])
})
test('legacy fallback fails closed and caps concurrency',async()=>{
  let n=0,max=0
  const result=await ownerReviewChecks([1,2,3,4,5],async p=>{
    if(p.includes('batch')) throw Error()
    max=Math.max(++n,max)
    await new Promise(resolve=>setImmediate(resolve))
    n--
    if(p.endsWith('/2')) throw Error()
    return {data:{canReview:true}}
  },()=>true)
  assert.equal(max,4)
  assert.equal(result[2],false)
  assert.equal(result[5],true)
})
test('user scoped cursor reads record 101 despite page-local total',async()=>{
  const calls=[]
  const {GET}=load(appPath('api/user/ratings/route.ts'),async url=>{
    if(url.endsWith('/users/me'))return Response.json({id:7})
    calls.push(url)
    const size=calls.length===1?100:1
    return Response.json({meta:{pagination:{total:size}},data:Array.from({length:size},(_,i)=>({
      id:size===1?1:101-i,attributes:{appointment:{data:{id:55}}}
    }))})
  })
  const result=await (await GET({})).json()
  assert.equal(result.data.length,101)
  assert.equal(result.data[100].appointmentId,55)
  assert.ok(calls.every(url=>url.includes('filters[user][id][$eq]=7&')))
  assert.ok(calls[1].includes('filters[id][$lt]=2&'))
})

test('block author requires login and forwards mobile request',async()=>{
  let sent
  const {POST}=load(appPath('api/mobil/route.ts'),async(url,options)=>{
    sent={url,options}
    return Response.json({ok:true},{status:201})
  })
  const req={method:'POST',nextUrl:new URL('https://example.org/api/mobil?path=kullanici-engelleri'),headers:new Headers(),json:async()=>({kullaniciId:45})}
  assert.equal((await POST(req)).status,401)
  assert.equal(sent,undefined)
  req.headers.set('authorization','Bearer mock')
  assert.equal((await (await POST(req)).json()).ok,true)
  assert.ok(sent.url.endsWith('/kullanici-engelleri'))
  assert.deepEqual(JSON.parse(sent.options.body),{kullaniciId:45})
})

test('service reviews keep session, hide email and handle both response shapes',async()=>{
  const {GET}=load(appPath('api/services/[id]/reviews/route.ts'),async(url,options)=>{
    assert.equal(options.headers.Authorization,'Bearer test-session')
    return Response.json({data:[
      {id:1,attributes:{comment:'A',value:4,user:{data:{id:7,attributes:{username:'Ali',email:'private'}}}}},
      {id:2,comment:'B',user:{id:8,username:'Can',email:'private'}},
      {id:3,attributes:{comment:null,value:5,user:{data:{id:9,attributes:{username:'gizli.hesap',name:'Ayşe',surname:'yılmaz'}}}}},
      {id:4,comment:'D',user:{id:10,username:'gizli.hesap',name:'Mert'}},
      {id:5,comment:'E',user:{id:11,username:'gizli.hesap',name:'gizli.hesap'}},
    ]})
  })
  const response=await GET(new Request('https://example.org',{headers:{Authorization:'Bearer test-session'}}),{params:Promise.resolve({id:'2'})})
  assert.equal(response.headers.get('Cache-Control'),'private, no-store')
  const body=await response.json()
  assert.deepEqual(body.data.map(x=>x.comment),['A','B',null,'D','E'],'a rating without text is kept')
  assert.deepEqual(body.data.map(x=>x.user),[{id:7,name:'Müşteri'},{id:8,name:'Müşteri'},{id:9,name:'Ayşe Y.'},{id:10,name:'Mert'},{id:11,name:'Müşteri'}],'name + initial, the name alone, else Müşteri')
  assert.ok(!/username|gizli\.hesap|"Ali"|"Can"/.test(JSON.stringify(body)),'the username never leaves the server')
  assert.ok(!JSON.stringify(body).includes('private'))
})
test('review report uses Strapi payload and requires login',async()=>{
  let sent
  const {POST}=load(appPath('api/mobil/route.ts'),async(url,options)=>{
    sent=JSON.parse(options.body)
    return Response.json({ok:true})
  })
  const payload={tur:'yorum',icerikId:12,sebep:'spam'}
  const req={method:'POST',nextUrl:new URL('https://example.org/api/mobil?path=icerik-bildirimleri'),headers:new Headers(),json:async()=>payload}
  assert.equal((await POST(req)).status,401)
  req.headers.set('authorization','Bearer test')
  assert.equal((await POST(req)).status,200)
  assert.deepEqual(sent,payload)
})

test('service review cursor advances over ratings without comments',async()=>{
  const {GET}=load(appPath('api/services/[id]/reviews/route.ts'),async url=>{
    assert.ok(url.includes('filters[id][$lt]=200'))
    return Response.json({data:Array.from({length:100},(_,i)=>({id:199-i,attributes:{comment:null}}))})
  })
  const res=await GET(new Request('https://example.org?before=200',{headers:{Authorization:'Bearer mock'}}),{params:{id:'2'}})
  const body=await res.json()
  assert.equal(body.next,100)
  assert.equal(body.data.length,100,'ratings without a comment are kept')
  assert.ok(body.data.every(x=>x.comment===null))
})

test('browser push subscribe/remove and waitlists require auth, the push key is open to guests, only expected input is forwarded',async()=>{
  const calls=[]
  const routes=load(appPath('api/mobil/route.ts'),async(url,o)=>{
    if(new URL(url).pathname==='/api/remote-configs')return Response.json({data:[{attributes:{feature_flags:{service_types:{}}}}]})
    if(url.includes('bolge-bekleme/durum'))return Response.json({goster:true})
    if(url.endsWith('/users/me')){
      assert.equal(o.headers.Authorization,'Bearer test')
      assert.equal(o.body,undefined)
      return Response.json({id:71})
    }
    calls.push([url.split('/api/').pop(),o.headers.Authorization,o.body])
    if(url.endsWith('/hizmet-bekleme')&&!o.body)return Response.json({data:[]})
    return Response.json({ok:true})
  })
// browser-push/key carries the public VAPID key only: a guest device subscribes without a session (p25, approved).
const key=routes.GET({method:'GET',nextUrl:new URL('https://example.org?path=browser-push/key'),headers:new Headers(),json:async()=>({})})
assert.equal((await key).status,200)
for(const [method,path] of [['POST','browser-push/subscribe'],['POST','browser-push/remove'],['POST','bolge-bekleme'],['GET','hizmet-bekleme'],['POST','hizmet-bekleme'],['GET','referrals/my-code']]){
    const data=path==='bolge-bekleme'?{il:'İzmir',ilce:'Konak'}:path==='hizmet-bekleme'?{hizmetTuru:'roadside'}:{test:true}
    const req={method,nextUrl:new URL('https://example.org?path='+path),headers:new Headers(),json:async()=>data}
    assert.equal((await routes[method](req)).status,401)
    req.headers.set('authorization','Bearer test')
    assert.equal((await routes[method](req)).status,200)
    assert.deepEqual(calls.pop(),[path,'Bearer test',method==='GET'?undefined:JSON.stringify(data)])
  }
})
test('region query is encoded and service flags do not expose config',async()=>{
  const {GET}=load(appPath('api/mobil/route.ts'),async url=>{
    if(url.includes('durum')){
      assert.equal(new URL(url).searchParams.get('il'),'İzmir')
      return Response.json({goster:true})
    }
    return Response.json({data:[{attributes:{private:true,feature_flags:{service_types:{car_wash:{enabled:true},roadside:{enabled:false}}}}}]})
  })
  const get=async path=>(await GET({method:'GET',nextUrl:new URL('https://example.org?path='+path),headers:new Headers()})).json()
  assert.deepEqual(await get('bolge-bekleme/durum&il='+encodeURIComponent('İzmir')),{goster:true})
  const result=await get('service-flags')
  assert.deepEqual(Object.keys(result),['disabled'])
  assert.ok(result.disabled.includes('roadside')&&!result.disabled.includes('car_wash'))
})
test('referral validation normalizes and passes the referrer name like mobile',async()=>{
  const {GET}=load(appPath('api/auth/referral/route.ts'),async url=>{
    assert.ok(url.endsWith('/referrals/validate/ABC123'))
    return Response.json({valid:true,referrer_name:'private'})
  })
  assert.deepEqual(await (await GET({nextUrl:new URL('https://example.org?code=abc123')})).json(),{valid:true,referrer_name:'private'})
  assert.equal((await (await GET({nextUrl:new URL('https://example.org?code=../x')})).json()).valid,false)
})
test('worker opens only same-origin destinations and avoids lock screen details',async()=>{
  const handlers={}
  let shown,opened,pending
let shownTitle
const worker={location:{origin:'https://tamirhanem.com'},addEventListener:(n,f)=>handlers[n]=f,
registration:{showNotification:async(t,d)=>{shown=d;shownTitle=t}},clients:{matchAll:async()=>[],openWindow:async url=>{opened=url}}}
  new Function('self',require('fs').readFileSync('public/th-push.js','utf8'))(worker)
// A campaign push carries its own words (p25 contract {target,title?,body?,url?}); without them the fixed text is used.
handlers.push({data:{json:()=>({target:'appointments'})},waitUntil:p=>pending=p})
  await pending
  assert.equal(shown.data.url,'/profilim/randevular')
assert.equal(shown.body,'Randevunuzla ilgili yeni bir bildirim var.')
handlers.push({data:{json:()=>({target:'notifications',title:'Kampanya',body:'%20 indirim',url:'https://example.org/evil'})},waitUntil:p=>pending=p})
await pending
assert.equal(shownTitle,'Kampanya')
assert.equal(shown.body,'%20 indirim')
assert.equal(shown.data.url,'/profilim/bildirimler','a foreign url falls back to the site path')
  handlers.notificationclick({notification:{close(){},data:{url:'https://example.org'}},waitUntil:p=>pending=p})
  await pending
  assert.equal(opened,'https://tamirhanem.com/profilim/bildirimler')
})

test('customer trust chunks, ignores old results and retains zero scores',async()=>{
 const code=ts.transpileModule(require('fs').readFileSync(appPath('profilim/randevular/TrustBadge.tsx'),'utf8'),{fileName:'TrustBadge.tsx',compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const out={}
 new Function('exports','require',code)(out,require)
 const ids=Array.from({length:101},(_,i)=>i+1)
 const sizes=[]
 const result=await out.loadTrust([...ids,1,0],4,async path=>{
   const group=path.split('/').pop().split(',')
   sizes.push(group.length)
   if(sizes.length===2)throw Error()
   return {data:[{userId:Number(group[0]),score:0}]}
 },()=>true)
 assert.deepEqual(sizes,[50,50,1])
 assert.equal(result.partial,true)
 assert.equal(result.profiles[101].score,0)
 assert.deepEqual([39,40,60,80].map(n=>out.trustLevel(n)[0]),['Düşük','Orta','Güvenilir','Çok Güvenilir'])
 let active=true
 const old=await out.loadTrust(ids,4,async()=>{active=false;return {data:[{userId:1,score:1}]}},()=>active)
 assert.deepEqual(old.profiles,{})
})
test('trust proxy limits IDs and omits unrelated or private data',async()=>{
 const {GET}=load(appPath('api/mobil/route.ts'),async url=>{
   assert.ok(url.endsWith('/customer-profile/batch?ids=7,8&serviceId=4'))
   return Response.json({data:[{userId:7,profile:{trustScore:0,name:'private',reviews:{recentReviews:['private']}}},{userId:8,profile:null},{userId:9,profile:{trustScore:99}}]})
 })
 const call=ids=>GET({method:'GET',headers:new Headers({Authorization:'Bearer mock'}),nextUrl:new URL('https://example.org?path=customer-profile/batch/4/'+ids)})
 const result=await (await call('7,8')).json()
 assert.equal(result.data.length,1)
 assert.equal(result.data[0].score,0)
 assert.ok(!JSON.stringify(result).includes('private'))
 assert.equal((await call(Array(51).fill(7).join(','))).status,404)
})
test('business menu gets the type, location and photo of each owned service without returning private fields',async()=>{
 const urls=[]
 const {GET}=load(appPath('api/mobil/route.ts'),async url=>{urls.push(String(url));return Response.json({
   id:8,services:[{id:4,name:'A',service_type:'industrial',phone:'private',location:'Kadıköy',ProfilePicture:{id:1,url:'/uploads/a.jpg',hash:'private'}},
     {id:5,attributes:{name:'B',service_type:'car_wash',phone:'private',location:7,ProfilePicture:{data:{attributes:{url:'https://cdn.example.org/b.jpg'}}}}},
     {id:6,name:'C',location:'Mahalle',district:'Beşiktaş',ProfilePicture:null}],
   service:{id:4,name:'A'}
 })})
 const r=await GET({method:'GET',headers:new Headers({Authorization:'Bearer mock'}),nextUrl:new URL('https://example.org?path=account')})
 assert.ok(urls[0].endsWith('/users/me?populate[services][populate]=ProfilePicture'),urls[0])
 const host=new URL(urls[0]).origin
 const services=[{id:4,name:'A',service_type:'industrial',location:'Kadıköy',picture:host+'/uploads/a.jpg'},
   {id:5,name:'B',service_type:'car_wash',location:'',picture:'https://cdn.example.org/b.jpg'},
   {id:6,name:'C',location:'Beşiktaş',picture:''}]
 assert.deepEqual(await r.json(),{id:8,services,service:services[0]})
})
test('scalar offer dates are scoped to the owner view, with no fallback to proposed dates',async()=>{
 const stamp='2025-11-12T12:00:00Z'
 const row={id:2,service:{id:4},offerPrice:750,matchedDate:stamp}
 const {GET}=load(appPath('api/user/appointments/route.ts'),async()=>Response.json([
   row,{...row,id:3,matchedDate:null,appointmentDate:stamp},{...row,id:4,matchedDate:'invalid'},
 ]))
 const read=async query=>(await (await GET({url:'https://example.org?'+query})).json()).data
 assert.deepEqual((await read('serviceId=4')).map(a=>a.offerMatchedAt),[stamp,undefined,undefined])
 assert.ok((await read('')).every(a=>!('offerMatchedAt' in a)))
})
test('appointment request forwards selected business and filters dual-role results',async()=>{
 const {GET}=load(appPath('api/user/appointments/route.ts'),async url=>{
   assert.ok(url.endsWith('&serviceId=4'))
   return Response.json([{id:2,service:{id:3}},{id:3,service:{id:4},user:{id:8}}])
 })
 const result=await (await GET({url:'https://example.org?history=1&serviceId=4'})).json()
 assert.equal(result.data.length,1)
 assert.equal(result.data[0].mine,8)
})

test('customer dialog requests scoped review summary and only returns latest comment',async()=>{
 let user=8
 const {GET}=load(appPath('api/mobil/route.ts'),async(url,options)=>{
   assert.ok(url.endsWith('/customer-profile/8?serviceId=4'))
   assert.equal(options.headers.Authorization,'Bearer example')
   return Response.json({data:{id:user,walletBalance:50,reviews:{totalReviews:2,avgRating:4.5,recentReviews:[{comment:'latest'},{comment:'hidden'}]}}})
 })
 const call=auth=>GET({method:'GET',headers:new Headers(auth?{Authorization:'Bearer example'}:{}),nextUrl:new URL('https://example.org?path=customer-profile/detail/4/8')})
 assert.equal((await call(false)).status,401)
 assert.deepEqual(await (await call(true)).json(),{data:{average:4.5,count:2,comment:'latest'}})
 user=9
 assert.equal((await call(true)).status,404)
})

test('owner card renders score, badges, attendance and no badge for missing data',()=>{
 const React=require('react')
 const render=require('react-dom/server').renderToStaticMarkup
 function component(name){
    const file=name.endsWith('.tsx')?name:appPath('profilim/randevular/'+name+'.tsx')
    const code=ts.transpileModule(require('fs').readFileSync(file,'utf8'),{fileName:name+'.tsx',compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
   const out={}
    // CustomerTrust draws the mobile Ionicons since the phone-parity pass; the real module, as the lucide one beside it.
    new Function('exports','require',code)(out,k=>k==='@/lib/mobil'?{}:k==='./TrustBadge'?component('TrustBadge'):k==='@/components/shared/Loader'?component(srcPath('src/components/shared/Loader.tsx')):k==='@/components/icons'?require('./_icons.cjs'):k==='@/components/icons/mobil'?require('./_mobile-icons.cjs'):require(k))
   return out
 }
 const Card=component('CustomerTrust').default
 const markup=render(React.createElement(Card,{service:4,profile:{score:81,attendance:95.6,completed:12,cancelled:1,badges:['gold']}}))
 for(const word of ['Çok Güvenilir','Altın','96%','Kapat','81'])assert.ok(markup.includes(word))
 assert.ok(!markup.includes('Test'))
 assert.ok(!render(React.createElement(Card,{service:4})).includes('<button'))
})

test('mobile review payloads keep payment report conditional and roles separate',()=>{
 const {ratingBody}=load('src/lib/review-checks.ts')
 const body=(owner,off)=>ratingBody(owner,7,9,1,5,'  ',off,' note ').data
 assert.deepEqual(body(true,true),{appointment:7,rating:5,comment:null,tags:[]})
 assert.equal(body(false,false).off_platform_payment_note,null)
 assert.equal(body(false,true).off_platform_payment_note,'note')
 assert.throws(()=>ratingBody(true,7,9,1,0,'',false,''))
})
test('review scores never grant a duplicate action',async()=>{
 const given={}
 const result=await ownerReviewChecks([3,4],async()=>({reviewable:[3,4],data:[{appointment:{id:3},rating:4},{appointment:{id:8},rating:1}]}),()=>true,given)
 assert.deepEqual(given,{3:4})
 assert.deepEqual(result,{3:false,4:true})
})
test('received reviews respect service ownership and redact comments',async()=>{
 let owned=false
 const {GET}=load(appPath('api/mobil/route.ts'),async url=>{
   if(url.includes('/users/me'))return Response.json({services:owned?[{id:4}]:[]})
   assert.ok(url.includes('filters[service][id][$eq]=4&filters[appointment][id][$in][0]=7'))
   const row=(service,id)=>({attributes:{service:{data:{id:service}},appointment:{data:{id}},value:4,comment:'private'}})
   return Response.json({data:[row(4,7),row(4,8),row(3,7)]})
 })
 const call=()=>GET({method:'GET',headers:new Headers({Authorization:'Bearer mock'}),nextUrl:new URL('https://example.org?path=appointment-ratings/4/7')})
 assert.equal((await call()).status,403)
 owned=true
 assert.deepEqual(await (await call()).json(),{data:[{id:7,value:4}]})
})
test('rating dialog shows only eligible actions and role-specific options',()=>{
 const React=require('react'),render=require('react-dom/server').renderToStaticMarkup
 const code=ts.transpileModule(require('fs').readFileSync(appPath('profilim/randevular/RatingDialog.tsx'),'utf8'),{fileName:'RatingDialog.tsx',compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const out={}
  new Function('exports','require',code)(out,k=>k==='@/components/icons'?require('./_icons.cjs'):k==='@/components/icons/mobil'?require('./_mobile-icons.cjs'):k.startsWith('@/')?{}:require(k))
 const card=props=>render(React.createElement(out.default,props))
 assert.equal(card({allowed:false}),'')
 assert.ok(card({owner:true,given:3,received:5}).includes('Aldığınız Puan'))
 assert.ok(!card({owner:true,given:3,allowed:true}).includes('<button'))
 assert.ok(!card({owner:true,allowed:true}).includes('nakit ödeme'))
 assert.ok(card({owner:false,allowed:true}).includes('nakit ödeme'))
})

test('notification API uses mark-as-read with notificationId and detects soft failures',async()=>{
 const calls=[]
 const {PUT,DELETE:remove}=load(appPath('api/user/notifications-full/route.ts'),async(url,options)=>{
   calls.push([url,options])
   return Response.json(options.method==='DELETE'?{data:{id:9}}:{success:calls.length===1})
 })
 const req=id=>({json:async()=>({id})})
 for(const id of [0,-1,null,'9',1.1])assert.equal((await PUT(req(id))).status,400)
 assert.equal(calls.length,0)
 assert.equal((await PUT(req(9))).status,200)
 assert.ok(calls[0][0].endsWith('/notifications/mark-as-read'))
 assert.deepEqual(JSON.parse(calls[0][1].body),{notificationId:9})
 assert.equal((await PUT(req(9))).status,422)
 assert.equal((await remove(req(9))).status,200)
 assert.ok(calls[2][0].endsWith('/notifications/9'))
 assert.equal(calls[2][1].method,'DELETE')
})
test('bulk notifications keep failed items, cap concurrency and deduplicate',async()=>{
 const {changeNotifications}=load('src/lib/notification-actions.ts')
 let count=0,max=0
 const done=await changeNotifications([1,2,3,4,5,6,6],async id=>{
   max=Math.max(max,++count)
   await new Promise(resolve=>setImmediate(resolve))
   count--
   if(id===2)throw Error()
   return id!==3
 })
 assert.equal(max,4)
 assert.deepEqual([...done],[1,4,5,6])
})
test('notification targets use fixed routes and validated appointment ids',()=>{
 const {destination}=load('src/lib/notification-actions.ts')
 const to=(type,title='',relatedId='')=>destination({type,title,message:'',relatedId})
 assert.equal(to('appointment','','22'),'/profilim/randevular?appointmentId=22')
 assert.equal(to('chat','','../'),'/oto-yikama')
 assert.equal(to('transaction'),'/profilim/cuzdanim')
 assert.equal(to('system','Hakedişiniz Oluştu'),'/isletmem/kazanc')
 assert.equal(to('rating'),'/profilim/degerlendirmeler')
 assert.equal(to('question'),'/profilim/sorular')
})

test('replacement detail requests a specific appointment independently of the reminder page', async () => {
  const calls = []
  const {GET} = load(appPath('api/user/telafi/route.ts'), async url => {
    if (url.endsWith('/users/me')) return Response.json({id:14})
    const query = new URL(url).searchParams
    calls.push(query)
    const row = {id:81,user:{id:14},status:'Ödeme Bekliyor',noShowMarkedAt:new Date().toISOString(),
      service:{id:12},vehicle:{id:95},total_price:200,selected_services:[{serviceKey:'dis_yikama',price:500}]}
    return Response.json(query.get('filters[id][$eq]') === '81' ? [row] : [])
  })
  const read = async query => (await GET({url:'https://example.org/?'+query})).json()
  assert.equal((await read('')).data,null)
  assert.equal(calls[0].get('pagination[pageSize]'),'40')
  const detail = (await read('id=81')).data
  assert.equal(detail.id,81)
  assert.equal(detail.credit,200)
  assert.equal(calls[1].has('pagination[pageSize]'),false)
  assert.equal((await read('id=81&serviceId=12&vehicleId=95&keys=motor_yikama&net=180')).data.quote.diff,20)
})

test('replacement reminder and quote exclude business customers and missing owners', async () => {
  const original = { status: 'İptal', cancelledBy: 'user', refundPercentage: 0,
    cancelChoice: 'free_rebooking', total_price: 300, paymentMethod: 'card',
    free_rebook_deadline: new Date(Date.now()+86400000).toISOString(),
    service: {id:12}, vehicle:{id:95}, selected_services:[{serviceKey:'dis_yikama',price:300}] }
  const rows = [{id:1,...original,user:{id:15}}, {id:2,...original},
    {id:3,attributes:{...original,user:{data:{id:14}}}}]
  const {GET} = load(appPath('api/user/telafi/route.ts'), async url =>
    Response.json(url.endsWith('/users/me') ? {id:14} : {data:rows}))
  const read = async query => (await (await GET({url:'https://example.org/?'+query})).json()).data
  assert.equal((await read('')).id,3)
  rows.unshift({id:4, user:{id:14}, status:'Reddedildi', cancelledBy:'service', isNoShowReplacement:true})
  assert.equal((await read('')).id,3, 'undated rights follow expiring rights')
  rows.push({id:5,...original,user:{id:14},free_rebook_deadline:new Date(Date.now()+60000).toISOString()})
  assert.equal((await read('')).id,5, 'earliest expiry wins')
  assert.equal(await read('id=1&serviceId=12'),null)
  assert.equal(await read('id=2'),null)
  const right = await read('id=3&serviceId=12&vehicleId=95&keys=dis_yikama&net=300')
  assert.equal(right.locked,true)
  assert.equal(right.quote.payable,0)
  assert.ok((await read('id=3&serviceId=13&vehicleId=95&keys=dis_yikama&net=300')).quote.error)
})

test('notification visibility prioritizes title settings and preserves wallet events',()=>{
 const {visibleNotification: show}=load('src/lib/notification-actions.ts')
 const prefs={categorySettings:{appointments:false,system:false},subSettings:{service_ready:false}}
 assert.equal(show({title:'',type:'appointment'},prefs),false)
 assert.equal(show({title:' Aracınız Hazır ',type:'appointment'},prefs),false)
 assert.equal(show({title:'İşleminiz Başladı',type:'appointment'},prefs),true)
 assert.equal(show({title:'',type:'transaction'},prefs),true)
 assert.equal(show({title:'',type:'transaction'},{masterEnabled:false}),false)
 assert.equal(show({title:'',type:'question'},null),true)
})
test('notification routes distinguish business actions and preserve mobile priority',()=>{
 const {destination}=load('src/lib/notification-actions.ts')
 const to=(type,title='',relatedId='')=>destination({type,title,message:'',relatedId},true)
 assert.equal(to('rating'),'/isletmem/yorumlar')
 assert.equal(to('question'),'/isletmem/sorular')
 assert.equal(to('question','Depozito'),'/profilim/cuzdanim')
 assert.equal(to('system','Tarih önerisi','43'),'/profilim/randevular?appointmentId=43')
 assert.equal(to('chat'),'/isletmem')
})
test('the separate web offer badge uses only the caller and filters dual-role rows from flat and v4 lists',async()=>{
  for (const nested of [false,true]) {
    const paths=[]
    const row={id:31,user:14,isOfferRequest:true,offerStatus:'Teklif Verildi',offerPrice:0,
      service:{data:{id:7,attributes:{name:'Servis',phone:'private'}}},note:'private'}
    const rows=[row,{...row,id:32,user:{id:8}},{...row,id:33,hidden_by_user:true},
      {...row,id:34,offerStatus:'Teklif Bekliyor'},{...row,id:35,archived_by_user:true},
      {...row,id:36,user:{data:{id:14}},offerStatus:'Reddedildi'}, {...row,id:37,isOfferRequest:false},
      {...row,id:38,offerStatus:null},{...row,id:39,user:null},row,null]
    const {GET}=load(appPath('api/user/notifications/route.ts'),async(url,opt)=>{
      assert.equal(opt.headers.Authorization,'Bearer mock')
      assert.equal(opt.cache,'no-store')
      assert.equal(opt.redirect,'error')
      assert.ok(opt.signal instanceof AbortSignal)
      paths.push(new URL(url).pathname)
      if(url.endsWith('/users/me')) return Response.json({id:14})
      return Response.json(nested ? {data:rows.map(r=>({id:r?.id,attributes:r})),meta:{pagination:{total:999}}} : rows)
    })
    const response=await GET({})
    assert.equal(response.headers.get('cache-control'),'private, no-store')
    const body=await response.json()
    assert.equal(body.count,2)
    assert.deepEqual(body.notifications.map(n=>n.id),[31,36])
    assert.equal(body.notifications[0].serviceName,'Servis')
    assert.equal(body.notifications[0].offerPrice,0)
    assert.equal(JSON.stringify(body).includes('private'),false)
    assert.deepEqual(paths.map(p=>p.split('/').pop()),['me','appointments'])
  }
})
test('offer badge never reports an empty success on denied, malformed or failed reads',async()=>{
  for (const [failure,status] of [['denied',403],['invalid',401],['shape',502],['gateway',503]]) {
    const {GET}=load(appPath('api/user/notifications/route.ts'),async url=>{
      if (url.endsWith('/users/me')) {
        if (failure==='denied') return new Response('',{status:403})
        return Response.json({id:failure==='invalid'?null:14})
      }
      if (failure==='gateway') return new Response('',{status:503,headers:{'Retry-After':'30'}})
      return Response.json({})
    })
    const result=await GET({})
    assert.equal(result.status,status)
    assert.equal((await result.json()).success,false)
  }
})
test('bell count matches only visible unread notifications of signed-in user',async()=>{
 const {GET}=load(appPath('api/user/notifications-full/route.ts'),async(url,opt)=>{
   assert.equal(opt.headers.Authorization,'Bearer mock')
   if(url.endsWith('/users/me')) return Response.json({id:14})
   if(url.endsWith('/preferences')) return Response.json({data:{masterEnabled:true,categorySettings:{promotions:false}}})
   return Response.json({data:[{id:1,attributes:{type:'campaign'}},{id:2,user:{id:19}},
     {id:3,read:true,user:14},{id:4,type:'transaction',user:'14',secret:'omit'}]})
 })
 const r=await GET({})
 assert.equal(r.headers.get('cache-control'),'private, no-store')
 const body=await r.json()
 assert.deepEqual(body.data.map(n=>n.id),[3,4])
 assert.equal(body.count,1)
 assert.equal(body.data[1].secret,undefined)
})
test('the inbox sorts by date, deduplicates IDs and accepts only usable notification identifiers',async()=>{
 const {GET}=load(appPath('api/user/notifications-full/route.ts'),async url=>{
   if(url.endsWith('/users/me')) return Response.json({id:14})
   if(url.endsWith('/preferences')) return Response.json({data:{masterEnabled:true}})
   return Response.json({data:[
     {id:2,user:19},{id:'2',user:14,date:'2025-03-01',title:' İlki '},{id:2,user:14},
     {id:1,date:'2025-03-03',read:true},{id:0},{id:'3.2'},{id:[3]},{id:true},{relatedId:9},
   ]})
 })
 const body=await (await GET({})).json()
 assert.deepEqual(body.data.map(n=>[n.id,n.title]),[[1,'Bildirim'],[2,'İlki']])
 assert.equal(body.count,1)
})
test('read-state socket changes coalesce and never become appointment mutations or carry payloads',async()=>{
 const code=ts.transpileModule(require('fs').readFileSync('src/lib/appointmentEvents.ts','utf8'),{
   compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
 }).outputText
 let effect,session='one',disconnected=false
 const target=new EventTarget(), doc=new EventTarget(), handlers={}, events=[], timers=new Set()
 const client={on:(name,fn)=>{handlers[name]=fn},connect(){},removeAllListeners(){},disconnect(){disconnected=true}}
 for(const name of ['th-inbox-updated','th-inbox-push','th-appointment-refresh']){
   target.addEventListener(name,e=>events.push([name,e.detail]))
 }
 const imports={react:{useEffect:fn=>{effect=fn}},'./mobil':{token:()=>session},'socket.io-client':{io:()=>client}}
 const mod={}
 new Function('exports','require','window','document','setTimeout','clearTimeout',code)(
   mod,k=>imports[k],target,doc,fn=>{timers.add(fn);return fn},fn=>timers.delete(fn))
 mod.useAppointmentEvents({id:14})
 const stop=effect()
 await new Promise(resolve=>setImmediate(resolve))
 const flush=()=>{for(const fn of timers)fn();timers.clear()}
 handlers.notificationUpdated({title:'private',read:true})
 handlers.notificationUpdated({title:'private',read:false})
 assert.equal(timers.size,1)
 flush()
 assert.deepEqual(events,[['th-inbox-updated',undefined]])
 handlers.appointmentUpdated()
 flush()
 assert.deepEqual(events.slice(-2),[['th-appointment-refresh',undefined],['th-inbox-push',undefined]])
 handlers.notificationUpdated()
 session='two'
 flush()
 assert.equal(events.length,3)
 session='one'
 doc.hidden=true
 handlers.notificationUpdated()
 assert.equal(timers.size,0)
 doc.hidden=false
 handlers.notificationUpdated()
 stop()
 assert.equal(timers.size,0)
 assert.ok(disconnected)
})

test('home panel reads the full recipient list but the customer bell uses filtered unread rows',async()=>{
  const calls=[]
  const {GET}=load(appPath('api/user/notifications-full/route.ts'),async (url,opt)=>{
    assert.equal(opt.headers.Authorization,'Bearer mock')
    calls.push(url)
    if(url.endsWith('/users/me')) return Response.json({id:14})
    if(url.endsWith('/preferences'))return Response.json({data:{masterEnabled:false}})
    return Response.json({data:[
      {id:1,user:{id:19},title:'Foreign'}, {id:2,user:{data:{id:14}},type:'appointment',title:'Hakedişiniz Oluştu',private:1},
      {id:3,read:true,title:'Geçmiş'}, {id:4,title:'Randevu'}, {id:4,title:'Tekrar'},
    ]})
  })
  const center=await (await GET({})).json()
  assert.equal(center.panelCount,2)
  assert.equal(center.count,0)
  assert.deepEqual(center.data,[])
  calls.length=0
  const panel=await (await GET({nextUrl:new URL('https://web.invalid/?view=panel')})).json()
  assert.equal(calls.length,2)
  assert.ok(!calls.some(url=>url.endsWith('/preferences')))
  assert.deepEqual(panel.data.map(n=>n.id),[2,3,4])
  assert.equal(panel.count,2)
  assert.equal(panel.preferencesUnavailable,false)
  assert.ok(!JSON.stringify(panel).includes('private'))
})
test('both inbox views stay inside the 100-row mobile window',async()=>{
  const {GET}=load(appPath('api/user/notifications-full/route.ts'),async url=>{
    if(url.endsWith('/users/me'))return Response.json({id:14})
    if(url.endsWith('/preferences'))return Response.json({data:{masterEnabled:true}})
    return Response.json({meta:{unreadCount:150},data:Array.from({length:150},(_,i)=>({id:i+1}))})
  })
  for(const view of ['panel','center']){
    const response=await GET({nextUrl:new URL('https://web.invalid/?view='+view)})
    const body=await response.json()
    assert.equal(body.count,100)
    assert.equal(body.panelCount,100)
    assert.equal(body.data.length,100)
  }
})
test('preference failure keeps the authenticated recipient boundary for local filtering',async()=>{
 for(const broken of [null,{data:{}},{data:{masterEnabled:'no'}}]){
  const {GET}=load(appPath('api/user/notifications-full/route.ts'),async url=>{
    if(url.endsWith('/users/me')) return Response.json({id:14})
    if(url.endsWith('/preferences')){
      if(!broken)throw Error()
      return Response.json(broken)
    }
    return Response.json([{id:1,user:{data:{id:19}}},{id:2,user:14,type:'campaign'}])
  })
  const body=await (await GET({})).json()
  assert.equal(body.preferencesUnavailable,true)
  assert.equal(body.userId,14)
  assert.deepEqual(body.data.map(n=>n.id),[2])
 }
})
test('browser push refreshes all windows without sending sensitive payloads',async()=>{
 const messages=[],handlers={}
 const worker={addEventListener:(name,fn)=>handlers[name]=fn,registration:{showNotification:async()=>{}},
  clients:{matchAll:async()=>[1,2].map(()=>({postMessage:m=>messages.push(m)}))}}
 new Function('self',require('fs').readFileSync('public/th-push.js','utf8'))(worker)
 let pending
 handlers.push({data:{json:()=>({target:'appointments',title:'private',id:123})},waitUntil:p=>pending=p})
 await pending
 assert.deepEqual(messages,[{type:'th-inbox-push'},{type:'th-inbox-push'}])
})

test('settlements keep the selected business and exclude private payout and audit data',async()=>{
 const {GET}=load(appPath('api/mobil/route.ts'),async url=>{
  if(url.includes('/users/me'))return Response.json({services:[{id:12},{id:13}]})
  assert.ok(url.includes('populate[servis][fields][0]=id'))
  const entry={servis:{data:{id:12}},servis_payi:225,iban_anlik:'private',notlar:'private',
   randevu:{data:{id:579,attributes:{status:'Kullanıcı Gelmedi',selected_services:[{name:'Wash',private:true}]}}}}
  return Response.json({data:[{id:1,attributes:entry},{id:2,attributes:{...entry,servis:{id:13}}},{id:3,attributes:{...entry,servis:null}}]})
 })
 const get=id=>GET({method:'GET',headers:new Headers({authorization:'Bearer mock'}),nextUrl:new URL('https://example.org?path=business-settlements/'+id+'/1')})
 const body=await (await get(12)).json()
 assert.deepEqual(body.data.map(x=>x.id),[1])
 assert.equal(body.data[0].attributes.visit.id,579)
 assert.equal(body.data[0].attributes.servis_payi,225)
 assert.ok(!JSON.stringify(body).includes('private'))
 assert.equal((await get(18)).status,403)
})

// HAKEDIS.md §2: the earnings summary, read with the owner's own session.
const EARNINGS={servisId:11,hesaplandi:'2026-12-24T08:28:52.316Z',
 kazanilan:{bugun:0,hafta:192,ay:408,yil:408,toplam:408,adet:2},
 bekleyen:{toplam:408,adet:2,nomupay:192,iban:216,incelemede:0},
 odenen:{toplam:0,adet:0},beklenen:{toplam:0,adet:0},askida:{adet:0},
 kalemler:[
  {randevuId:588,sinif:'bekleyen',tutar:192,kanal:'nomupay',asama:'itiraz_suresi',tarih:'2026-12-23T16:09:27.388Z',odemeTarihi:null},
  {randevuId:566,sinif:'bekleyen',tutar:216,kanal:'platform_iban',asama:'fatura_bekliyor',tarih:'2026-12-13T17:05:00.324Z',odemeTarihi:null}]}
function earningsProxy(answer,me={services:[{id:11}]}){
 const calls=[]
 const {GET,POST}=load(appPath('api/mobil/route.ts'),async(url,options)=>{
  calls.push([url,options?.headers?.Authorization,options?.method])
  if(url.includes('/users/me'))return Response.json(me)
  return answer(url)
 })
 const request=(path,authorization='Bearer owner-mock',method='GET')=>({method,headers:new Headers(authorization?{authorization}:{}),nextUrl:new URL('https://example.org?path='+path)})
 return {calls,get:(path,authorization)=>GET(request(path,authorization)),post:path=>POST(request(path,undefined,'POST'))}
}
test('earnings summary: the documented reply of business 11 passes with the owner session and only its documented fields',async()=>{
 const {get,calls}=earningsProxy(()=>Response.json({data:{...EARNINGS,iban_anlik:'private',kazanilan:{...EARNINGS.kazanilan,private:1},
  kalemler:EARNINGS.kalemler.map(item=>({...item,notlar:'private'}))},meta:{private:true}}))
 const response=await get('business-earnings/11')
 assert.equal(response.status,200)
 assert.equal(response.headers.get('cache-control'),'private, no-store')
 const body=await response.json()
 assert.deepEqual(body,{data:EARNINGS})
 assert.deepEqual([body.data.bekleyen.toplam,body.data.bekleyen.nomupay+body.data.bekleyen.iban],[408,408])
 assert.ok(calls[1][0].endsWith('/randevu-hesaplasmalari/ozet?servisId=11&kalemler=1'))
 assert.deepEqual(calls.map(call=>call[1]),['Bearer owner-mock','Bearer owner-mock'],'the visitor session, never a server token')
 assert.equal(calls.length,2)
})
test('earnings summary: another business is 403 before Strapi is asked; Strapi\'s own 403 and errors keep their code',async()=>{
 const foreign=earningsProxy(()=>assert.fail('Strapi must not be asked'))
 assert.equal((await foreign.get('business-earnings/12')).status,403)
 assert.equal(foreign.calls.length,1)
 for(const me of [{id:14,services:[]},{id:14}]){
  const customer=earningsProxy(()=>assert.fail('Strapi must not be asked'),me)
  assert.equal((await customer.get('business-earnings/11')).status,403)
 }
 for(const status of [403,404,500,503]){
  const {get}=earningsProxy(()=>Response.json({error:{message:'private detail'}},{status}))
  const response=await get('business-earnings/11')
  assert.equal(response.status,status)
  assert.deepEqual(await response.json(),{message:'Hakediş özeti alınamadı.'})
 }
})
test('earnings summary: no session, a bad id and a write never reach Strapi',async()=>{
 const {get,post,calls}=earningsProxy(()=>assert.fail('Strapi must not be asked'))
 assert.equal((await get('business-earnings/11','')).status,401)
 for(const path of ['business-earnings/0','business-earnings/011','business-earnings/11/1','business-earnings/11%3FservisId=12','business-earnings/abc','business-earnings/','business-earnings','business-earnings/1111111111111111'])
  assert.equal((await get(path)).status,404,path)
 assert.equal((await post('business-earnings/11')).status,404)
 assert.equal(calls.length,0)
})
test('earnings summary: a reply in another shape is 502, never a partial amount',async()=>{
 const item=EARNINGS.kalemler[0]
 const broken=[null,{},{data:null},{data:[]},{data:{...EARNINGS,servisId:12}},{data:{...EARNINGS,kalemler:undefined}},
  {data:{...EARNINGS,kazanilan:undefined}},{data:{...EARNINGS,bekleyen:{...EARNINGS.bekleyen,toplam:'408 TL'}}},
  {data:{...EARNINGS,bekleyen:{...EARNINGS.bekleyen,nomupay:undefined}}},{data:{...EARNINGS,odenen:{toplam:-1,adet:0}}},
  {data:{...EARNINGS,askida:{}}},{data:{...EARNINGS,beklenen:null}},
  {data:{...EARNINGS,kalemler:[{...item,sinif:'iptal'}]}},{data:{...EARNINGS,kalemler:[{...item,kanal:'havale'}]}},
  {data:{...EARNINGS,kalemler:[{...item,kanal:null}]}},{data:{...EARNINGS,kalemler:[{...item,randevuId:'588'}]}},
  {data:{...EARNINGS,kalemler:[{...item,tutar:null}]}}]
 for(const reply of broken){
  const response=await earningsProxy(()=>Response.json(reply)).get('business-earnings/11')
  assert.equal(response.status,502,JSON.stringify(reply))
  assert.deepEqual(await response.json(),{message:'Hakediş özeti doğrulanamadı.'})
 }
 const text=await earningsProxy(()=>new Response('<html>',{status:200})).get('business-earnings/11')
 assert.equal(text.status,502)
 const down=await earningsProxy(()=>{throw new TypeError('fetch failed')}).get('business-earnings/11')
 assert.equal(down.status,502)
})
test('earnings summary: amounts and counts sent as plain decimal text leave as numbers; any other text is 502',async()=>{
 const textual={...EARNINGS,
  kazanilan:{bugun:'0',hafta:'192.00',ay:'408',yil:'408.00',toplam:'408.00',adet:'2'},
  bekleyen:{toplam:'408.00',adet:'2',nomupay:'192.00',iban:'216.00',incelemede:'0.00'},
  odenen:{toplam:'0.00',adet:'0'},beklenen:{toplam:'0',adet:'0.00'},askida:{adet:'0'},
  kalemler:EARNINGS.kalemler.map(item=>({...item,tutar:item.tutar.toFixed(2)}))}
 const response=await earningsProxy(()=>Response.json({data:textual})).get('business-earnings/11')
 assert.equal(response.status,200)
 assert.deepEqual(await response.json(),{data:EARNINGS},'the same body as the numeric reply')
 const bad=['',' ','abc','-408','NaN','Infinity','1,234','1.234,50','408,00','1 234',' 408','408 ','408.','.5','1e3','0x10','+408','9'.repeat(400),-1,null,true,[408]]
 const item=EARNINGS.kalemler[0]
 const cases=bad.flatMap(value=>[
  ...['bugun','hafta','ay','yil','toplam','adet'].map(key=>({...EARNINGS,kazanilan:{...EARNINGS.kazanilan,[key]:value}})),
  ...['toplam','adet','nomupay','iban','incelemede'].map(key=>({...EARNINGS,bekleyen:{...EARNINGS.bekleyen,[key]:value}})),
  ...['toplam','adet'].map(key=>({...EARNINGS,odenen:{...EARNINGS.odenen,[key]:value}})),
  ...['toplam','adet'].map(key=>({...EARNINGS,beklenen:{...EARNINGS.beklenen,[key]:value}})),
  {...EARNINGS,askida:{adet:value}},{...EARNINGS,kalemler:[{...item,tutar:value}]}])
 for(const count of ['2.5',2.5,'0.5'])cases.push({...EARNINGS,kazanilan:{...EARNINGS.kazanilan,adet:count}},{...EARNINGS,askida:{adet:count}})
 for(const data of cases){
  const reply=await earningsProxy(()=>Response.json({data})).get('business-earnings/11')
  assert.equal(reply.status,502,JSON.stringify(data))
  assert.deepEqual(await reply.json(),{message:'Hakediş özeti doğrulanamadı.'})
 }
})
test('owner campaigns use the mobile filter, reject foreign services and omit populated private fields',async()=>{
 const calls=[]
 const {GET}=load(appPath('api/mobil/route.ts'),async url=>{
  if(url.includes('/users/me'))return Response.json({services:[{id:12}]})
  calls.push(url)
  return Response.json({data:[{id:1,attributes:{service:{data:{id:12}},publishedAt:null,views:7,story_images:{data:[{id:2,attributes:{url:'/test.png',private:true}}]},private:true}},{id:2,service:{id:13}}]})
 })
 const get=id=>GET({method:'GET',headers:new Headers({authorization:'Bearer mock'}),nextUrl:new URL('https://example.org?path=business-campaigns/'+id)})
 assert.equal((await get(13)).status,403)
 assert.equal(calls.length,0)
 const {data}=await (await get(12)).json()
 // The owner's list has the drafts too (they wait for approval) and says which they are.
 assert.ok(calls[0].endsWith('/wash-home-campaigns?filters[service][id][$eq]=12&populate=*&publicationState=preview'))
 assert.deepEqual(data,[{id:1,service:{id:12},publishedAt:null,views:7,story_images:[{id:2,url:'/test.png'}],thumbnail_image:null}])
})

test('legacy scores without user relations are limited to verified completed visits',async()=>{
 const calls=[]
 const {GET}=load(appPath('api/user/ratings/route.ts'),async url=>{
  if(url.endsWith('/users/me'))return Response.json({id:14})
  if(url.includes('/appointments?'))return Response.json([{id:1,user:{id:14},status:'Tamamlandı'},{id:2,user:{id:19},status:'Tamamlandı'},{id:3,user:{id:14},status:'Beklemede'},{id:4,attributes:{user:{data:{id:14}},status:'Tamamlandı'}}])
  calls.push(url)
  return Response.json({data:[1,2,3,4].map(id=>({attributes:{appointment:{data:{id}},value:5,comment:'private'}}))})
 })
 const res=await GET({nextUrl:new URL('https://example.org/?scope=appointments')})
 assert.equal(res.headers.get('cache-control'),'private, no-store')
 assert.deepEqual((await res.json()).data,[{appointmentId:1,rating:5},{appointmentId:4,rating:5}])
 assert.equal(calls.length,1)
 assert.ok(calls[0].includes('filters[appointment][id][$in][0]=1&filters[appointment][id][$in][1]=4&'))
})

test('offer rating validates caller and appointment and discloses only a confirmed score',async()=>{
  const original={user:{data:{id:71}},appointment:{data:{id:94}},value:4,comment:'private'}
  for(const [data,status,rating] of [[[],200,null],[[{attributes:original}],200,4],
    [[{...original,user:{id:72}}],502],[[{...original,appointment:{id:95}}],502],
    [[{...original,value:6}],502],[null,502]]){
    const {GET}=load(appPath('api/user/ratings/route.ts'),async(url,options)=>{
      assert.equal(options.headers.Authorization,'Bearer mock')
      assert.equal(options.redirect,'error')
      if(url.endsWith('/users/me'))return Response.json({id:71})
      const q=new URL(url).searchParams
      assert.equal(q.get('filters[user][id][$eq]'),'71')
      assert.equal(q.get('filters[appointment][id][$eq]'),'94')
      return Response.json({data})
    })
    const request=id=>GET({nextUrl:new URL('https://example.org/?scope=offer&userId=72&appointmentId='+id)})
    assert.equal((await request('94x')).status,400)
    const res=await request('94')
    assert.equal(res.status,status)
    assert.equal(res.headers.get('Cache-Control'),'private, no-store')
    assert.deepEqual(await res.json(),status===200?{success:true,rating}:{success:false})
  }
})
test('inbox isolates transient and persistent HTTP 500 on each upstream GET',async()=>{
  for(const failed of ['notifications','users/me','notifications/preferences']){
    for(const persistent of [false,true]){
      const counts={'notifications':0,'users/me':0,'notifications/preferences':0}
      const {GET}=load(appPath('api/user/notifications-full/route.ts'),async(url,opt)=>{
        const path=new URL(url).pathname.replace(/^\/api\//,'')
        assert.ok(Object.hasOwn(counts,path))
        assert.equal(opt.headers.Authorization,'Bearer mock')
        counts[path]++
        if(path===failed && (persistent || counts[path]===1))return Response.json({error:'fixture'},{status:500})
        if(path==='users/me')return Response.json({id:14})
        if(path==='notifications/preferences')return Response.json({data:{masterEnabled:true}})
        return Response.json({data:[{id:1,user:14},{id:2,user:15}]})
      })
      const res=await GET({})
      const data=await res.json()
      assert.deepEqual(counts,{'notifications':1,'users/me':1,'notifications/preferences':1,[failed]:2})
      if(persistent && failed!=='notifications/preferences'){
        assert.equal(res.status,500)
        assert.equal(data.success,false)
        assert.equal(data.data,undefined)
      }else{
        assert.equal(res.status,200)
        assert.equal(data.preferencesUnavailable,persistent)
        assert.deepEqual(data.data.map(row=>row.id),[1])
      }
    }
  }
})
test('inbox retries only the failed GET and preserves owner and preference filters',async()=>{
  for(const failure of ['network',503]){
    const counts={}
    const {GET}=load(appPath('api/user/notifications-full/route.ts'),async(url,opt)=>{
      const path=new URL(url).pathname.split('/').pop()
      counts[path]=(counts[path]||0)+1
      assert.equal(opt.headers.Authorization,'Bearer mock')
      assert.equal(opt.method??'GET','GET')
      assert(opt.signal instanceof AbortSignal)
      if(path==='me')return Response.json({id:14})
      if(path==='preferences')return Response.json({data:{masterEnabled:true,categorySettings:{promotions:false}}})
      if(counts.notifications===1){
        if(failure==='network')throw new TypeError('fetch failed')
        return new Response('',{status:failure})
      }
      return Response.json({data:[null,{id:3,user:14},{id:4,user:19},{id:5,type:'campaign'}]})
    })
    const result=await (await GET({})).json()
    assert.deepEqual(result.data.map(n=>n.id),[3])
    assert.deepEqual(counts,{notifications:2,me:1,preferences:1})
  }
})
test('inbox does not retry denied, throttled or Retry-After reads or disclose rows on identity failure',async()=>{
  for(const status of [401,403,429,503]){
    let calls=0
    const {GET}=load(appPath('api/user/notifications-full/route.ts'),async url=>{
      if(!url.endsWith('/users/me'))return Response.json({data:[{id:3,user:14}]})
      calls++
      return new Response('',{status,headers:status===503?{'Retry-After':'60'}:{}})
    })
    const res=await GET({})
    assert.equal(res.status,status)
    assert.equal(calls,1)
    assert.deepEqual(await res.json(),{success:false})
  }
})
test('inbox stops after one retry and rejects malformed upstream data',async()=>{
  for(const issue of ['gateway','json','shape']){
    let calls=0
    const {GET}=load(appPath('api/user/notifications-full/route.ts'),async url=>{
      if(url.endsWith('/users/me'))return Response.json({id:14})
      if(url.endsWith('/preferences'))return Response.json({})
      calls++
      return issue==='gateway'?new Response('',{status:503}):issue==='json'?new Response('bad'):Response.json({})
    })
    const res=await GET({})
    assert.equal(res.status,issue==='gateway'?503:502)
    assert.equal(calls,issue==='gateway'?2:1)
  }
})

test('service flags distinguish unavailable config from missing service_types and never read an alternate source', async()=>{
  const keys=['car_wash','industrial','roadside','car_rental','insurance','all']
  for(const [flags,expected] of [[null,keys.slice(1)],[{},keys],[{service_types:{industrial:{enabled:true}}},keys.filter(k=>k!=='industrial')]]){
    const calls=[]
    const {GET}=load(appPath('api/mobil/route.ts'),async url=>{
      calls.push(new URL(url).pathname)
      return flags===null?new Response('',{status:404}):Response.json({data:[{attributes:{feature_flags:flags}}]})
    })
    const res=await GET({method:'GET',nextUrl:new URL('https://example.org?path=service-flags'),headers:new Headers()})
    assert.deepEqual((await res.json()).disabled,expected)
    assert.deepEqual(calls,['/api/remote-configs'])
  }
})

test('customer refund follows appointment payment mode, source, expiry and replacement state',async()=>{
 const paid={status:'İptal',payment_status:'paid',total_price:100,paymentMethod:'card',cancelledBy:'user'}
 const past='2020-01-01T00:00:00Z'
 const rows=[
   {},{paymentMethod:'wallet'},{payment_mode:'offline'},{is_lead_gen:true},
   {paymentMethod:null},{paymentMethod:null,payment_mode:'online',is_lead_gen:true},
   {isNoShowReplacement:true},{total_price:0},{payment_status:'pending'},
   {status:'Onaylandı'},{refund_status:'completed'},{refund_status:'expired'},
   {refund_status:'requested',refund_method:'card'},{free_rebook_used:true},
   {cancelledAt:past},{cancelledBy:'service',free_rebook_deadline:past},
   {status:'Reddedildi',payment_status:'refunded',free_rebook_deadline:past},
   {paymentMethod:'nomupay',commission_amount:10}
 ].map((row,i)=>({id:i+1,attributes:{...paid,...row}}))
 const {GET}=load(appPath('api/user/appointments/route.ts'),async()=>Response.json({data:rows}))
 const result=await (await GET({url:'https://example.org/'})).json()
 const options=result.data.map(row=>row.refundOption)
 assert.deepEqual(options.map(x=>x?.method??null),[
   'card','wallet',null,null,null,'card',null,null,null,null,null,null,null,null,'card','card','card','card'
 ])
 assert.equal(options[14].until,Date.parse(past)+86400000)
 assert.equal(options[15].until,null)
 assert.equal(options[16].until,null)
})

test('owner confirmation distinguishes same-service rights without exposing refund actions',async()=>{
 const rows=[{}, {noshow_service_only:true},{noShowMarkedAt:'2026-01-01'},{noshow_refund_status:'pending'}]
 const {GET}=load(appPath('api/user/appointments/route.ts'),async()=>Response.json(rows.map((a,i)=>({
  ...a,id:i+1,service:{id:4},isNoShowReplacement:true
 }))))
 const result=await (await GET({url:'https://example.org/?serviceId=4'})).json()
 assert.deepEqual(result.data.map(x=>x.sameServiceOnly),[false,true,true,true])
 assert.ok(result.data.every(x=>x.isTelafi && !x.refundOption))
})

test('E37-09 business reviews are read newest first; the score query of the visits keeps its order',async()=>{
  const urls=[]
  const {GET}=load(appPath('api/mobil/route.ts'),async url=>{
    if(url.includes('/users/me'))return Response.json({services:[{id:12}]})
    urls.push(new URL(url))
    return Response.json({data:[]})
  })
  const get=path=>GET({method:'GET',headers:new Headers({authorization:'Bearer mock'}),nextUrl:new URL('https://example.org?path='+path)})
  assert.equal((await get('business-reviews/12/1')).status,200)
  assert.equal((await get('appointment-ratings/12/5')).status,200)
  assert.deepEqual(urls.map(url=>url.searchParams.get('sort')),['createdAt:desc','id:desc'])
  assert.equal(urls[0].searchParams.get('filters[service][id][$eq]'),'12')
})

test('E14-08 a refused image upload answers in Turkish with the same status and sends nothing on',async()=>{
  const sent=[]
  const {POST}=load(appPath('api/mobil/route.ts'),async url=>{sent.push(url);return Response.json(url.includes('/users/me')?{services:[{id:12}]}:[{id:1}])})
  const upload=async file=>{
    const form=new FormData()
    if(file)form.append('files',file)
    return POST({method:'POST',headers:new Headers({authorization:'Bearer mock'}),nextUrl:new URL('https://example.org?path=story-upload'),formData:async()=>form})
  }
  for(const file of [null,new File(['x'],'a.gif',{type:'image/gif'}),new File([new Uint8Array(5*1024*1024+1)],'a.png',{type:'image/png'})]){
    const res=await upload(file)
    assert.equal(res.status,400)
    assert.equal((await res.json()).message,'JPEG, PNG veya WebP biçiminde, en fazla 5 MB bir görsel seçin.')
  }
  assert.ok(!sent.some(url=>url.endsWith('/upload')))
  assert.equal((await upload(new File(['x'],'a.png',{type:'image/png'}))).status,200)
})
