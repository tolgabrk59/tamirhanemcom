const test = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')
const {appPath} = require('./_paths.cjs')
const lib = {}
new Function('exports', ts.transpileModule(fs.readFileSync('src/lib/bookingSteps.ts','utf8'), {
  compilerOptions:{module:ts.ModuleKind.CommonJS}
}).outputText)(lib)

for (const [entry, middle] of [[{},['Hizmetler','Servis Seçimi']], [{campaign:'multiple'},['Hizmetler']], [{noShow:true},['Hizmetler']], [{campaign:'single'},[]], [{detail:true},[]], [{locked:true,noShow:true},[]]]) {
  test(`booking steps ${JSON.stringify(entry)}`, () => {
    const ready = {'form-services':true,'form-provider':true}
    const steps = lib.bookingSteps(entry,ready)
    for(const step of steps)ready[step.key]=false
    assert.deepEqual(steps.map(step=>step.label),['Araç Seçimi',...middle,'Tarih/Saat','Onay'])
    for (const [index,step] of steps.entries()) {
      assert.equal(step.number,index+1)
      assert.deepEqual(lib.bookingSteps(entry,ready).map(item=>item.reachable),steps.map((_,position)=>position<=index))
      ready[step.key]=true
    }
    for(const key of ['form-vehicle','form-services','form-provider','form-date']){
      assert.equal(lib.bookingSteps(entry,{...ready,[key]:false}).at(-1).reachable,false)
    }
  })
}
test('booking has no inline OTP and resumes an existing payment before refusal',()=>{
  const source=fs.readFileSync(appPath('randevu/page.tsx'),'utf8')
  assert.doesNotMatch(source,/\/api\/otp\/|\/api\/auth\/create-profile|\/payment\/wallet|step-membership/)
  assert.match(source,/matchingPending\(userId, selection\)[\s\S]+?const stop=refusal\(\)/)
  assert.doesNotMatch(source,/Doğrulandı/)
  assert.match(source,/\{phone && \(\s*<div className="flex justify-between items-center">\s*<span className="text-th-fg-sub flex items-center gap-1.5">\s*<Phone/)
})
