const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/walletRules.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const r={}
new Function('exports',code)(r)
const tx=(kind,o={})=>({kind,type:'cikis',status:'SETTLED',provider:null,guarantee:false,appointmentId:null,...o})
test('wallet titles follow the mobile type labels',()=>{assert.equal(r.walletTitle(tx('DEPOSIT_PAYMENT')),'G\u00fcvence Blokesi');assert.equal(r.walletTitle(tx('FORFEIT',{guarantee:true})),'Kesinti');assert.equal(r.walletTitle(tx('NO_SHOW_FORFEIT')),'Gelmeme Kesintisi');assert.equal(r.walletTitle(tx('REFUND',{guarantee:true})),'G\u00fcvence Bloke \u0130adesi');assert.equal(r.walletTitle(tx('REFUND')),'\u0130ade');assert.equal(r.walletTitle(tx('SOMETHING')),'\u0130\u015flem');assert.equal(Object.keys(r.TX_LABELS).length,12)})
test('wallet sub-lines name the appointment',()=>{const a={appointmentId:77};assert.equal(r.walletSubtitle(tx('CAR_WASH_PAYMENT')),'');assert.equal(r.walletSubtitle(tx('CAR_WASH_PAYMENT',a)),'#77 nolu oto y\u0131kama \u00f6demesi');assert.equal(r.walletSubtitle(tx('DEPOSIT_PAYMENT',a)),'#77 nolu randevu bloke tutar\u0131');assert.equal(r.walletSubtitle(tx('REFUND',a)),'#77 nolu randevu iade tutar\u0131');assert.equal(r.walletSubtitle(tx('GUVENCE_REFUND',a)),'#77 nolu randevu iade tutar\u0131');assert.equal(r.walletSubtitle(tx('REFUND',{...a,guarantee:true})),'#77 nolu g\u00fcvence bloke iadesi');assert.equal(r.walletSubtitle(tx('COMPLETION_BONUS',a)),'#77 nolu randevu tamamlama bonusu');assert.equal(r.walletSubtitle(tx('FORFEIT',a)),'#77 nolu randevu hizmet bedeli kesintisi (iade yok)');assert.equal(r.walletSubtitle(tx('FORFEIT',{...a,guarantee:true})),'#77 nolu randevu g\u00fcvence kesintisi');assert.equal(r.walletSubtitle(tx('NO_SHOW_FORFEIT',a)),'#77 nolu randevu g\u00fcvence kesintisi');assert.equal(r.walletSubtitle(tx('PROMO_CREDIT',a)),'#77 nolu randevu')})
test('history: forfeit, refund and deposit rows',()=>{assert.deepEqual(r.historyLine(tx('FORFEIT')),{title:'Kesinti',subtitle:'Randevu kesintisi',prefix:'-'});assert.deepEqual(r.historyLine(tx('NO_SHOW_FORFEIT',{appointmentId:5})),{title:'Gelmeme Kesintisi',subtitle:'#5 nolu randevu g\u00fcvence kesintisi',prefix:'-'});assert.deepEqual(r.historyLine(tx('REFUND',{type:'giris',guarantee:true,appointmentId:5})),{title:'\u0130ade',subtitle:'Bakiye iadesi',prefix:'+'});for(const provider of ['WALLET','MANUAL'])assert.deepEqual(r.historyLine(tx('DEPOSIT_PAYMENT',{provider})),{title:'C\u00fczdan \u00d6demesi',subtitle:'TamirHANEm c\u00fczdan\u0131ndan \u00f6deme',prefix:'-'});for(const provider of ['CARD',null])assert.deepEqual(r.historyLine(tx('DEPOSIT_PAYMENT',{provider})),{title:'Kart \u00d6demesi',subtitle:'Banka/Kredi kart\u0131 ile \u00f6deme',prefix:'-'});assert.equal(r.historyLine(tx('DEPOSIT_PAYMENT',{type:'giris'})).prefix,'+')})
test('history: other credits and debits',()=>{assert.deepEqual(r.historyLine(tx('COMPLETION_BONUS',{type:'giris'})),{title:'Tamamlama Bonusu',subtitle:'C\u00fczdana eklenen kredi',prefix:'+'});assert.deepEqual(r.historyLine(tx('COMPLETION_BONUS',{type:'giris',appointmentId:9})),{title:'Tamamlama Bonusu',subtitle:'#9 nolu randevu tamamlama bonusu',prefix:'+'});assert.deepEqual(r.historyLine(tx('X',{type:'giris'})),{title:'Kredi',subtitle:'C\u00fczdana eklenen kredi',prefix:'+'});assert.deepEqual(r.historyLine(tx('CAR_WASH_PAYMENT')),{title:'Oto Y\u0131kama \u00d6demesi',subtitle:'\u00d6deme i\u015flemi',prefix:'-'});assert.deepEqual(r.historyLine(tx('X')),{title:'\u0130\u015flem',subtitle:'\u00d6deme i\u015flemi',prefix:'-'})})
test('status labels and amount tone',()=>{assert.equal(r.statusLabel('PENDING'),'Bekliyor');assert.equal(r.statusLabel('HELD'),'Blokeli');assert.equal(r.statusLabel('SETTLED'),'Tamamland\u0131');assert.equal(r.statusLabel('FORFEITED'),'\u0130ptal Edildi');assert.equal(r.statusLabel('OTHER'),'OTHER');assert.equal(r.statusLabel(''),'Bilinmiyor');assert.equal(r.amountTone(tx('REFUND',{type:'giris',guarantee:true})),'blue');assert.equal(r.amountTone(tx('DEPOSIT_PAYMENT',{status:'HELD'})),'blue');assert.equal(r.amountTone(tx('REFUND',{type:'giris'})),'green');assert.equal(r.amountTone(tx('FORFEIT',{guarantee:true})),'red')})
test('short date',()=>{assert.equal(r.shortDate(''),'Tarih yok');assert.equal(r.shortDate('x'),'Ge\u00e7ersiz tarih');assert.match(r.shortDate('2026-12-19T09:00:00.000Z'),/^19 Ara 2026$/)})
test('wallet credit is separate and expires at its exact deadline',()=>{
 const right={deadline:100,credit:80,value:90,amount:100}
 assert.equal(r.activeCredit(right,99),80)
 assert.equal(r.activeCredit({...right,credit:0},99),90)
 assert.equal(r.activeCredit(right,100),null)
 assert.equal(r.activeCredit(null,99),null)
 assert.equal(r.activeCredit({...right,deadline:0},99),80)
})
test('store name is included only in mobile named subtitles',()=>{
 const item={appointmentId:7,storeName:'Test Oto'}
 assert.equal(r.walletSubtitle({...item,kind:'CAR_WASH_PAYMENT'}),'#7 nolu Test Oto oto yıkama ödemesi')
 assert.equal(r.walletSubtitle({...item,kind:'REFUND',guarantee:true}),'#7 nolu Test Oto güvence bloke iadesi')
 assert.equal(r.walletSubtitle({...item,kind:'FORFEIT'}),'#7 nolu randevu hizmet bedeli kesintisi (iade yok)')
})
test('history filters and totals follow the visible sign while wallet uses the actual direction',()=>{
 for(const [kind,type,expected] of [['REFUND','cikis','giris'],['FORFEIT','giris','cikis'],['NO_SHOW_FORFEIT','giris','cikis'],['DEPOSIT_PAYMENT','giris','giris']]){
   const line=tx(kind,{type})
   assert.equal(r.transactionDirection(line,false),type)
   assert.equal(r.transactionDirection(line,true),expected)
   assert.equal(r.historyLine(line).prefix,expected==='giris'?'+':'-')
 }
})
test('wallet notes without populated appointment preserve the reference but not internal notes',()=>{
 const t=tx('REFUND',{historyId:58,reason:'Kısmi iade'})
 assert.equal(r.walletSubtitle(t),'#58 - Kısmi iade')
 assert.equal(r.walletSubtitle({...t,reason:' Manuel işlem'}),'')
 assert.equal(r.walletSubtitle({...t,appointmentId:45}),'#45 nolu randevu iade tutarı')
})
