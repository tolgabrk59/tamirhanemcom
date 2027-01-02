const { appPath } = require('./_paths.cjs')
const assert = require('node:assert/strict')
const test = require('node:test')
const ts = require('typescript')
const fs = require('node:fs')
const vm = require('node:vm')
const modes={}
new Function('exports',ts.transpileModule(fs.readFileSync(__dirname+'/../src/lib/serviceMode.ts','utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText)(modes)
const source = fs.readFileSync(appPath('api/mobil/route.ts'),'utf8')
const {outputText,diagnostics} = ts.transpileModule(source,{reportDiagnostics:true,
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
assert.deepEqual(diagnostics,[])
function fixture(waitFor){
  const exports={},calls=[],limits=[]
  const timeout=new AbortController(),client=new AbortController()
  const wait=signal=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}))
  vm.runInNewContext(outputText,{
    exports,process:{env:{STRAPI_API_URL:'https://fixture.invalid/api'}},
    require(name){if(name==='@/lib/serviceMode')return modes;assert.equal(name,'next/server');return {NextResponse:Response}},
    AbortSignal:{any:signals=>AbortSignal.any(signals),timeout(ms){limits.push(ms);return timeout.signal}},
    async fetch(url,init){
      calls.push({url,init})
      if(waitFor==='headers')return wait(init.signal)
      if(waitFor==='body')return {ok:true,json:()=>wait(init.signal)}
      return Response.json({data:{id:81}})
    },
  })
  function get(route,auth=true){
    const nextUrl=new URL('https://app.invalid/api/mobil?path='+route)
    const headers=new Headers(auth?{authorization:'Bearer fixture'}:{})
    return exports.GET({method:'GET',nextUrl,headers,signal:client.signal})
  }
  return {get,calls,limits,client,timeout}
}
for(const route of ['appointments/81/odeme-durumu?rol=musteri','appointments-odeme-durumu?ids=81,82&rol=musteri']){
  const query=route.replace('?','&')
  for(const stage of ['headers','body']){
    test(route+' deadline while awaiting '+stage,async()=>{
      const m=fixture(stage)
      const result=m.get(query)
      await new Promise(resolve=>setImmediate(resolve))
      assert.deepEqual(m.limits,[15000])
      m.timeout.abort(new DOMException('timeout','TimeoutError'))
      assert.ok(m.calls[0].init.signal.aborted)
      const r=await result
      assert.equal(r.status,504)
      assert.match((await r.json()).message,/zamanında/)
      assert.equal(m.calls.length,1)
    })
  }
  test(route+' cancellation propagated',async()=>{
    const m=fixture('headers')
    const result=m.get(query)
    m.client.abort()
    assert.ok(m.calls[0].init.signal.aborted)
    await result
    assert.equal(m.calls.length,1)
  })
  test(route+' forwards role and response',async()=>{
    const m=fixture()
    const response=await m.get(query)
    assert.equal(m.calls[0].url,'https://fixture.invalid/api/'+route)
    assert.equal(m.calls[0].init.headers.Authorization,'Bearer fixture')
    assert.equal(response.headers.get('cache-control'),'private, no-store')
    assert.deepEqual(await response.json(),{data:{id:81}})
  })
}
test('unauthorized, invalid role and invalid batch do not fetch',async()=>{
  const m=fixture()
  assert.equal((await m.get('appointments/81/odeme-durumu',false)).status,401)
  assert.equal((await m.get('appointments/81/odeme-durumu&rol=other')).status,400)
  assert.equal((await m.get('appointments-odeme-durumu&ids=0')).status,400)
  assert.deepEqual(m.calls,[])
})
