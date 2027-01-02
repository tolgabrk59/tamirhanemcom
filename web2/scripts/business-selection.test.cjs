const test = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const code = ts.transpileModule(require('node:fs').readFileSync('src/lib/business-selection.ts','utf8'), {
  compilerOptions:{ module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022 }
}).outputText
const services = [{id:1,name:'A'},{id:2,name:'B'}]
const account = {id:8,services,service:services[0]}
function setup(sessionStorage) {
  const out = {}
  new Function('exports','window',code)(out,{sessionStorage})
  return out.selectBusiness
}
test('selection survives remount and is isolated by account',()=>{
  const map = new Map()
  const select = setup({getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)})
  select(account,2)
  assert.equal(select(account).service.id,2)
  assert.equal(select({...account,id:9}).service.id,1)
  assert.equal(account.service.id,1)
})
test('removed services and stale cached IDs cannot be selected',()=>{
  const select=setup({getItem:()=> '2'})
  assert.equal(select({...account,services:[services[0]]}).service.id,1)
  assert.equal(select({...account,services:[]}).service,null)
})
test('switch without storage',()=>{
  assert.equal(setup(undefined)(account,2).service.id,2)
})

function selectionWithStorage() {
  const out = {}
  const storage = () => {
    const values = new Map()
    return { getItem:key=>values.get(key) ?? null, setItem:(key,value)=>values.set(key,value) }
  }
  const localStorage = storage(), sessionStorage = storage()
  new Function('exports','window',code)(out,{localStorage,sessionStorage})
  return {...out, localStorage, sessionStorage}
}
test('login requires an explicit choice for multiple services but not one',()=>{
  const {loginBusiness}=selectionWithStorage()
  assert.equal(loginBusiness(account),null)
  assert.equal(loginBusiness({...account,services:[]}),null)
  assert.equal(loginBusiness({...account,services:[services[1]]}).id,2)
})
test('remember only owned services, isolated by account, and ignore an obsolete choice',()=>{
  const {selectBusiness,loginBusiness,localStorage}=selectionWithStorage()
  selectBusiness(account,99)
  assert.equal(loginBusiness(account),null)
  selectBusiness(account,2)
  assert.equal(loginBusiness(account).id,2)
  assert.equal(loginBusiness({...account,id:9}),null)
  localStorage.setItem('th-business-8','3')
  assert.equal(loginBusiness(account),null)
  assert.equal(selectBusiness(account).service.id,2)
})
