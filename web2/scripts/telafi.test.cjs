const { appPath } = require('./_paths.cjs')
const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/telafi.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const out={}
new Function('exports',code)(out)
const {telafiRight,telafiPlan,telafiCredit,telafiOrigin,telafiNote}=out
const now=Date.parse('2026-12-18T12:00:00Z')
const base={status:'\u00d6deme Bekliyor',noShowMarkedAt:'2026-12-18T10:00:00Z',total_price:500}
// Customer-owned normal paid root of a chain (full row); replacements have no right without it.
const root={id:10,user:{id:71},status:'Onayland\u0131',payment_status:'paid',total_price:500,paymentMethod:'wallet',noshow_transfer_credit:350,noshow_chain_id:'c1'}
test('no show fallback and same service',()=>{const r=telafiRight(base,now);assert.equal(r.amount,500);assert.equal(r.all,false);assert.equal(r.deadline,Date.parse('2026-12-19T10:00:00Z'))})
test('used, replaced, refunded and expired rights excluded',()=>{for(const patch of [{free_rebook_used:true},{replacedByAppointment:{data:{id:3}}},{noshow_refund_status:'requested'},{free_rebook_deadline:'2026-12-17'}])assert.equal(telafiRight({...base,...patch},now),null)})
test('null relation does not consume right',()=>assert.ok(telafiRight({...base,replacedByAppointment:{data:null}},now)))
test('failed replacement transfers stamped credit',()=>{const r=telafiRight({status:'Reddedildi',isNoShowReplacement:true,cancelledBy:'service',free_rebook_deadline:'2026-12-19T10:00:00Z',noshow_transfer_eligible:true,noshow_transfer_credit:350},now,root);assert.equal(r.all,true);assert.equal(r.amount,350)})
test('service-only failure and user cancellation cannot transfer',()=>{const a={status:'Reddedildi',isNoShowReplacement:true,cancelledBy:'service',cancelledAt:base.noShowMarkedAt,noshow_transfer_eligible:true};assert.equal(telafiRight({...a,noshow_service_only:true},now),null);assert.equal(telafiRight({...a,cancelledBy:'user'},now),null)})

const items=[{serviceKey:'dis_yikama',serviceName:'D\u0131\u015f Y\u0131kama',price:300},{serviceKey:'ic_temizlik',serviceName:'\u0130\u00e7 Temizlik',price:200}]
const noShow={...base,id:10,paymentMethod:'card',service:{data:{id:7,attributes:{name:'Servis'}}},vehicle:{data:{id:4}},selected_services:items}
const pick=(patch)=>({serviceId:7,vehicleId:4,keys:['dis_yikama','ic_temizlik'],net:500,campaign:false,...patch})
// Rejected replacement with the root's stamped deadline (cancelledAt alone grants nothing).
const failed={id:11,status:'Reddedildi',isNoShowReplacement:true,cancelledBy:'service',cancelledAt:base.noShowMarkedAt,free_rebook_deadline:'2026-12-25T10:00:00Z',noshow_transfer_eligible:true,noshow_transfer_credit:350,total_price:0,service:{id:7},vehicle:{id:4},selected_services:items,createdFromAppointment:{data:{id:10,attributes:{paymentMethod:'wallet',total_price:500}}}}
const late={id:12,status:'\u0130ptal',cancelledBy:'user',cancelChoice:'free_rebooking',cancelledAt:'2026-12-18T10:00:00Z',free_rebook_deadline:'2026-12-25T10:00:00Z',refundPercentage:0,total_price:500,paymentMethod:'card',matchedDate:[{date:'2026-12-18',timeSlot:'14:00-15:00'}],service:{id:7},vehicle:{id:4},selected_services:items}
const chain={...failed,noshow_chain_id:'c1',user:{id:71}}

test('right exposes service, keys, credit and list value',()=>{const r=telafiRight(noShow,now);assert.equal(r.serviceId,7);assert.deepEqual(r.keys,['dis_yikama','ic_temizlik']);assert.equal(r.credit,500);assert.equal(r.value,500);assert.equal(r.source,'noshow')})
test('no-show same set is free and sends no price action',()=>{const p=telafiPlan(noShow,pick({keys:['ic_temizlik','dis_yikama'],vehicleId:9}),now);assert.equal(p.scenario,'noshow');assert.equal(p.free,true);assert.equal(p.payable,0);assert.equal(p.paymentMethod,'card');assert.deepEqual(p.payload,{freeRebookFromId:10,noshow_free_services:['dis_yikama','ic_temizlik'],noShowAppointmentId:10,total_price:0})})
test('no-show cheaper set keeps the remainder as wallet credit even for card',()=>{const p=telafiPlan(noShow,pick({keys:['dis_yikama'],net:300}),now);assert.equal(p.free,false);assert.equal(p.diff,200);assert.deepEqual(p.payload,{freeRebookFromId:10,noshow_discount:300,priceDiffAction:'refund_wallet',total_price:0})})
test('no-show equal priced different set uses credit without action',()=>{const p=telafiPlan(noShow,pick({keys:['motor_yikama'],net:500}),now);assert.equal(p.payload.priceDiffAction,'none');assert.equal(p.payload.noshow_discount,500)})
test('more expensive set is blocked until difference payment exists',()=>{const p=telafiPlan(noShow,pick({keys:['dis_yikama','ic_temizlik','motor_yikama'],net:650}),now);assert.match(p.error,/Fark \u00f6demesi/)})
test('no-show right stays on its own business and rejects campaigns',()=>{assert.match(telafiPlan(noShow,pick({serviceId:8}),now).error,/yaln\u0131z randevu ald\u0131\u011f\u0131n\u0131z serviste/);assert.match(telafiPlan(noShow,pick({campaign:true}),now).error,/kampanya/)})
test('expired, used and foreign-state origins are rejected',()=>{assert.ok(telafiPlan({...noShow,free_rebook_used:true},pick(),now).error);assert.ok(telafiPlan({...noShow,free_rebook_deadline:'2026-12-18T11:00:00Z'},pick(),now).error);assert.ok(telafiPlan({...noShow,status:'Tamamland\u0131',noShowMarkedAt:null},pick(),now).error)})
test('stamped service-only failure credit replaces the paid total',()=>{const a={...noShow,noshow_service_only:true,noshow_service_failure:true,noshow_transfer_credit:120};assert.equal(telafiOrigin(a).amount,120);const p=telafiPlan(a,pick({keys:['dis_yikama'],net:100}),now);assert.equal(p.credit,120);assert.equal(p.diff,20)})
test('failed replacement moves stamped credit to another business',()=>{assert.equal(telafiCredit(failed,root).amount,350);const p=telafiPlan(failed,pick({serviceId:8,vehicleId:9,keys:['dis_yikama'],net:300}),now,root);assert.equal(p.scenario,'noshow_service_free');assert.equal(p.locked,false);assert.equal(p.paymentMethod,'wallet');assert.deepEqual(p.payload,{freeRebookFromId:11,noshow_discount:300,priceDiffAction:'refund_wallet',total_price:0})})
// appointment.js 1297-1324: with the chain transfer open the set and vehicle are free even at the same business.
test('transfer-open child may change set and vehicle at the same business',()=>{const p=telafiPlan(failed,pick({net:350}),now,root);assert.equal(p.locked,false);assert.deepEqual(p.payload,{freeRebookFromId:11,noshow_discount:350,priceDiffAction:'none',total_price:0})
  const changed=telafiPlan(failed,pick({keys:['dis_yikama'],net:300,vehicleId:9}),now,root);assert.equal(changed.free,false);assert.equal(changed.diff,50);assert.equal(changed.payable,0);assert.deepEqual(changed.payload,{freeRebookFromId:11,noshow_discount:300,priceDiffAction:'refund_wallet',total_price:0})
  // Non-transfer restrictions stay: service lock without eligibility, campaigns, price gap.
  assert.match(telafiPlan({...failed,noshow_transfer_eligible:false},pick({serviceId:8}),now,root).error,/yaln\u0131z randevu ald\u0131\u011f\u0131n\u0131z serviste/)
  assert.match(telafiPlan(failed,pick({campaign:true,net:300}),now,root).error,/kampanya/)
  assert.match(telafiPlan(failed,pick({net:650}),now,root).error,/Fark \u00f6demesi/)})
test('credit without a verifiable root fails closed; root formula is stamped or total minus guarantee',()=>{
  assert.equal(telafiCredit(failed).amount,0)
  // No eligible root → no right at all, not merely a missing credit.
  assert.equal(telafiRight(failed,now),null)
  assert.match(telafiPlan(failed,pick({net:300}),now).error,/s\u00fcresi dolmu\u015f/)
  assert.equal(telafiCredit({...failed,noshow_transfer_credit:0},{...root,noshow_transfer_credit:0,total_price:500}).amount,500)
  assert.equal(telafiCredit(failed,{...root,noshow_transfer_credit:0,total_price:500,is_guaranteed:true,depozito_amount:100}).amount,400)
  assert.equal(telafiCredit(failed,{...root,noshow_transfer_credit:0,total_price:500,noshow_service_only:true,noshow_service_failure:true}).amount,0)
  assert.equal(out.telafiRootCredit(null),0)
})
test('root is matched by parent id and chain id among customer rows only',()=>{
  assert.equal(out.telafiRoot(chain,[root]).id,10)
  assert.equal(out.telafiRoot(chain,[{...root,noshow_chain_id:'c2'}]),null)
  assert.equal(out.telafiRoot(chain,[]),null)
  // A missing parent link is never patched from the chain id.
  assert.equal(out.telafiRoot({...chain,createdFromAppointment:{data:{id:99}}},[root,{id:9,noshow_chain_id:'c1'}]),null)
  assert.equal(telafiRight(chain,now,root).credit,350)
})
test('transfer stays closed without eligibility',()=>assert.match(telafiPlan({...failed,noshow_transfer_eligible:false},pick({serviceId:8,net:300}),now,root).error,/yaln\u0131z randevu ald\u0131\u011f\u0131n\u0131z serviste/))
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
  const preview=(a,selection,r)=>{
    const plan=telafiPlan(a,selection,now,r)
    assert.ok(!plan.error)
    const right={scenario:plan.scenario,credit:plan.credit,keys:telafiRight(a,now,r).keys}
    const shown=out.telafiPreview(right,selection.keys,selection.net)
    assert.equal(shown.payable,plan.payable)
    assert.equal(shown.free,plan.free)
    assert.equal(shown.savings,selection.net-plan.payable)
  }
  preview(noShow,pick({keys:['ic_temizlik','dis_yikama'],net:700}))
  preview({...noShow,total_price:320},pick({keys:['motor_yikama'],net:300}))
  preview(failed,pick({serviceId:9,net:300}),root)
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
  const base={...failed,payment_status:'paid',paymentMethod:'card',total_price:500}
  const plan=telafiPlan(base,{...alternative,net:300},now,root)
  assert.equal(telafiRight(base,now,root).source,'telafi_red')
  assert.equal(plan.scenario,'noshow_service_free')
  assert.equal(plan.payload.priceDiffAction,'refund_wallet')
  assert.ok(telafiPlan({...base,noshow_transfer_eligible:false},alternative,now,root).error)
  assert.equal(telafiRight({...base,noshow_service_only:true},now,root),null)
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
test('reopened transfer root with refund_status unavailable needs explicit reopening evidence',()=>{
  const reopened={...ordinary,refund_status:'unavailable',noshow_transfer_eligible:true}
  const right=telafiRight(reopened,now,root)
  assert.ok(right)
  assert.equal(right.source,'servis_iptal')
  const plan=telafiPlan(reopened,{...alternative,net:300},now,root)
  assert.equal(plan.scenario,'other')
  for(const patch of [{noshow_transfer_eligible:false},{noshow_transfer_eligible:true,free_rebook_used:true},{noshow_transfer_eligible:true,replacedByAppointment:{data:{id:3}}},{noshow_transfer_eligible:true,cancelledBy:'user'},{noshow_transfer_eligible:true,refund_status:'requested'},{noshow_transfer_eligible:true,refund_status:'completed'},{noshow_transfer_eligible:true,free_rebook_deadline:'2026-12-18T10:00:00Z'},{noshow_transfer_eligible:true,is_no_show_replacement:true},{noshow_transfer_eligible:true,payment_status:'pending'}])
    assert.equal(telafiRight({...reopened,...patch},now,root),null,JSON.stringify(patch))
})
test('only a normal paid customer root underpins a transfer',()=>{
  assert.equal(out.telafiRoot(chain,[root]).id,10)
  const blocked=[
    {...root,status:'\u00d6deme Bekliyor',noShowMarkedAt:'2026-12-18T10:00:00Z'}, // no-show marked root
    {...root,status:'Kullan\u0131c\u0131 Gelmedi',noShowMarkedAt:'2026-12-18T10:00:00Z'},
    {...root,payment_status:'no_show_pending'},
    {...root,status:'\u0130ptal',cancelledBy:'user',cancelChoice:'free_rebooking',free_rebook_deadline:'2026-12-25T10:00:00Z'},
    {...root,user:{id:99}}, // someone else's root
  ]
  for(const bad of blocked){
    assert.equal(out.telafiRoot(chain,[bad]),null,JSON.stringify(bad))
    assert.equal(telafiCredit(failed,out.telafiRoot(chain,[bad])).amount,0)
    assert.equal(telafiRight(failed,now,out.telafiRoot(chain,[bad])),null)
    assert.match(telafiPlan(failed,pick({net:300}),now,out.telafiRoot(chain,[bad])).error,/s\u00fcresi dolmu\u015f/)
  }
  // Missing root: no privilege.
  assert.equal(out.telafiRoot(chain,[]),null)
  assert.equal(telafiRight(failed,now,null),null)
  assert.match(telafiPlan(failed,pick({net:300}),now,null).error,/s\u00fcresi dolmu\u015f/)
  // A replacement root inside the chain (no-show marked, but itself a replacement) stays eligible.
  assert.equal(out.telafiRoot(chain,[{...root,status:'\u00d6deme Bekliyor',noShowMarkedAt:'2026-12-18T10:00:00Z',isNoShowReplacement:true}]).id,10)
})
test('refund requested or completed closes every scenario (appointment.js 1244)',()=>{
  for(const origin of [noShow, chain, late, ordinary])
    for(const refund_status of ['requested','completed']){
      assert.equal(telafiRight({...origin,refund_status},now,root),null,JSON.stringify([origin.id,refund_status]))
      assert.match(telafiPlan({...origin,refund_status},pick({net:300}),now,root).error,/s\u00fcresi dolmu\u015f/)
    }
  // null and eligible stay open; the reopened 'unavailable' root keeps its own evidence rule.
  assert.ok(telafiRight({...noShow,refund_status:null},now,root))
  assert.ok(telafiRight(ordinary,now,root))
})
test('an active free replacement of the same customer blocks new no-show and chain requests',()=>{
  const active=['Beklemede','Tarih Belirlendi','Onaylandı','\u0130\u015flem Ba\u015flad\u0131','Ara\u00e7 Haz\u0131r']
  const other={id:500,user:{id:71},isNoShowReplacement:true,selected_services:items}
  const owned={...noShow,user:{id:71}}
  for(const status of active){
    const rows=[{...other,status},root]
    for(const origin of [owned,chain]){
      assert.equal(telafiRight(origin,now,root,rows),null,status)
      assert.match(telafiPlan(origin,pick({net:300}),now,root,rows).error,/s\u00fcresi dolmu\u015f/)
    }
    // Ordinary service cancellation and late cancel are not no-show scenarios upstream.
    assert.ok(telafiRight(ordinary,now,undefined,rows),status)
    assert.ok(telafiRight(late,now,undefined,rows),status)
  }
  // Inactive, non-replacement, foreign or the row itself never block.
  for(const row of [
    ...['Tamamland\u0131','\u0130ptal','Reddedildi','Kullan\u0131c\u0131 Gelmedi','\u00d6deme Bekliyor'].map(status=>({...other,status})),
    {...other,status:'Onayland\u0131',isNoShowReplacement:false},
    {...other,status:'Onayland\u0131',user:{id:99}},
  ])
    for(const origin of [owned,chain])
      assert.ok(telafiRight(origin,now,root,[row]),JSON.stringify(row))
  // The origin's own row (id match) never counts as another active replacement.
  for(const origin of [owned,chain])
    assert.ok(telafiRight(origin,now,root,[{...origin,status:'Onayland\u0131'}]))
  assert.ok(telafiRight(noShow,now,root)) // no rows: nothing to verify
})

test('a failed replacement without any deadline has no right and cannot be submitted',()=>{
  const a={id:22,status:'Reddedildi',isNoShowReplacement:true,cancelledBy:'service',noshow_transfer_eligible:true,noshow_transfer_credit:300}
  for(const patch of [{},{cancelledAt:null},{cancelledAt:''},{cancelledAt:'not a date'},{noShowPaymentDeadline:'broken'},{noShowPaymentDeadline:0},{free_rebook_deadline:'broken'},{free_rebook_deadline:0}])
    assert.equal(telafiRight({...a,...patch},now),null,JSON.stringify(patch))
  assert.match(telafiPlan(a,{...alternative,net:300},now).error,/s\u00fcresi dolmu\u015f/)
  assert.equal(telafiRight(a,now,root),null)
  // appointment.js 1251-1265: a rejected replacement never falls back to cancelledAt + 24h.
  assert.equal(telafiRight({...a,cancelledAt:base.noShowMarkedAt},now),null)
  // noShowMarkedAt + 24h is still an effective deadline for a replacement.
  assert.equal(telafiRight({...a,noShowMarkedAt:'2026-12-18T10:00:00Z'},now,root).deadline,Date.parse('2026-12-19T10:00:00Z'))
  // Non-replacement rows keep the legacy cancelledAt fallback.
  assert.equal(telafiRight({...late,free_rebook_deadline:null},now),null)
  assert.equal(out.telafiDeadline({...late,free_rebook_deadline:null}),Date.parse('2026-12-19T10:00:00Z'))
})

test('remaining time comes from the explicit deadline, free rebooking first',()=>{
  const a={...failed,cancelledAt:null,free_rebook_deadline:'2026-12-22T10:00:00Z',noShowPaymentDeadline:'2026-12-20T10:00:00Z'}
  assert.equal(telafiRight(a,now,root).deadline,Date.parse('2026-12-22T10:00:00Z'))
  assert.equal(telafiRight({...a,free_rebook_deadline:null},now,root).deadline,Date.parse('2026-12-20T10:00:00Z'))
  assert.equal(telafiRight(a,Date.parse('2026-12-19T10:00:00Z'),root).deadline-Date.parse('2026-12-19T10:00:00Z'),3*86400000)
})

test('the right ends exactly at its deadline',()=>{
  const end=Date.parse('2026-12-20T10:00:00Z')
  const a={...failed,cancelledAt:null,free_rebook_deadline:'2026-12-20T10:00:00Z'}
  assert.ok(telafiRight(a,end-1,root))
  assert.equal(telafiRight(a,end,root),null)
  assert.ok(telafiPlan(a,{...alternative,net:300},end-1,root).payload)
  assert.match(telafiPlan(a,{...alternative,net:300},end,root).error,/s\u00fcresi dolmu\u015f/)
})

test('invalid explicit values never fall back to a cancelledAt right',()=>{
  for(const patch of [{free_rebook_deadline:'broken'},{free_rebook_deadline:null,noShowPaymentDeadline:'broken'},{free_rebook_deadline:null,noShowPaymentDeadline:0},{free_rebook_deadline:null,noShowPaymentDeadline:'2026-13-45'},{free_rebook_deadline:'broken',noShowPaymentDeadline:'2026-12-25T10:00:00Z'},{free_rebook_deadline:0,noShowPaymentDeadline:'2026-12-25T10:00:00Z'}])
    assert.equal(telafiRight({...failed,...patch},now),null,JSON.stringify(patch))
  // A valid primary wins even when the secondary is unusable.
  const primary={...failed,cancelledAt:null,free_rebook_deadline:'2026-12-22T10:00:00Z',noShowPaymentDeadline:'broken'}
  assert.equal(telafiRight(primary,now,root).deadline,Date.parse('2026-12-22T10:00:00Z'))
})

// randevu/page.tsx: the no-rebook /api/user/telafi read runs for every signed-in normal booking whatever the type
// (mobile CarWashAppointment: not in the right flow → aktifUcretsizHakBul()); the rebook read (?id=) is ungated too.
test('normal-flow telafi read is gated on rebook and jwt only (no wash flag or type), rebook read is not',()=>{
  const src=require('fs').readFileSync(appPath('randevu/page.tsx'),'utf8')
  const normal=src.match(/setActiveRight\(null\)\s*\n(?:\s*\/\/[^\n]*\n)?\s*if \(([^)]*)\) return[\s\S]*?api\('\/api\/user\/telafi', 'GET'[\s\S]*?\}, \[([^\]]*)\]\)/)
  assert.ok(normal,'normal-flow telafi effect not found')
  assert.equal(normal[1],'rebook || !jwt')
  assert.equal(normal[2],'readSignal, rebook, jwt')
  const rebook=src.match(/if \(([^)]*)\) return\s*\n\s*let live = true\s*\n\s*function returnToAppointment\(\)[\s\S]*?api\('\/api\/user\/telafi\?id='/)
  assert.ok(rebook,'rebook telafi effect not found')
  assert.doesNotMatch(rebook[1],/wash/)
})
