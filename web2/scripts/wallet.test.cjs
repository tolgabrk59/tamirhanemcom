const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
function route(name,fetch,token='mock'){
  const source=require('fs').readFileSync('src/app/api/user/'+name+'/route.ts','utf8')
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  const out={}
  new Function('exports','require','fetch',code)(out,k=>k==='@/lib/auth'?{getJwtFromRequest:()=>token}:require(k),fetch)
  return query=>out.GET({url:'https://example.org/'+(query||'')})
}
test('available and held balances remain distinct, decimal total and expiry',async()=>{
  for(const nested of [true,false]){
    const data={balance:'0.1',held_balance:'0.2',credit_expiry:{next:{amount:0.1,expires_at:'2027-01-01'}}}
    const res=await route('wallet',async()=>Response.json({data:nested?{attributes:data}:data}))()
    assert.equal(res.headers.get('cache-control'),'private, no-store')
    const wallet=(await res.json()).data
    assert.equal(wallet.balance,0.1)
    assert.equal(wallet.held,0.2)
    assert.equal(wallet.total,0.3)
    assert.equal(wallet.expiry.amount,0.1)
  }
})
test('missing wallet must not appear as zero',async()=>{
  const res=await route('wallet',async()=>Response.json({data:null}))()
  assert.equal(res.ok,false)
})
test('positive debit, held deposit and guarantee refund in v4 and flat responses',async()=>{
  const get=route('transactions',async(url,options)=>{
    assert.equal(options.cache,'no-store')
    assert.equal(options.headers.Authorization,'Bearer mock')
    assert.ok(url.includes('pagination[page]=2&pagination[pageSize]=50'))
    return Response.json({data:[
      {id:1,attributes:{direction:'DEBIT',type:'DEPOSIT_PAYMENT',amount:50,status:'HELD',appointment:{data:{id:13}}}},
      {id:2,type:'REFUND',amount:45,status:'SETTLED',notes:JSON.stringify({isGuaranteeRefund:true,private:'secret'})},
      {id:3,type:'CAR_WASH_PAYMENT',amount:20,status:'PENDING'},
      {id:4,type:'CREDIT_EXPIRY',amount:30,status:'SETTLED'}
    ],meta:{pagination:{pageCount:3}}})
  })
  const result=await (await get('?page=2&pageSize=50')).json()
  assert.deepEqual(result.data.map(t=>t.type),['cikis','giris','cikis','cikis'])
  assert.deepEqual(result.data.map(t=>t.status),['HELD','SETTLED','PENDING','SETTLED'])
  assert.equal(result.data[0].appointmentId,13)
  assert.equal(result.data[1].guarantee,true)
  assert.ok(!JSON.stringify(result).includes('secret'))
  assert.equal(result.hasMore,true)
})
test('reject invalid pages, missing authentication and oversized limits',async()=>{
  const get=route('transactions',()=>{throw Error()})
  for(const query of ['?page=0','?pageSize=101','?page=2%26abc','?pageSize=-1'])assert.equal((await get(query)).status,400)
  for(const name of ['wallet','transactions'])assert.equal((await route(name,()=>{throw Error()},null)()).status,400)
})
test('only approved transaction display fields reach the browser',async()=>{
 const get=route('transactions',async()=>Response.json({data:[
  {id:1,amount:1,type:'REFUND',appointment:{data:{id:15,attributes:{note:'#15 - private → Test Oto (İptal)'}}},notes:JSON.stringify({reason:'Kısmi iade',appointmentId:'16',private:'secret'})},
  {id:2,amount:5,notes:{appointmentId:'12&x=1',reason:' Manuel private'},note:'private'},
  {id:3,amount:2,appointment:{id:19,storeName:'S'},notes:'private'},
 ]}))
 const body=await (await get()).json()
 assert.equal(body.data[0].storeName,'Test Oto')
 assert.equal(body.data[0].appointmentId,15)
 assert.equal(body.data[0].historyId,16)
 assert.equal(body.data[0].reason,'Kısmi iade')
 assert.equal(body.data[1].historyId,null)
 assert.equal(body.data[2].storeName,'S')
 assert.doesNotMatch(JSON.stringify(body),/secret|private/)
})
