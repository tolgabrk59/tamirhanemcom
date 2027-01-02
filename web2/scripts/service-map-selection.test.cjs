// /servis-ara map (components/service-search/ServiceMap.tsx): which pin carries the "selected" mark.
// Picking another service moves the mark (the old pin loses it); a map rebuilt while a pin is chosen (new road
// distances change the item key, a new origin) draws new markers, and the chosen one is marked again.
const test = require('node:test')
const assert = require('node:assert/strict')
const jsx = require('react/jsx-runtime')
const { createRenderer } = require('./_render.cjs')
const { srcFile } = require('./_paths.cjs')

const FILE = srcFile('src/components/service-search/ServiceMap')
const STYLES = { pin: 'pin', selected: 'selected' }

/** A Leaflet stand-in that keeps every map and marker it was asked for. */
function leafletStub() {
  const maps = []
  const L = {
    map: () => {
      const map = { markers: [], removed: false, pans: [], fitBounds() {}, invalidateSize() {}, setView() {}, panTo(at) { map.pans.push(at) }, remove() { map.removed = true } }
      maps.push(map)
      return map
    },
    tileLayer: () => ({ on() {}, addTo() {} }),
    latLngBounds: () => ({ extend() {} }),
    circleMarker: () => ({ addTo() {} }),
    divIcon: options => options,
    marker: (point, options) => {
      const classes = new Set()
      const marker = {
        point, title: options.title, z: 0, classes, handlers: {},
        el: { setAttribute() {}, classList: { toggle(name, on) { if (on) classes.add(name); else classes.delete(name) } } },
        addTo(map) { map.markers.push(marker); return marker },
        getElement: () => marker.el, setZIndexOffset(z) { marker.z = z }, getLatLng: () => point, on(name, fn) { marker.handlers[name] = fn },
      }
      return marker
    },
  }
  return { L, maps }
}

function mapPage() {
  const { L, maps } = leafletStub()
  const r = createRenderer({
    stubs: { leaflet: L, 'leaflet/dist/leaflet.css': {}, './ServiceMap.module.css': { default: STYLES }, '@/components/icons': new Proxy({}, { get: () => 'svg' }) },
    globals: {
      ResizeObserver: class { observe() {} disconnect() {} }, IntersectionObserver: class { observe() {} disconnect() {} },
      document: { documentElement: { style: {} } },
    },
  })
  // Host elements are plain objects here: a ref that starts empty stands for the <dialog> / map container.
  const makeRef = r.react.useRef
  r.react.useRef = value => { const ref = makeRef(value); if (value === null && ref.current === null) ref.current = { showModal() {}, close() {}, panTo() {} }; return ref }
  const mod = r.load(FILE)
  const draw = services => r.set(jsx.jsx(mod.default, { services, expanded: true, onExpand() {} }))
  const live = () => maps.filter(map => !map.removed)
  const marks = () => live().flatMap(map => map.markers).map(marker => [marker.title, marker.classes.has('selected'), marker.z])
  const pick = id => r.find(n => n.type === 'select')[0].props.onChange({ target: { value: String(id) } })
  return { r, mod, maps, draw, live, marks, pick }
}

const SHOPS = [
  { id: 1, name: 'Bir Yıkama', latitude: 41.01, longitude: 28.97 },
  { id: 2, name: 'İki Yıkama', latitude: 41.02, longitude: 28.98 },
  { id: 3, name: 'Üç Yıkama', latitude: 41.03, longitude: 28.99 },
]

test('markSelected: only the selected pin is marked and raised; every other pin loses the mark', () => {
  const { mod } = mapPage()
  const pin = () => { const classes = new Set(['selected']); return { z: 1000, classes, setZIndexOffset(z) { this.z = z }, getElement: () => ({ classList: { toggle(name, on) { if (on) classes.add(name); else classes.delete(name) } } }) } }
  const drawn = new Map([[1, pin()], [2, pin()], [3, pin()]])
  assert.equal(mod.markSelected(drawn, 2, 'selected'), drawn.get(2))
  assert.deepEqual([...drawn].map(([id, m]) => [id, m.classes.has('selected'), m.z]), [[1, false, 0], [2, true, 1000], [3, false, 0]])
  assert.equal(mod.markSelected(drawn, undefined, 'selected'), undefined)
  assert.deepEqual([...drawn.values()].map(m => [m.classes.has('selected'), m.z]), [[false, 0], [false, 0], [false, 0]])
  // A pin whose element is not drawn yet is skipped, not an error.
  const bare = { setZIndexOffset() {}, getElement: () => undefined }
  assert.equal(mod.markSelected(new Map([[5, bare]]), 5, 'selected'), bare)
})

test('picking another service moves the mark: the old pin does not stay selected', async () => {
  const page = mapPage()
  page.draw(SHOPS)
  await page.r.settle()
  assert.equal(page.live().length, 1, 'one map: the full one (the preview waits to be seen)')
  assert.deepEqual(page.marks(), [['Bir Yıkama', false, 0], ['İki Yıkama', false, 0], ['Üç Yıkama', false, 0]])
  page.pick(1)
  await page.r.settle()
  assert.deepEqual(page.marks(), [['Bir Yıkama', true, 1000], ['İki Yıkama', false, 0], ['Üç Yıkama', false, 0]])
  page.pick(3)
  await page.r.settle()
  assert.deepEqual(page.marks(), [['Bir Yıkama', false, 0], ['İki Yıkama', false, 0], ['Üç Yıkama', true, 1000]])
  assert.equal(page.maps.length, 1, 'a selection does not rebuild the map')
  assert.deepEqual(page.live()[0].pans, [SHOPS[0], SHOPS[2]].map(s => [s.latitude, s.longitude]), 'the map moves to each chosen pin')
})

test('a rebuilt map removes the old one with its pins and marks the chosen pin again', async () => {
  const page = mapPage()
  page.draw(SHOPS)
  await page.r.settle()
  page.pick(2)
  await page.r.settle()
  // Road distances arrive: the item key changes and the map is drawn again.
  page.draw(SHOPS.map((s, i) => ({ ...s, distance: i + 1, byRoad: true })))
  await page.r.settle()
  assert.equal(page.maps.length, 2)
  assert.equal(page.maps[0].removed, true, 'the old map, and every pin on it, is removed')
  assert.equal(page.live().length, 1)
  assert.deepEqual(page.marks(), [['Bir Yıkama', false, 0], ['İki Yıkama', true, 1000], ['Üç Yıkama', false, 0]])
  // A list without the chosen service: nothing is marked.
  page.draw(SHOPS.filter(s => s.id !== 2).map(s => ({ ...s, distance: 9 })))
  await page.r.settle()
  assert.equal(page.live().length, 1)
  assert.deepEqual(page.marks(), [['Bir Yıkama', false, 0], ['Üç Yıkama', false, 0]])
})
