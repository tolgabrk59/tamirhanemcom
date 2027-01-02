// The province and district list behind the service search, booking and charging pages.
const test = require('node:test')
const assert = require('node:assert/strict')
const { createRenderer } = require('./_render.cjs')
const { srcPath } = require('./_paths.cjs')

const { load } = createRenderer()
const { turkeyLocations, cityList, getDistrictsByCity } = load(srcPath('src/data/turkey-locations.ts'))
const { ILLER } = load(srcPath('src/lib/iller.ts'))

test('all 81 provinces, each once, the same names as the list in plate order', () => {
  assert.equal(ILLER.length, 81)
  assert.equal(new Set(ILLER).size, 81)
  // Plate number = place in ILLER.
  for (const [plate, name] of [[1, 'Adana'], [6, 'Ankara'], [34, 'İstanbul'], [35, 'İzmir'], [59, 'Tekirdağ'], [67, 'Zonguldak'], [71, 'Kırıkkale'], [75, 'Ardahan'], [81, 'Düzce']]) assert.equal(ILLER[plate - 1], name)
  assert.deepEqual([...cityList], [...ILLER].sort())
  assert.deepEqual([...cityList], Object.keys(turkeyLocations).sort())
})
test('every province has districts, none empty or repeated', () => {
  for (const city of cityList) {
    const districts = getDistrictsByCity(city)
    assert.ok(districts.length > 0, city)
    assert.equal(new Set(districts.map(name => name.toLocaleLowerCase('tr'))).size, districts.length, city)
    assert.ok(districts.every(name => name && name === name.trim()), city)
  }
  assert.equal(getDistrictsByCity('Ardahan').length, 6)
  assert.equal(getDistrictsByCity('Kırıkkale').length, 9)
})
