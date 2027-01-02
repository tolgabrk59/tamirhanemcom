// Browser check of the hover lift on the panel's big cards (P19, 2026-12-25).
// .glass-card:hover lifts the card 2 px (globals.css "Modern yüzey" block). A pointer resting 1 px above the card's
// bottom edge made the card rise from under it, fall back and rise again: a 2 px flicker that never settled
// (measured on /randevu at 1366: top 202/204, hover true/false; the discounts probe's "Devam Et" click timed out on it).
// In the panel ([data-panel]) the lift is off; the public site keeps it. The pointer stays on the card, so hover
// must hold the whole time and the card's top must not change.
// `node scripts/glass-hover.browser.cjs` boots itself (runLocal: 390, 820, 1366; PROBE_WIDTH=<n> runs one width).
// The step card is the page's STEP_BOX (randevu/page.tsx): "glass-card lg:p-8" since 2026-12-28 (the padding is a
// desktop value now, the phone card has none); before that it was "glass-card p-6".
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { runLocal } = require('./card-payment.browser.cjs')
const out = 'output/playwright/glass-hover'
const CARD = 'main .glass-card.lg\\:p-8'

async function run(browser, origin, width, { USER, JWT, SHOP }) {
  fs.mkdirSync(out, { recursive: true })
  const page = await browser.newPage({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.searchParams.get('path') === 'wash-home-campaigns/grouped') return route.fulfill({ json: { data: [] } })
    return route.continue()
  })
  await page.addInitScript(user => {
    localStorage.setItem('tamirhanem-intro-seen', '1')
    localStorage.setItem('tamirhanem-theme', 'light')
    localStorage.setItem('th-home-tour-guest', 'done')
    // Signed in as the fixture user (a guest meets the sign-in gate first); /api/vehicles answers the saved vehicle.
    localStorage.setItem('th_user', JSON.stringify(user))
  }, { ...USER, jwt: JWT })
  const card = page.locator(CARD).first()
  const sample = () => card.evaluate(node => ({ top: Math.round(node.getBoundingClientRect().top * 100) / 100, hover: node.matches(':hover'), transform: getComputedStyle(node).transform }))
  try {
    // The vehicle step: its card is the first big glass card of the page.
    await page.goto(`${origin}/randevu?serviceId=${SHOP.id}&tip=car_wash`)
    await card.waitFor()
    await page.getByRole('navigation', { name: 'Randevu adımları' }).waitFor()
    // The step's entrance animation (0.3 s) must be over before the card is measured.
    await page.waitForFunction(selector => { const node = document.querySelector(selector); return node && getComputedStyle(node.parentElement).opacity === '1' }, CARD)
    await page.waitForTimeout(400)
    await card.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await page.waitForTimeout(200)
    const box = await card.boundingBox()
    assert.ok(box && box.height > 200, width + ': the step card is laid out')
    // The pointer rests 1 px above the card's bottom edge, 80 px in from its left side.
    const point = { x: Math.round(box.x + 80), y: Math.round(box.y + box.height - 1) }
    await page.mouse.move(point.x, point.y)
    const samples = []
    for (let i = 0; i < 15; i++) { samples.push(await sample()); await page.waitForTimeout(100) }
    const tops = [...new Set(samples.map(s => s.top))]
    const hovers = [...new Set(samples.map(s => s.hover))]
    fs.writeFileSync(path.join(out, `glass-hover-${width}.json`), JSON.stringify({ width, box, point, tops, hovers, transforms: [...new Set(samples.map(s => s.transform))] }, null, 2))
    assert.ok(hovers.includes(true), width + ': the pointer is on the card')
    assert.deepEqual(tops, [samples[0].top], width + ': the card stays where it is under a resting pointer (tops ' + tops.join('/') + ')')
    assert.deepEqual(hovers, [true], width + ': hover holds the whole time')
    assert.deepEqual(errors, [], width + ': no page error')
    console.log(width, 'PASS glass-hover: the step card does not move under a pointer resting on its bottom edge')
  } catch (error) {
    fs.mkdirSync(out, { recursive: true })
    fs.writeFileSync(path.join(out, `glass-hover-${width}-fail.png`), await page.screenshot({ fullPage: true }).catch(() => Buffer.alloc(0)))
    console.error('glass-hover', width, { errors })
    throw error
  } finally {
    await page.close()
  }
}

if (require.main === module) runLocal(run).then(() => process.exit(0), error => { console.error(error); process.exit(1) })
