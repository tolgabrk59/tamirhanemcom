const { appPath } = require('./_paths.cjs')
const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const tick = () => new Promise(resolve => setImmediate(resolve))
const source = path => fs.readFileSync(appPath(path), 'utf8')

function compile(fileName, imports, fetch, window = {}) {
  const result = ts.transpileModule(source(fileName), {
    fileName, reportDiagnostics: true,
    compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX},
  })
  assert.deepEqual(result.diagnostics.map(d => d.messageText), [])
  const exports = {}
  new Function('exports', 'require', 'fetch', 'window', 'localStorage', result.outputText)(
    exports, name => imports[name] || {}, fetch, window, window.localStorage)
  return exports
}

const enabled = {features:{paymentMode:'enabled'}}
const unavailable = {appointments:null, completed:null, points:null, balance:null}
async function route(rows, wallet, config = enabled, jwt = 'session', serviceId = null) {
  const calls = []
  const {GET} = compile('api/user/stats/route.ts', {
    'next/server': {NextResponse:Response},
    '@/lib/auth': {getJwtFromRequest: () => jwt},
  }, async (url, init) => {
    const {pathname, searchParams} = new URL(url)
    const key = pathname.split('/api/')[1]
    calls.push({key, init, searchParams})
    const body = key === 'users/me' ? {id:14} : key === 'app-config' ? config : key === 'wallets/me' ? wallet :
      typeof rows === 'function' ? rows(Number(searchParams.get('pagination[page]'))) : rows
    return body instanceof Response ? body : Response.json(body)
  })
  const nextUrl=new URL('https://example.org/api/user/stats')
  if(serviceId!==null)nextUrl.searchParams.set('serviceId',serviceId)
  const response = await GET({nextUrl})
  assert.match(response.headers.get('cache-control'), /private, no-store/)
  for (const {key, init, searchParams} of calls) {
    assert.equal(init.cache, 'no-store')
    assert.equal(init.redirect, 'error')
    assert.equal(init.headers.Authorization, key === 'app-config' ? undefined : 'Bearer session')
    if (key === 'appointments') {
      assert.equal(searchParams.get('includeArchived'),'true')
      assert.equal(searchParams.get('serviceId'),serviceId)
    }
  }
  return {calls, status:response.status, stats:(await response.json()).stats}
}

test('missing session makes no requests', async () => {
  const result = await route([], {}, enabled, null)
  assert.equal(result.status,401)
  assert.equal(result.calls.length,0)
})
test('payment disabled or unavailable skips wallet, genuine zeros survive', async () => {
  for (const mode of [{features:{paymentMode:'lead_gen'}}, {}, new Response('',{status:503})]) {
    const {calls,stats} = await route([], {}, mode)
    assert.deepEqual(stats,{...unavailable,appointments:0,completed:0})
    assert.ok(!calls.some(c=>c.key==='wallets/me'))
  }
})
test('personal history, paged v4/v5, hidden and no-show exclusions', async () => {
  const rows = page => ({meta:{pagination:{page,total:5}},data:page === 1 ?
    [{id:1,attributes:{user:{data:{id:14}},status:'Tamamlandı',archived_by_user:true}},{id:2,user:14,status:'İptal'},{id:3,user:14,status:'completed',hidden_by_user:true}] :
    [{id:4,user:{id:14},status:'completed'},{id:5,user:14,status:'Tamamlandı',noShowMarkedAt:'date'}]})
  const {stats} = await route(rows,{data:{attributes:{balance:'1234.50',held_balance:200}}})
  assert.deepEqual(stats,{appointments:4,completed:2,points:null,balance:'1.234,50'})
})
test('invalid or partial pages never become counts, independent wallet zero',async () => {
  for (const rows of [new Response('bad'), new Response('',{status:401}), {}, {data:[null]},
    {data:[{id:1,user:14,status:'completed'}],meta:{pagination:{total:3}}}]) {
    assert.deepEqual((await route(rows,{data:{balance:0}})).stats,{...unavailable,balance:'0,00'})
  }
})
test('missing status and invalid balances stay unknown',async () => {
  for (const balance of [null,'',false,'NaN',{},'  ']) {
    assert.deepEqual((await route([{id:1,user:14}],{balance})).stats,{...unavailable,appointments:1})
  }
})
test('bad wallet JSON does not mask counts',async () => {
  assert.deepEqual((await route([{id:1,user:14,status:'Tamamlandı'}],new Response('bad'))).stats,
    {...unavailable,appointments:1,completed:1})
})


test('dual role counts only the selected business or the authenticated customer',async()=>{
  const rows=[
    {id:1,service:{data:{id:12}},user:19,status:'Tamamlandı',hidden_by_user:true},
    {id:2,service:{id:13},user:14,status:'Tamamlandı'},
    {id:3,service:{id:12},user:14,status:'İptal',hidden_by_service:true},
    {id:4,service:12,user:19,status:'Onaylandı'},
  ]
  const asOwner=await route(rows,{},enabled,'session','12')
  assert.deepEqual(asOwner.stats,{...unavailable,appointments:2,completed:1})
  assert.deepEqual((await route(rows,{})).stats,{...unavailable,appointments:2,completed:1})
  assert.equal((await route(rows,{},enabled,'session','13')).stats.appointments,1)
  assert.equal((await route(rows,{},enabled,'session','18')).stats.appointments,0)
})
test('invalid business id is rejected before any reads',async()=>{
  const result=await route([],{},enabled,'session','-1')
  assert.equal(result.status,400)
  assert.equal(result.calls.length,0)
})
