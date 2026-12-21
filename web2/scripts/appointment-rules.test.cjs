const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/appointmentRules.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const r={}
new Function('exports',code)(r)
test('unconfirmed appointments cancel free without a choice',()=>{for(const s of ['Beklemede','Tarih Belirlendi','Ön Onaylı']){const p=r.cancelPolicy(s,30);assert.equal(p.percent,100);assert.equal(p.choose,false)}})
test('confirmed refunds use Strapi cutoffs until the separate attendance window',()=>{const p=(h)=>r.cancelPolicy('Onaylandı',h*60);assert.deepEqual([p(30).percent,p(30).choose],[100,false]);assert.deepEqual([p(24).percent,p(24).choose],[100,false]);assert.deepEqual([p(6.5).percent,p(6.5).choose],[70,true]);assert.deepEqual([p(6).percent,p(6).choose],[70,true]);assert.deepEqual([p(3.5).percent,p(3.5).choose],[50,true]);assert.deepEqual([p(3).percent,p(3).rebookOnly],[0,true]);assert.deepEqual([p(-1).percent,p(-1).rebookOnly],[0,true]);assert.match(p(5.9).message,/5 saat kaldı/)})
test('missing time cannot promise a refund or submit a confirmed cancellation',()=>{const p=r.cancelPolicy('Onaylandı',null);assert.equal(p.choose,false);assert.equal(r.canCustomerCancel('Onaylandı',NaN),false)})
test('customer cancel visibility',()=>{assert.equal(r.canCustomerCancel('Beklemede',10),true);assert.equal(r.canCustomerCancel('Tarih Belirlendi',10),true);assert.equal(r.canCustomerCancel('Ön Onaylı',5000),false);assert.equal(r.canCustomerCancel('Onaylandı',181),true);assert.equal(r.canCustomerCancel('Onaylandı',180),false);assert.equal(r.canCustomerCancel('İşlem Başladı',5000),false)})
test('business cancel needs a confirmed appointment and 30 minutes',()=>{assert.equal(r.canServiceCancel('Onaylandı',30),true);assert.equal(r.canServiceCancel('Onaylandı',29),false);assert.equal(r.canServiceCancel('Beklemede',500),false);assert.equal(r.canServiceCancel('Onaylandı',NaN),false)})
test('work starts from 15 minutes before',()=>{assert.equal(r.canStart(15),true);assert.equal(r.canStart(16),false);assert.equal(r.canStart(-40),true);assert.equal(r.canStart(NaN),false)})
test('earliest no-show matches the server rule',()=>{const start=Date.parse('2026-12-19T11:00:00+03:00'),m=60000;assert.equal(r.earliestNoShow(start,0),start+15*m);assert.equal(r.earliestNoShow(start,30,'2026-12-19T10:00:00+03:00'),start+45*m);assert.equal(r.earliestNoShow(start,30,'2026-12-19T11:10:00+03:00'),start+55*m);assert.equal(r.earliestNoShow(start,20,'2026-12-19T11:10:00+03:00'),start+15*m);assert.equal(r.earliestNoShow(start,15,null),start+30*m);assert.ok(Number.isNaN(r.earliestNoShow(NaN,0)))})
test('slot range for closing an approved hour',()=>{assert.deepEqual(r.slotRange('2026-12-19T00:00:00.000Z','11:00-11:30'),{tarih:'2026-12-19',baslangic:'11:00',bitis:'11:30'});assert.equal(r.slotRange('2026-12-19','11:30-11:00'),null);assert.equal(r.slotRange('','11:00-11:30'),null);assert.equal(r.slotRange('2026-12-19','11:00'),null)})
test('reason lists carry the mobile keys',()=>{assert.deepEqual(r.SERVICE_CANCEL_REASONS.map(x=>x.key),['wrong_datetime','service_closed','staff_unavailable','equipment_issue','emergency','customer_request','other']);assert.deepEqual(r.USER_CANCEL_REASONS.map(x=>x.key),['plans_changed','vehicle_issue','wrong_datetime','found_alternative','financial','other']);assert.deepEqual(r.NO_SHOW_REASONS.map(x=>x.key),['acil_durum','unuttum','ulasim','other'])})

test('the preview, payment refresh and submit guard agree on both sides of each cutoff',()=>{
 for(const [minutes,percent,band] of [[1440,100,'full'],[1439.999,70,'partial'],[360,70,'partial'],[359.999,50,'half'],[180.001,50,'half'],[180,0,'late']]){
  const policy=r.cancelPolicy('Onaylandı',minutes)
  assert.equal(policy.percent,percent)
  assert.equal(policy.choose,percent===50||percent===70)
  assert.equal(r.refundBand(minutes),band)
  assert.equal(r.canStillSubmit('cancel',minutes,minutes),minutes>180)
 }
})
const visit={status:'Onaylandı',appointmentDate:'2026-12-21',timeSlot:'10:00-10:30'}
const start=Date.parse('2026-12-21T10:00:00+03:00'),minute=60000
test('no refresh needed at attendance and cancellation boundaries',()=>{
 for(const n of [1440,360,180,120,15,0,-15]){
  const at=start-n*minute
  assert.equal(r.nextVisitChange([visit],at-1),at)
 }
 for(const n of [30,-30]){
  const at=start-n*minute
  assert.equal(r.nextVisitChange([visit],at),at+1)
 }
 assert.equal(r.visitTiming(visit,start+30*minute).canReportDelay,true)
 assert.equal(r.visitTiming(visit,start+30*minute+1).canReportDelay,false)
 assert.equal(r.visitTiming(visit,start-180*minute).canDecline,true)
 assert.equal(r.visitTiming(visit,start-120*minute).approaching,true)
 assert.equal(r.visitTiming(visit,start).approaching,false)
})
test('late report extends delay and grace, no second delay notice',()=>{
 const late={...visit,delay:30,delayReportedAt:new Date(start+10*minute).toISOString()}
 assert.equal(r.nextVisitChange([late],start+31*minute),start+40*minute)
 assert.equal(r.visitTiming(late,start).canReportDelay,false)
 assert.equal(r.visitTiming(late,start+40*minute).delayLabel,'Gecikme süreniz doldu')
 assert.equal(r.nextVisitChange([late],start+40*minute),start+55*minute)
 assert.equal(r.visitTiming(late,start+55*minute).delayLabel,'Ek süreniz doldu')
})
test('expired, missing and far-future times do not spin',()=>{
 assert.equal(r.nextVisitChange([visit],start+31*minute),null)
 assert.equal(r.nextVisitChange([{...visit,appointmentDate:''}],start-1),null)
 assert.equal(r.visitStart({...visit,timeSlot:''}),start-60*minute)
 assert.equal(r.nextVisitChange([{...visit,status:'İptal',telafi:{deadline:start+15}}],start),start+15)
 assert.equal(r.nextVisitChange([visit],start-40*86400000),start-86400000)
})

test('a pending confirmation cannot cross a refund or attendance cutoff',()=>{
 assert.equal(r.canStillSubmit('cancel',1440,1439.999),false)
 assert.equal(r.canStillSubmit('cancel',360,359.999),false)
 assert.equal(r.canStillSubmit('cancel',181,180),false)
 assert.equal(r.canStillSubmit('cancel',490,420),true)
 assert.equal(r.canStillSubmit('confirm-attendance',1,0),false)
 assert.equal(r.canStillSubmit('report-delay',-30,-30.1),false)
 assert.equal(r.canStillSubmit('service-cancel',31,29),false)
 assert.equal(r.canStillSubmit('customer-no-show',-29,-30),true)
})

const proposalNow=Date.parse('2026-12-19T09:20:00+03:00')
const schedule={saturday:{open:'09:15:00.000',close:'11:00:00.000'},sunday:{closed:true}}
test('owner proposals use fourteen Istanbul days and include today',()=>{
 const days=r.proposalDays(schedule,proposalNow)
 assert.equal(days.length,14)
 assert.equal(days[0].date,'2026-12-19')
 assert.equal(days[1].closed,true)
 assert.equal(days[13].date,'2027-01-01')
 assert.deepEqual(r.proposalTimes('2027-01-02',30,schedule,proposalNow),[])
 assert.equal(r.proposalDays(null,Date.parse('2026-12-19T22:00:00Z'))[0].date,'2026-12-20')
})
test('proposal grid starts at opening, omits elapsed slots and fits the duration',()=>{
 assert.deepEqual(r.proposalTimes('2026-12-19',45,schedule,proposalNow),['09:45-10:30','10:15-11:00'])
 assert.deepEqual(r.proposalTimes('2026-12-19',45,schedule,proposalNow+25*60000),['10:15-11:00'])
 assert.deepEqual(r.proposalTimes('2026-12-20',30,schedule,proposalNow),[])
 assert.equal(r.proposalTimes('2026-12-21',0,null,proposalNow).length,18)
})
test('direct approval omits suggestion while selecting or suggesting sends one slot',()=>{
 const slot={date:'2026-12-21T00:00:00Z',timeSlot:'12:00-12:45'}
 const matchedDate=[{date:'2026-12-21',timeSlot:slot.timeSlot}]
 assert.deepEqual(r.datePayload(slot,false),{data:{matchedDate}})
 assert.deepEqual(r.datePayload(slot,true),{data:{matchedDate,isSuggestion:true}})
})
