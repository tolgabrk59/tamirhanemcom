const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/telafi.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const out={}
new Function('exports',code)(out)
const {telafiRight,telafiPlan,telafiCredit,telafiOrigin,telafiNote}=out
const now=Date.parse('2026-12-18T12:00:00Z')
const base={status:'\u00d6deme Bekliyor',noShowMarkedAt:'2026-12-18T10:00:00Z',total_price:500}
test('no show fallback and same service',()=>{const r=telafiRight(base,now);assert.equal(r.amount,500);assert.equal(r.all,false);assert.equal(r.deadline,Date.parse('2026-12-19T10:00:00Z'))})
test('used, replaced, refunded and expired rights excluded',()=>{for(const patch of [{free_rebook_used:true},{replacedByAppointment:{data:{id:3}}},{noshow_refund_status:'requested'},{free_rebook_deadline:'2026-12-17'}])assert.equal(telafiRight({...base,...patch},now),null)})
test('null relation does not consume right',()=>assert.ok(telafiRight({...base,replacedByAppointment:{data:null}},now)))
test('failed replacement transfers stamped credit',()=>{const r=telafiRight({status:'Reddedildi',isNoShowReplacement:true,cancelledBy:'service',cancelledAt:base.noShowMarkedAt,noshow_transfer_eligible:true,noshow_transfer_credit:350},now);assert.equal(r.all,true);assert.equal(r.amount,350)})
test('service-only failure and user cancellation cannot transfer',()=>{const a={status:'Reddedildi',isNoShowReplacement:true,cancelledBy:'service',cancelledAt:base.noShowMarkedAt,noshow_transfer_eligible:true};assert.equal(telafiRight({...a,noshow_service_only:true},now),null);assert.equal(telafiRight({...a,cancelledBy:'user'},now),null)})

const items=[{serviceKey:'dis_yikama',serviceName:'D\u0131\u015f Y\u0131kama',price:300},{serviceKey:'ic_temizlik',serviceName:'\u0130\u00e7 Temizlik',price:200}]
const noShow={...base,id:10,paymentMethod:'card',service:{data:{id:7,attributes:{name:'Servis'}}},vehicle:{data:{id:4}},selected_services:items}
const pick=(patch)=>({serviceId:7,vehicleId:4,keys:['dis_yikama','ic_temizlik'],net:500,campaign:false,...patch})
const failed={id:11,status:'Reddedildi',isNoShowReplacement:true,cancelledBy:'service',cancelledAt:base.noShowMarkedAt,noshow_transfer_eligible:true,noshow_transfer_credit:350,total_price:0,service:{id:7},vehicle:{id:4},selected_services:items,createdFromAppointment:{data:{id:10,attributes:{paymentMethod:'wallet',total_price:500}}}}
const late={id:12,status:'\u0130ptal',cancelledBy:'user',cancelChoice:'free_rebooking',cancelledAt:'2026-12-18T10:00:00Z',free_rebook_deadline:'2026-12-25T10:00:00Z',refundPercentage:0,total_price:500,paymentMethod:'card',matchedDate:[{date:'2026-12-18',timeSlot:'14:00-15:00'}],service:{id:7},vehicle:{id:4},selected_services:items}

test('right exposes service, keys, credit and list value',()=>{const r=telafiRight(noShow,now);assert.equal(r.serviceId,7);assert.deepEqual(r.keys,['dis_yikama','ic_temizlik']);assert.equal(r.credit,500);assert.equal(r.value,500);assert.equal(r.source,'noshow')})
test('no-show same set is free and sends no price action',()=>{const p=telafiPlan(noShow,pick({keys:['ic_temizlik','dis_yikama'],vehicleId:9}),now);assert.equal(p.scenario,'noshow');assert.equal(p.free,true);assert.equal(p.payable,0);assert.equal(p.paymentMethod,'card');assert.deepEqual(p.payload,{freeRebookFromId:10,noshow_free_services:['dis_yikama','ic_temizlik'],noShowAppointmentId:10,total_price:0})})
test('no-show cheaper set keeps the remainder as wallet credit even for card',()=>{const p=telafiPlan(noShow,pick({keys:['dis_yikama'],net:300}),now);assert.equal(p.free,false);assert.equal(p.diff,200);assert.deepEqual(p.payload,{freeRebookFromId:10,noshow_discount:300,priceDiffAction:'refund_wallet',total_price:0})})
test('no-show equal priced different set uses credit without action',()=>{const p=telafiPlan(noShow,pick({keys:['motor_yikama'],net:500}),now);assert.equal(p.payload.priceDiffAction,'none');assert.equal(p.payload.noshow_discount,500)})
test('more expensive set is blocked until difference payment exists',()=>{const p=telafiPlan(noShow,pick({keys:['dis_yikama','ic_temizlik','motor_yikama'],net:650}),now);assert.match(p.error,/Fark \u00f6demesi/)})
test('no-show right stays on its own business and rejects campaigns',()=>{assert.match(telafiPlan(noShow,pick({serviceId:8}),now).error,/yaln\u0131z randevu ald\u0131\u011f\u0131n\u0131z serviste/);assert.match(telafiPlan(noShow,pick({campaign:true}),now).error,/kampanya/)})
test('expired, used and foreign-state origins are rejected',()=>{assert.ok(telafiPlan({...noShow,free_rebook_used:true},pick(),now).error);assert.ok(telafiPlan({...noShow,free_rebook_deadline:'2026-12-18T11:00:00Z'},pick(),now).error);assert.ok(telafiPlan({...noShow,status:'Tamamland\u0131',noShowMarkedAt:null},pick(),now).error)})
test('stamped service-only failure credit replaces the paid total',()=>{const a={...noShow,noshow_service_only:true,noshow_service_failure:true,noshow_transfer_credit:120};assert.equal(telafiOrigin(a).amount,120);const p=telafiPlan(a,pick({keys:['dis_yikama'],net:100}),now);assert.equal(p.credit,120);assert.equal(p.diff,20)})
test('failed replacement moves stamped credit to another business',()=>{assert.equal(telafiCredit(failed).amount,350);const p=telafiPlan(failed,pick({serviceId:8,vehicleId:9,keys:['dis_yikama'],net:300}),now);assert.equal(p.scenario,'noshow_service_free');assert.equal(p.locked,false);assert.equal(p.paymentMethod,'wallet');assert.deepEqual(p.payload,{freeRebookFromId:11,noshow_discount:300,priceDiffAction:'refund_wallet',total_price:0})})
test('failed replacement on the same business keeps the service set',()=>{const p=telafiPlan(failed,pick({net:350}),now);assert.equal(p.locked,true);assert.deepEqual(p.payload,{freeRebookFromId:11,noshow_discount:350,total_price:0});assert.match(telafiPlan(failed,pick({keys:['dis_yikama'],net:300}),now).error,/ayn\u0131 kal\u0131r/)})
test('credit falls back to the parent total when nothing is stamped',()=>assert.equal(telafiCredit({...failed,noshow_transfer_credit:0}).amount,500))
test('transfer stays closed without eligibility',()=>assert.match(telafiPlan({...failed,noshow_transfer_eligible:false},pick({serviceId:8,net:300}),now).error,/yaln\u0131z randevu ald\u0131\u011f\u0131n\u0131z serviste/))
test('late cancel is locked to business, vehicle and services',()=>{const p=telafiPlan(late,pick(),now);assert.equal(p.scenario,'late_cancel');assert.equal(p.free,true);assert.deepEqual(p.payload,{freeRebookFromId:12,noshow_free_services:['dis_yikama','ic_temizlik'],noShowAppointmentId:12,total_price:0});assert.match(telafiPlan(late,pick({serviceId:8}),now).error,/\u00f6nce ayn\u0131 serviste/);assert.match(telafiPlan(late,pick({vehicleId:9}),now).error,/ara\u00e7/);assert.match(telafiPlan(late,pick({keys:['dis_yikama'],net:300}),now).error,/ayn\u0131 kal\u0131r/)})
test('locked customer cancellations compare current prices even for the same services',()=>{
  for(const paymentMethod of ['card','wallet']){
    const a={...late,paymentMethod}
    const cheaper=telafiPlan(a,pick({net:450}),now)
    assert.equal(cheaper.locked,true)
    assert.equal(cheaper.diff,50)
    assert.equal(cheaper.payload.priceDiffAction,'refund_'+paymentMethod)
    assert.equal(cheaper.payload.total_price,0)
    assert.equal(telafiPlan(a,pick(),now).payload.priceDiffAction,undefined)
    assert.ok(telafiPlan(a,pick({net:550}),now).error)
  }
})
test('changed no-show services use stamped credit or net of guarantee',()=>{
  const a={...noShow,is_guaranteed:true,depozito_amount:100}
  const changed=pick({keys:['dis_yikama'],net:300})
  assert.equal(telafiRight(a,now).credit,400)
  assert.equal(telafiPlan(a,changed,now).diff,100)
  assert.equal(telafiPlan({...a,noshow_transfer_credit:320},changed,now).diff,20)
  assert.equal(telafiPlan(a,pick({net:700}),now).payable,0)
  for(const net of [NaN,Infinity,-1])assert.ok(telafiPlan(a,{...changed,net},now).error)
})
test('only a valid unused free rebooking choice grants customer cancellation rights',()=>{
  for(const patch of [{cancelChoice:'card_refund'},{free_rebook_deadline:'invalid'},{refund_status:'requested'},{refund_status:'completed'},{is_no_show_replacement:true}])
    assert.equal(telafiRight({...late,...patch},now),null)
  assert.equal(telafiRight(late,Date.parse(late.free_rebook_deadline)),null)
})
test('early user cancellation with a right is the other scenario and stays locked',()=>{const p=telafiPlan({...late,matchedDate:[{date:'2026-12-20',timeSlot:'14:00-15:00'}]},pick(),now);assert.equal(p.scenario,'other');assert.equal(p.locked,true)})
test('refunded guarantee fee is excluded from the paid amount',()=>assert.equal(telafiOrigin({total_price:500,is_guaranteed:true,cancelledBy:'service',depozito_amount:100}).amount,400))
test('telafi note mirrors the mobile detail texts',()=>{assert.equal(telafiNote(noShow),null);assert.equal(telafiNote({status:'Onayland\u0131'}),null);assert.equal(telafiNote({...failed,noshow_refund_status:'completed'}).title,'Telafi \u00d6demeniz \u0130ade Edildi');assert.equal(telafiNote({...failed,noshow_refund_status:'processing'}).title,'Telafi \u0130adeniz Kontrol Ediliyor');assert.equal(telafiNote({...noShow,noshow_service_only:true,noshow_service_failure:true}).title,'Telafi Hakk\u0131n\u0131z Geri A\u00e7\u0131ld\u0131');const open=telafiNote(failed);assert.match(open.text,/reddetti\. \u00d6dedi\u011finiz tutar/);assert.match(telafiNote({...failed,status:'\u0130ptal',cancelledBy:'system',noshow_transfer_eligible:false}).text,/yan\u0131tlayamad\u0131\. Hakk\u0131n\u0131z iade edildi/);assert.equal(telafiNote({...failed,cancelledBy:'user'}),null)})

test('telafi preview matches the settlement for same, changed and transferred services',()=>{
  const preview=(a,selection)=>{
    const plan=telafiPlan(a,selection,now)
    assert.ok(!plan.error)
    const right={scenario:plan.scenario,credit:plan.credit,keys:telafiRight(a,now).keys}
    const shown=out.telafiPreview(right,selection.keys,selection.net)
    assert.equal(shown.payable,plan.payable)
    assert.equal(shown.free,plan.free)
    assert.equal(shown.savings,selection.net-plan.payable)
  }
  preview(noShow,pick({keys:['ic_temizlik','dis_yikama'],net:700}))
  preview({...noShow,total_price:320},pick({keys:['motor_yikama'],net:300}))
  preview(failed,pick({serviceId:9,net:300}))
  const right={scenario:'noshow_service_free',credit:350,keys:['a']}
  assert.deepEqual(out.telafiPreview(right,['a'],425.25),{free:false,payable:75.25,savings:350})
  assert.equal(out.telafiPreview({...right,scenario:'late_cancel'},['a'],425),null)
})

const ordinary = {
  id: 55, status: 'Reddedildi', cancelledBy: 'service', cancelledAt: base.noShowMarkedAt,
  free_rebook_deadline: '2026-12-25T10:00:00Z', refundPercentage: 100, refund_status: 'eligible',
  paymentMethod: 'card', payment_status: 'paid', total_price: 500, service: {id: 7}, vehicle: {id: 4},
  selected_services: items,
}
const alternative = pick({serviceId: 8, vehicleId: 6, keys: ['motor_yikama']})

for (const [status, cancelledBy] of [['Reddedildi','service'], ['İptal','system'], ['İptal','service']]) {
  test('ordinary '+status+' by '+cancelledBy+' allows either business, new vehicle and services', () => {
    const origin = {...ordinary, status, cancelledBy}
    const right = telafiRight(origin, now)
    assert.equal(right.source, 'servis_iptal')
    assert.equal(right.all, true)
    assert.equal(right.credit, 500)
    assert.equal(right.deadline, Date.parse(origin.free_rebook_deadline))
    for (const serviceId of [7,8]) {
      const plan = telafiPlan(origin, {...alternative, serviceId}, now)
      assert.equal(plan.scenario, 'other')
      assert.equal(plan.locked, false)
      assert.equal(plan.free, false)
      assert.equal(plan.sameSet, false)
      assert.equal(plan.payable, 0)
      assert.deepEqual(plan.payload, {freeRebookFromId:55, noshow_discount:500, priceDiffAction:'none', total_price:0})
    }
  })
}
for (const method of ['card','wallet']) {
  test('ordinary cheaper service returns difference to '+method, () => {
    const origin = {...ordinary, paymentMethod:method, total_price:600, is_guaranteed:true, depozito_amount:100}
    const plan = telafiPlan(origin, {...alternative, net:399.75, campaign:true}, now)
    assert.equal(plan.paymentMethod,method)
    assert.equal(plan.credit,500)
    assert.equal(plan.diff,100.25)
    assert.deepEqual(plan.payload, {
      freeRebookFromId:55, noshow_discount:399.75, priceDiffAction:'refund_'+method, total_price:0,
    })
    const preview = out.telafiPreview({...telafiRight(origin, now),scenario:plan.scenario},alternative.keys,399.75)
    assert.deepEqual(preview,{free:false,payable:0,savings:399.75})
  })
}
test('ordinary same set uses paid credit, never unlimited no-show coverage', () => {
  assert.ok(telafiPlan(ordinary,pick({net:501}),now).error)
  assert.equal(telafiPlan(ordinary,pick({net:450}),now).payload.priceDiffAction,'refund_card')
  assert.equal(telafiPlan(ordinary,pick({net:499.99}),now).payload.priceDiffAction,'none')
  const zero = telafiPlan(ordinary,pick({net:0}),now)
  assert.deepEqual(zero.payload,{freeRebookFromId:55,priceDiffAction:'refund_card',total_price:0})
  for(const net of [-1,NaN,Infinity]) assert.ok(telafiPlan(ordinary,pick({net}),now).error)
})
test('original method is resolved from both mobile and Strapi relation shapes', () => {
  for(const extra of [{createdFromPaymentMethod:'wallet'}, {createdFromAppointment:{data:{id:54,attributes:{paymentMethod:'wallet'}}}}]){
    const plan=telafiPlan({...ordinary,...extra},pick({net:300}),now)
    assert.equal(plan.paymentMethod,'wallet')
    assert.equal(plan.payload.priceDiffAction,'refund_wallet')
  }
  assert.equal(telafiPlan({...ordinary,paymentMethod:undefined},alternative,now).paymentMethod,'card')
})
test('ordinary ineligible records cannot fall through the zero percentage late-cancel branch', () => {
  for (const patch of [
    {free_rebook_used:true}, {hidden_by_user:true}, {replacedByAppointment:{data:{id:9}}},
    {refund_status:'requested'}, {refund_status:'completed'}, {refund_status:'expired'}, {refund_status:'unavailable'},
    {payment_mode:'lead_gen'}, {paymentMode:'offline'}, {isLeadGen:true}, {is_lead_gen:true},
    {paymentMethod:null,commission_amount:0}, {payment_status:'pending'}, {total_price:0}, {total_price:'invalid'},
    {total_price:100,is_guaranteed:true,depozito_amount:100}, {noshow_service_only:true},
    {noshow_refund_status:'processing'}, {noshow_rebook_generation:1}, {noShowMarkedAt:base.noShowMarkedAt},
    {free_rebook_deadline:new Date(now).toISOString()}, {free_rebook_deadline:'2026-12-17'},
    {free_rebook_deadline:null,cancelledAt:null},
  ]) {
    const origin={...ordinary,status:'İptal',cancelledBy:'system',refundPercentage:0,...patch}
    assert.equal(telafiRight(origin,now), null,JSON.stringify(patch))
    assert.ok(telafiPlan(origin,alternative,now).error)
  }
})
test('mobile paid modes, null refund state and legacy deadline fallback',()=>{
  const row={...ordinary,refund_status:null,payment_status:'refunded',payment_mode:'online',free_rebook_deadline:null}
  assert.equal(telafiRight(row,now).deadline,Date.parse('2026-12-19T10:00:00Z'))
  assert.equal(telafiRight(row,Date.parse('2026-12-20')),null)
})
test('other from customer cancellation remains locked and has no credit preview',()=>{
  const row={...late,matchedDate:[{date:'2026-12-20',timeSlot:'14:00-15:00'}]}
  const plan=telafiPlan(row,pick(),now)
  assert.equal(plan.scenario,'other')
  assert.equal(plan.locked,true)
  assert.ok(telafiPlan(row,alternative,now).error)
  assert.equal(out.telafiPreview({...telafiRight(row,now),scenario:plan.scenario},alternative.keys,300),null)
  assert.equal(telafiRight({...ordinary,cancelledBy:'user'},now),null)
})
test('failed replacement keeps its existing transfer and wallet rules',()=>{
  const chain={...failed,payment_status:'paid',paymentMethod:'card',total_price:500}
  const plan=telafiPlan(chain,{...alternative,net:300},now)
  assert.equal(telafiRight(chain,now).source,'telafi_red')
  assert.equal(plan.scenario,'noshow_service_free')
  assert.equal(plan.payload.priceDiffAction,'refund_wallet')
  assert.ok(telafiPlan({...chain,noshow_transfer_eligible:false},alternative,now).error)
  assert.equal(telafiRight({...chain,noshow_service_only:true},now),null)
})

test('current lead_gen omits priceDiffAction for ordinary rebooking of a paid origin', () => {
  for (const paymentMethod of ['wallet','card']) {
    const origin = {...ordinary, paymentMethod, payment_mode:'online'}
    for (const net of [0,375,500]) {
      const plan = telafiPlan(origin,{...alternative, net, paymentMode:'lead_gen'},now)
      assert.equal(plan.scenario,'other')
      assert.equal(plan.paymentMethod,paymentMethod)
      assert.equal(Object.hasOwn(plan.payload,'priceDiffAction'),false)
      assert.equal(plan.payload.freeRebookFromId,55)
      assert.equal(plan.payload.total_price,0)
    }
  }
})
test('online action is derived from origin, never the requested refund destination',()=>{
  for(const method of ['card','wallet']){
    const origin={...ordinary,paymentMethod:method}
    const choice={...alternative,net:300,paymentMode:'enabled',
      priceDiffAction:method==='card'?'refund_wallet':'refund_card'}
    const plan=telafiPlan(origin,choice,now)
    assert.equal(plan.payload.priceDiffAction,'refund_'+method)
    assert.equal(telafiPlan(origin,{...choice,net:500},now).payload.priceDiffAction,'none')
  }
})
test('invalid explicit deadline cannot grant a fallback right',()=>{
  assert.equal(telafiRight({...ordinary,free_rebook_deadline:'broken'},now),null)
})
