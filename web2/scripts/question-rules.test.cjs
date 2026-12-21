const test = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const code = ts.transpileModule(require('fs').readFileSync('src/lib/questionRules.ts','utf8'),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const r = {}
new Function('exports',code)(r)
const services = [{id:12,name:'Yıkama',location:'Çorlu'}, {id:13,name:'Temiz'}]
const rows = [
 {id:1,question:'Pasta?',service:services[0],status:'pending',customer:{username:'Mert'}},
 {id:2,question:'Saat?',service:services[1],status:'answered',answer:'Pasta'},
 {id:3,question:'Bakım?',service:{id:20},status:'pending'},
]
test('mobile filters match question, business and username but not answer text',()=>{
 for(const text of ['pasta','Yıkama','mert'])assert.deepEqual(r.questionList(rows,text,'all'),[rows[0]])
 assert.deepEqual(r.questionList(rows,'','answered'),[rows[1]])
 assert.deepEqual(r.questionList(rows,'Temiz','pending'),[])
})
test('customer wash filter uses catalog ids only when available',()=>{
 assert.deepEqual(r.washQuestions(rows,services),rows.slice(0,2))
 assert.deepEqual(r.washQuestions(rows,[]),rows)
})
test('business picker matches location or name and opens with full list',()=>{
 assert.equal(r.serviceOptions(services,'').length,2)
 assert.deepEqual(r.serviceOptions(services,'çorlu'),[services[0]])
 assert.deepEqual(r.serviceOptions(services,'temiz'),[services[1]])
})
