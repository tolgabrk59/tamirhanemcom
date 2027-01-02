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
test('the delay box counts in seconds: while a phase has time left the next wake is the next whole second (AppointmentCountdowns 436-460, 555-575)',()=>{
  const late={...visit,delay:30,delayReportedAt:new Date(start+10*minute).toISOString()}
  // Without the flag (a hidden page) the list clock stays in its minute steps.
  assert.equal(r.nextVisitChange([late],start+31*minute),start+40*minute)
  // On a whole second the next one, between two seconds the next whole one.
  assert.equal(r.nextVisitChange([late],start+31*minute,true),start+31*minute+1000)
  assert.equal(r.nextVisitChange([late],start+31*minute+400,true),start+31*minute+1000)
  // The grace phase counts too (+40 to +55); its last second ends on the no-show moment.
  assert.equal(r.nextVisitChange([late],start+40*minute,true),start+40*minute+1000)
  assert.equal(r.nextVisitChange([late],start+55*minute-1,true),start+55*minute)
  // Over: nothing is drawn, nothing to wake for.
  assert.equal(r.nextVisitChange([late],start+55*minute,true),null)
  // Before the start the card is "Yaklaşıyor": no delay box, the start boundary alone.
  assert.equal(r.nextVisitChange([late],start-1,true),start)
  // Once delivered there is no box either; a visit without a delay report never counts.
  assert.equal(r.nextVisitChange([{...late,delivered:true}],start+31*minute,true),start+40*minute)
  assert.equal(r.nextVisitChange([visit],start+31*minute,true),null)
})
test('the delay notice of the customer card follows the three mobile phases (CarWashMyAppointments 4687-4707)',()=>{
  const late={...visit,delay:30,delayReportedAt:new Date(start+10*minute).toISOString()}
  // Before the start of the visit the card is "Yaklaşıyor": no delay box.
  assert.equal(r.delayNotice(late,start-1),null)
  // The delay runs from the report (+10) for 30 minutes: at +31 it is active with 9 minutes left.
  const active=r.delayNotice(late,start+31*minute)
  assert.deepEqual([active.title,active.remaining,active.note],['Gecikme bildiriminiz aktif',9*minute,
    'Bildirdiğiniz gecikme süresi başladı. Bu süre dolmadan servise ulaşmanız bekleniyor.'])
  // +40: the delay is over, the 15 minute grace counts to the no-show moment (+55).
  const grace=r.delayNotice(late,start+40*minute)
  assert.deepEqual([grace.title,grace.remaining,grace.note],['Gecikme süreniz doldu',15*minute,
    'Bildirdiğiniz gecikme süreniz doldu. Platformun size tanıdığı ek 15 dakikalık süre başladı. Bu süre sonunda serviste olmazsanız servisin randevuyu iptal etme yetkisi açılacaktır.'])
  // +55: the grace is over too, nothing is left to count.
  const over=r.delayNotice(late,start+55*minute)
  assert.deepEqual([over.title,over.remaining,over.note],['Ek süreniz doldu',0,
    'Şu an tanınan ek süre içindesiniz. Bu süre içinde servise ulaşmazsanız servis iptal hakkını kullanabilir.'])
  // The last two titles are those of the list label; the first fills the gap before it.
  for(const at of [start+31*minute,start+40*minute,start+55*minute])
    assert.equal(r.delayNotice(late,at).title,r.visitTiming(late,at).delayLabel||'Gecikme bildiriminiz aktif')
  // The countdown of the card is the minute-step label of the list clock.
  assert.deepEqual([active,grace,over].map(n=>r.remainingLabel(n.remaining)),['9dk','15dk',''])
  // None without a delay, once delivered, for another status or without a readable time.
  for(const none of [visit,{...late,delivered:true},{...late,status:'İşlem Başladı'},{...late,appointmentDate:''}])
    assert.equal(r.delayNotice(none,start+31*minute),null)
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
test('the completion deadline follows the mobile rule (carwashStatusHelpers 59-78)',()=>{
 const hour=3600000,ready=Date.parse('2026-12-21T10:30:00+03:00'),received=ready+2*hour,at=v=>new Date(v).toISOString()
 assert.equal(r.completionDeadlineMs({readyAt:at(ready)}),ready+48*hour)
 assert.equal(r.completionDeadlineMs({estimatedCompletion:at(ready)}),ready+48*hour)
 assert.equal(r.completionDeadlineMs({updatedAt:at(ready)}),ready+48*hour)
 assert.equal(r.completionDeadlineMs({readyAt:at(ready),received:at(received)}),received+24*hour)
 assert.equal(r.completionDeadlineMs({readyAt:at(ready),deliveredAt:at(received)}),received+24*hour)
 assert.equal(r.completionDeadlineMs({readyAt:at(ready),completedByService:true}),ready+24*hour)
 assert.equal(r.completionDeadlineMs({readyAt:at(ready),completedByService:true,completedByUser:true}),ready+48*hour)
 assert.equal(r.completionDeadlineMs({}),0)
})
test('the compact countdown of the card counts minutes (AppointmentCountdowns 73-77)',()=>{
 const m=60000
 assert.equal(r.remainingLabel(25*3600000),'1g 1s 0dk')
 assert.equal(r.remainingLabel(5*3600000+5*m),'5s 5dk')
 assert.equal(r.remainingLabel(59*m+59000),'59dk')
 for(const gone of [0,-m,NaN])assert.equal(r.remainingLabel(gone),'')
})
test('the badge of the delay box counts seconds as "MM:SS", the minutes never rolled into hours (AppointmentCountdowns 436-460, 555-575)',()=>{
  const m=60000
  assert.equal(r.delayRemainingLabel(9*m),'09:00')
  assert.equal(r.delayRemainingLabel(9*m+30500),'09:30')
  assert.equal(r.delayRemainingLabel(15*m),'15:00')
  assert.equal(r.delayRemainingLabel(999),'00:00')
  assert.equal(r.delayRemainingLabel(75*m),'75:00')
  for(const gone of [0,-m,NaN])assert.equal(r.delayRemainingLabel(gone),'')
})
test('the star of the first date takes the tone of the status (CarWashMyAppointments 4172-4174, getStatusTone 3049-3052)',()=>{
  assert.equal(r.choiceStarTone('Beklemede'),'#E88D2A')
  assert.equal(r.choiceStarTone('Tarih Belirlendi'),'#3B82F6')
  // A status outside the table reads as "Beklemede" (3067-3068).
  assert.equal(r.choiceStarTone('Bilinmeyen'),'#E88D2A')
})
test('the customer cancel list shows the mobile short labels and keeps the long ones for the API (CancelModal 55-62)',()=>{
 assert.deepEqual(r.USER_CANCEL_REASONS.filter(x=>x.short).map(x=>[x.key,x.short,x.label]),[
  ['vehicle_issue','Araç sorunu','Aracımla ilgili sorun çıktı'],['wrong_datetime','Yanlış tarih','Yanlış tarih/saat seçtim'],['found_alternative','Alternatif servis','Alternatif servis buldum']])
 assert.ok(r.SERVICE_CANCEL_REASONS.every(x=>!x.short))
})
