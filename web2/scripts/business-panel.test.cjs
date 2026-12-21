const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/panelRules.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const out={}
new Function('exports',code)(out)
const {setupSteps,setupMissing,hasPrice,hasHours,dayRange,startOptions,endOptions,nextDays,groupBlocks,blockLabel,staffPayload,staffSummary,deleteWarning,flowCounts,earnings,ratingValues,ratingDistribution,reviewerName,unansweredCount,panelWarnings,todayHours}=out
const now=new Date(2026,11,18,12,0,0)
const offer={id:1,serviceId:701,status:'Onaylandı',offerPrice:150,primary:{date:'2026-12-18',timeSlot:'10:00-11:00'}}
const cutoff=Date.parse('2026-12-18T11:00:00+03:00')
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
test('earnings honour period, cancellations, free rebooks and transfers',()=>{
  const rows=[
    {servis_payi:100,durum:'hesaplandi',tamamlandi_at:'2026-12-18T09:00:00'},
    {servis_payi:50,durum:'servise_odendi',createdAt:'2026-12-15T09:00:00'},
    {servis_payi:70,durum:'hesaplandi',sgate_released_at:'2026-12-01',tamamlandi_at:'2026-11-20T09:00:00'},
    {servis_payi:999,durum:'iptal',tamamlandi_at:'2026-12-18T09:00:00'},
    {servis_payi:40,durum:'hesaplandi',senaryo:'free_rebook_noshow',tamamlandi_at:'2026-12-18T09:00:00'},
    {servis_payi:0,durum:'hesaplandi',tamamlandi_at:'2026-12-18T09:00:00'},
    {servis_payi:'25',durum:'beklemede',createdAt:'2026-01-02T09:00:00'},
  ]
  assert.deepEqual(earnings(rows,'gun',now),{period:100,pendingTransfer:125})
  assert.equal(earnings(rows,'hafta',now).period,150)
  assert.equal(earnings(rows,'ay',now).period,150)
  assert.equal(earnings(rows,'yil',now).period,245)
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
