const { appPath, srcPath } = require('./_paths.cjs')
// Run from web2 with node --test scripts/mobile-booking.test.cjs
const test = require('node:test'),
  assert = require('node:assert/strict'),
  ts = require('typescript'),
  fs = require('node:fs')
function read(file) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const exports = {}
  const resolve = (k) =>
    k === '@/lib/rate-limit'
      ? { rateLimit: async () => null }
      : k.startsWith('@/')
        ? read(srcPath('src/' + k.slice(2) + '.ts'))
        : require(k)
  new Function('exports', 'require', 'fetch', code)(exports, resolve, mocked)
  return exports
}
let pendingRows, washStatus, flags, sent, closed, created, mode, hours, always, rewards, eligible, walletOnly
async function mocked(url, options) {
  const p = new URL(url).pathname.replace(/^\/api\//, '')
  const replies = {
    'users/me': { id: 1 },
    'platform-loyalty/my-status': {data:{availableRewards:rewards}},
    vehicles: { data: [{ id: 2 }, { id: 6 }] },
    'services/7': {
      data: {
        attributes: {
          is_insured: true,
          yalniz_cuzdan: walletOnly,
          is_platform_loyalty_eligible: eligible,
          working_hours: hours,
          is_open_24_7: always,
          ...flags,
          car_wash_pricing: {
            dis_yikama: { otomobil: { active: true, price: 300, duration: 30 } },
            ic_dis_yikama: { otomobil: { active: true, price: 500, duration: 60 } },
            motor_yikama: { otomobil: { active: true, price: 200, duration: 30 } },
          },
        },
      },
    },
    'app-config': { features: { paymentMode: mode } },
    'service-user-wash-counts/my-status/7': {data:washStatus},
    'wash-home-campaigns/grouped': {data:[{campaigns:[
      {id:70,service:{id:7},campaign_type:'happy_hours',discount_type:'percentage',discount_value:20,happy_hours_start:'10:15',happy_hours_end:'12:00'},
      {id:71,service:{id:7},campaign_type:'first_wash',discount_type:'percentage',discount_value:20},
      {id:72,service:{id:7},campaign_type:'loyalty',discount_type:'percentage',discount_value:20},
      {
      id:52,service:{id:7},campaign_type:'happy_hours',discount_type:'percentage',
      discount_value:20,applicable_car_wash_services:['ic_dis_yikama'],
    }]}]},
    'saat-kapatmalari/servis/7': { data: closed },
    'payment/initialize-card': {
      success: true,
      pendingPaymentId: 55,
      paymentData: { redirectUrl: 'https://example.org/pay' },
    },
    appointments: !options.body && url.includes('filters[$or]') ? pendingRows : created,
  }
  if (options.body) sent = { path: p, body: JSON.parse(options.body) }
  if (!Object.hasOwn(replies, p)) throw Error('Unexpected request ' + p)
  return Response.json(replies[p])
}
const { POST } = read(appPath('api/randevu-talebi/route.ts'))
const { discount, grid, slot, preferences, happy, happyNotice } = read('src/lib/wash.ts')
const input = {
  userId: 1,
  jwt: 'mock',
  phone: 'demo',
  vehicle_id: 6,
  service_id: 7,
  wash: true,
  contract: true,
  appointment_date: '2099-03-10',
  appointment_time: '11:00',
  keys: ['ic_dis_yikama'],
  vehicle_body_type: 'otomobil',
  total_price: 500,
  method: 'card',
  mode: 'enabled',
}
async function book(changes = {}) {
  const response = await POST({ json: async () => ({ ...input, ...changes }) })
  return response.json()
}
test.beforeEach(() => {
  sent = null
  rewards = 1
  eligible = true
  washStatus = null
  flags = {}
  walletOnly = false
  closed = []
  pendingRows = { data: [] }
  created = { id: 123 }
  mode = 'enabled'
  hours = undefined
  always = undefined
})
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const week = (day, other = day) =>
  Object.fromEntries(
    DAYS.map((k, i) => [k, i === new Date('2099-03-10T12:00:00Z').getUTCDay() ? day : other]),
  )
const shift = (open, close, closed = false) => ({ open, close, closed })
test('card requires verified payment before showing success', async () => {
  const r = await book()
  assert.equal(r.pending, 55)
  assert.ok(!r.success)
  const p = sent.body.appointment_payload
  assert.equal(p.vehicle, 6)
  assert.equal(p.preferredDateTime, '2099-03-10T11:00:00+03:00')
  assert.equal(p.matchedDate[0].timeSlot, '11:00-12:00')
})
test('reject missing session, wrong vehicle, changed amount and missing consent', async () => {
  for (const change of [
    { jwt: '' },
    { vehicle_id: 777 },
    { total_price: 1 },
    { contract: false },
    { userId: 4 },
  ]) {
    assert.equal((await book(change)).success, false)
    assert.equal(sent, null)
  }
})
test('wallet-only business rejects card even when the client sends a stale flag', async () => {
  walletOnly = true
  assert.match((await book({ yalniz_cuzdan: false })).error, /Cüzdanı/)
  assert.equal(sent, null)
  assert.equal((await book({ method: 'wallet' })).id, 123)
  assert.equal(sent.path, 'appointments')
  assert.equal(sent.body.data.paymentMethod, 'wallet')
  assert.equal(sent.body.data.wallet_discount, 0)
  assert.equal(sent.body.data.total_price, 500)
  mode = 'lead_gen'
  assert.equal((await book({ mode })).id, 123)
  assert.equal(sent.body.data.paymentMethod, null)
})
test('missing or invalid payment choice cannot silently spend wallet credit', async () => {
  for (const method of [undefined, null, '', 'cash']) {
    assert.match((await book({ method })).error, /Ödeme yöntemi/)
    assert.equal(sent, null)
  }
})
test('example, closed and unscheduled businesses stop before vehicle or payment writes', async () => {
  for (const [state, message] of [
    [{ ornek_isletme: true }, /örnek işletmedir/],
    [{ available: false }, /kabul etmiyor/],
    [{ working_hours: null }, /çalışma saatlerini/],
  ]) {
    flags = state
    for (const method of ['card', 'wallet']) {
      const result = await book({ method, vehicle_id: null, brand: 'A', model: 'B', year: 2020, fuelType: 'Benzin', plate: 'NEW' })
      assert.match(result.error, message)
      assert.equal(sent, null)
    }
  }
  flags = { working_hours: null, is_open_24_7: true }
  assert.equal((await book()).pending, 55)
})
test('first wash checks personal offer, current price, eligible services and pending appointments', async () => {
  const selection = {campaign:71,total_price:450}
  const offer = {id:71,discount_type:'fixed_amount',discount_value:50,applicable_services:['ic_dis_yikama']}
  pendingRows = {data:[]}
  for (const status of [null, {firstWashCampaigns:[]}, {firstWashCampaigns:[{id:99}]},
    {firstWashCampaigns:[offer],is_first_wash_used:true}]) {
    washStatus = status
    assert.match((await book(selection)).error, /kampanyayı/)
    assert.equal(sent,null)
  }
  washStatus = {firstWashCampaigns:[offer]}
  for (const status of ['Beklemede','Onaylandı']) {
    pendingRows = {data:[{attributes:{status,campaign_type_applied:'first_wash',service:{data:{id:7}}}}]}
    assert.match((await book(selection)).error, /kampanyayı/)
    assert.equal(sent,null)
  }
  pendingRows = [{status:'Onaylandı',campaign_type_applied:'first_wash',service:8},
    {status:'İptal',campaign_type_applied:'first_wash',service:7}]
  assert.ok((await book({...selection,keys:['motor_yikama'],total_price:150})).error)
  assert.equal(sent,null)
  assert.equal((await book(selection)).pending,55)
  assert.equal(sent.body.appointment_payload.discount_amount,50)
})
test('loyalty requires the exact personal campaign and an unused reward even at a milestone', async () => {
  const selection = {campaign:72,total_price:400}
  for (const [id, washes, earned, used, eligible] of [
    [99,4,1,0,false],[72,3,1,1,false],[72,0,0,0,false],[72,4,1,1,false],[72,2,1,0,true],[72,4,2,1,true]
  ]) {
    sent = null
    washStatus = {loyaltyCampaign:{id,loyalty_wash_count:4},total_washes:washes,
      loyalty_rewards_earned:earned,loyalty_rewards_used:used}
    assert.equal((await book(selection)).pending === 55,eligible)
    assert.equal(!!sent,eligible)
  }
})
test('three pending appointments stop both payment methods before vehicle creation', async () => {
  pendingRows = {data:[{status:'Beklemede'}, {attributes:{status:'Beklemede'}}, {status:'Beklemede'}]}
  for (const method of ['card','wallet']) {
    const r = await book({method,vehicle_id:null,brand:'A',model:'B',plate:'NEW',year:2025,fuelType:'Benzin'})
    assert.match(r.error, /en fazla 3 bekleyen/)
    assert.equal(sent,null)
  }
  pendingRows = [{status:'Beklemede'}, {status:'Beklemede'}, {status:'Onaylandı'}, {status:'İptal'}]
  assert.equal((await book()).pending,55)
})
test('invalid appointment list cannot initiate a charge', async () => {
  pendingRows = {data:null}
  assert.match((await book()).error,/doğrulanamadı/)
  assert.equal(sent,null)
})
test('wallet requires saved appointment', async () => {
  assert.equal((await book({ method: 'wallet' })).id, 123)
  assert.equal(sent.body.data.paymentMethod, 'wallet')
  created = {}
  assert.equal((await book({ method: 'wallet' })).success, false)
})
test('closed interval overlaps', async () => {
  closed = [{ tarih: input.appointment_date, baslangic: '11:30', bitis: '13:00' }]
  assert.equal((await book()).success, false)
  assert.equal(sent, null)
})
test('lead generation never opens card', async () => {
  mode = 'lead_gen'
  assert.equal((await book({ mode })).id, 123)
  assert.equal(sent.body.data.paymentMethod, null)
})
test('overnight slots wrap end labels and reject blocks across midnight', async () => {
  hours = week(shift('22:00','01:00'))
  assert.deepEqual(grid({working_hours:hours},input.appointment_date,60,0),['22:00','22:30','23:00','23:30','00:00'])
  assert.equal((await book({appointment_time:'23:30'})).pending,55)
  assert.equal(sent.body.appointment_payload.matchedDate[0].timeSlot,'23:30-00:30')
  sent = null
  for (const block of [
    {tarih:'2099-03-10',baslangic:'23:45:00',bitis:'00:10:00'},
    {tarih:'2099-03-11',baslangic:'00:15',bitis:'00:45'}
  ]) {
    closed=[block]
    assert.match((await book({appointment_time:'23:30'})).error,/kapalı/)
    assert.equal(sent,null)
  }
})
test('happy hours fit the entire service and support night windows', () => {
  const c={campaign_type:'happy_hours',happy_hours_start:'22:00',happy_hours_end:'02:00'}
  const date=input.appointment_date
  const service={is_open_24_7:true}
  assert.ok(happy(c,date,'01:00'))
  assert.ok(happy(c,date,'22:30'))
  assert.equal(happy(c,date,'14:00'),false)
  assert.deepEqual(grid(service,date,60,0,c),['00:00','00:30','01:00','22:00','22:30','23:00'])
  c.happy_hours_start='10:15'
  c.happy_hours_end='12:00'
  assert.deepEqual(grid(service,date,60,0,c),['10:15','10:45'])
  assert.throws(()=>preferences([{date,time:'10:15'},{date,time:'11:15'}],60,service,0,c),/Fırsat Saati/)
  c.happy_hours_days=['sunday']
  assert.deepEqual(grid(service,date,60,0,c),[])
})
test('campaign hours, cap and eligible services', () => {
  const c = {
    campaign_type: 'happy_hours',
    discount_type: 'percentage',
    discount_value: 20,
    happy_hours_start: '10:00',
    happy_hours_end: '12:00',
    max_discount_amount: 60,
  }
  const savings = (time) =>
    discount(c, [{ price: 500, serviceKey: 'ic_dis_yikama' }], 'otomobil', '2099-03-10', time)
  assert.equal(savings('11:00'), 60)
  assert.equal(savings('13:00'), 0)
  c.applicable_car_wash_services = ['dis_yikama']
  assert.equal(savings('11:00'), 0)
})

test('preserve all 12 statuses and unknown values across flat and Strapi v4 responses', async () => {
  const { GET } = read(appPath('api/user/appointments/route.ts'))
  const states = [
    'Tarih Belirlendi',
    'Ön Onaylı',
    'Beklemede',
    'Onaylandı',
    'İşlem Başladı',
    'Araç Hazır',
    'Tamamlama Bekleniyor',
    'Reddedildi',
    'Tamamlandı',
    'İptal',
    'Kullanıcı Gelmedi',
    'Ödeme Bekliyor',
    'Future status',
  ]
  created = states.map((status, id) =>
    id % 2
      ? { id, status, service: { id: 7, name: 'Demo' } }
      : { id, attributes: { status, service: { data: { id: 7, attributes: { name: 'Demo' } } } } },
  )
  const r = await GET(
    new Request('http://localhost/api/user/appointments', {
      headers: { Authorization: 'Bearer mock' },
    }),
  )
  const { data } = await r.json()
  assert.deepEqual(
    data.map((a) => a.status),
    states,
  )
  assert.ok(data.every((a) => a.serviceId === 7 && a.serviceName === 'Demo'))
})
test('package overlap is rejected before charging', async () => {
  assert.equal((await book({ keys: ['ic_dis_yikama', 'ic_temizlik'] })).success, false)
  assert.equal(sent, null)
})
test('catalog maps Turkish slugs and vehicle types', () => {
  const { keyOf, vehicleKind } = read('src/lib/washCatalog.ts')
  assert.equal(keyOf('i-c-dis-yikama'), 'ic_dis_yikama')
  assert.equal(keyOf('tavan-doseme-temizligi'), 'tavan_doseme')
  assert.equal(vehicleKind('Tiguan'), 'suv')
})
test('a pending payment never authorizes a service settings request without login', async () => {
  const { PUT } = read(appPath('api/mobil/route.ts'))
  const request = {
    nextUrl: new URL('http://localhost/api/mobil?path=services/7'),
    method: 'PUT',
    headers: new Headers(),
  }
  assert.equal((await PUT(request)).status, 401)
  assert.equal(sent, null)
})
test('time grid starts at opening in 30 minute steps and ends by closing', () => {
  const business = { working_hours: week(shift('09:30:00.000', '12:00:00.000')) }
  assert.deepEqual(grid(business, '2099-03-10', 60, 0), ['09:30', '10:00', '10:30', '11:00'])
  assert.deepEqual(grid(business, '2099-03-10', 150, 0), ['09:30'])
  assert.deepEqual(grid(business, '2099-03-10', 151, 0), [])
  assert.deepEqual(grid(business, '2099-03-10', 0, 0).at(-1), '11:30')
})
test('closed day, missing hours and 24/7 follow the mobile rules', () => {
  const closedToday = { working_hours: week(shift('09:00', '18:00', true), shift('09:00', '18:00')) }
  assert.deepEqual(grid(closedToday, '2099-03-10', 30, 0), [])
  assert.equal(grid(closedToday, '2099-03-11', 30, 0)[0], '09:00')
  const fallback = grid({}, '2099-03-10', 60, 0)
  assert.equal(fallback[0], '09:00')
  assert.equal(fallback.at(-1), '17:00')
  assert.deepEqual(grid(undefined, '2099-03-10', 60, 0), fallback)
  const nonstop = grid({ is_open_24_7: true }, '2099-03-10', 30, 0)
  assert.equal(nonstop[0], '00:00')
  assert.equal(nonstop.at(-1), '23:30')
  const listed = { is_open_24_7: true, working_hours: week(shift('10:00', '12:00')) }
  assert.deepEqual(grid(listed, '2099-03-10', 60, 0), ['10:00', '10:30', '11:00'])
  assert.equal(grid({ working_hours: week(shift('20:00', '00:00')) }, '2099-03-10', 60, 0).at(-1), '23:00')
  assert.deepEqual(grid({}, 'bad', 60, 0), [])
})
test('today needs 60 minutes of lead time in Istanbul time', () => {
  const now = Date.parse('2099-03-10T10:10:00+03:00')
  assert.equal(grid({}, '2099-03-10', 60, now)[0], '11:30')
  assert.equal(grid({}, '2099-03-10', 60, Date.parse('2099-03-10T10:00:00+03:00'))[0], '11:00')
  assert.equal(grid({}, '2099-03-11', 60, now)[0], '09:00')
  const lateUtc = Date.parse('2099-03-09T22:30:00Z')
  assert.equal(grid({ is_open_24_7: true }, '2099-03-10', 30, lateUtc)[0], '02:30')
  assert.deepEqual(grid({}, '2099-03-10', 60, Date.parse('2099-03-10T16:30:00+03:00')), [])
})
test('slot rejects times outside the grid', () => {
  const business = { working_hours: week(shift('09:00', '18:00')) }
  const now = Date.parse('2099-03-10T08:30:00+03:00')
  assert.deepEqual(slot('2099-03-10', '11:00', 60, business, now), {
    date: '2099-03-10',
    time: '11:00',
    start: '2099-03-10T11:00:00+03:00',
    end: '12:00',
  })
  for (const time of ['11:15', '08:30', '09:00', '17:30', '18:00'])
    assert.throws(() => slot('2099-03-10', time, 60, business, now))
  assert.equal(slot('2099-03-10', '09:30', 60, business, now).end, '10:30')
  assert.equal(slot('2099-03-10', '17:00', 60, business, now).end, '18:00')
  assert.throws(() => slot('2099-03-10', '11:00', 60, { working_hours: week(shift('09:00', '18:00', true)) }, now))
})
test('up to three unique preferences are validated together', () => {
  const list = [
    { date: '2099-03-10', time: '11:00' },
    { date: '2099-03-10', time: '14:30' },
    { date: '2099-03-11', time: '09:00' },
  ]
  assert.deepEqual(
    preferences(list, 60, {}, 0).map((p) => p.time + '-' + p.end),
    ['11:00-12:00', '14:30-15:30', '09:00-10:00'],
  )
  assert.throws(() => preferences([], 60, {}, 0), /en az bir/)
  assert.throws(() => preferences([...list, { date: '2099-03-12', time: '09:00' }], 60, {}, 0), /En fazla 3/)
  assert.throws(() => preferences([list[0], list[0]], 60, {}, 0), /zaten seçili/)
  assert.throws(() => preferences([list[0], { date: '2099-03-11', time: '09:15' }], 60, {}, 0))
  assert.throws(() => preferences([list[0], null], 60, {}, 0))
})
test('booking sends every preference like the mobile app', async () => {
  const alternatives = [
    { date: '2099-03-10', time: '14:30' },
    { date: '2099-03-11', time: '09:00' },
  ]
  assert.equal((await book({ method: 'wallet', alternatives })).id, 123)
  const p = sent.body.data
  assert.deepEqual(p.matchedDate, [
    { date: '2099-03-10', timeSlot: '11:00-12:00' },
    { date: '2099-03-10', timeSlot: '14:30-15:30' },
    { date: '2099-03-11', timeSlot: '09:00-10:00' },
  ])
  assert.deepEqual(p.availableDates, ['2099-03-10', '2099-03-11'])
  assert.equal(p.preferredDateTime, '2099-03-10T11:00:00+03:00')
  await book({ method: 'wallet' })
  assert.deepEqual(sent.body.data.matchedDate, [{ date: '2099-03-10', timeSlot: '11:00-12:00' }])
  assert.deepEqual(sent.body.data.availableDates, ['2099-03-10'])
})
test('booking rejects bad preferences before anything is sent', async () => {
  for (const change of [
    { appointment_time: '11:15' },
    { appointment_time: '17:30' },
    { alternatives: [{ date: '2099-03-10', time: '11:00' }] },
    { alternatives: [{ date: '2099-03-11', time: '08:00' }] },
    { alternatives: [{ date: '2099-03-11' }] },
    {
      alternatives: [
        { date: '2099-03-11', time: '09:00' },
        { date: '2099-03-11', time: '09:30' },
        { date: '2099-03-11', time: '10:00' },
      ],
    },
  ]) {
    assert.equal((await book(change)).success, false)
    assert.equal(sent, null)
  }
  closed = [{ tarih: '2099-03-11', baslangic: '09:30', bitis: '10:30' }]
  assert.equal((await book({ alternatives: [{ date: '2099-03-11', time: '09:00' }] })).success, false)
  assert.equal(sent, null)
  closed = []
  hours = week(shift('09:00:00.000', '18:00:00.000', true), shift('09:00:00.000', '18:00:00.000'))
  assert.equal((await book()).success, false)
  assert.equal(sent, null)
  always = true
  assert.equal((await book()).success, false)
  hours = undefined
  assert.equal((await book({ appointment_time: '22:00' })).pending, 55)
})
test('happy hours window applies to every preference', () => {
  const c = {
    campaign_type: 'happy_hours',
    happy_hours_start: '10:00:00',
    happy_hours_end: '12:00:00',
    happy_hours_days: [DAYS[new Date('2099-03-10T12:00:00Z').getUTCDay()]],
  }
  assert.equal(happy(c, '2099-03-10', '11:00'), true)
  assert.equal(happy(c, '2099-03-10', '12:30'), false)
  assert.equal(happy(c, '2099-03-11', '11:00'), false)
  assert.equal(happy({ campaign_type: 'first_wash' }, '2099-03-11', '11:00'), true)
  assert.match(happyNotice(c), /^Fırsat Saati indirimini seçtiniz\. Bu indirim \S+ 10:00 - 12:00 saatleri arasında geçerlidir\.$/)
  assert.match(happyNotice({}), /^Fırsat Saati indirimini seçtiniz\. Bu indirim kampanya günlerinde belirlenen saatlerde geçerlidir\.$/)
})

test('incoming campaign validates the pair and only preselects a single service',()=>{
 const {campaignEntry, coversSelection}=read('src/lib/wash.ts')
 const offer={id:52,service:{id:11},applicable_car_wash_services:['dis_yikama','ic_temizlik']}
 assert.equal(campaignEntry([offer],52,12),null)
 assert.equal(campaignEntry([offer],0,11),null)
 assert.equal(campaignEntry([offer],52,11).single,null)
 assert.equal(campaignEntry([{...offer,applicable_car_wash_services:['ic_temizlik']}],52,11).single,'ic_temizlik')
 assert.equal(campaignEntry([{...offer,applicable_car_wash_services:null}],52,11).single,null)
 assert.equal(coversSelection([],['dis_yikama']),true)
 assert.equal(coversSelection([],[]),false)
 assert.equal(coversSelection(offer.applicable_car_wash_services,['dis_yikama','motor_yikama']),false)
 assert.equal(coversSelection(offer.applicable_car_wash_services,['ic_temizlik']),true)
})

test('booking route discounts only the covered services of a partly covered selection (mobile rule)',async()=>{
 // Mobile :1298: the package (500) is in the scope, the motor wash (200) is not; 20 % of 500 = 100, net 700 - 100.
 const result=await book({keys:['ic_dis_yikama','motor_yikama'],campaign:52,total_price:600,method:'wallet'})
 assert.equal(result.success,true)
 assert.equal(sent.body.data.total_price,600)
 assert.equal(sent.body.data.campaign_type_applied,'happy_hours')
 // A total that leaves the covered service undiscounted is refused.
 sent = null
 const refused=await book({keys:['ic_dis_yikama','motor_yikama'],campaign:52,total_price:700,method:'wallet'})
 assert.equal(refused.error,'Fiyat veya kampanya değişti. Lütfen tekrar kontrol edin.')
 assert.equal(sent,null)
})
test('booking route preserves the campaign discount on a covered selection',async()=>{
 const result=await book({campaign:52,total_price:400,method:'wallet'})
 assert.equal(result.success,true)
 assert.equal(sent.body.data.total_price,400)
 assert.equal(sent.body.data.campaign_type_applied,'happy_hours')
})
test('gift requires the exterior key in the basket and an active price for the vehicle',()=>{
 const {giftCampaign}=read('src/lib/wash.ts')
 for(const p of [null,{active:false,price:300},{active:true,price:0},{active:true,price:'invalid'}])assert.equal(giftCampaign(p),undefined)
 const gift=giftCampaign({active:true,price:'300'})
 assert.equal(discount(gift,[{serviceKey:'ic_dis_yikama',price:500}],'otomobil','2099-03-10','11:00'),0)
 assert.equal(discount(gift,[{serviceKey:'motor_yikama',price:200}],'otomobil','2099-03-10','11:00'),0)
 assert.equal(discount(gift,[{serviceKey:'dis_yikama',price:300},{serviceKey:'motor_yikama',price:200}],'otomobil','2099-03-10','11:00'),300)
})

test('gift deducts one exterior price before card initialization',async()=>{
 assert.equal((await book({campaign:-1,keys:['dis_yikama','motor_yikama'],total_price:200})).pending,55)
 const p=sent.body.appointment_payload
 assert.equal(sent.body.chargeable_amount,200)
 assert.equal(p.discount_amount,300)
 assert.equal(p.platform_loyalty_reward_used,true)
 assert.equal(p.campaign_type_applied,'platform_loyalty')
})
test('zero-value gift preserves the chosen method and surfaces direct card rejection without a wallet retry', async () => {
  const gift = { campaign: -1, keys: ['dis_yikama'], total_price: 0 }
  created = { success: false, error: { message: 'Ödeme yöntemi reddedildi' } }
  assert.equal((await book(gift)).error, created.error.message)
  assert.equal(sent.path, 'appointments')
  assert.equal(sent.body.data.paymentMethod, 'card')
  assert.equal(sent.body.data.payment_status, 'pending')
  assert.equal(sent.body.data.total_price, 0)
  sent = null
  walletOnly = true
  assert.match((await book(gift)).error, /Cüzdanı/)
  assert.equal(sent, null)
  created = { id: 123 }
  assert.equal((await book({ ...gift, method: 'wallet' })).id, 123)
  assert.equal(sent.path, 'appointments')
  assert.equal(sent.body.data.paymentMethod, 'wallet')
  assert.equal(sent.body.data.payment_status, 'paid')
  assert.equal(sent.body.data.total_price, 0)
})
test('gift without exterior is rejected before a new vehicle, payment or booking is written',async()=>{
 for (const method of ['card','wallet']) for(const key of ['motor_yikama','ic_dis_yikama']) {
  const r=await book({method,campaign:-1,keys:[key],total_price:key==='motor_yikama'?0:200,
   vehicle_id:null,brand:'A',model:'B',plate:'NEW',year:2025,fuelType:'Benzin'})
  assert.match(r.error,/Dış Yıkama/)
  assert.equal(sent,null)
 }
})
test('exterior-only gift skips bank and stale eligibility never charges',async()=>{
 const selection={campaign:-1,keys:['dis_yikama'],total_price:0}
 assert.equal((await book(selection)).success,true)
 assert.equal(sent.path,'appointments')
 assert.equal(sent.body.data.discount_amount,300)
 sent=null
 for(const flags of [[0,true],[1,false]]){
  ;[rewards,eligible]=flags
  assert.ok((await book(selection)).error)
  assert.equal(sent,null)
 }
})
test('owner appointment card receives pricing and transfer flags only in service scope',async()=>{
 const {GET}=read(appPath('api/user/appointments/route.ts'))
 const fields={service:{id:7},original_price:'400',discount_amount:'100',wallet_discount:'0',commission_amount:'75',platform_kredi_servis_tutari:'235'}
 created=[{id:1,...fields,replacedByAppointment:{data:{id:2}}},{id:2,attributes:{...fields,isNoShowReplacement:true,replacedByAppointment:{data:null}}}]
 const list=async query=>(await (await GET(new Request('http://localhost/api/user/appointments'+query,{headers:{Authorization:'Bearer mock'}}))).json()).data
 const [a,b]=await list('?serviceId=7')
 assert.deepEqual([a.originalPrice,a.campaignDiscount,a.walletDiscount,a.commission,a.creditServiceAmount],[400,100,0,75,235])
 assert.deepEqual([a.transferred,a.replacement,b.transferred,b.replacement],[true,false,false,true])
 assert.equal('originalPrice' in (await list(''))[0],false)
})
test('owner panel preserves first matched slot independently of proposed date',async()=>{
  const {GET}=read(appPath('api/user/appointments/route.ts'))
  const slot={date:'2026-12-18',timeSlot:'12:00-12:30'}
  created=[slot,JSON.stringify([null,slot]),'invalid',null,{data:[slot]}].map((matchedDate,id)=>({
    id:id+1,preferredDateTime:'2026-12-18T10:00:00Z',status:'Tarih Belirlendi',matchedDate,service_proposed_slot:{...slot,date:'2026-12-19'},service:{id:7},
  }))
  const r=await GET(new Request('http://localhost/api/user/appointments?serviceId=7',{headers:{Authorization:'Bearer mock'}}))
  const {data}=await r.json()
  assert.equal(data[3].preferredDateTime,'2026-12-18T10:00:00Z')
  assert.deepEqual(data.map(a=>a.panelSlot),[slot,slot,null,null,slot])
  assert.equal(data[0].appointmentDate,'2026-12-19')
})

test('customer badge receives matched time and only unused no-show windows',async()=>{
  const {GET}=read(appPath('api/user/appointments/route.ts'))
  const start='2026-12-18T12:00:00Z'
  const slot={date:'2026-12-18',timeSlot:'12:00-12:30'}
  created=[{},{noShowPaymentDeadline:'2026-12-18T20:00:00Z'},{free_rebook_used:true},{replacedByAppointment:{data:{id:91}}},{noShowMarkedAt:null}].map((patch,id)=>({
    id:id+1,status:'Ödeme Bekliyor',matchedDate:JSON.stringify([slot]),preferredDateTime:start,noShowMarkedAt:start,service:{id:7},...patch,
  }))
  const r=await GET(new Request('http://localhost/api/user/appointments',{headers:{Authorization:'Bearer mock'}}))
  const {data}=await r.json()
  assert.deepEqual(data.map(a=>a.rebookActionUntil),[Date.parse(start)+86400000,Date.parse('2026-12-18T20:00:00Z'),null,null,null])
  assert.deepEqual(data[0].panelSlot,slot)
  assert.equal(data[0].preferredDateTime,start)
})

test('mobile percentage discounts round each service before summing', () => {
  const { campaignPricing } = read('src/lib/wash.ts')
  const items = [10.05, 10.05].map(price => ({ price }))
  const quote = campaignPricing({discount_type:'percentage', discount_value:10}, items, 'otomobil', '2099-03-10', '11:00')
  assert.equal(quote.savings, 2.02)
  assert.deepEqual(quote.services.map(i => i.price), [9.04, 9.04])
  assert.equal(items[0].price, 10.05)
})
test('mobile fixed amount shares by price with the remainder to the last service; the ceiling caps the total only', () => {
  const { campaignPricing } = read('src/lib/wash.ts')
  const quote = extra => campaignPricing({discount_type:'fixed_amount', discount_value:10, ...extra},
    [100,100,100].map(price => ({price})), 'otomobil', '2099-03-10', '11:00')
  assert.deepEqual(quote({}).services.map(i => i.discount), [3.33,3.33,3.34])
  // Mobile :1366-1370: the limit lowers the total discount; the service lines keep their own discount.
  const capped = quote({discount_type:'percentage', max_discount_amount:10})
  assert.equal(capped.savings, 10)
  assert.equal(capped.services.reduce((n,i)=>n+i.discount,0), 30)
  assert.deepEqual(capped.services.map(i => i.price), [90,90,90])
})
test('card and wallet forward net service lines with original prices and discounts', async () => {
  await book({campaign:-1,keys:['dis_yikama','motor_yikama'],total_price:200})
  const p = sent.body.appointment_payload
  assert.equal(p.original_price, 500)
  assert.equal(p.discount_amount, 300)
  assert.deepEqual(p.selected_services.map(i => [i.originalPrice,i.discount,i.price]), [[300,180,120],[200,120,80]])
  await book({campaign:52,total_price:400,method:'wallet'})
  const [line] = sent.body.data.selected_services
  assert.deepEqual([line.originalPrice,line.discount,line.price], [500,100,400])
  await book()
  assert.equal('discount' in sent.body.appointment_payload.selected_services[0], false)
})

test('card checkout applies the campaign grid to primary and alternate slots', async () => {
  const pick = {campaign:70,total_price:400,appointment_time:'10:15'}
  for (const change of [{appointment_time:'11:15'},{alternatives:[{date:'2099-03-11',time:'11:15'}]}]) {
    assert.match((await book({...pick,...change})).error,/Fırsat Saati/)
    assert.equal(sent,null)
  }
  assert.equal((await book({...pick,alternatives:[{date:'2099-03-11',time:'10:45'}]})).pending,55)
  assert.deepEqual(sent.body.appointment_payload.matchedDate.map(s=>s.timeSlot),['10:15-11:15','10:45-11:45'])
})

test('package exclusions are symmetric and duplicate keys cannot reach checkout', async () => {
  const {conflictsWithSelection, SERVICE_DEPENDENCIES}=read('src/lib/washCatalog.ts')
  for (const [key, excluded] of Object.entries(SERVICE_DEPENDENCIES)) {
    for (const other of excluded) {
      assert.equal(conflictsWithSelection(key,[other]),true)
      assert.equal(conflictsWithSelection(other,[key]),true)
    }
  }
  assert.equal(conflictsWithSelection('motor_yikama',['dis_yikama']),false)
  for(const keys of [['dis_yikama','detayli_temizlik'], ['ic_dis_yikama','ic_dis_yikama']]) {
    const r=await book({keys,vehicle_id:null,brand:'A',model:'B',plate:'NEW',year:2025,fuelType:'Benzin'})
    assert.match(r.error,/iki kez/)
    assert.equal(sent,null)
  }
})

test('invalid closures stop card and wallet before checkout', async () => {
  for (const method of ['card', 'wallet']) {
    for (closed of [null, {}, [null], [{tarih:'2099-03-10', baslangic:'bad', bitis:'12:00'}]]) {
      assert.match((await book({method})).error, /Kapalı saatler doğrulanamadı/)
      assert.equal(sent, null)
    }
  }
})

test('wash list compares capped savings before dates and still enforces happy hours at checkout',()=>{
 const {bestWashOffer,listOfferEligible}=read('src/lib/wash.ts')
 const items=[{serviceKey:'dis_yikama',price:300,duration:30}]
 const happy={id:52,campaign_type:'happy_hours',discount_type:'percentage',discount_value:20,happy_hours_start:'09:00',happy_hours_end:'12:00'}
 const first={...happy,id:53,campaign_type:'first_wash',discount_value:50,max_discount_amount:40}
 const loyalty={...first,id:54,campaign_type:'loyalty',discount_value:90,discount_type:'fixed_amount',max_discount_amount:100}
 const best=(...offers)=>bestWashOffer(offers,items,'otomobil')
 assert.equal(best(first,happy).best.id,52)
 assert.equal(best(first,happy,loyalty).savings,90)
 assert.equal(best({...loyalty,applicable_car_wash_services:['motor_yikama']}).best,undefined)
 assert.equal(best({...happy,applicable_vehicle_types:['suv']}).best,undefined)
 assert.equal(best({...happy,min_order_amount:301}).best,undefined)
 assert.equal(discount(happy,items,'otomobil','2099-03-10','13:00'),0)
 assert.equal(discount(happy,items,'otomobil','2099-03-10','10:00'),60)
 assert.equal(listOfferEligible(first,{totalWashes:0},true),false)
 assert.equal(listOfferEligible(first,{total_washes:1},false),false)
 assert.equal(listOfferEligible(first,undefined,false),true)
 assert.equal(listOfferEligible(loyalty,{available_rewards:1}),true)
 assert.equal(listOfferEligible(loyalty,{washesUntilReward:0}),false)
 assert.equal(listOfferEligible(loyalty,{washesUntilReward:0,availableRewards:0}),false)
 assert.equal(listOfferEligible(loyalty,{washesUntilReward:null}),false)
})

test('provider list rounds percentage previews only, without changing cents at checkout', () => {
  const { washListPrice, campaignPricing } = read('src/lib/wash.ts')
  const offer = { discount_type: 'percentage', discount_value: 20 }
  const quote = campaignPricing(offer, [{price:301.25}], 'otomobil', '2099-03-10', '11:00')
  assert.equal(quote.savings,60.25)
  assert.equal(quote.services[0].price,241)
  assert.equal(washListPrice(301,offer,60.2),241)
  assert.equal(washListPrice(302,offer,60.4),242)
  assert.equal(washListPrice(303,offer,60.6),242)
  assert.equal(washListPrice(303,{...offer,max_discount_amount:50},50),253)
  assert.equal(washListPrice(303,{discount_type:'fixed_amount',discount_value:60.6},60.6),242.4)
  assert.equal(washListPrice(303,undefined,0),303)
  assert.equal(washListPrice(1,{...offer,discount_value:80},0.8),0.2)
})
test('rounded listing price cannot replace the exact amount for card or wallet', async () => {
  washStatus={firstWashCampaigns:[{id:71,discount_type:'percentage',discount_value:17.25}]}
  const selection={campaign:71,total_price:413.75}
  for (const method of ['card','wallet']) {
    sent=null
    assert.equal((await book({...selection,method,total_price:414})).success,false)
    assert.equal(sent,null)
    await book({...selection,method})
    const payload=method==='card'?sent.body.appointment_payload:sent.body.data
    if(method==='card')assert.equal(sent.body.chargeable_amount,413.75)
    assert.equal(payload.total_price,413.75)
    assert.equal(payload.discount_amount,86.25)
    assert.equal(payload.selected_services[0].price,413.75)
  }
})

test('paid rejection opens an unlocked rebooking without preselecting a service', async () => {
  const row = { id: 88, status: 'Reddedildi', user: { id: 1 }, service: { id: 8 }, vehicle: { id: 6 },
    total_price: 500, payment_status: 'paid', paymentMethod: 'card', refund_status: 'eligible',
    free_rebook_deadline: '2099-03-12', selected_services: [{ serviceKey: 'dis_yikama', price: 500 }] }
  created = { data: [row] }
  const { GET } = read(appPath('api/user/telafi/route.ts'))
  const query = async suffix => (await (await GET(new Request('https://example.org/api/user/telafi'+suffix,{headers:{Authorization:'Bearer mock'}}))).json()).data
  const result = await query('?id=88&serviceId=7&vehicleId=6&keys=dis_yikama&net=300')
  assert.equal(result.source, 'servis_iptal')
  assert.equal(result.all, true)
  assert.equal(result.locked, false)
  assert.equal(result.paymentMethod, 'card')
  assert.equal(result.quote.diff, 200)
  assert.equal(result.quote.payable, 0)
  row.user.id = 9
  assert.equal(await query('?id=88'), null)
})

test('customer cancellation link quotes and submits the same locked refund without starting payment', async () => {
  const row = { id: 88, status:'İptal', cancelledBy:'user', cancelChoice:'free_rebooking', refundPercentage:0,
    user:{id:1}, service:{id:7}, vehicle:{id:6}, payment_status:'paid', paymentMethod:'wallet', payment_provider:'NOMUPAY_SGATE',
    total_price:650, is_guaranteed:true, depozito_amount:100, refund_status:'unavailable', free_rebook_deadline:'2099-03-12',
    cancelledAt:'2026-12-18T10:00:00Z', matchedDate:[{date:'2026-12-18',timeSlot:'14:00-15:00'}],
    selected_services:[{serviceKey:'ic_dis_yikama',price:550}] }
  created={data:[row],id:99}
  const {GET}=read(appPath('api/user/telafi/route.ts'))
  const url='https://example.org/api/user/telafi?id=88&serviceId=7&vehicleId=6&keys=ic_dis_yikama&net=500'
  const {data}=await (await GET(new Request(url,{headers:{Authorization:'Bearer mock'}}))).json()
  assert.equal(data.locked,true)
  assert.equal(data.paymentMethod,'card')
  assert.equal(data.quote.diff,50)
  assert.equal(data.quote.payable,0)
  for(const patch of [{},{priceDiffAction:'refund_wallet'},{vehicle_id:2,priceDiffAction:'refund_card'}]){
    assert.equal((await book({rebook:88,...patch})).success,false)
    assert.equal(sent,null)
  }
  const order={rebook:88,priceDiffAction:'refund_card'}
  assert.equal((await book(order)).success,true)
  assert.equal(sent.path,'appointments')
  assert.equal(sent.body.data.freeRebookFromId,88)
  assert.equal(sent.body.data.priceDiffAction,'refund_card')
  assert.equal(sent.body.data.total_price,0)
  sent=null
  row.total_price=550
  assert.equal((await book(order)).success,false)
  assert.equal(sent,null)
})

test('service cancellations require matching refund consent before cheaper rebooking', async () => {
  const row = { id: 88, status: 'İptal', cancelledBy: 'system', service: {id: 8}, vehicle: {id: 6},
    user: {id: 1}, payment_status: 'paid', total_price: 500, refund_status: 'eligible',
    free_rebook_deadline: '2099-03-12', selected_services: [{ serviceKey: 'ic_dis_yikama', price: 500 }] }
  const cheaper = { rebook: 88, keys: ['dis_yikama'], total_price: 300 }
  for (const method of ['card','wallet']) {
    row.paymentMethod = method
    created = { data: [row], id: 99 }
    sent = null
    await book(cheaper)
    assert.equal(sent, null)
    await book({ ...cheaper, priceDiffAction: method === 'card' ? 'refund_wallet' : 'refund_card' })
    assert.equal(sent, null)
    const response = await book({ ...cheaper, priceDiffAction: 'refund_'+method })
    assert.equal(response.success, true, response.error)
    assert.equal(sent.path, 'appointments')
    const payload = sent.body.data
    assert.equal(payload.freeRebookFromId, 88)
    assert.equal(payload.priceDiffAction, 'refund_'+method)
    assert.equal(payload.total_price, 0)
    assert.equal(payload.paymentMethod, method)
    assert.equal(payload.noshow_discount, 300)
  }
  for (const patch of [{user:{id:2}}, {total_price:200}, {refund_status:'requested'}, {free_rebook_used:true}]) {
    created = { data: [{...row,...patch}] }
    sent = null
    await book({ ...cheaper, priceDiffAction:'refund_wallet' })
    assert.equal(sent, null)
  }
})

test('appointment list exposes customer transfer only before expiry and retains the refund option',async()=>{
  const row = { id:88,status:'İptal',cancelledBy:'service',user:{id:1},service:{id:8},vehicle:{id:6},
    total_price:300,payment_status:'paid',paymentMethod:'wallet',refund_status:'eligible',
    free_rebook_deadline:'2099-03-12',selected_services:[{serviceKey:'dis_yikama',price:300}] }
  created={data:[{id:88,attributes:row}]}
  const {GET}=read(appPath('api/user/appointments/route.ts'))
  const list=async()=> (await (await GET(new Request('https://example.org/api/user/appointments',{headers:{Authorization:'Bearer mock'}}))).json()).data[0]
  const before=await list()
  assert.equal(before.telafi.source,'servis_iptal')
  assert.equal(before.telafi.all,true)
  assert.equal(before.refundOption.method,'wallet')
  row.free_rebook_deadline='2020-01-01'
  const after=await list()
  assert.equal(after.telafi,null)
  assert.equal(after.refundOption.method,'wallet')
})

test('paid rebooking applies an eligible campaign before determining the card refund', async () => {
  created={id:100,data:[{id:88,user:{id:1},service:{id:8},vehicle:{id:6},total_price:500,
    status:'Reddedildi',payment_status:'paid',paymentMethod:'card',refund_status:'eligible',
    free_rebook_deadline:'2099-03-12',selected_services:[{serviceKey:'ic_dis_yikama',price:500}]}]}
  const order={rebook:88,campaign:52,total_price:400}
  await book(order)
  assert.equal(sent,null)
  const result=await book({...order,priceDiffAction:'refund_card'})
  assert.equal(result.success,true,result.error)
  assert.equal(sent.path,'appointments')
  const payload=sent.body.data
  assert.equal(payload.original_price,500)
  assert.equal(payload.discount_amount,100)
  assert.equal(payload.noshow_discount,400)
  assert.equal(payload.priceDiffAction,'refund_card')
  assert.equal(payload.total_price,0)
})
