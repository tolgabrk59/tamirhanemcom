const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/earningsRules.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const r={}
new Function('exports',code)(r)
const now=Date.parse('2026-12-19T10:00:00+03:00')
const rows=[
 {id:1,senaryo:'tamamlandi',durum:'hesaplandi',servis_payi:270,platform_komisyonu:30,tamamlandi_at:'2026-12-19T09:00:00+03:00'},
 {id:2,senaryo:'tamamlandi',durum:'servise_odendi',servis_payi:100,platform_komisyonu:10,odeme_kanali:'platform_iban',odeme_tarihi:'2026-12-18T12:00:00+03:00'},
 {id:3,senaryo:'gelmedi',durum:'hesaplandi',servis_payi:225,platform_komisyonu:75,sgate_released_at:'2026-12-18T12:00:00+03:00'},
 {id:4,senaryo:'iptal_24plus',durum:'iptal',servis_payi:50,platform_komisyonu:5},
 {id:5,senaryo:'free_rebook_credit',durum:'hesaplandi',servis_payi:0,platform_komisyonu:0},
 {id:6,senaryo:'reddedildi',durum:'hesaplandi',servis_payi:0,platform_komisyonu:0},
]
test('free rebook rows are hidden',()=>assert.deepEqual(r.visibleSettlements(rows).map(x=>x.id),[1,2,3,4,6]))
test('totals follow the mobile filters and transfer rule',()=>{const t=r.settlementTotals(r.visibleSettlements(rows));assert.deepEqual(t,{total:595,pending:270,paid:325,commission:115})})
test('status badges',()=>{assert.equal(r.settlementStatus(rows[3]).label,'İptal');assert.equal(r.settlementStatus(rows[5]).label,'Ödeme yok');assert.equal(r.settlementStatus(rows[1]).label,"IBAN'a ödendi");assert.equal(r.settlementStatus(rows[2]).label,'Aktarıldı');assert.equal(r.settlementStatus({...rows[0],odeme_kanali:'platform_iban'}).label,'Ödeme bekliyor');assert.equal(r.settlementStatus(rows[0],now).label,'İtiraz süresi');assert.equal(r.settlementStatus(rows[0],now+2*86400000).label,'Aktarım sırada')})
test('scenario labels',()=>assert.equal(r.SCENARIO_LABELS.iptal_telafi_suresi_doldu,'Telafi hakkı yandı'))
const apt=(patch)=>({status:'Onaylandı',price:300,paymentMethod:'card',appointmentDate:'2026-12-21',timeSlot:'10:00-10:30',...patch})
test('expected earning and bands',()=>{
 const far=r.calcEarnings(apt(),now);assert.deepEqual([far.expected,far.platform,far.minimum,far.percent,far.level],[270,30,0,0,'yok'])
 const edge=r.calcEarnings(apt({appointmentDate:'2026-12-20'}),now);assert.deepEqual([edge.minimum,edge.level],[67.5,'kismi'])
 const d=r.calcEarnings(apt({appointmentDate:'2026-12-19',timeSlot:'20:00-20:30'}),now);assert.deepEqual([d.minimum,d.percent,d.level],[67.5,22.5,'kismi'])
 const e=r.calcEarnings(apt({appointmentDate:'2026-12-19',timeSlot:'14:00-14:30'}),now);assert.deepEqual([e.minimum,e.percent],[112.5,37.5])
 const f=r.calcEarnings(apt({appointmentDate:'2026-12-19',timeSlot:'12:00-12:30'}),now);assert.deepEqual([f.minimum,f.percent,f.level],[225,75,'yuksek'])
 const g=r.calcEarnings(apt({appointmentDate:'2026-12-19',timeSlot:'09:00-09:30'}),now);assert.deepEqual([g.minimum,g.percent,g.level,g.label],[270,100,'tam','Müşteri artık iptal edemez'])
 const h=r.calcEarnings(apt({status:'İşlem Başladı'}),now);assert.equal(h.level,'tam')
 const c=r.calcEarnings(apt({paymentMethod:'wallet',creditServiceAmount:250}),now);assert.deepEqual([c.credit,c.expected,c.platform],[true,250,50])
 const custom=r.calcEarnings(apt({commissionRate:25}),now);assert.deepEqual([custom.expected,custom.platform],[225,75])
 const stamped=r.calcEarnings(apt({commissionRate:25,commissionAmount:30}),now);assert.deepEqual([stamped.expected,stamped.platform],[270,30])
 const mobileShape=r.calcEarnings(apt({commission_rate:25,commission_amount:null}),now);assert.deepEqual([mobileShape.expected,mobileShape.platform],[225,75])
 const zeroStamped=r.calcEarnings(apt({commission_rate:25,commission_amount:0}),now);assert.deepEqual([zeroStamped.expected,zeroStamped.platform],[225,75])
 const legacy=r.calcEarnings(apt({commissionRate:null,commissionAmount:null}),now);assert.deepEqual([legacy.expected,legacy.platform],[270,30])
 assert.equal(r.calcEarnings(apt({appointmentDate:''}),now).label,'Tarih belirsiz')})
test('pending earnings follow the matched slot even when a newer proposal exists',()=>{
  const row=apt({status:'Tarih Belirlendi',commissionAmount:45,panelSlot:{date:'2026-12-19',timeSlot:'14:00-14:30'}})
  const estimate=r.calcEarnings(row,now)
  assert.deepEqual([estimate.hoursLeft,estimate.minimum,estimate.expected],[4,112.5,255])
  const missing=r.calcEarnings({...row,panelSlot:null},now)
  assert.deepEqual([missing.label,missing.minimum],['Tarih belirsiz',0])
  const dateOnly=apt({panelSlot:{date:'2026-12-19',timeSlot:''}})
  assert.equal(r.appointmentStart(dateOnly),now-3600000)
  assert.equal(r.pendingAction(dateOnly,r.calcEarnings(dateOnly,now).hoursLeft),'status')
})
test('pending card offers completion only after work has started',()=>{
  for(const status of ['Onaylandı','Tarih Belirlendi'])assert.equal(r.pendingAction({status},-1),'status')
  for(const status of ['İşlem Başladı','Araç Hazır']){
    assert.equal(r.pendingAction({status},-1),'complete')
    assert.equal(r.pendingAction({status},5),'status')
    assert.equal(r.pendingAction({status,completedByService:true},-1),'remind')
    assert.equal(r.pendingAction({status,completedByService:true,completedByUser:true},-1),'status')
  }
  assert.equal(r.pendingAction({status:'Onaylandı'},5),'status')
  assert.equal(r.pendingAction({status:'Onaylandı',completedByService:true},-1),'remind')
  assert.equal(r.pendingAction({status:'Onaylandı',completedByService:true,completedByUser:true},-1),'status')
})
test('answer validation',()=>{assert.equal(r.validateAnswer('  '),'Lütfen yanıtınızı yazın.');assert.equal(r.validateAnswer('x'.repeat(501)),'Yanıt en fazla 500 karakter olabilir.');assert.equal(r.validateAnswer('Evet var'),null)})

test('pending time label matches the mobile boundaries', () => {
  assert.deepEqual([0, 0.5, 1, 1.25, 24, 48].map(r.appointmentTimeLabel),
    ['Saati geldi', '30 dk kaldı', '1 sa 0 dk kaldı', '1 sa 15 dk kaldı', '1 gün kaldı', '2 gün kaldı'])
})
test('only owner confirmation starts the updatedAt + 24h clock', () => {
  const row = {updatedAt: new Date(now).toISOString(), completedByService: true, readyAt: new Date(now-5000).toISOString()}
  assert.equal(r.pendingDeadline(row), now+86400000)
  assert.equal(r.pendingDeadline({...row, completedByUser:true}), null)
  assert.equal(r.pendingDeadline({...row, completedByService:false}), null)
  assert.equal(r.pendingDeadline({...row, updatedAt:'bad'}), null)
})

for (const [name, fields, net, fee] of [
  ['zero amount and rate', {commissionAmount:0, commissionRate:0}, 270, 30],
  ['zero amount without rate', {commissionAmount:0}, 270, 30],
  ['zero amount with null rate', {commissionAmount:0, commissionRate:null}, 270, 30],
  ['zero rate without amount', {commissionRate:0}, 270, 30],
  ['zero amount with custom rate', {commissionAmount:0, commissionRate:15}, 255, 45],
  ['null amount with custom rate', {commission_amount:null, commission_rate:15}, 255, 45],
  ['missing amount with custom rate', {commissionRate:15}, 255, 45],
  ['positive fee overrides rate', {commissionAmount:75, commissionRate:15}, 225, 75],
  ['positive fee overrides zero rate', {commission_amount:75, commission_rate:0}, 225, 75],
  ['half cent with missing fee', {price:0.05, commissionRate:10}, 0.04, 0.01],
  ['half cent with zero fee', {price:0.05, commission_amount:0, commission_rate:0}, 0.04, 0.01],
  ['half cent with null fields', {price:0.05, commissionAmount:null, commissionRate:null}, 0.04, 0.01],
  ['sub-cent fee', {price:0.01, commissionAmount:0, commissionRate:10}, 0.01, 0],
  ['full commission', {commissionRate:100, commissionAmount:0}, 0, 300],
  ['wallet special price', {paymentMethod:'wallet', creditServiceAmount:254, commissionAmount:0}, 254, 46],
  ['wallet without special price', {paymentMethod:'wallet', commissionAmount:0}, 300, 0],
  ['on-site', {paymentMethod:null, commissionAmount:0, commissionRate:0}, 300, 0],
  ['cash', {paymentMethod:'cash', commissionAmount:0}, 300, 0],
  ['replacement', {replacement:true, commissionAmount:0}, 300, 0],
  ['rebook generation', {isTelafi:true, commissionAmount:0}, 300, 0],
  ['transferred root', {transferred:true, commissionAmount:0}, 300, 0],
  ['free replacement', {replacement:true, price:0, commissionAmount:0}, 0, 0],
]) {
  test('pending earnings: ' + name, () => {
    const result = r.calcEarnings(apt({status:'İşlem Başladı', ...fields}), now)
    assert.deepEqual([result.expected, result.platform, result.minimum], [net, fee, net])
  })
}

test('settled shares are never estimated from the commission rate', () => {
  const settled = [
    {id:7, senaryo:'tamamlandi', servis_payi:300, platform_komisyonu:0, komisyon_orani:15},
    {id:8, senaryo:'tamamlandi', servis_payi:0, platform_komisyonu:25, komisyon_orani:100},
  ]
  assert.deepEqual(r.settlementTotals(settled), {total:300, pending:300, paid:0, commission:25})
})
