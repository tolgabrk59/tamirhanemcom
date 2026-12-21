const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/ratingRules.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const r={}
new Function('exports',code)(r)
test('stats round and clamp each value like mobile',()=>{const s=r.ratingStats([5,4.4,0,9,'3',null]);assert.equal(s.total,6);assert.deepEqual(s.distribution,{5:2,4:1,3:1,2:0,1:2});assert.equal(s.average,(5+4+1+5+3+1)/6);assert.deepEqual(r.ratingStats([]),{total:0,average:0,distribution:{5:0,4:0,3:0,2:0,1:0}})})
test('average uses a comma, empty is 0,0',()=>{assert.equal(r.formatAverage(r.ratingStats([5,4])),'4,5');assert.equal(r.formatAverage(r.ratingStats([5])),'5,0');assert.equal(r.formatAverage(r.ratingStats([])),'0,0')})
test('date and empty texts',()=>{assert.equal(r.ratingDate('2026-12-19T09:00:00.000Z'),'19.12.2026');assert.equal(r.ratingDate(''),'Bilinmeyen tarih');assert.equal(r.ratingDate('x'),'Bilinmeyen tarih');assert.deepEqual(r.emptyText('ratings'),{title:'De\u011ferlendirme Yok',subtitle:'Hen\u00fcz oto y\u0131kama de\u011ferlendirmesi yapmad\u0131n\u0131z.'});assert.deepEqual(r.emptyText('likes'),{title:'Be\u011feni Yok',subtitle:'Hen\u00fcz oto y\u0131kama be\u011fenmediniz.'});assert.equal(r.emptyText('likes',false).subtitle,'Hen\u00fcz servis be\u011fenmediniz.')})
