const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/helpFaq.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const r={}
new Function('exports',code)(r)
test('21 questions in the 5 mobile groups',()=>{assert.deepEqual(r.HELP_FAQ.map(c=>[c.id,c.title,c.items.length]),[['randevu','Randevu \u0130\u015flemleri',5],['odeme','\u00d6deme ve \u0130adeler',4],['hizmet','Hizmetler ve Fiyatland\u0131rma',4],['hesap','Hesap ve Profil',4],['genel','Genel Sorular',4]]);assert.equal(r.HELP_QUESTION_COUNT,21)})
test('every question has a question mark and an answer',()=>{for(const c of r.HELP_FAQ)for(const i of c.items){assert.ok(i.q.endsWith('?'),i.q);assert.ok(i.a.length>40,i.q)}})
test('spot texts match mobile',()=>{assert.equal(r.HELP_FAQ[0].items[1].a,'24 saatten fazla kala: %100 iade.\n6-24 saat aras\u0131: %70 iade veya \u00fccretsiz yeni randevu.\n3-6 saat aras\u0131: %50 iade veya \u00fccretsiz yeni randevu.\n3 saatten az kala: \u0130ade yok, ancak 7 g\u00fcn i\u00e7inde ayn\u0131 servisten \u00fccretsiz yeniden randevu hakk\u0131.');assert.equal(r.HELP_FAQ[4].items[3].q,'Uygulama \u00e7evrimd\u0131\u015f\u0131 \u00e7al\u0131\u015f\u0131r m\u0131?');assert.match(r.HELP_FAQ[1].items[0].a,/NomuPay'in 3D Secure/)})
