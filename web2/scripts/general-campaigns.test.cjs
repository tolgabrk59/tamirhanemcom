const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const ts=require('typescript')
const {NextRequest}=require('next/server')
function compile(file) {
  const source=readFileSync('src/'+file+'.ts','utf8')
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  return new Function('exports','require','fetch','process',js)
}
const rules={}
compile('lib/campaignRules')(rules,require)
const list=compile('app/api/campaigns/route'),detail=compile('app/api/campaigns/[id]/route')
const session='Bearer fixture-a'
async function get(path,body,auth=session,status=200) {
  const calls=[], api={}
  const fetch=async(url,options)=>{
    calls.push({url:new URL(url),options})
    return Response.json(body,{status})
  }
  const id=path.startsWith('/')?path.slice(1):null
  ;(id===null?list:detail)(api,k=>k==='@/lib/campaignRules'?rules:require(k),fetch,{env:{STRAPI_API_URL:'https://mock.invalid/api'}})
  const request=new NextRequest('https://app.invalid/api/campaigns'+path,{headers:auth?{Authorization:auth}:{}})
  const res=await api.GET(request,{params:Promise.resolve({id})})
  assert.equal(res.headers.get('cache-control'),'private, no-store')
  return {status:res.status,json:await res.json(),calls}
}
const date=n=>new Date(Date.now()+n*86400000).toISOString()
const service={id:9,name:'Deniz',categories:[{id:3142}],credits:100,user:{email:'private'}}
const row={id:3,title:'Kış',start_date:date(-1),end_date:date(1),service,service_type_filter:'all',is_active:true}
const v4={id:6,attributes:{title:'Kış fırsatı',end_date:date(3),service:{data:{id:9,attributes:service}},campaign_image:{data:{attributes:{formats:{medium:{url:'/m.jpg'}}}}}}}
const invalid=[{start_date:date(2)},{is_active:false},{publishedAt:null},{end_date:date(-1)},{start_date:'invalid'},{end_date:'invalid'}]
test('service dialog needs a session and a valid service before reading campaigns',async()=>{
  for(const [q,auth,status] of [['?serviceId=9','',401],['?serviceId=0',session,400],['?serviceId=1&tip=other',session,400],['?serviceId=9a',session,400]]){
    const r=await get(q,{},auth)
    assert.equal(r.status,status)
    assert.equal(r.calls.length,0)
  }
})
test('service dialog scopes ignored upstream filters to the singular relation and dated active rows',async()=>{
  const rows=[row,v4,{...row,id:7,service:{id:4},services:[service]},{...row,id:8,end_date:null},
    ...invalid.map((attrs,i)=>({...row,id:10+i,...attrs}))]
  const r=await get('?serviceId=9',{data:rows})
  assert.deepEqual(r.json.data.map(c=>c.id),[3,6])
  assert.equal(r.calls[0].options.headers.Authorization,session)
  assert.equal(r.calls[0].url.pathname,'/api/campaigns')
  assert.equal(r.calls[0].url.searchParams.get('populate[service][populate]'),'ProfilePicture')
  assert.equal(r.json.data[1].campaign_image.url,'/m.jpg')
  assert.doesNotMatch(JSON.stringify(r.json),/credits|private/)
})
test('public list uses the requested mode and mobile 3142 fallback, without an application token',async()=>{
  const rows=[row,v4,{...row,id:4,service:null},{...row,id:5,service:null,service_type_filter:'car_wash'}]
  for(const mode of ['car_wash','industrial','car_rental','roadside','all']){
    const r=await get('?tip='+mode,{data:rows},'')
    assert.equal(r.calls[0].url.searchParams.get('filters[service_type_filter][$eq]'),mode==='all'?null:mode)
    assert.equal(r.calls[0].options.headers.Authorization,undefined)
    assert.deepEqual(r.json.data.map(c=>c.id),mode==='car_wash'?[3,6,5]:[3,6,4,5])
  }
})
test('empty, malformed and refused campaign responses stay distinct',async()=>{
  assert.equal((await get('?tip=all',{data:[]})).status,200)
  assert.equal((await get('?tip=all',{data:{}})).status,502)
  assert.equal((await get('?tip=all',{error:{},data:[]})).status,502)
  assert.equal((await get('?tip=all',{},session,503)).status,503)
})
test('direct links reject invalid ids, mismatched records, inactive, draft, upcoming and expired campaigns',async()=>{
  assert.equal((await get('/0',{})).calls.length,0)
  for(const attrs of invalid){
    const r=await get('/3',{data:{...row,...attrs}})
    assert.equal(r.status,404)
    assert.equal(r.json.data,undefined)
  }
  assert.equal((await get('/3',{data:v4})).status,502)
  const r=await get('/6',{data:v4})
  assert.equal(r.json.data.service.id,9)
  assert.equal(r.calls[0].url.searchParams.has('populate[services][populate][0]'),false)
  assert.equal(r.calls[0].options.redirect,'error')
})
test('active window includes its start and excludes the end',()=>{
  const c={start_date:date(-1),end_date:date(1)}
  assert.equal(rules.isActiveCampaign(c,Date.parse(c.start_date)),true)
  assert.equal(rules.isActiveCampaign(c,Date.parse(c.end_date)),false)
})
