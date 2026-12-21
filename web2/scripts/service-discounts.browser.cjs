// Run after next build with Playwright on NODE_PATH and Chrome installed.
// Both servers bind to ephemeral loopback ports. No account or external API is used.
const assert = require('node:assert/strict')
const http = require('node:http')
const fs = require('node:fs')
const { chromium } = require('playwright')
const output = 'output/playwright/service-discounts'
const services = [
  { id: 701, name: 'Örnek Sanayi', service_type: 'industrial' },
  { id: 702, name: 'Örnek Yıkama', service_type: 'car_wash' },
  { id: 703, name: 'Örnek Sigorta', service_type: 'insurance' },
]
const category = { id: 8, attributes: { name: 'Fren bakımı' } }

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port))
  })
}

function fixture() {
  const writes = [], errors = []
  const history = { requests: [], allow: false, fail: true, legacy: 0 }
  let discount, failCatalog = true
  const server = http.createServer(async (req, res) => {
    function json(data, status = 200) {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(data))
    }
    try {
      const { pathname, searchParams } = new URL(req.url, 'http://localhost')
      const service = services.find(s => pathname === '/api/services/' + s.id)
      const filter = searchParams.get('filters[service][id][$eq]')
      const who = req.headers.authorization
      const customer = who === 'Bearer synthetic-customer'
      const other = who === 'Bearer synthetic-other'
      assert.ok(customer || other || who === 'Bearer synthetic-business')
      if (req.method === 'POST' && history.allow && /^\/api\/appointments\/(94|99)\/hide-history$/.test(pathname)) {
        const id = Number(pathname.split('/')[3])
        let body = ''
        for await (const chunk of req) body += chunk
        const scope = customer ? 'user' : 'service'
        assert.deepEqual(JSON.parse(body), { scope })
        assert.ok(!other)
        history.requests.push([id, scope])
        if (history.delay) await history.delay
        if (id === 94 && history.fail) return json({error:{message:'Reddedildi'}},403)
        return json({ success: true, hiddenField: 'hidden_by_' + scope, data: { id } })
      }
      if (req.method === 'GET') {
        if (pathname === '/api/ratings') {
          assert.equal(customer,true)
          assert.equal(searchParams.get('filters[user][id][$eq]'),'81')
          const appointment=Number(searchParams.get('filters[appointment][id][$eq]'))
          assert.ok([94,99].includes(appointment))
          if(history.ratingError)return json({},503)
          return json({data:appointment===99?[]:[{attributes:{user:{data:{id:81}},appointment:{data:{id:94}},value:4}}]})
        }
        if (service) return json({ data: { id: service.id, attributes: service } })
        if (pathname === '/api/users/me' && (customer || other)) return json({id: customer ? 81 : 82, services: []})
        if (pathname === '/api/users/me') return json({ id: 71, services })
        if (pathname === '/api/teklifler') {
          history.legacy++
          return json({data:[{id:94,user:{id:81},city:'Web talebi',status:'bekliyor'}]})
        }
        if (pathname === '/api/appointments') {
          if (other) return json([])
          if (customer && history.failRead && !searchParams.size) return json({},503)
          const visit = {
            id: 94, status: 'Onaylandı', service: services[0], user: { id: 81, name: 'Örnek Müşteri' },
            vehicle: { id:4, brand:'Ford', model:'Focus', year:'2020', km:45000, yakit_turu:'Dizel' },
            faultDescription:'Fren sesi', note:'Ön balata', pastnote:'Örnek not', category,
            PaymentHistory:'0', CompletedDate:'2021-04-02', offerDate:{ date:'2021-03-20' },
            attachments:[{name:'fren.jpg'}], isUrgent:true,
            offerPrice: 321.45, matchedDate: [{ date: '2021-04-01', timeSlot: '12:00-13:00' }],
          }
          return json([visit, { ...visit, id: 95, service: services[2], user:{id:83, name:'Örnek Müşteri'} },
            { ...visit, id: 96, hidden_by_service: true, hidden_by_user:true }, { ...visit, id: 97, archived_by_service: true, archived_by_user:true },
            { ...visit, id: 98, matchedDate: '2099-01-01T00:00:00Z' },
            { ...visit, id: 99, CompletedDate:'2022-01-02', matchedDate: '2022-01-01T00:00:00Z', updatedAt: '2022-01-02T00:00:00Z' }])
        }
        if (pathname === '/api/wash-home-campaigns') {
          assert.equal(filter, '702')
          return json({ data: [] })
        }
        if (pathname === '/api/categories') {
          if (failCatalog) { failCatalog = false; return json({}, 503) }
          return json({ data: [category, { id: 9, attributes: { name: 'Motor' } }] })
        }
        if (pathname === '/api/arac-dataveri/unique-brands') return json({ data: ['BMW', 'Land Rover'] })
        if (pathname === '/api/arac-dataveri/models/Land%20Rover') return json({ data: ['Defender', 'Discovery'] })
        if (pathname === '/api/service-discounts/85') return json({ data: discount })
        assert.equal(pathname, '/api/service-discounts')
        assert.ok(['701', '703'].includes(filter))
        return json({ data: discount ? [discount] : [] })
      }
      assert.equal(pathname, '/api/service-discounts' + (req.method === 'POST' ? '' : '/85'))
      let raw = ''
      for await (const chunk of req) raw += chunk
      const data = raw ? JSON.parse(raw).data : undefined
      writes.push({ method: req.method, data })
      if (req.method === 'DELETE') {
        discount = undefined
        return json({}, 204)
      }
      discount = { id: 85, attributes: { ...data, category: { data: category }, service: { data: { id: 701 } },
        is_active: true, is_featured: true, views: 17, clicks: 3 } }
      json({ data: discount })
    } catch (e) {
      errors.push(e.message)
      json({}, 500)
    }
  })
  return { server, writes, errors, history, reset() {
    writes.length = 0; failCatalog = true; discount = undefined
    Object.assign(history, {requests:[], allow:false, fail:true, legacy:0, delay:null})
  } }
}

async function exercise(browser, origin, width, state) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, timezoneId: 'Europe/Istanbul', serviceWorkers: 'block' })
  page.setDefaultTimeout(8000)
  page.on('pageerror', e => state.errors.push(e.message))
  await page.addInitScript(() => {
    if (!localStorage.getItem('th_user')) localStorage.setItem('th_user', JSON.stringify({ id: 71, username: 'Örnek', jwt: 'synthetic-business' }))
    localStorage.setItem('tamirhanem-intro-seen', '1')
  })
  await page.route('**/*', route => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/api/user/service-discounts') return route.continue()
    if (url.pathname === '/api/user/offers' && req.method() === 'GET') return route.continue()
    if (url.pathname === '/api/user/ratings' && url.searchParams.get('scope')==='offer' && req.method()==='GET')return route.continue()
    if (url.pathname === '/api/user/appointments' && req.method() === 'GET') return route.continue()
    if (state.history.allow && url.pathname === '/api/mobil' && /^appointments\/(94|99)\/hide-history$/.test(url.searchParams.get('path'))) return route.continue()
    if (req.method() !== 'GET') {
      state.errors.push(req.method() + ' ' + url.pathname + ' ' + url.searchParams.get('path'))
      return route.abort()
    }
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const path = url.searchParams.get('path') || ''
    if (path === 'service-flags') return route.fulfill({json:{disabled:['all','insurance','roadside','car_rental']}})
    if (url.pathname === '/api/mobil' && /^(account|services\/\d+|business-campaigns\/\d+)$/.test(path)) return route.continue()
    return route.fulfill({ json: { data: [], features: { paymentMode: 'lead_gen' } } })
  })
  const section = page.locator('#indirimler')
  const button = name => section.getByRole('button', { name, exact: true })
  const shot = async name => {
    assert.ok(await section.evaluate(el => el.scrollWidth <= el.clientWidth + 1), name + ' overflow')
    await section.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }))
    await page.screenshot({ path: output + '/' + name + '-' + width + '.png', animations: 'disabled' })
    if (name === 'editor') {
      await button('Kaydet').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await page.screenshot({ path: output + '/models-' + width + '.png', animations: 'disabled' })
    }
  }
  try {
    await page.goto(origin + '/profilim')
    await page.getByRole('link', { name: 'Teknisyen Yönetimi' }).waitFor()
    assert.equal(await page.getByRole('link', { name: 'Kapalı Saatler' }).count(), 0)
    await page.getByRole('link', { name: 'Servis İndirimleri' }).click()
    await section.getByText('Henüz indirim oluşturmadınız.').waitFor()
    await button('Yeni indirim').click()
    await button('Tekrar dene').click()
    await section.getByLabel('Başlık').fill('Fren bakım fırsatı')
    await section.getByLabel('Kategori ara').fill('FREN')
    await section.getByRole('combobox', { name: 'Kategori' }).selectOption('8')
    await section.getByLabel('İndirim değeri').fill('15')
    await section.getByLabel('Orijinal fiyat').fill('300')
    await section.getByText('255 TL').waitFor()
    await section.getByLabel('Araç kapsamı').selectOption('custom')
    await button('Kaydet').click()
    await section.getByText('En az bir marka seçin.').waitFor()
    assert.equal(state.writes.length, 0)
    await section.getByLabel('Land Rover', { exact: true }).check()
    await button('Land Rover · Tüm modeller').click()
    await section.getByLabel('Defender').check()
    await shot('editor')
    await button('Kaydet').click()
    const card = section.locator('article')
    await card.getByText('Fren bakım fırsatı').waitFor()
    await shot('card')
    assert.equal(state.writes[0].data.service, 701)
    assert.deepEqual(state.writes[0].data.applicable_models, { 'Land Rover': ['Defender'] })
    assert.match(await card.innerText(), /17 görüntüleme/)
    assert.match(await card.innerText(), /3 tıklama/)
    const title = card.getByText('Fren bakım fırsatı')
    await title.scrollIntoViewIfNeeded()
    const box = await title.boundingBox()
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await section.getByText('İndirimi düzenle').waitFor()
    await section.getByLabel('İndirim türü').selectOption('fixed_amount')
    await section.getByLabel('Araç kapsamı').selectOption('service_vehicles')
    await section.getByText('285 TL').waitFor()
    await button('Kaydet').click()
    await card.getByText('Servisin hizmet verdiği araçlar').waitFor()
    assert.match(await card.innerText(), /15 TL/)
    const edit = state.writes[1].data
    assert.equal(edit.service, undefined)
    assert.equal(edit.applicable_models, null)
    assert.equal(edit.applicable_brands, null)
    assert.equal(edit.end_date, state.writes[0].data.end_date)
    await button('Düzenle').click()
    await button('Vazgeç').click()
    const select = page.getByLabel('İşletme seç', { exact: true })
    await select.selectOption('702')
    await button('Yeni kampanya').waitFor()
    assert.equal(await button('Yeni indirim').count(), 0)
    await select.selectOption('703')
    await section.getByText('Henüz indirim oluşturmadınız.').waitFor()
    assert.equal(await card.count(), 0)
    await select.selectOption('701')
    await card.waitFor()
    page.once('dialog', dialog => dialog.dismiss())
    await button('Sil').click()
    assert.equal(state.writes.length, 2)
    page.once('dialog', dialog => dialog.accept())
    await button('Sil').click()
    await section.getByText('Henüz indirim oluşturmadınız.').waitFor()
    assert.deepEqual(state.writes.map(w => w.method), ['POST', 'PUT', 'DELETE'])
    await page.goto(origin + '/profilim')
    await page.getByRole('link', { name: 'Geçmiş Servis Teklifleri' }).click()
    const details = page.getByRole('button', { name: 'Randevu detayı', exact: true })
    await details.first().waitFor()
    assert.equal(await details.count(), 2)
    const articles = page.locator('article').filter({ has: details })
    assert.match(await articles.first().innerText(), /321,45/)
    assert.match(await articles.last().innerText(), /#94/)
    await page.screenshot({ path: output + '/offers-' + width + '.png' })
    await details.last().click()
    const dialog = page.getByRole('dialog', { name: 'Randevu detayı #94' })
    await dialog.waitFor()
    assert.match(await dialog.innerText(), /Örnek Sanayi · Onaylandı/)
    await dialog.getByRole('button',{name:'Araç Bilgileri'}).click()
    assert.match(await dialog.innerText(), /45\.000 km/)
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'detached' })
    assert.equal(await details.count(), 2)
    state.history.allow = true
    page.once('dialog', d => d.accept())
    await page.getByRole('button',{name:'Tümünü geçmişten kaldır'}).click()
    await page.getByText(/1 işlem doğrulanamadı/).waitFor()
    assert.deepEqual(state.history.requests,[[99,'service'],[94,'service']])
    assert.equal(await details.count(), 1)
    assert.match(await articles.first().innerText(), /#94/)
    state.history.fail = false
    page.once('dialog', d => d.accept())
    await page.getByRole('button',{name:'Geçmişten kaldır',exact:true}).click()
    await details.first().waitFor({state:'detached'})
    assert.deepEqual(state.history.requests.at(-1),[94,'service'])
    state.history.allow = false
    await select.selectOption('703')
    await page.getByText('Örnek Müşteri · #95').waitFor()
    assert.equal(await details.count(), 1)
    await select.selectOption('702')
    await page.getByRole('button', { name: 'Geçmiş Servis Teklifleri' }).waitFor({ state: 'detached' })
    await page.goto(origin + '/profilim')
    await page.getByRole('link', { name: 'Kapalı Saatler' }).waitFor()
    assert.equal(await page.getByRole('link', { name: 'Geçmiş Servis Teklifleri' }).count(), 0)
    assert.deepEqual(state.writes.map(w => w.method), ['POST', 'PUT', 'DELETE'])
    assert.deepEqual(state.errors, [])
    console.log(width, 'PASS catalog retry, validation, custom models, counters, card edit, fixed price, business switches, delete cancel/confirm, profile menus, scoped offers and detail')
    await customerHistory(page, origin, width, state)
  } catch (error) {
    console.error(width, state.errors, await section.count() ? await section.innerText() : (await page.locator('body').innerText()).slice(0,650))
    throw error
  } finally { await page.close() }
}

async function customerHistory(page, origin, width, state) {
  const history = state.history
  const change = async other => page.evaluate(isOther => {
    localStorage.setItem('th_user', JSON.stringify({
      id:isOther ? 82 : 81, username:'Örnek', jwt:isOther ? 'synthetic-other' : 'synthetic-customer',
    }))
    window.dispatchEvent(new Event('th-auth'))
  }, other)
  await change(false)
  const link = name => page.getByRole('link',{name, exact:true})
  const button = name => page.getByRole('button',{name,exact:true})
  const mode = page.getByLabel('Hizmet türü', {exact:true})
  await mode.waitFor()
  await page.locator('a[href="/profilim/teklifler"]').getByText('Tekliflerim',{exact:true}).waitFor()
  assert.equal(await link('Geçmiş Tekliflerim').count(),0)
  await mode.selectOption('industrial')
  await link('Geçmiş Tekliflerim').waitFor()
  await mode.selectOption('car_wash')
  await link('Geçmiş Tekliflerim').waitFor({state:'detached'})
  await mode.selectOption('industrial')
  history.failRead = true
  await link('Geçmiş Tekliflerim').click()
  await button('Tekrar dene').waitFor()
  history.failRead = false
  await button('Tekrar dene').click()
  const cards = page.getByRole('button',{name:/Teklif tutarı/})
  await cards.first().waitFor()
  assert.equal(await cards.count(),2)
  assert.equal(history.legacy,0)
  await cards.first().click()
  const ratingDialog=page.getByRole('dialog',{name:'Teklif Talebi Detayı'})
  await ratingDialog.getByText(/Randevu tamamlandıktan/).waitFor()
  await ratingDialog.getByRole('button',{name:'Kapat'}).click()
  history.ratingError=true
  await cards.last().click()
  const dialog = page.getByRole('dialog',{name:'Teklif Talebi Detayı'})
  await dialog.waitFor()
  await dialog.getByText(/Değerlendirme alınamadı/).waitFor()
  history.ratingError=false
  await dialog.getByRole('button',{name:'Tekrar dene'}).click()
  await dialog.getByText('Puanınız: 4/5').waitFor()
  console.log(width,'PASS past offer: unrated, 503, retry and verified customer rating')
  const positions = await dialog.evaluate(async el => {
    const values=[]
    for(let i=0;i<18;i++){
      await new Promise(requestAnimationFrame)
      values.push(el.querySelector('button').getBoundingClientRect().y)
    }
    return values
  })
  console.log(width,'dialog positions',positions.slice(-10).join(' '))
  assert.equal(new Set(positions.slice(-10)).size,1)
  for (const [section, pattern] of [['Genel Bilgiler',/Fren sesi/],['Araç Bilgileri',/45\.000 km/],
    ['Ek Bilgiler',/fren.jpg/],['Tarih Bilgileri',/0,00 ₺/]]) {
    await dialog.getByRole('button',{name:section}).click()
    assert.match(await dialog.innerText(),pattern)
  }
  assert.ok(await dialog.evaluate(el=>el.scrollWidth <= el.clientWidth + 1))
  await page.screenshot({path: output+'/customer-detail-'+width+'.png'})
  page.once('dialog', d=>d.dismiss())
  await button('Yeniden Randevu Al').click()
  assert.ok(page.url().includes('gecmis=1'))
  await change(true)
  await dialog.waitFor({state:'detached'})
  await page.getByText('Geçmiş teklifiniz yok').waitFor()
  await change(false)
  await cards.first().waitFor()
  history.allow = true
  history.requests = []
  history.fail = true
  page.once('dialog', d=>d.dismiss())
  await button('Tümünü geçmişten kaldır').click()
  assert.deepEqual(history.requests,[])
  page.once('dialog', d=>d.accept())
  await button('Tümünü geçmişten kaldır').click()
  await page.getByText(/1 işlem doğrulanamadı/).waitFor()
  assert.deepEqual(history.requests,[[99,'user'],[94,'user']])
  assert.equal(await cards.count(),1)
  history.fail = false
  await cards.first().click()
  page.once('dialog',d=>d.accept())
  await button('Geçmişten kaldır').click()
  await page.getByText('Geçmiş teklifiniz yok').waitFor()
  assert.deepEqual(history.requests.at(-1),[94,'user'])
  await page.goto(origin+'/profilim/teklifler')
  await page.getByText('Web talebi').click()
  assert.equal(await dialog.getByText('Geçmişten kaldır').count(),0)
  await page.keyboard.press('Escape')
  await dialog.waitFor({state:'detached'})
  assert.equal(history.legacy,1)
  await page.goto(origin+'/profilim/teklifler?gecmis=1')
  let finish
  history.delay = new Promise(resolve=>{finish=resolve})
  history.requests = []
  page.once('dialog',d=>d.accept())
  const started = page.waitForRequest(req=>req.method()==='POST')
  await button('Tümünü geçmişten kaldır').click()
  await started
  await change(true)
  await page.getByText('Geçmiş teklifiniz yok').waitFor()
  finish()
  await change(false)
  await cards.first().waitFor()
  assert.deepEqual(history.requests,[[99,'user']])
  await cards.first().click()
  page.once('dialog',d=>d.accept())
  await button('Yeniden Randevu Al').click()
  await page.waitForURL('**/randevu?serviceId=701&categoryId=8&fromPastOffers=true')
  assert.deepEqual(state.errors,[])
  console.log(width,'PASS customer service modes, history retry, four detail sections, account switches, user/service hide and partial failure, legacy ID collision, rebooking link')
}

async function run() {
  fs.mkdirSync(output, { recursive: true })
  const state = fixture()
  process.env.STRAPI_API_URL = await listen(state.server) + '/api'
  process.env.NODE_ENV = 'production'
  const app = require('next')({ dev: false, hostname: '127.0.0.1' })
  const server = http.createServer(app.getRequestHandler())
  let browser
  try {
    await app.prepare()
    const origin = await listen(server)
    browser = await chromium.launch({ channel: 'chrome' })
    console.log('Next build', fs.readFileSync('.next/BUILD_ID', 'utf8'), 'Chrome', browser.version())
    for (const width of [390, 1366]) {
      state.reset()
      await exercise(browser, origin, width, state)
    }
  } finally {
    await browser?.close()
    server.close()
    state.server.close()
    await app.close()
  }
}
run().then(() => process.exit(0), e => { console.error(e); process.exit(1) })
