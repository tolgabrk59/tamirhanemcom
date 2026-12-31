// Run after next build with Playwright on NODE_PATH and Chrome installed.
// Both servers bind to ephemeral loopback ports. No account or external API is used.
const assert = require('node:assert/strict')
const http = require('node:http')
const fs = require('node:fs')
const { chromium } = require('playwright')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()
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
  const history = { requests: [], hidden: [], allow: false, fail: true, legacy: 0, refuse: false, refused: 0 }
  let discount, failCatalog = true
  const server = http.createServer(async (req, res) => {
    function json(data, status = 200) {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(data))
    }
    try {
      const { pathname, searchParams } = new URL(req.url, 'http://localhost')
      // Next re-reads stale legal pages in the background, without a user token; a 503 keeps the built page.
      if (pathname === '/api/legal-documents' && !req.headers.authorization) return json({}, 503)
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
        // Strapi stores the flag, so a refresh after the write must not bring the row back.
        history.hidden.push(id + '/hidden_by_' + scope)
        return json({ success: true, hiddenField: 'hidden_by_' + scope, data: { id } })
      }
      if (req.method === 'GET') {
        if (pathname === '/api/ratings') {
          if (other) return json({data:[]})
          assert.equal(customer,true)
          assert.equal(searchParams.get('filters[user][id][$eq]'),'81')
          if(history.ratingError)return json({},503)
          const appointment=Number(searchParams.get('filters[appointment][id][$eq]'))
          if(appointment) {
            assert.ok([94,99].includes(appointment))
            return json({data:appointment===99?[]:[{attributes:{user:{data:{id:81}},appointment:{data:{id:94}},value:4}}]})
          }
          // One read for the whole past-offers list: the customer's ratings with their appointment ids.
          assert.ok(searchParams.get('filters[id][$lt]'))
          return json({data:[{id:5,attributes:{user:{data:{id:81}},appointment:{data:{id:94}},value:4}}]})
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
            id: 94, status: 'Onaylandı', user: { id: 81, name: 'Örnek Müşteri' },
            service: { ...services[0], rating: 4.6, ProfilePicture: { url: '/uploads/ornek.jpg' } },
            vehicle: { id:4, brand:'Ford', model:'Focus', year:'2020', km:45000, yakit_turu:'Dizel' },
            faultDescription:'Fren sesi', note:'Ön balata', pastnote:'Örnek not', category,
            PaymentHistory:'0', CompletedDate:'2021-04-02', offerDate:{ date:'2021-03-20' },
            attachments:[{name:'fren.jpg'}], isUrgent:true,
            offerPrice: 321.45, matchedDate: [{ date: '2021-04-01', timeSlot: '12:00-13:00' }],
          }
          return json([visit, { ...visit, id: 95, service: services[2], user:{id:83, name:'Örnek Müşteri'} },
            { ...visit, id: 96, hidden_by_service: true, hidden_by_user:true }, { ...visit, id: 97, archived_by_service: true, archived_by_user:true },
            { ...visit, id: 98, matchedDate: '2099-01-01T00:00:00Z' },
            { ...visit, id: 99, CompletedDate:'2022-01-02', matchedDate: '2022-01-01T00:00:00Z', updatedAt: '2022-01-02T00:00:00Z' }].map(row => {
            const flags = ['hidden_by_service', 'hidden_by_user'].filter(flag => history.hidden.includes(row.id + '/' + flag))
            return { ...row, ...Object.fromEntries(flags.map(flag => [flag, true])) }
          }))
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
      if (history.refuse) { history.refused++; return json({ error: { message: 'Reddedildi' } }, 400) }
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
    Object.assign(history, {requests:[], hidden:[], allow:false, fail:true, legacy:0, delay:null, refuse:false, refused:0})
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
    if (url.pathname === '/api/user/ratings' && req.method()==='GET')return route.continue()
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
  }
  const picture = name => page.screenshot({ path: output + '/' + name + '-' + width + '.png', animations: 'disabled' })
  const windowOf = name => page.getByRole('dialog', { name, exact: true })
  const inside = (root, name) => root.getByRole('button', { name, exact: true })
  const choice = (root, name) => root.getByRole('radio', { name, exact: true })
  // The result windows of the page (AppAlert).
  const answerAlert = async (title, text, name = 'Tamam') => {
    const alert = page.getByRole('alertdialog', { name: title, exact: true })
    await alert.getByText(text).waitFor()
    await alert.getByRole('button', { name, exact: true }).click()
    await alert.waitFor({ state: 'detached' })
  }
  const windowFits = async (root, name) => assert.ok(await root.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
    [...el.querySelectorAll('fieldset, .overflow-y-auto')].every(part => part.scrollWidth <= part.clientWidth + 1)), name + ' window overflow')
  try {
    await page.goto(origin + '/profilim')
    await page.getByRole('link', { name: 'Teknisyen Yönetimi' }).waitFor()
    assert.equal(await page.getByRole('link', { name: 'Kapalı Saatler' }).count(), 0)
    await page.getByRole('link', { name: 'Servis İndirimleri' }).click()
    await section.getByText('Henüz indirim eklenmemiş').waitFor()
    assert.equal(await section.getByText('Sağ alttaki butona basarak başlayın').isVisible(), width < 1024)
    assert.equal(await section.getByText('Yeni İndirim Ekle düğmesiyle başlayın').isVisible(), width >= 1024)
    await button('Yeni İndirim Ekle').click()
    const create = windowOf('Yeni İndirim Ekle')
    await inside(create, 'Tekrar dene').click()
    await create.getByLabel('İNDİRİM BAŞLIĞI *').fill('Fren bakım fırsatı')
    await create.getByLabel('Kategori ara').fill('FREN')
    await choice(create, 'Fren bakımı').click()
    assert.equal(await choice(create, 'Motor').count(), 0, 'the search narrows the categories')
    // C2, real keys one at a time: both amount fields keep the typed text and no text on the way shows NaN.
    const keyIn = async (label, text) => {
      const input = create.getByLabel(label)
      await input.press('Control+A')
      for (const key of text) {
        await input.pressSequentially(key)
        assert.doesNotMatch(await create.innerText(), /NaN/, 'typing ' + text)
      }
      assert.equal(await input.inputValue(), text, label + ' keeps the typed text')
    }
    await keyIn('İNDİRİM (%) *', '12,5')
    await keyIn('ORİJİNAL FİYAT (TL)', '1.500')
    await create.getByText('1.312,5 TL').waitFor() // 12.5 % off 1500, never off 1,5
    await keyIn('ORİJİNAL FİYAT (TL)', '1.5.')
    assert.equal(await create.getByText('İndirimli Fiyat').count(), 0, 'a text that is no amount has no reduced price')
    await keyIn('İNDİRİM (%) *', '15')
    await keyIn('ORİJİNAL FİYAT (TL)', '300')
    await create.getByText('255 TL').waitFor()
    await choice(create, 'Özel Seçim').click()
    await inside(create, 'Oluştur').click()
    await create.getByRole('alert').getByText('En az bir marka seçin.').waitFor()
    assert.equal(state.writes.length, 0)
    const brands = windowOf('Marka Seç')
    const openBrands = () => create.getByRole('button', { name: /^Marka Seç/ }).click()
    await openBrands()
    await brands.getByLabel('Land Rover', { exact: true }).waitFor()
    // Two quick Escapes: the browser may close a dialog without asking on the second one.
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await brands.waitFor({ state: 'detached' })
    await page.waitForTimeout(300)
    assert.equal(await create.count(), 1, 'the second Escape does not close the form')
    assert.equal(await create.getByLabel('İNDİRİM BAŞLIĞI *').inputValue(), 'Fren bakım fırsatı')
    await openBrands()
    await brands.getByLabel('Land Rover', { exact: true }).check()
    await windowFits(brands, 'brands')
    await inside(brands, 'Tamam').click()
    await brands.waitFor({ state: 'detached' })
    await create.getByText('1 marka seçildi').waitFor()
    await create.getByRole('button', { name: /^Model Ayarla/ }).click()
    const models = windowOf('Model Ayarla')
    await inside(models, 'Land Rover · Tüm modeller').click()
    await models.getByLabel('Defender', { exact: true }).check()
    await windowFits(models, 'models')
    await picture('models')
    await inside(models, 'Tamam').click()
    await models.waitFor({ state: 'detached' })
    await create.getByText('1 model seçildi').waitFor()
    // A refused save: the message is inside the window and nothing typed is lost.
    state.history.refuse = true
    await inside(create, 'Oluştur').click()
    await create.getByRole('alert').getByText('İndirim işlemi gerçekleştirilemedi.').waitFor()
    assert.ok(await create.getByRole('alert').evaluate(el => {
      const box = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
    }), 'the message is really on top')
    assert.equal(await page.getByRole('alert').and(page.locator('#indirimler > *')).count(), 0, 'not on the page behind')
    assert.equal(await create.getByLabel('İNDİRİM BAŞLIĞI *').inputValue(), 'Fren bakım fırsatı')
    assert.equal(await create.getByLabel('İNDİRİM (%) *').inputValue(), '15')
    assert.equal(await choice(create, 'Fren bakımı').getAttribute('aria-checked'), 'true')
    assert.deepEqual([state.history.refused, state.writes.length], [1, 0])
    await windowFits(create, 'editor')
    assert.ok(await create.evaluate(el => {
      const fields = el.querySelector('.overflow-y-auto'), save = el.querySelector('button.w-full.bg-mobile-brand')
      return fields.scrollHeight > fields.clientHeight && fields.getBoundingClientRect().bottom <= save.getBoundingClientRect().top
    }), 'the fields scroll above the save button')
    await picture('editor')
    state.history.refuse = false
    await inside(create, 'Oluştur').click()
    await create.waitFor({ state: 'detached' })
    await answerAlert('Başarılı', 'İndirim başarıyla oluşturuldu!')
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
    const change = windowOf('İndirimi Düzenle')
    await choice(change, 'Özel Seçim').waitFor()
    assert.equal(await choice(change, 'Özel Seçim').getAttribute('aria-checked'), 'true')
    await choice(change, 'Sabit Tutar').click()
    await choice(change, 'Hizmet Verdiğim Araçlar').click()
    await change.getByText('285 TL').waitFor()
    await choice(change, 'Fren bakımı').waitFor()
    await inside(change, 'Kaydet').click()
    await change.waitFor({ state: 'detached' })
    await answerAlert('Başarılı', 'İndirim başarıyla güncellendi!')
    await card.getByText('15 TL').waitFor()
    const edit = state.writes[1].data
    assert.equal(edit.service, undefined)
    assert.equal(edit.vehicle_filter_type, 'service_vehicles')
    assert.equal(edit.applicable_models, null)
    assert.equal(edit.applicable_brands, null)
    assert.equal(edit.end_date, state.writes[0].data.end_date)
    await button('Düzenle').click()
    await change.getByLabel('İNDİRİM BAŞLIĞI *').fill('Vazgeçilen')
    await inside(change, 'Kapat').click()
    await change.waitFor({ state: 'detached' })
    assert.equal(await card.getByText('Fren bakım fırsatı').count(), 1)
    assert.equal(state.writes.length, 2)
    const select = page.getByLabel('İşletme seç', { exact: true })
    await select.selectOption('702')
    await section.getByRole('link', { name: 'İndirim Oluştur', exact: true }).waitFor()
    assert.equal(await button('Yeni İndirim Ekle').count(), 0)
    await select.selectOption('703')
    await section.getByText('Henüz indirim eklenmemiş').waitFor()
    assert.equal(await card.count(), 0)
    await select.selectOption('701')
    await card.waitFor()
    await button('Sil').click()
    await answerAlert('İndirimi Sil?', 'Bu işlem geri alınamaz.', 'Vazgeç')
    assert.equal(state.writes.length, 2)
    await button('Sil').click()
    await answerAlert('İndirimi Sil?', 'Bu işlem geri alınamaz.', 'Sil')
    await answerAlert('Başarılı', 'İndirim silindi.')
    await section.getByText('Henüz indirim eklenmemiş').waitFor()
    assert.deepEqual(state.writes.map(w => w.method), ['POST', 'PUT', 'DELETE'])
    await page.goto(origin + '/profilim')
    await page.getByRole('link', { name: 'Geçmiş Servis Teklifleri' }).click()
    // Below lg: a card per offer, its detail in a dialog. From lg (P13): the offers are rows of a list and the
    // chosen one is open beside it, so there is neither a "Randevu detayı" button nor a dialog.
    const wide = width >= 1024
    const pane = page.locator('[aria-label="Seçili teklif"]')
    const detailButtons = page.getByRole('button', { name: 'Randevu detayı', exact: true })
    const details = wide ? page.getByRole('list', { name: 'Teklif listesi', exact: true }).getByRole('button') : detailButtons
    await details.first().waitFor()
    assert.equal(await details.count(), 2)
    const articles = wide ? pane.locator('article') : page.locator('article').filter({ has: details })
    assert.match(await articles.first().innerText(), /321,45/)
    if (wide) {
      assert.equal(await articles.count(), 1, 'one open offer')
      assert.match(await articles.first().innerText(), /#99/, 'the first offer is open by default')
      assert.equal(await detailButtons.count(), 0, 'no detail button beside the open offer')
    } else assert.match(await articles.last().innerText(), /#94/)
    await page.screenshot({ path: output + '/offers-' + width + '.png' })
    await details.last().click()
    const detail = wide ? pane : page.getByRole('dialog', { name: 'Randevu detayı #94' })
    if (wide) {
      await pane.locator('#appointment-94').waitFor()
      assert.match(await pane.innerText(), /#94/)
      assert.equal(await details.last().getAttribute('aria-current'), 'true')
      assert.equal(await page.getByRole('dialog').count(), 0, 'no detail window from lg')
    } else await detail.waitFor()
    assert.match(await detail.innerText(), /Örnek Sanayi · Onaylandı/)
    await detail.getByRole('button',{name:'Araç Bilgileri'}).click()
    assert.match(await detail.innerText(), /45\.000 km/)
    if (!wide) {
      await page.keyboard.press('Escape')
      await detail.waitFor({ state: 'detached' })
    }
    assert.equal(await details.count(), 2)
    state.history.allow = true
    await confirmClick(page, page.getByRole('button',{name:'Tümünü geçmişten kaldır'}))
    await page.getByText(/1 işlem doğrulanamadı/).waitFor()
    assert.deepEqual(state.history.requests,[[99,'service'],[94,'service']])
    // A background refresh right after the write must keep the confirmed removal.
    const reread = page.waitForResponse(res => new URL(res.url()).pathname === '/api/user/appointments' && res.url().includes('history=1'))
    await page.evaluate(() => window.dispatchEvent(new Event('th-appointment-refresh')))
    await reread
    await page.getByRole('button',{name:'Geçmişten kaldır',exact:true}).and(page.locator(':enabled')).first().waitFor()
    assert.equal(await details.count(), 1)
    assert.match(await articles.first().innerText(), /#94/)
    state.history.fail = false
    await confirmClick(page, page.getByRole('button',{name:'Geçmişten kaldır',exact:true}))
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
    console.log(width, 'PASS catalog retry, validation, two Escapes, refused save, custom models, counters, card edit, fixed price, business switches, delete cancel/confirm, profile menus, scoped offers and detail')
    await customerHistory(page, origin, width, state)
  } catch (error) {
    console.error(width, state.errors, await section.count() ? await section.innerText() : (await page.locator('body').innerText()).slice(0,650))
    throw error
  } finally { await page.close() }
}

// A background refresh disables these buttons for a few dozen ms, and a click in that window is dropped by the
// browser: press again until the confirmation opens. It is accepted once, so the write never runs twice.
async function confirmClick(page, button) {
  for (let i = 0; i < 5; i++) {
    const opened = page.waitForEvent('dialog', { timeout: 1500 }).then(async d => { await d.accept(); return true }, () => false)
    await button.click()
    if (await opened) return
  }
  throw Error('confirmation did not open')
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
  // E30-04/05: the profile has no "Hizmet türü" picker any more. The offers row follows the stored choice
  // th-service-type-<user id>, read when the page loads (ServiceMode useStoredServiceType), so every change
  // is followed by a reload: car_wash offers no history link; "all", industrial and no choice do.
  const stored = value => page.evaluate(value => {
    if (value === null) localStorage.removeItem('th-service-type-81'); else localStorage.setItem('th-service-type-81', value)
  }, value)
  const reload = async () => {
    await page.reload()
    await page.getByRole('heading',{level:1,name:'Profilim',exact:true}).waitFor()
    await page.locator('a[href="/profilim/favoriler"]').waitFor()
  }
  const offersRow = page.locator('a[href="/profilim/teklifler?gecmis=1"]')
  for (const [value, shown] of [[null, true], ['car_wash', false], ['all', true], ['industrial', true]]) {
    await stored(value); await reload()
    await offersRow.waitFor({state: shown ? 'visible' : 'detached'})
    assert.equal(await offersRow.count(), shown ? 1 : 0, 'stored type ' + value)
  }
  history.failRead = true
  await link('Geçmiş Tekliflerim').click()
  await button('Tekrar dene').waitFor()
  history.failRead = false
  await button('Tekrar dene').click()
  const cards = page.locator('main [data-offer-card]')
  const card = id => page.locator('[data-offer-card="'+id+'"]')
  const ask = name => page.getByRole('dialog',{name,exact:true})
  const answer = async (title, choice) => {
    await ask(title).getByRole('button',{name:choice,exact:true}).click()
    await ask(title).waitFor({state:'detached'})
  }
  await cards.first().waitFor()
  assert.equal(await cards.count(),2)
  assert.equal(history.legacy,0)
  // Mobile card: no status chip, no location, the service picture, year, rating; the container is no button.
  assert.equal(await cards.first().getAttribute('role'),null)
  assert.doesNotMatch(await card(99).innerText(),/Onaylandı/)
  assert.equal(await card(94).locator('img[src$="/uploads/ornek.jpg"]').count(),1)
  assert.equal(await card(94).getByText('2020',{exact:true}).count(),1)
  assert.equal(await card(94).getByText('4.6',{exact:true}).count(),1)
  await card(94).getByText('Değerlendirildi',{exact:true}).waitFor()
  assert.equal(await card(94).getByText('Değerlendirildi',{exact:true}).count(),1)
  assert.equal(await card(94).getByRole('button',{name:'Değerlendir',exact:true}).count(),0)
  const ratingDialog=page.getByRole('dialog',{name:'Servisi Değerlendir'})
  for (const key of ['Enter','Space']) {
    await card(99).getByRole('button',{name:'Değerlendir',exact:true}).focus()
    assert.ok(await card(99).getByRole('button',{name:'Değerlendir',exact:true}).evaluate(el=>el === document.activeElement),'the keyboard reaches the card buttons')
    await page.keyboard.press(key)
    await ratingDialog.waitFor()
    await page.keyboard.press('Escape')
    await ratingDialog.waitFor({state:'detached'})
  }
  assert.equal(await page.getByRole('dialog').count(),0,'no detail window on this screen')
  history.ratingError=true
  await button('Yenile').click()
  await page.getByRole('alert').getByText(/Değerlendirme alınamadı/).waitFor()
  await card(94).waitFor()
  assert.equal(await card(94).getByText('Değerlendirildi',{exact:true}).count(),0)
  assert.equal(await card(99).getByRole('button',{name:'Değerlendir',exact:true}).count(),0,'a failed read offers no rating')
  history.ratingError=false
  await page.getByRole('alert').getByRole('button',{name:'Tekrar dene'}).click()
  await card(94).getByText('Değerlendirildi',{exact:true}).waitFor()
  await card(99).getByRole('button',{name:'Değerlendir',exact:true}).waitFor()
  console.log(width,'PASS past offer: unrated, 503, retry and verified customer rating')
  await card(99).getByRole('button',{name:'Değerlendir',exact:true}).click()
  const dialog = ratingDialog
  await dialog.waitFor()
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
  await page.keyboard.press('Escape')
  await dialog.waitFor({state:'detached'})
  await card(94).getByRole('button',{name:'Detayları Göster'}).click()
  for (const [section, pattern] of [['Genel Bilgiler',/Fren sesi/],['Araç Bilgileri',/45\.000 km/],
    ['Ek Bilgiler',/fren.jpg/],['Tarih Bilgileri',/0,00 ₺/]]) {
    await card(94).getByRole('button',{name:section}).click()
    assert.match(await card(94).innerText(),pattern)
  }
  assert.equal(await page.getByRole('dialog').count(),0,'the sections open inside the card')
  assert.ok(await card(94).evaluate(el=>el.scrollWidth <= el.clientWidth + 1))
  await page.screenshot({path: output+'/customer-detail-'+width+'.png'})
  await card(99).getByRole('button',{name:'Yeniden Al',exact:true}).click()
  await answer('Yeniden Randevu Al','İptal')
  assert.ok(page.url().includes('gecmis=1'))
  await change(true)
  assert.equal(await page.getByRole('dialog').count(),0)
  await page.getByText('Geçmiş Teklif Yok').waitFor()
  await change(false)
  await cards.first().waitFor()
  history.allow = true
  history.requests = []
  history.fail = true
  await button('Tümünü geçmişten kaldır').click()
  await answer('Tüm Geçmişi Sil','İptal')
  assert.deepEqual(history.requests,[])
  await button('Tümünü geçmişten kaldır').click()
  await answer('Tüm Geçmişi Sil','Hepsini Sil')
  await page.getByText(/1 işlem doğrulanamadı/).waitFor()
  assert.deepEqual(history.requests,[[99,'user'],[94,'user']])
  assert.equal(await cards.count(),1)
  history.fail = false
  await card(94).getByRole('button',{name:'Randevuyu Sil',exact:true}).click()
  await answer('Randevuyu Sil','Sil')
  await page.getByText('Geçmiş Teklif Yok').waitFor()
  assert.deepEqual(history.requests.at(-1),[94,'user'])
  await page.goto(origin+'/profilim/teklifler')
  await page.getByText('Web talebi').click()
  await ask('Teklif Talebi Detayı').waitFor()
  assert.equal(await ask('Teklif Talebi Detayı').getByRole('button',{name:'Randevuyu Sil'}).count(),0)
  await page.keyboard.press('Escape')
  await ask('Teklif Talebi Detayı').waitFor({state:'detached'})
  assert.equal(history.legacy,1)
  history.hidden = []
  await page.goto(origin+'/profilim/teklifler?gecmis=1')
  let finish
  history.delay = new Promise(resolve=>{finish=resolve})
  history.requests = []
  const started = page.waitForRequest(req=>req.method()==='POST')
  await button('Tümünü geçmişten kaldır').click()
  await answer('Tüm Geçmişi Sil','Hepsini Sil')
  await started
  await change(true)
  await page.getByText('Geçmiş Teklif Yok').waitFor()
  finish()
  await change(false)
  await cards.first().waitFor()
  assert.deepEqual(history.requests,[[99,'user']])
  // The server finished hiding 99 after the account switch; 94 (same service and category) is always listed.
  await card(94).getByRole('button',{name:'Yeniden Al',exact:true}).click()
  await ask('Yeniden Randevu Al').getByRole('button',{name:'Randevu Al',exact:true}).click()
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
    browser = await chromium.launch({ channel: 'chrome', args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] })
{ const newContext = browser.newContext.bind(browser)
  browser.newContext = async (options) => {
    const context = await newContext(options)
    await context.addInitScript(() => { try { localStorage.setItem('th-permission-prompt-seen', '1') } catch { /* about:blank */ } })
    return context
  } }
    console.log('Next build', fs.readFileSync('.next/BUILD_ID', 'utf8'), 'Chrome', browser.version())
    for (const width of [390, 820, 1366]) {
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
