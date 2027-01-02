const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/panelRules.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const out={}
new Function('exports',code)(out)
const pastCode=ts.transpileModule(require('fs').readFileSync('src/lib/pastOffer.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const past={}
new Function('exports',pastCode)(past)
const {setupSteps,setupMissing,hasPrice,hasHours,dayRange,startOptions,endOptions,nextDays,groupBlocks,blockLabel,staffPayload,staffSummary,deleteWarning,flowCounts,periodEarned,ratingValues,ratingDistribution,reviewerName,unansweredCount,panelWarnings,todayHours,weekSummary,listVisits}=out
const now=new Date(2026,11,18,12,0,0)
const offer={id:1,serviceId:701,status:'Onaylandı',offerPrice:150,primary:{date:'2026-12-18',timeSlot:'10:00-11:00'}}
const cutoff=Date.parse('2026-12-18T11:00:00+03:00')
test('past appointment summary mirrors the mobile wallet card',()=>{
  const done={id:1,status:'Tamamlandı',price:300,serviceId:7,serviceName:'Motor Merkezi',panelSlot:{date:'2025-03-08'}}
  const rows=[{id:2,status:'İptal',price:200},done,{...done,id:3,serviceId:8,serviceName:'Başka Servis',panelSlot:null,appointmentDate:'2024-12-01'},{...done,id:4},
    {id:5,status:'Onaylandı',price:50},{id:6,status:'Reddedildi',price:70},{id:7,status:'Kullanıcı Gelmedi',price:80}]
  const summary=past.pastAppointmentSummary(rows,false,{1:false,3:false,4:true})
  assert.equal(summary.title,'Yıkama karnen')
  assert.equal(summary.firstLabel,'Aralık 2024')
  assert.equal(summary.completedCount,4)
  assert.equal(summary.total,950)
  assert.equal(summary.totalLabel,'harcama')
  assert.equal(summary.extraLabel,'puan bekliyor')
  assert.equal(summary.extraCount,1)
  assert.deepEqual(summary.frequent,{id:7,name:'Motor Merkezi',count:2})
  const owner=past.pastAppointmentSummary(rows,true,{})
  assert.equal(owner.title,'Servis karnesi')
  assert.equal(owner.totalLabel,'ciro')
  assert.equal(owner.extraLabel,'iptal / gelmedi')
  assert.equal(owner.extraCount,3)
  assert.equal(owner.frequent,undefined)
})
test('a history visit is listed by its slot end; an archived one is listed whatever its slot',()=>{
  const done={id:1,status:'Tamamlandı',panelSlot:{date:'2026-12-18',timeSlot:'10:00-11:00'}}
  assert.equal(out.inVisitHistory(done,cutoff),false,'the slot has not ended')
  assert.equal(out.inVisitHistory(done,cutoff+1),true,'the slot has ended')
  assert.equal(out.inVisitHistory({...done,archivedByUser:true},0),true,'an archived visit is history at once')
  assert.equal(out.inVisitHistory({...done,archivedByUser:true,panelSlot:null},0),false,'a slot is still required')
  assert.equal(out.inVisitHistory({...done,status:'Beklemede'},Infinity),false,'not a history status')
  assert.equal(out.inVisitHistory({...done,hiddenByUser:true},Infinity),true,'a hidden visit still counts until removed')
})
test('the past summary is computed from the whole list, not from the chosen filter',()=>{
  const done={id:1,status:'Tamamlandı',price:100,serviceId:7,serviceName:'Motor Merkezi',panelSlot:{date:'2025-03-08'}}
  const rows=[done,{...done,id:2},{...done,id:3,status:'İptal'}]
  const all=past.pastAppointmentSummary(rows,false,{1:true,2:false,3:false})
  const onlyDone=past.pastAppointmentSummary(rows.filter(row=>row.status==='Tamamlandı'),false,{1:true,2:false,3:false})
  assert.equal(all.completedCount,2)
  assert.equal(all.extraCount,1,'one visit still waits for a rating')
  assert.equal(onlyDone.extraCount,1,'the "Tamamlanan" filter keeps the same pending rating')
})
test('the list keeps wash visits only, except a business with offers and the panel rows',()=>{
  const wash={id:1,carWash:true}, other={id:2,carWash:false}, unknown={id:3}
  const rows=[wash,other,unknown]
  assert.deepEqual(listVisits(rows,false).map(a=>a.id),[1,3],'customer: carWash !== false')
  assert.deepEqual(listVisits(rows,false,true).map(a=>a.id),[1,2,3],'panelRows keep their rows')
  assert.deepEqual(listVisits(rows,true).map(a=>a.id),[1,2,3],'a business with offers is not filtered')
  assert.deepEqual(listVisits([],false),[])
})
test('past offers use the first matched slot end strictly before now, including scalar dates',()=>{
  const scalar={...offer,id:2,primary:null,offerMatchedAt:new Date(cutoff).toISOString(),updatedAt:'2026-12-20'}
  assert.deepEqual(out.pastServiceOffers([offer,scalar],701,cutoff),[])
  assert.deepEqual(out.pastServiceOffers([offer,scalar],701,cutoff+1).map(a=>a.id),[2,1])
})
test('past offers reject out-of-scope, hidden, archived, unpriced and unmatched rows',()=>{
  const rows=[{serviceId:702},{hiddenByService:true},{archivedByService:true},{status:'Tamamlandı'},
    {offerPrice:0},{offerPrice:undefined},{primary:null,appointmentDate:'2020-01-01'},
    {primary:{date:'2020-01-01',timeSlot:'09:00'}}].map(fields=>({...offer,...fields}))
  assert.deepEqual(out.pastServiceOffers(rows,701,cutoff+1),[])
  assert.deepEqual(out.pastServiceOffers([{...offer,hiddenByUser:true}],701,cutoff+1).map(a=>a.id),[1])
})
const ready={phone:'5551112233',location:'Kadıköy',latitude:41,longitude:29,ProfilePicture:{data:{attributes:{url:'/a.jpg'}}},car_wash_pricing:{dis_yikama:{otomobil:{price:300,active:true}}},working_hours:{monday:{open:'09:00:00.000',close:'18:00:00.000',closed:false}}}

test('a closed day without isOpen qualifies for setup but cannot be booked',()=>{
  const service={...ready,working_hours:{monday:{closed:true}}}
  assert.deepEqual(setupMissing(service),[])
  assert.equal(dayRange(service,'2026-12-21').closed,true)
})

test('setup gate mirrors the four mandatory mobile steps',()=>{
  assert.deepEqual(setupMissing(ready),[])
  assert.deepEqual(setupMissing({}).map(a=>a.key),['foto','fiyat','saat','iletisim'])
  assert.deepEqual(setupSteps(ready).map(a=>a.title),['İşletme fotoğrafı','Hizmetler ve fiyatlar','Çalışma saatleri','Adres ve telefon'])
  assert.equal(setupSteps(null).length,0)
  assert.equal(setupMissing({...ready,ProfilePicture:{url:'/flat.jpg'}}).length,0)
})
test('price needs an active entry above zero',()=>{
  assert.equal(hasPrice({car_wash_pricing:{a:{otomobil:{price:0,active:true}}}}),false)
  assert.equal(hasPrice({car_wash_pricing:{a:{otomobil:{price:100,active:false}}}}),false)
  assert.equal(hasPrice({car_wash_pricing:{a:{otomobil:{price:'100'}}}}),true)
  assert.equal(hasPrice({car_wash_pricing:[]}),false)
})
test('setup accepts 24/7 or a day without isOpen=false, matching Expo',()=>{
  assert.equal(hasHours({is_open_24_7:true}),true)
  assert.equal(hasHours({working_hours:{monday:{isOpen:false}}}),false)
  assert.equal(hasHours({working_hours:{monday:{closed:true,isOpen:false}}}),false)
  assert.equal(hasHours({working_hours:{monday:{open:'09:00',close:'18:00'}}}),true)
  assert.equal(hasHours({working_hours:null}),false)
})
test('contact needs phone, address and coordinates',()=>{
  assert.equal(setupMissing({...ready,latitude:null}).map(a=>a.key).join(),'iletisim')
  assert.equal(setupMissing({...ready,location:'  '}).map(a=>a.key).join(),'iletisim')
  assert.equal(setupMissing({...ready,phone:''}).map(a=>a.key).join(),'iletisim')
})

test('day range follows working hours with 08:00–20:00 fallback and 24/7',()=>{
  assert.deepEqual(dayRange(ready,'2026-12-21'),{open:540,close:1080,closed:false})
  assert.deepEqual(dayRange(ready,'2026-12-22'),{open:480,close:1200,closed:false})
  assert.deepEqual(dayRange({is_open_24_7:true},'2026-12-22'),{open:0,close:1440,closed:false})
  assert.equal(dayRange({working_hours:{tuesday:{isOpen:false}}},'2026-12-22').closed,true)
  assert.equal(dayRange({working_hours:{tuesday:{closed:true}}},'2026-12-22').closed,true)
  assert.equal(dayRange({working_hours:{tuesday:{open:'22:00',close:'02:00'}}},'2026-12-22').close,1440)
})
test('slots are 30 minute steps inside the day',()=>{
  const r=dayRange(ready,'2026-12-21')
  const s=startOptions(r)
  assert.equal(s[0],'09:00');assert.equal(s[s.length-1],'17:30');assert.equal(s.length,18)
  assert.deepEqual(endOptions(r,'17:00'),['17:30','18:00'])
  assert.deepEqual(endOptions(r,''),[])
  assert.equal(endOptions(r,'09:00')[0],'09:30')
})
test('next 30 days start today',()=>{
  const d=nextDays(now)
  assert.equal(d.length,30);assert.equal(d[0],'2026-12-18');assert.equal(d[29],'2027-01-16')
})
test('blocks group by day and label appointment rows',()=>{
  const g=groupBlocks([{id:2,tarih:'2026-12-20',baslangic:'10:00',bitis:'11:00',aciklama:null,randevuId:77},{id:1,tarih:'2026-12-19',baslangic:'09:00',bitis:'09:30',aciklama:'Mola',randevuId:null},{id:3,tarih:'2026-12-20',baslangic:'12:00',bitis:'13:00',aciklama:null,randevuId:null}])
  assert.deepEqual(g.map(x=>x.tarih),['2026-12-19','2026-12-20'])
  assert.equal(g[1].rows.length,2)
  assert.equal(blockLabel(g[1].rows[0]),'#77 numaralı randevu için')
  assert.equal(blockLabel(g[0].rows[0]),'Mola')
  assert.equal(blockLabel(g[1].rows[1]),'Elle kapatıldı')
})

test('staff payload strips phone to digits and omits it when empty',()=>{
  assert.deepEqual(staffPayload({name:' Ali ',specialization:' Detay ',phone:'+90 (555) 111-22-33'},5,true),{name:'Ali',specialization:'Detay',phone:'905551112233',service:5})
  assert.deepEqual(staffPayload({name:'Ali',phone:'  '},5,true),{name:'Ali',specialization:'',service:5})
  assert.deepEqual(staffPayload({name:'Ali',phone:'abc'},5,true),{name:'Ali',specialization:'',service:5})
})
test('staff summary and delete warning use the mobile texts',()=>{
  assert.equal(staffSummary({ay:2,toplam:9}),'Bu ay 2 iş · toplam 9')
  assert.equal(staffSummary({ay:0,toplam:0}),'Henüz tamamlanan iş yok')
  assert.equal(staffSummary(undefined),'Henüz tamamlanan iş yok')
  assert.match(deleteWarning('Ali'),/^"Ali" adlı personeli silmek.*Geçmiş randevulardaki adı korunur\.$/)
})

const appt=(patch)=>({id:1,status:'Onaylandı',appointmentDate:'2026-12-18',timeSlot:'14:00-15:00',...patch})
test('flow counts today, tomorrow, this week and pending',()=>{
  const c=flowCounts([
    appt({id:1}),
    appt({id:2,appointmentDate:'2026-12-19',status:'Beklemede'}),
    appt({id:3,appointmentDate:'2026-12-19',status:'Tamamlandı'}),
    appt({id:4,appointmentDate:'2026-12-16',status:'Tamamlandı'}),
    appt({id:5,appointmentDate:'2026-12-13',status:'Tamamlandı'}),
    appt({id:6,appointmentDate:'2026-12-10',status:'İşlem Başladı'}),
    appt({id:7,appointmentDate:'2026-12-17',status:'Tamamlandı',started:'2026-12-18T08:00:00'}),
    appt({id:8,appointmentDate:'2026-12-18',status:'İptal'}),
    appt({id:9,status:'Beklemede',hiddenByService:true}),
    appt({id:10,status:'Beklemede',appointmentDate:''}),
  ],now)
  assert.equal(c.today,3)
  assert.equal(c.tomorrow,1)
  assert.equal(c.weekCompleted,3)
  assert.equal(c.pending,2)
})
test('the period card shows the server amount of that period and adds nothing up',()=>{
  // HAKEDIS.md §2 example, business 11.
  const earned={bugun:0,hafta:192,ay:408,yil:408,toplam:408,adet:2}
  assert.deepEqual(['gun','hafta','ay','yil'].map(period=>periodEarned(earned,period)),[0,192,408,408])
  assert.equal(out.earnings,undefined,'the local sum of servis_payi is gone')
  assert.doesNotMatch(require('fs').readFileSync('src/lib/panelRules.ts','utf8'),/servis_payi|sgate_released_at/)
})
test('ratings clamp, distribute and name the reviewer',()=>{
  const v=ratingValues([{id:1,value:5},{id:2,value:0},{id:3,value:9},{id:4,value:4.4}])
  assert.deepEqual(v,[5,1,5,4])
  const d=ratingDistribution(v)
  assert.equal(d[0].n,5);assert.equal(d[0].ratio,0.5);assert.equal(d[4].ratio,0.25)
  assert.deepEqual(ratingDistribution([]).map(x=>x.ratio),[0,0,0,0,0])
  assert.equal(reviewerName({name:'Ayşe',surname:'ılgaz'}),'Ayşe I.')
  assert.equal(reviewerName({name:'Ayşe'}),'Ayşe')
  assert.equal(reviewerName(null),'Müşteri')
})
test('unanswered questions and panel warnings',()=>{
  assert.equal(unansweredCount([{status:'answered'},{status:'pending'},{attributes:{status:'pending'}},{}]),3)
  assert.deepEqual(panelWarnings({}).map(w=>[w.step,w.critical]),[['saat',true],['fiyat',true],['foto',false]])
  assert.equal(panelWarnings(ready).length,0)
  assert.equal(panelWarnings(null).length,0)
})
test('today hours text',()=>{
  assert.equal(todayHours({is_open_24_7:true},now),'7/24 açık')
  assert.equal(todayHours(ready,now),'Tanımlı değil')
  assert.equal(todayHours(ready,new Date(2026,11,21)),'09:00–18:00')
  assert.equal(todayHours({working_hours:{friday:{closed:true}}},now),'Bugün kapalı')
})

test('P21-8 the week summary: normal, overnight, 24/7, closed and bad hours',()=>{
  const LABELS={monday:'Pazartesi',tuesday:'Salı',wednesday:'Çarşamba',thursday:'Perşembe',friday:'Cuma',saturday:'Cumartesi',sunday:'Pazar'}
  const week=(patch={})=>Object.entries(LABELS).map(([key,label])=>({key,label,open:'09:00',close:'18:00',closed:key==='sunday',...patch[key]}))
  const friday=patch=>weekSummary(week({friday:patch}),false,now) // now is a Friday
  assert.deepEqual(friday({}),{today:'Açık, 09:00 – 18:00',openDays:6,total:'54 saat',closedDays:'Pazar',missing:''})
  assert.equal(weekSummary(week(),false,new Date(2026,11,20)).today,'Kapalı','Sunday')
  assert.deepEqual(friday({open:'22:00',close:'01:00'}),{today:'Açık, 22:00 – 01:00 (ertesi gün)',openDays:6,total:'48 saat',closedDays:'Pazar',missing:''})
  assert.deepEqual([friday({open:'18:00',close:'00:00'}).total,friday({close:'18:30'}).total],['51 saat','54 saat 30 dk'])
  assert.deepEqual(weekSummary(week(),true,now),{today:'Açık, 24 saat',openDays:7,total:'168 saat',closedDays:'Yok',missing:''})
  assert.deepEqual(friday({closed:true}),{today:'Kapalı',openDays:5,total:'45 saat',closedDays:'Cuma, Pazar',missing:''})
  for(const bad of [{open:''},{close:''},{open:'25:00'},{open:'09:75'},{open:'18:00'}])
    assert.deepEqual(friday(bad),{today:'Açık, saat geçersiz',openDays:6,total:'45 saat',closedDays:'Pazar',missing:'Cuma'},JSON.stringify(bad))
  assert.equal(weekSummary(week({sunday:{open:'',close:''}}),false,now).missing,'','hours of a closed day do not matter')
  const shut=weekSummary(week().map(day=>({...day,closed:true})),false,now)
  assert.deepEqual([shut.today,shut.openDays,shut.total,shut.closedDays.split(', ').length],['Kapalı',0,'0 saat',7])
  assert.equal(weekSummary(week({sunday:{closed:false}}),false,now).closedDays,'Yok')
})

test('owner flow merges blocks and latest activity, excluding hidden and unassigned visits',()=>{
 const day='2026-12-18'
 const rows=[
   appt({id:2,appointmentDate:'2026-12-17',status:'Tamamlandı',deliveredAt:day+'T11:00:00',completedAt:day+'T11:30:00'}),
   appt({id:3,archivedByService:true}),appt({id:4,panelSlot:null}),appt({id:5,hiddenByService:true}),
   appt({id:6,appointmentDate:'2026-12-17',status:'Araç Hazır'}),
   appt({id:7,appointmentDate:'2026-12-17',status:'İptal',started:day+'T10:00:00'}),
 ]
 const block={id:8,tarih:day,baslangic:'10:00',bitis:'11:00'}
 const c=flowCounts(rows,now,[block,{...block,id:9,randevuId:2},{...block,id:10,tarih:'2026-12-17'}])
 assert.deepEqual(c.items.map(x=>x.block?.id||x.appointment.id),[6,8,2])
 assert.equal(c.items[2].at.getMinutes(),30)
 assert.equal(c.today,2)
 assert.equal(c.finished,1)
 assert.equal(c.priorityId,6)
})
test('owner priority is due before ongoing before first future confirmed',()=>{
 const c=flowCounts([
   appt({id:1,timeSlot:'11:00-12:00'}),appt({id:2,status:'İşlem Başladı'}),
   appt({id:3,status:'Beklemede',timeSlot:'13:00-14:00'}),appt({id:4}),
   appt({id:5,timeSlot:'15:00-16:00'}),appt({id:6,completedByService:true}),
 ],now)
 assert.deepEqual(c.items.map(x=>x.state),['due','future','ongoing','next','done','future'])
 assert.equal(c.priorityId,1)
 assert.equal(c.finished,1)
 assert.equal(c.underway,2)
 assert.equal(c.waiting,3)
})

test('owner action window opens at 15 minutes using Turkish matched time before preference',()=>{
  const row=appt({status:'Onaylandı',panelSlot:{date:'2026-12-18',timeSlot:'12:15-12:45'},preferredDateTime:'2026-12-18T08:00:00Z'})
  const at=new Date('2026-12-18T09:00:00Z')
  assert.equal(flowCounts([row],new Date(+at-1)).pending,0)
  assert.equal(flowCounts([row],at).pending,1)
  assert.equal(flowCounts([{...row,panelSlot:null}],at).pending,1)
  assert.equal(flowCounts([{...row,panelSlot:null,preferredDateTime:null}],at).pending,0)
  for(const key of ['archivedByService','hiddenByService','completedByService']){
    assert.equal(flowCounts([{...row,[key]:true}],at).pending,0)
  }
})
test('manual work and ready vehicles need action at start time, timed work waits',()=>{
  const row=appt({status:'İşlem Başladı',preferredDateTime:'2026-12-18T09:00:00Z'})
  const at=new Date(row.preferredDateTime)
  const ready={...row,status:'Araç Hazır',estimated:30,started:row.preferredDateTime}
  assert.equal(flowCounts([row,ready],new Date(+at-1)).pending,0)
  assert.equal(flowCounts([row,ready],at).pending,2)
  assert.equal(flowCounts([{...row,estimated:30}],at).pending,1)
  for(const key of ['started','processStartedAt']){
    assert.equal(flowCounts([{...row,estimated:30,[key]:row.preferredDateTime}],at).pending,0)
  }
})

test('embedded action cards and badge share the five newest eligible visits',()=>{
  const rows=Array.from({length:9},(_,i)=>appt({id:i+1,status:'Beklemede',createdAt:'2026-12-0'+(i+1)+'T00:00:00Z'}))
  rows[8].hiddenByService=true
  rows[7].archivedByService=true
  rows[6].status='İptal'
  const flow=flowCounts(rows,now)
  assert.deepEqual(flow.actionIds,[6,5,4,3,2])
  assert.equal(flow.pending,5)
  assert.equal(rows[0].id,1)
  rows[5].status='Tarih Belirlendi'
  assert.deepEqual(flowCounts(rows,now).actionIds,[5,4,3,2,1])
})

test('tab badge counts every eligible visit for the selected service, without the panel cap',()=>{
  const row=appt({status:'Beklemede',serviceId:12})
  const rows=Array.from({length:6},(_,id)=>({...row,id}))
  rows.push({...row,serviceId:13},{...row,hiddenByService:true},{...row,archivedByService:true})
  assert.equal(out.appointmentBadge(rows,12,now),6)
  assert.equal(out.appointmentBadge(rows,13,now),1)
  assert.equal(out.appointmentBadge(rows,undefined,now),0)
  assert.equal(out.appointmentBadge([row,{...row,carWash:true},{...row,carWash:false}],12,now),2,'a visit that is no wash is not counted; an unknown one is')
  const mine=appt({status:'Tarih Belirlendi'})
  assert.equal(out.appointmentBadge([mine,{...mine,carWash:true},{...mine,carWash:false}],undefined,now),2)
})
test('customer badge respects no-show deadline and matched completion time',()=>{
  const date=appt({status:'Tarih Belirlendi'})
  const missed=appt({status:'Ödeme Bekliyor',rebookActionUntil:+now+1})
  const complete=appt({status:'Tamamlama Bekleniyor',completedByService:true,preferredDateTime:now.toISOString()})
  const rows=[date,missed,complete,{...date,hiddenByUser:true},{...date,archivedByUser:true},{...complete,completedByUser:true}]
  assert.equal(out.appointmentBadge(rows,undefined,new Date(+now-1)),2)
  assert.equal(out.appointmentBadge(rows,undefined,now),3)
  assert.equal(out.appointmentBadge(rows,undefined,new Date(+now+1)),2)
})

test('visit filters use matched time, 24h, start window and active replacement rights',()=>{
 const at=new Date('2026-12-21T10:00:00+03:00')
 const slot={date:'2026-12-22',timeSlot:'10:00-10:30'}
 const matches=(filter,patch={})=>out.matchesVisitFilter({status:'Onaylandı',panelSlot:slot,...patch},filter,at)
 assert.equal(matches('Yaklaşanlar'),true)
 assert.equal(matches('Onaylanan'),false)
 assert.equal(matches('Onaylanan',{panelSlot:null}),true)
 assert.equal(matches('Onaylı'),true)
 assert.equal(matches('Aksiyon Bekleyen',{panelSlot:{...slot,date:'2026-12-21'}}),true)
 assert.equal(matches('Aksiyon Bekleyen',{status:'İşlem Başladı',estimated:30,started:'2026-12-21T08:00:00Z'}),false)
 assert.equal(matches('Yanıt Bekleyen',{status:'Tarih Belirlendi'}),true)
 const right={status:'Ödeme Bekliyor',noShowMarked:true,rebookActionUntil:+at+1}
 for(const filter of ['Tamamlama/Telafi','Yaklaşan']){
   assert.equal(matches(filter,right),true)
   assert.equal(matches(filter,{...right,rebookActionUntil:+at}),false)
 }
 assert.equal(matches('Tamamlanan',{status:'Tamamlandı',noShowMarked:true}),false)
// Customer chips (mobile 397-405): Geçmiş is the completed, not no-show visits; Tümü is every visit.
 assert.equal(matches('Geçmiş',{status:'Tamamlandı',noShowMarked:false}),true)
 assert.equal(matches('Geçmiş',{status:'Tamamlandı',noShowMarked:true}),false)
 assert.equal(matches('Geçmiş',{status:'İptal'}),false)
 assert.equal(matches('Tümü',{status:'Onaylandı',archivedByUser:true}),true)
 assert.deepEqual(out.customerFilters,['Tümü','Yaklaşan','Onaylı','Red/İptal','Geçmiş'])
 assert.deepEqual(out.ownerFilters,['Tümü','Aksiyon Bekleyen','Yanıt Bekleyen','Yaklaşanlar','Onaylanan','İşlemde','Tamamlama/Telafi','Tamamlanan','İptal/Red'])
 assert.equal(matches('Red/İptal',{...right,rebookActionUntil:+at}),true)
 assert.equal(matches('İptal/Red',{status:'Tamamlandı',noShowMarked:true}),true)
 assert.equal(out.visitPriority({status:'Tarih Belirlendi'},false,at),0)
 assert.equal(out.visitPriority({status:'Beklemede'},true,at),0)
})

test('visit history follows matched end time and includes archived visits early',()=>{
 const time=Date.parse('2026-12-21T10:00:00+03:00')
 const a={status:'Onaylandı',panelSlot:{date:'2026-12-21',timeSlot:'09:30-10:00'}}
 assert.equal(out.inVisitHistory(a,time),false)
 assert.equal(out.inVisitHistory(a,time+1),true)
 assert.equal(out.inVisitHistory({...a,archivedByUser:true},time-1),true)
 assert.equal(out.inVisitHistory({...a,status:'Beklemede'},time+1),false)
 assert.equal(out.inVisitHistory({...a,status:'Tamamlandı',panelSlot:null},time+1),false)
})

test('staff updates always identify the selected service and wash omits technician fields',()=>{
  assert.deepEqual(staffPayload({name:' A ',age:'20',experience:'1'},12,true),{name:'A',service:12,specialization:''})
  for(const wash of [true,false])assert.throws(()=>staffPayload({name:'  '},12,wash),/adı gereklidir/)
  assert.match(deleteWarning('Ali',false),/teknisyeni silmek/)
})
test('technician requires age 18–80 and experience 0–50',()=>{
  const valid={name:'Ali',age:'18',experience:'0'}
  for(const [age,experience] of [[18,0],[80,50]]){
    assert.deepEqual(staffPayload({...valid,age:String(age),experience:String(experience)},13,false),{name:'Ali',service:13,specialization:'',age,experience})
  }
  for(const age of ['','17','81','x'])assert.throws(()=>staffPayload({...valid,age},13,false),/yaş/i)
  for(const experience of ['','-1','51','x'])assert.throws(()=>staffPayload({...valid,experience},13,false),/tecrübe/i)
})

{
  const page=require('fs').readFileSync('src/app/(panel)/profilim/(hesap)/teklifler/page.tsx','utf8')
  const card=require('fs').readFileSync('src/app/(panel)/profilim/(hesap)/teklifler/PastOfferCard.tsx','utf8')
  const route=require('fs').readFileSync('src/app/api/user/offers/route.ts','utf8')
  const rating=require('fs').readFileSync('src/app/(panel)/profilim/randevular/RatingDialog.tsx','utf8')
  const source=require('fs').readFileSync('src/lib/pastOffer.ts','utf8')
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
  const lib={}; new Function('exports',js)(lib)
  test('past offer history texts match mobile PastOffers (E26 16)',()=>{
    for(const text of ['Geçmiş Teklifler','Aldığınız ve verdiğiniz teklifler','Geçmiş Teklif Yok','Yeni Randevu Oluştur'])
      assert.ok(page.includes(`history ? '${text}'`))
  })
  test('past offer note and rating texts follow mobile (E26 12,13)',()=>{
    assert.match(card,/row\.pastnote \? 'Düzenle' : 'Not Ekle'/)
    for(const text of ['Teklif Fiyatı','Randevu','Tutar','Puan','Değerlendirildi','Detayları Göster','Detayları Gizle','Model Yılı Belirtilmemiş','Yeniden Al'])
      assert.ok(card.includes(text),text)
    assert.match(page,/yıldızlık değerlendirmeniz başarıyla kaydedildi/)
  })
  test('past offer card follows the mobile order and carries no status chip, location or button role (E26 17)',()=>{
    let at=-1
    for(const part of ["row.serviceImage","{name}","'Hizmet'","aria-label=\"Randevuyu Sil\"","{car &&","row.offerPrice != null",'label="Randevu"','info?.total','label="Puan"','Değerlendirildi','row.pastnote &&','canRate &&','Not Ekle','Yeniden Al','Detayları Göster','<OfferInfo']){
      const next=card.indexOf(part)
      assert.ok(next>at,part+' out of order')
      at=next
    }
    assert.doesNotMatch(card,/role="button"|STATUS_CONFIG|MapPin|t\.city|Onaylandı/)
    assert.match(page,/\{detail && !history && \(/,'the detail window stays for the legacy web requests only')
    assert.match(page,/md:grid-cols-2/)
  })
  test('past offer rating is one list read, fails closed and keeps the plain window (E26 12)',()=>{
    assert.match(page,/api\('\/api\/user\/ratings', 'GET'/)
    assert.doesNotMatch(page,/scope=offer/)
    assert.match(page,/if \(current\(\)\) setRatingsFailed\(true\)/)
    assert.match(card,/const canRate = !!given && !rated && !!row\.serviceId && userId > 0/)
    assert.match(page,/\[jwt, history, revision, ratingsRevision\]/,'Yenile reads the ratings again')
    assert.match(rating,/\{\(!plain\|\|open\)&&<form/,'the plain window is mounted only while open')
    assert.match(card,/saved=\{onRated\} plain/)
    assert.match(rating,/const offer=!owner&&plain/)
    assert.match(rating,/\{!owner&&!offer&&<div className="flex flex-wrap justify-center gap-2">/)
    assert.match(rating,/\{!owner&&!offer&&<div className="space-y-2">/)
    assert.match(rating,/offer\?'Değerlendir':'Gönder'/)
    assert.match(rating,/offer\?'Deneyiminizi paylaşın\.\.\.'/)
  })
  test('a close event left over from an Escape does not empty a reopened rating window',()=>{
    assert.match(rating,/onClose=\{\(\)=>\{if\(dialog\.current\?\.open\)return;setOpen\(false\)/)
  })
  test('the offers route adds only what the mobile card reads: picture, rating, never per card (E26 17)',()=>{
    for(const field of ['serviceImage','serviceRating']) assert.ok(route.includes(field+':'),field)
    assert.doesNotMatch(route,/'\/services/,'the appointment row already carries the service')
    assert.doesNotMatch(route,/totalCost:|CompletedDate|hide-history|ratings/)
  })
  test('past offer dialog titles and rating user (E26 12,15)',()=>{
    for(const title of ['Yeniden Randevu Al','Randevuyu Sil','Tüm Geçmişi Sil']) assert.ok(page.includes(`title="${title}"`))
    assert.match(page,/confirmLabel="Hepsini Sil"/)
    assert.equal(lib.storedUserId('{"id":71}'),71)
    assert.equal(lib.storedUserId('{bozuk'),null)
  })
  test('teklifler page uses RatingDialog, the note PUT target and no alert/confirm (E26 12,13,15)',()=>{
    assert.match(card,/import RatingDialog from '\.\.\/\.\.\/randevular\/RatingDialog'/)
    assert.match(page,/api\('appointment-note\/' \+ noteTarget\.id, 'PUT'/)
    assert.match(page,/\{ data: \{ pastnote: value \} \}/)
    assert.doesNotMatch(page,/\balert\(|\bconfirm\(/)
    assert.match(page,/title="Değerlendirme Kaydedildi!"/)
    assert.match(page,/title=\{noteTarget\.pastnote \? 'Notu Düzenle' : 'Not Ekle'\}/)
  })
}
