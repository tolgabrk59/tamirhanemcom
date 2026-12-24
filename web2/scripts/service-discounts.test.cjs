const { appPath } = require('./_paths.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const vm = require('node:vm')
const fs = require('node:fs')
const path = require('node:path')
const next = require('next/server')
const origin = 'https://fixture.invalid/api'
const endpoint = 'https://web.invalid/api/user/service-discounts?'
const auth = 'Bearer fixture-only'
const me = {id:14, services:[{id:12,service_type:'industrial'},{id:18,service_type:'insurance'},{id:22,service_type:'car_wash'}]}
const input = {
  title:'Servis kampanyası', description:'Bakım', category:9, original_price:300,
  discount_type:'percentage', discount_value:15, start_date:'2026-12-01T00:00:00.000Z',
  end_date:'2026-12-31T20:59:59.999Z', vehicle_filter_type:'custom',
  applicable_brands:['BMW','Land Rover'], applicable_models:{BMW:['3 Serisi'],'Land Rover':[]},
}
const row = (service=12,id=31) => ({id,attributes:{
  ...input, discount_value:'15.00', service:{data:{id:service,attributes:{user:'private'}}},
  category:{data:{id:9,attributes:{name:'Bakım',hidden:'private'}}},
  is_featured:true,is_active:true,views:5,clicks:2,createdBy:'private',
}})
function compile(name){
  const code=fs.readFileSync(path.isAbsolute(name)?name:path.join(__dirname,name),'utf8')
  const result=ts.transpileModule(code,{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  assert.deepEqual(result.diagnostics,[])
  return result.outputText
}
const source=compile(appPath('api/user/service-discounts/route.ts'))
const authSource=compile('../src/lib/auth.ts')
function fixture(...answers){
  const calls=[], route={}, authLib={}
  vm.runInNewContext(authSource,{exports:authLib})
  vm.runInNewContext(source,{
    exports:route,URL,AbortSignal,process:{env:{STRAPI_API_URL:origin+'/'}},
    require(name){
      if(name==='next/server')return next
      assert.equal(name,'@/lib/auth')
      return authLib
    },
    async fetch(url,options){
      const {method,headers,body,cache,redirect,signal}=options
      calls.push({url,method,headers,body:body&&JSON.parse(body),cache,redirect,signal})
      const value=answers.shift()
      if(value instanceof Error)throw value
      if(value instanceof Response)return value
      return Response.json(value)
    },
  })
  async function send(method,query,body,authorization=auth){
    const req=new next.NextRequest(endpoint+query,{method,headers:{Authorization:authorization,'Content-Type':'application/json'},
      body:typeof body==='string'?body:JSON.stringify(body)})
    const result=await route[method](req)
    assert.equal(result.headers.get('cache-control'),'private, no-store')
    if(calls.length)assert.equal(calls[0].url,origin+'/users/me?populate=services')
    for(const call of calls){
      assert.ok(call.url.startsWith(origin+'/'))
      assert.equal(call.headers.Authorization,auth)
      assert.equal(call.cache,'no-store')
      assert.equal(call.redirect,'error')
      assert.ok(call.signal instanceof AbortSignal)
    }
    return {status:result.status,json:await result.json()}
  }
  return {send,calls}
}
const selected='serviceId=12',target=selected+'&id=31'
test('list projects only selected business, normalized category and amounts, paginated',async()=>{
  const first={data:[row(),row(18,32),row(99,33),{id:34}],meta:{pagination:{page:1,pageCount:2}}}
  const second={data:[{id:35,...input,service:{id:12},category:{id:8,name:'Test'}}],meta:{pagination:{page:2,pageCount:2}}}
  const f=fixture(me,first,second)
  const {status,json}=await f.send('GET',selected)
  assert.equal(status,200)
  assert.deepEqual(json.data.map(d=>d.id),[31,35])
  assert.deepEqual(json.data.map(d=>d.category),[{id:9,name:'Bakım'},{id:8,name:'Test'}])
  assert.equal(json.data[0].discount_value,15)
  assert.deepEqual(json.data[0].applicable_models,input.applicable_models)
  assert.equal(json.data[0].views,5)
  assert.equal(json.data[0].is_featured,true)
  assert.ok(!JSON.stringify(json).includes('private'))
  assert.equal(f.calls.length,3)
  for(const [i,call] of f.calls.slice(1).entries()){
    const url=new URL(call.url)
    assert.equal(url.pathname,'/api/service-discounts')
    assert.equal(url.searchParams.get('filters[service][id][$eq]'),'12')
    assert.equal(url.searchParams.get('pagination[page]'),String(i+1))
  }
})
for(const [query,upstream,data,expected] of [
  ['categories','/categories',[{id:1,attributes:{name:'Fren',internal:true}},{id:2,name:'Motor'},null],[{id:1,name:'Fren'},{id:2,name:'Motor'}]],
  ['brands','/arac-dataveri/unique-brands',['BMW',null,'BMW',' FIAT ',{}],['BMW','FIAT']],
  ['models&brand=Land%20Rover','/arac-dataveri/models/Land%20Rover',['Defender','Evoque'],['Defender','Evoque']],
]){
  test('catalog '+query,async()=>{
    const f=fixture({id:14,services:{data:[{id:18,attributes:{service_type:'industrial'}}]}},{data})
    assert.deepEqual(await f.send('GET','serviceId=18&catalog='+query),{status:200,json:{data:expected}})
    assert.equal(new URL(f.calls[1].url).pathname,'/api'+upstream)
  })
}
for(const method of ['GET','POST','PUT','DELETE']){
  const query=['GET','POST'].includes(method)?selected:target
  test(method+' no session makes no request',async()=>{
    const f=fixture()
    assert.equal((await f.send(method,query,undefined,'')).status,401)
    assert.equal(f.calls.length,0)
  })
  test(method+' rejects foreign ownership before reading discount',async()=>{
    const f=fixture({id:5,services:[{id:99}]})
    assert.equal((await f.send(method,query,method==='POST'||method==='PUT'?{data:input}:undefined)).status,403)
    assert.deepEqual(f.calls.map(c=>c.method),['GET'])
  })
}
for(const method of ['PUT','DELETE']){
  for(const [reason,item] of [['other owned service',row(18)],['foreign service',row(99)],['wrong id',row(12,32)],['missing relation',{id:31}]]){
    test(method+' rejects '+reason,async()=>{
      const f=fixture(me,{data:item})
      assert.equal((await f.send(method,target,{data:input})).status,404)
      assert.deepEqual(f.calls.map(c=>c.method),['GET','GET'])
    })
  }
}
for(const method of ['POST','PUT']){
  test(method+' sends only editable fields, binds service only on creation',async()=>{
    const edit=method==='PUT'
    const f=fixture(me,...(edit?[{data:row()}]:[]),{data:{id:31,attributes:{extra:'private'}}})
    const data={...input,service:12,id:90,views:999,clicks:200,is_featured:true,is_active:false,createdBy:9,
      publishedAt:'bad',user:999,car_wash_services:[99]}
    const result=await f.send(method,edit?target:selected,{data})
    assert.deepEqual(result,{status:edit?200:201,json:{data:{id:31}}})
    const last=f.calls.at(-1)
    assert.equal(last.method,method)
    assert.equal(last.url,origin+'/service-discounts'+(edit?'/31':''))
    assert.equal(last.headers['Content-Type'],'application/json')
    assert.deepEqual(last.body,{data:edit?input:{...input,service:12}})
    assert.equal(f.calls.length,edit?3:2)
  })
  test(method+' refuses service reassignment',async()=>{
    const f=fixture(me,{data:row()})
    assert.equal((await f.send(method,method==='PUT'?target:selected,{data:{...input,service:18}})).status,400)
    assert.ok(f.calls.every(c=>c.method==='GET'))
  })
}
test('DELETE owner, normalized discount relation, 204, no outgoing body',async()=>{
  const f=fixture(me,{data:{id:31,service:{id:12}}},new Response(null,{status:204}))
  assert.deepEqual(await f.send('DELETE',target),{status:200,json:{data:{id:31}}})
  assert.deepEqual(f.calls.map(c=>c.method),['GET','GET','DELETE'])
  assert.equal(f.calls[1].url,origin+'/service-discounts/31?populate[service][fields][0]=id')
  assert.equal(f.calls[2].url,origin+'/service-discounts/31')
  assert.equal(f.calls[2].body,undefined)
})
for(const scope of ['all','service_vehicles']){
  test(scope+' resets previous filters and accepts fixed discounts',async()=>{
    const f=fixture(me,{data:{id:31}})
    const data={...input,vehicle_filter_type:scope,discount_type:'fixed_amount',original_price:null}
    assert.equal((await f.send('POST',selected,{data})).status,201)
    assert.deepEqual(f.calls[1].body,{data:{...data,service:12,applicable_brands:null,applicable_models:null}})
  })
}
for(const [key,value] of Object.entries({
  title:' ',description:'a'.repeat(201),discount_value:101,discount_type:'other',category:{id:1},
  end_date:input.start_date,start_date:'2026-02-31T00:00:00Z',original_price:-5,
  vehicle_filter_type:'none',applicable_brands:[],applicable_models:{FIAT:['Bravo']},
})){
  test('reject invalid '+key,async()=>{
    const f=fixture(me)
    assert.equal((await f.send('POST',selected,{data:{...input,[key]:value}})).status,400)
    assert.equal(f.calls.length,1)
  })
}
for(const [method,q] of [['PUT',selected],['DELETE',selected+'&id=-1'],['GET','serviceId=12&serviceId=18'],
  ['GET','serviceId=9007199254740992'],['POST',target],['GET',selected+'&catalog=models&brand=..'],
  ['GET',selected+'&catalog=models&brand=BMW%2Ftest'],['GET',selected+'&catalog=all'],['DELETE',target+'&catalog=brands']]){
  test('reject invalid query '+method+' '+q,async()=>{
    const f=fixture(me)
    assert.equal((await f.send(method,q)).status,400)
    assert.ok(f.calls.every(c=>c.method==='GET'))
  })
}
test('catalog also requires non-wash ownership',async()=>{
  for(const id of [22,99]){
    const f=fixture(me)
    assert.equal((await f.send('GET','serviceId='+id+'&catalog=brands')).status,403)
    assert.equal(f.calls.length,1)
  }
})
test('invalid JSON and wrong envelope never forwarded',async()=>{
  for(const value of ['{',input,{data:null},{data:[]}]){
    const f=fixture(me)
    assert.equal((await f.send('POST',selected,value)).status,400)
    assert.equal(f.calls.length,1)
  }
})
test('upstream rejection, no internal details or retry',async()=>{
  for(const error of [Response.json({error:{message:'private'}},{status:403}),new Error('private')]){
    const f=fixture(me,{data:row()},error)
    const result=await f.send('DELETE',target)
    assert.equal(result.status,error.status||502)
    assert.ok(!JSON.stringify(result).includes('private'))
    assert.equal(f.calls.length,3)
  }
})
test('unknown category, zero original price and negative net cannot be submitted',async()=>{
  for(const fields of [{category:null},{original_price:0},{discount_type:'fixed_amount',discount_value:301}]){
    const f=fixture(me)
    assert.equal((await f.send('POST',selected,{data:{...input,...fields}})).status,400)
    assert.equal(f.calls.length,1)
  }
})
test('unconfirmed ownership and failed detail lookup never trigger a write',async()=>{
  for(const answers of [[{}],[Response.json({}, {status:401})],[me,new Error('offline')],[me,{data:null}]]){
    const f=fixture(...answers)
    const result=await f.send('PUT',target,{data:input})
    assert.ok(result.status>=400)
    assert.ok(f.calls.every(c=>c.method==='GET'))
  }
})
test('mismatched PUT response cannot be reported as success',async()=>{
  const f=fixture(me,{data:row()},{data:{id:901}})
  assert.equal((await f.send('PUT',target,{data:input})).status,502)
  assert.deepEqual(f.calls.map(c=>c.method),['GET','GET','PUT'])
})
