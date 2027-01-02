// The wash home's live appointment card (oto-yikama/HomeCards.tsx LiveAppointment). A booking change that reaches the
// open page is an invalidation: the socket bridge (lib/appointmentEvents.ts) sends th-appointment-refresh and
// th-inbox-push together, booking screens send th-booking. Before this the card only re-read every 60 seconds, so an
// appointment the business accepted stayed "ONAY BEKLENİYOR" on the open page. A read-state update is not a change.
// Run: node --test scripts/live-card.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const React = require('react')
const { appPath } = require('./_paths.cjs')
const { createRenderer } = require('./_render.cjs')

const h = React.createElement
const link = { default: ({ children, prefetch, ...props }) => h('a', props, children) }
const icons = new Proxy({}, { get: (_, name) => name === '__esModule' ? true : props => h('svg', { 'data-icon': name, 'aria-hidden': props['aria-hidden'] }) })
const pad = n => String(n).padStart(2, '0')
const tomorrow = (() => { const d = new Date(Date.now() + 86400000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` })()
const appointment = status => ({
  id: 593, ownerId: 7, status, serviceType: 'car_wash', carWashCategory: true, hidden: false, archived: false,
  serviceName: 'İşlit Oto Yıkama', serviceImage: null, serviceNames: ['Dış Yıkama', 'İç Temizlik'], vehicleLabel: 'AUDI A3',
  matchedDate: JSON.stringify([{ date: tomorrow, timeSlot: '14:00-15:00' }]), estimatedDuration: 90, processStartedAt: null,
  estimatedCompletionTime: null, durationExtendedMinutes: 0, vehicleReceivedAt: null, vehicleReadyAt: null,
  vehicleDelivered: false, customerClaimedDelivery: false,
})
const APPOINTMENTS = '/api/home?kind=appointments'
const REFRESH = ['th-appointment-refresh', 'th-booking', 'th-inbox-push']

/** LiveAppointment with a controllable appointment list; the page's listeners and timers are the test's to fire. */
function liveCard(rows) {
  const listeners = new Map(), timers = new Set(), reads = []
  const on = (type, fn) => listeners.set(type, [...(listeners.get(type) ?? []), fn])
  const off = (type, fn) => listeners.set(type, (listeners.get(type) ?? []).filter(f => f !== fn))
  const r = createRenderer({
    stubs: {
      'next/link': link, '@/components/icons/mobil': icons,
      '@/lib/mobil': { api: async path => { reads.push(path); return { data: rows() } }, token: () => 't', login() {}, mobileButton: 'btn', panel: 'panel' },
    },
    globals: {
      window: { addEventListener: on, removeEventListener: off },
      document: { addEventListener: on, removeEventListener: off, visibilityState: 'visible' },
      setTimeout: fn => { timers.add(fn); return fn }, clearTimeout: fn => timers.delete(fn),
      setInterval: () => 0, clearInterval() {},
    },
  })
  const emit = type => { for (const fn of [...(listeners.get(type) ?? [])]) fn(new Event(type)) }
  return {
    r, reads, timers,
    emit,
    flush: () => { for (const fn of [...timers]) fn(); timers.clear() },
    listening: type => (listeners.get(type) ?? []).length,
    async mount() {
      r.set(h(r.load(appPath('oto-yikama/HomeCards.tsx')).LiveAppointment, { userId: 7 }))
      await r.settle()
    },
    async unmount() { r.set(null); await r.settle() },
  }
}

test('the business accepts the appointment while the page stays open: the card reads again and shows the countdown', async () => {
  let rows = [appointment('Beklemede')]
  const c = liveCard(() => rows)
  try {
    await c.mount()
    const waiting = c.r.text()
    assert.ok(waiting.includes('ONAY BEKLENİYOR') && waiting.includes('İşletme onaylayınca haber vereceğiz'), waiting)
    assert.deepEqual(c.reads, [APPOINTMENTS])
    for (const name of REFRESH) assert.equal(c.listening(name), 1, 'listens to ' + name)
    // the socket bridge dispatches the two events back to back: one read, not two
    rows = [appointment('Onaylandı')]
    c.emit('th-appointment-refresh')
    c.emit('th-inbox-push')
    assert.equal(c.timers.size, 1, 'one read for the burst')
    assert.equal(c.reads.length, 1, 'the read waits for the burst to settle')
    c.flush()
    await c.r.settle()
    const accepted = c.r.text()
    assert.ok(accepted.includes('YAKLAŞIYOR') && accepted.includes('Randevuna kalan') && /\d{1,2}:\d{2}:\d{2}/.test(accepted), accepted)
    assert.ok(!accepted.includes('ONAY BEKLENİYOR'), accepted)
    assert.deepEqual(c.reads, [APPOINTMENTS, APPOINTMENTS])
    assert.equal(c.r.find(n => n.type === 'a')[0].props.href, '/profilim/randevular?appointmentId=593')
  } finally {
    await c.unmount()
  }
  for (const name of [...REFRESH, 'visibilitychange']) assert.equal(c.listening(name), 0, 'stops listening to ' + name)
  assert.equal(c.timers.size, 0, 'a read still waiting when the card leaves is dropped')
})

test('a read-state update is not a booking change; a booking screen\'s own event is', async () => {
  const c = liveCard(() => [appointment('Beklemede')])
  try {
    await c.mount()
    c.emit('th-inbox-updated')
    assert.equal(c.timers.size, 0)
    c.emit('th-booking')
    assert.equal(c.timers.size, 1)
  } finally {
    await c.unmount()
  }
})

