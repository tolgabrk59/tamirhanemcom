// Run in an isolated production build. Only synthetic accounts and the loopback fixture are used.
const assert = require('node:assert/strict')
const { guestLogin } = require('./_guest-session.cjs')
const http = require('node:http')
const fs = require('node:fs')
const { chromium } = require('playwright')
const { isolateEnv } = require('./_env.cjs')
isolateEnv()
const observe = process.argv.includes('--observe')
const out = 'output/playwright/inbox'
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + server.address().port))
  })
}
function fixture(state) {
  return http.createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost')
    const reply = (data, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(data))
    }
    const user = req.headers.authorization === 'Bearer fixture-a' ? 71 :
      req.headers.authorization === 'Bearer fixture-b' ? 72 : null
    // Public read of the legal pages the login window links to (lib/legal.ts); it never carries a user token.
    if (pathname === '/api/legal-documents' && req.method === 'GET') return reply({ data: [] })
    // Public server-side read, cached by Next: it reaches the fixture only once the cache entry expires.
    if (!user && pathname === '/api/app-config' && req.method === 'GET') return reply({ features: { paymentMode: 'lead_gen' } })
    if (state.search) return state.search(req,pathname,user,reply)
    if (!user) { state.badAuth++; return reply({}, 401) }
    if (state.panel) return state.panel(req, pathname, user, reply)
    if (req.method === 'GET') {
      if (pathname === '/api/users/me') return reply({id:user})
      if (pathname === '/api/appointments') {
        const row = { id:1, user:{id:user}, isOfferRequest:true, offerStatus:'Teklif Verildi' }
        return reply([row, {...row,id:2,user:{id:91}}, {...row,id:3,offerStatus:'Teklif Bekliyor'}])
      }
      if (pathname === '/api/notifications/preferences') return reply({data:{masterEnabled:true,categorySettings:{promotions:false}}})
      if (pathname === '/api/notifications') {
        state.inbox++
        const row = {id:10, user, title:'Randevu ' + user, description:'Saat 10.00', type:'appointment', date:'2026-12-20'}
        // E47-02: 61 characters get "Devamını oku", 60 do not.
        const rows = [row,{...row,id:11,user:97,title:'Yabancı kayıt'},{...row,id:12,type:'promotion',title:'Kampanya gizli'},
          {...row,id:15,type:'message',title:'Uzun mesaj',description:'Aracınızın bakımı tamamlandı. Aracınızın bakımı tamamlandı. Aracınız'.padEnd(61,'.')}]
        if (user === 71) rows.push({...row,id:13,type:'chat',title:'Servisten mesaj',description:'Teklifiniz hazır. Ayrıntılar için bildirime dokunun'.padEnd(60,'.')})
        if (state.extra) rows.push({...row,id:14,type:'transaction',title:'Yeni kayıt'})
        const data = rows.filter(r=>!state.deleted.has(r.id)).map(r=>({...r,read:state.seen.has(r.id)}))
        if (state.hold && user === 71) await state.hold
        // After a held read, so a probe can answer a 500 to a page that has read nothing yet (P16-11).
        if (state.failure) return reply({},state.failure)
        await pause(150)
        return reply({data})
      }
    }
    let raw = ''
    for await (const chunk of req) raw += chunk
    if (pathname === '/api/notifications/mark-as-read' && req.method === 'PUT') {
      const id = JSON.parse(raw).notificationId
      state.writes.push(['PUT',user,id])
      if (id === 13 && state.refuse) return reply({success:false})
      state.seen.add(id)
      return reply({success:true})
    }
    if (/^\/api\/notifications\/\d+$/.test(pathname) && req.method === 'DELETE') {
      const id = Number(pathname.split('/').pop())
      state.writes.push(['DELETE',user,id])
      state.deleted.add(id)
      return reply({data:{id}})
    }
    state.errors.push(req.method+' '+pathname)
    reply({}, 404)
  })
}
async function exercise(browser, origin, width, state) {
  Object.assign(state,{seen:new Set(),deleted:new Set(),writes:[],refuse:true,badAuth:0,inbox:0,extra:false,hold:null,failure:0})
  const page = await browser.newPage({viewport:{width,height:870},timezoneId:'Europe/Istanbul',serviceWorkers:'block'})
  page.setDefaultTimeout(7000)
  page.on('pageerror', error => state.errors.push([page.url(),error.message]))
  page.on('console', msg => {
    if (/Minified React error|hydration failed/i.test(msg.text())) state.errors.push([page.url(),msg.text()])
  })
  await page.addInitScript(() => {
    localStorage.setItem('tamirhanem-intro-seen','1')
    localStorage.setItem('th_user',JSON.stringify({id:71,username:'TestA',jwt:'fixture-a'}))
    window.warnings = []
    new MutationObserver(() => {
      const text = document.querySelector('main')?.textContent || ''
      if (text.includes('Giriş Gerekli')) window.warnings.push('guest')
      if (text.includes('Standart Üye')) window.warnings.push('customer')
    }).observe(document,{childList:true,subtree:true})
  })
  let delay = 0, owner = false, deny = false, flags = 200, flagGets = 0
  const reads = []
  await page.route('**/*',async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/api/user/notifications-full' || url.pathname === '/api/user/notifications') {
      if (req.method()==='GET') reads.push(url.pathname)
      return route.continue()
    }
  if (guestLogin(route)) return // the panel's one guest session (lib/mobil.ts ensureGuest); every other write is still unexpected
  if (req.method() !== 'GET') { state.errors.push(req.method()+' '+url.pathname); return route.abort() }
    if (!url.pathname.startsWith('/api/')) {
      if (delay && /\/chunks\/app\/(?:(?:\([^)]*\)|%28[^/]*%29)\/)*profilim\//.test(url.pathname)) await pause(delay)
      return route.continue()
    }
    const path = url.searchParams.get('path')
    if (path === 'account') {
      const id = req.headers().authorization === 'Bearer fixture-a' ? 71 : 72
      const service = owner ? {id:51,name:'Test işletmesi',service_type:'car_wash'} : null
      await pause(230)
      if (deny) return route.fulfill({status:503,json:{message:'fixture'}})
      return route.fulfill({json:{id,service,services:service ? [service] : []}})
    }
    if (path === 'service-flags') { flagGets++; return route.fulfill({status:flags,json:{disabled:['all','roadside','insurance','car_rental'],message:'fixture'}}) }
    if (path === 'notifications/preferences') return route.fulfill({json:{data:{masterEnabled:true}}})
    return route.fulfill({json:{data:[],features:{paymentMode:'lead_gen'}}})
  })
  const button = name => page.getByRole('button',{name,exact:true})
  const badge = page.locator('a[aria-label="Bildirimler"]:visible').first()
  // 5702afb repeats the page's subtitle (the count, or "Bildirim yok") in a live region for a reader (bildirimler/page.tsx:40,
  // sr-only: a 1px box, so not hidden for Playwright); the drawn one is the title row's own line (PanelPage [data-panel-title] p).
  const subtitle = text => page.locator('[data-panel-title] p').filter({ hasText: new RegExp('^' + text.replace(/[.*+?^$ {}()|[\]\\]/g, '\\$&') + '$') })
  const inbox = '/api/user/notifications-full'
  const refresh = () => page.evaluate(()=>window.dispatchEvent(new Event('th-inbox-push')))
  const login = user => page.evaluate(user=>{
    if (user) localStorage.setItem('th_user',JSON.stringify(user))
    else localStorage.removeItem('th_user')
    window.dispatchEvent(new Event('th-auth'))
  },user)
  const count = () => reads.filter(p=>p===inbox).length
  const navigate = path => page.goto(origin+path,{waitUntil:'domcontentloaded'})
  try {
    // P16-11: with nothing cached, a 500 is an error, not an empty inbox (the old check ran over a loaded list).
    let unhold
    state.hold = new Promise(resolve => { unhold = resolve })
    await navigate('/profilim/bildirimler')
    // P16-7, P16-8: while nothing is read the page says it is loading, and its subtitle is the mobile "Bildirim yok".
    await page.getByText('Bildirimler yükleniyor...').waitFor()
    assert.equal(await subtitle('Bildirim yok').innerText(), 'Bildirim yok', 'P16-8: the subtitle while loading is the mobile and panel one')
    await page.screenshot({path:out+'/inbox-loading-'+width+'.png'})
    state.hold = null
    state.failure = 500
    unhold()
    await page.getByText('Bildirimler yüklenemedi. Yeniden deneyin.').waitFor()
    assert.equal(await page.getByText('Henüz bildiriminiz yok').count(),0,'E47-07: a failed first read is not an empty inbox')
    assert.equal(await page.locator('article').count(),0,'nothing was read')
    await page.screenshot({path:out+'/inbox-empty-cache-500-'+width+'.png'})
    state.failure = 0
    await button('Yenile').click()
    await subtitle('3 bildirim • 3 okunmamış').waitFor()
    await badge.waitFor()
    await pause(300)
    assert.equal(await badge.innerText(),'3')
    assert.equal(await page.getByText('Yabancı kayıt').count(),0)
    assert.equal(await page.getByText('Kampanya gizli').count(),0)
    // E47-05: no filter; E47-04: the toolbar has the mobile texts and no preferences button (the profile menu owns the way).
    assert.equal(await page.locator('main button[aria-pressed]').count(),0)
    assert.equal(await button('Bildirim tercihleri').count(),0)
    assert.equal(await button('Tümünü Oku').count()+await button('Temizle').count(),0)
    for(const name of ['Yenile','Seç','Tümü Okundu','Tümünü Sil'])await button(name).waitFor()
    assert.equal(await page.locator('article').count(),3,'every type in one list')
    assert.equal(await page.getByRole('heading',{name:'Bildirimler',exact:true}).count(),1)
    const initial = count()
    await button('Yenile').click()
    await button('Servisten mesaj').waitFor()
    await pause(300)
    const manual = count()-initial
    state.extra = true
    await refresh()
    await button('Yeni kayıt').waitFor()
    await pause(250)
    console.log(width,{initial,manual,badgeAfterPush:await badge.innerText(),badAuth:state.badAuth})
    if (!observe) {
      assert.equal(initial,2,'the failed first read and the retry after it')
      assert.equal(manual,1)
      assert.equal(await badge.innerText(),'4')
      assert.equal(state.badAuth,0)
      await page.screenshot({path:out+'/inbox-'+width+'.png'})
      assert.ok(await page.locator('main button', {hasText:'Seç'}).first().locator('xpath=..').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'E47-04: the toolbar does not overflow')
      // E47-02: 61 characters open in place; the notice link is not followed.
      assert.equal(await button('Devamını oku').count(),1)
      await button('Devamını oku').click()
      await button('Daha az göster').waitFor()
      assert.equal(new URL(page.url()).pathname,'/profilim/bildirimler')
      await button('Daha az göster').click()
      assert.equal(await button('Devamını oku').count(),1)
      const previous = count()
      state.failure=500
      await button('Yenile').click()
      await page.getByText('Bildirimler yüklenemedi. Yeniden deneyin.').waitFor()
      assert.equal(await badge.innerText(),'4')
      assert.equal(count()-previous,1)
      assert.equal(await page.getByText('Henüz bildiriminiz yok').count(),0,'E47-07: an error is not an empty inbox')
      state.failure=0
      await button('Yenile').click()
      await subtitle('4 bildirim • 4 okunmamış').waitFor()
      const changed = () => page.evaluate(()=>window.dispatchEvent(new Event('th-inbox-updated')))
      state.seen.add(10)
      await changed()
      await subtitle('4 bildirim • 3 okunmamış').waitFor()
      assert.equal(await badge.innerText(),'3')
      await button('Seç').click()
      await button('Randevu 71').click()
      assert.ok(await button('Okundu').isDisabled(),'a read notice has nothing to mark')
      await button('Yeni kayıt').click()
      await button('Okundu').click()
      await subtitle('4 bildirim • 2 okunmamış').waitFor()
      assert.deepEqual(state.writes,[['PUT',71,14]])
      state.seen.clear()
      state.writes.length=0
      await changed()
      await subtitle('4 bildirim • 4 okunmamış').waitFor()
      await button('Tümü Okundu').click()
      await page.getByRole('alert').filter({hasText:'1 bildirim güncellenemedi'}).waitFor()
      await subtitle('4 bildirim • 1 okunmamış').waitFor()
      await page.waitForFunction(()=>[...document.querySelectorAll('a[aria-label="Bildirimler"]')].every(a=>a.textContent==='1'))
      assert.deepEqual(state.writes.map(w=>w[2]).sort(),[10,13,14,15])
      // E47-04: Tümü takes everything and turns into Hiçbiri.
      await button('Seç').click()
      await button('Tümü').click()
      await button('Hiçbiri').waitFor()
      await button('Hiçbiri').click()
      await button('Tümü').waitFor()
      await button('Seçimden çık').click()
      await button('Seç').click()
      await button('Servisten mesaj').click()
      // E47-06: a selected deletion goes at once, no browser dialog.
      const writesBefore=state.writes.length
      page.once('dialog', d=>{state.errors.push('browser dialog');d.dismiss()})
      await button('Sil').click()
      await button('Seç').waitFor()
      await subtitle('3 bildirim').waitFor()
      assert.equal(state.writes.length,writesBefore+1)
      assert.deepEqual(state.writes.at(-1),['DELETE',71,13])
      // E47-06: only the whole inbox asks, inside the page; nothing leaves before it is confirmed.
      await button('Tümünü Sil').click()
      const confirm=page.getByRole('dialog',{name:'Tüm Bildirimleri Sil'})
      await confirm.waitFor()
      await confirm.getByRole('button',{name:'Vazgeç'}).click()
      await subtitle('3 bildirim').waitFor()
      assert.equal(state.writes.length,writesBefore+1)
      await button('Tümünü Sil').click()
      await confirm.getByRole('button',{name:'Tümünü Sil'}).click()
      await page.getByText('Henüz bildiriminiz yok').waitFor()
      await page.getByText('Yeni bildirimler burada görünecek').waitFor()
      assert.equal(state.writes.length,writesBefore+4,'10, 14 and 15 deleted')
      state.extra = false
      state.seen.clear()
      state.deleted.clear()
      assert.equal(await page.locator('article').count(),0)
      let release
      state.hold = new Promise(resolve=>{ release=resolve })
      const before = state.inbox
      await refresh()
      for(let n=0; n<100 && state.inbox===before; n++) await pause(20)
      assert.ok(state.inbox>before)
      await login({id:72,username:'TestB',jwt:'fixture-b'})
      await subtitle('2 bildirim • 2 okunmamış').waitFor()
      await button('Randevu 72').waitFor()
      release()
      state.hold = null
      await pause(400)
      assert.equal(await button('Randevu 71').count(),0)
      assert.equal(await badge.innerText(),'2')
    }
    // E53-01: the stored type alone decides; service-flags is not asked.
    await page.evaluate(()=>localStorage.setItem('th-service-type-71','industrial'))
    flags=503
    const flagBefore=flagGets
    await navigate('/profilim/tercihler')
    await page.getByText('Yedek Parça Bildirimleri',{exact:true}).waitFor()
    await page.getByText('Bildirimleri yönetin',{exact:true}).waitFor()
    assert.equal(flagGets,flagBefore)
    await page.screenshot({path:out+'/prefs-industrial-'+width+'.png'})
    await page.evaluate(()=>localStorage.setItem('th-service-type-71','car_wash'))
    await navigate('/profilim/tercihler')
    await page.getByText('Oto yıkama bildirimlerinizi yönetin',{exact:true}).waitFor()
    await page.getByText('Bildirim Kategorileri').waitFor()
    assert.equal(await page.getByText('Yedek Parça Bildirimleri',{exact:true}).count(),0)
    assert.equal(flagGets,flagBefore)
    await page.screenshot({path:out+'/prefs-wash-'+width+'.png'})
    await page.evaluate(()=>localStorage.removeItem('th-service-type-71'))
    // E53: without a stored type the customer sees spare parts, as on mobile.
    await navigate('/profilim/tercihler')
    await page.getByText('Yedek Parça Bildirimleri',{exact:true}).waitFor()
    await page.getByText('Bildirimleri yönetin',{exact:true}).waitFor()
    assert.equal(flagGets,flagBefore)
    flags=200
    owner=true
    let guest=0,wrongRole=0
    const rounds=observe ? 3 : 8
    for(let i=0;i<rounds;i++){
      delay=[0,80,310,650][i%4]
      await navigate('/profilim/tercihler')
      await page.getByText('Bildirim Kategorileri').waitFor()
      guest+=Number(await page.evaluate(()=>window.warnings.includes('guest')))
      await navigate('/profilim')
      // P15-A's profile page titles the business "İşletmem"; the older page printed its name.
      await page.locator('main, body').first().getByRole('heading',{name:/^(Test işletmesi|İşletmem)$/}).first().waitFor()
      // E47-04: the preferences are reached from the profile menu row "Bildirimler". B.26: the page's own bell
      // (aria-label "Bildirim ayarları") is hidden below lg — the bar above carries the bell there — so the row is the
      // visible way at every width.
      // From lg the page's own bell (page.tsx:235, aria-label "Bildirim ayarları", no text) stands above the menu and
      // is the first visible link to the preferences; the row is told by its label, not by its order.
      const preferences=page.locator('main a[href="/profilim/tercihler"]:visible').filter({hasText:'Bildirimler'}).first()
      await preferences.waitFor()
      assert.ok((await preferences.innerText()).includes('Bildirimler'),'the row that leads to the preferences')
      wrongRole+=Number(await page.evaluate(()=>window.warnings.includes('customer')))
    }
    console.log(width,{loads:rounds*2,guest,wrongRole,errors:state.errors.length})
    if (!observe) {
      assert.equal(guest,0)
      assert.equal(wrongRole,0)
      deny=true
      await navigate('/profilim/tercihler')
      await button('Tekrar dene').waitFor()
      deny=false
      await button('Tekrar dene').click()
      await page.getByText('Bildirim Kategorileri').waitFor()
      await login(null)
      await page.locator('main').getByRole('heading',{name:'Giriş Gerekli',exact:true}).waitFor()
      assert.deepEqual(state.errors,[])
      assert.equal(state.badAuth,0)
      console.log(width,'PASS HTTP 500 recovery, notificationUpdated, read more, mixed read selection, Tümü/Hiçbiri, soft failure, direct and confirmed delete, stored service type, delayed response, account retry, guest')
    }
  } catch(error) {
    console.error(state.errors,{reads:count(),upstream:state.inbox,badge:await badge.count()?await badge.innerText():null}, (await page.locator('main').innerText()).slice(0,400))
    throw error
  } finally { await page.close() }
}
// P15-D E06: the assistant page on the phone fills the screen, the input stays above the tab bar, only the
// list scrolls; the typing bubble and the ticks follow the request; guests get the banner; md+ is the wide page and from lg it fills the window.
async function exerciseAssistant(browser, origin, width, state) {
  const height = width < 768 ? 844 : 910
  const page = await browser.newPage({viewport:{width,height},timezoneId:'Europe/Istanbul',serviceWorkers:'block'})
  page.setDefaultTimeout(7000)
  page.on('pageerror', error => state.errors.push([page.url(),error.message]))
  page.on('console', msg => { if (/Minified React error|hydration failed/i.test(msg.text())) state.errors.push([page.url(),msg.text()]) })
  let release, pending = 0, posts = 0
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/api/assistant' && req.method() === 'POST') {
      posts++
      pending++
      await new Promise(resolve => { release = resolve })
      pending--
      return route.fulfill({json:{success:true,response:'Randevunuz **yarın 10.00**.',tool_used:'randevu'}})
    }
  if (guestLogin(route)) return
  if (req.method() !== 'GET') { state.errors.push(req.method()+' '+url.pathname); return route.abort() }
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const name = url.searchParams.get('path')
    if (name === 'account') return route.fulfill({json:{id:71,services:[],service:null}})
    return route.fulfill({json:{data:[],disabled:[]}})
  })
  const measure = () => page.evaluate(() => {
    const list = document.querySelector('main [aria-live="polite"]'), send = document.querySelector('button[aria-label="Gönder"]')
    const bar = [...document.querySelectorAll('[aria-label="Uygulama"]')].find(el => el.getBoundingClientRect().width > 0) || document.body
    const box = el => { const r = el.getBoundingClientRect(); return {top:Math.round(r.top),bottom:Math.round(r.bottom),width:Math.round(r.width)} }
    // WCAG contrast of a text node against the nearest painted background behind it.
    const contrast = el => {
      const rgb = text => (text.match(/[\d.]+/g) || [0, 0, 0, 1]).map(Number)
      const lum = ([r, g, b]) => [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
      const fg = rgb(getComputedStyle(el).color)
      let node = el, bg
      while (node && (!bg || bg[3] === 0)) { bg = rgb(getComputedStyle(node).backgroundColor); node = node.parentElement }
      const [a, b] = [lum(fg) + 0.05, lum(bg || [255, 255, 255]) + 0.05]
      return Math.round(Math.max(a, b) / Math.min(a, b) * 100) / 100
    }
    return {
      list: {...box(list), scrollHeight:list.scrollHeight, clientHeight:list.clientHeight, grow:getComputedStyle(list).flexGrow, scrollable:getComputedStyle(list).overflowY},
      send: box(send), bar: box(bar), page: document.querySelector('[data-panel-page]').getBoundingClientRect().width,
      body: document.scrollingElement.scrollHeight, view: innerHeight, footer: document.querySelector('footer')?.getBoundingClientRect().height || 0,
      ticks: [...document.querySelectorAll('[data-status]')].map(el => el.textContent),
      tickContrast: [...document.querySelectorAll('[data-status]')].map(contrast),
      nestedLive: !!list.querySelector('[aria-live],[role="status"]'),
      listStyle: {maxHeight:getComputedStyle(list).maxHeight, minHeight:getComputedStyle(list).minHeight},
      // The sent bubble, the list it sits in and the screen: below lg the bubble is capped at 75vw (AssistantChat.tsx:359,
      // max-lg:max-w-[min(100%,75vw)], the app's 75% of the screen), from lg at 75% of the list.
      bubble: (() => { const el = list.querySelector('.justify-end .whitespace-pre-wrap'); return el ? {width:el.getBoundingClientRect().width, list:list.clientWidth, view:innerWidth} : null })(),
      avatars: document.querySelectorAll('main img[src="/testbott.webp"]').length, banner: !!document.querySelector('[aria-label="Misafir"]'),
      topLine: getComputedStyle(list).borderTopWidth,
      // 5702afb: on the phone the yellow 4px line is the top of the input bar under the conversation (AssistantChat.tsx:426
      // max-md:border-t-4), the list itself has no border there any more.
      inputLine: getComputedStyle(send.parentElement).borderTopWidth, inputLineColor: getComputedStyle(send.parentElement).borderTopColor,
    }
  })
  try {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('d-user')) { sessionStorage.setItem('d-user','1'); localStorage.setItem('tamirhanem-intro-seen','1'); localStorage.setItem('th_user',JSON.stringify({id:71,username:'TestA',phone:'5550000000',jwt:'fixture-a'})) }
    })
    await page.goto(origin+'/asistan')
    await page.getByRole('heading',{name:'TamirHanem Asistan'}).waitFor()
    await page.waitForFunction(() => document.querySelector('button[aria-label="Gönder"]') && !document.querySelector('[data-status]'))
    if (width < 768) await page.waitForFunction(() => [...document.querySelectorAll('nav[aria-label="Uygulama"]')].some(el => el.getBoundingClientRect().width > 0))
    await pause(300)
    let m = await measure()
    console.log(width, JSON.stringify(m))
    assert.equal(m.banner,false)
    assert.equal(m.avatars,2,'title and greeting')
    if (width < 768) {
      assert.deepEqual([m.topLine, m.inputLine, m.inputLineColor], ['0px', '4px', 'rgb(255, 197, 7)'], 'E06-07: the yellow 4px line above the input bar')
      assert.ok(m.send.bottom <= m.bar.top, 'E06-07: the input stays above the tab bar ('+m.send.bottom+' <= '+m.bar.top+')')
      assert.ok(m.send.top > 0, 'E06-07: the input is on the screen')
      // P15-A/P16-5: on the phone the assistant is the full screen without the legal footer, and the document does not move.
      assert.equal(m.footer, 0, 'E06-07: no legal footer under the full-screen assistant on the phone')
      assert.ok(m.body - m.view <= 0, 'E06-07: the document is exactly the screen, nothing below the fold ('+(m.body - m.view)+')')
      assert.equal(m.listStyle.maxHeight, 'none', 'E06-07: the list is not cut on the phone ('+m.listStyle.maxHeight+')')
      assert.equal(parseFloat(m.list.grow),1); assert.ok(m.list.clientHeight > 150, 'the list has room')
      assert.equal(m.list.scrollable,'auto')
      await page.screenshot({path:out+'/assistant-'+width+'.png'})
    } else {
      assert.ok(m.page >= Math.min(1120, width), 'md+: the full content width, no phone column ('+m.page+')')
      assert.ok(m.send.bottom <= m.view + 1)
      assert.ok(m.footer > 0, 'the legal footer stays from md')
      if (width < 1024) {
        assert.ok(Math.abs(parseFloat(m.listStyle.maxHeight) - m.view * 0.6) <= 1, 'E06-07: on the tablet the list is a window of 60 vh ('+m.listStyle.maxHeight+')')
        assert.ok(parseFloat(m.listStyle.minHeight) >= 320, 'E06-07: on the tablet the window is at least 320 px high ('+m.listStyle.minHeight+')')
      } else {
        // From lg the list takes the height the rest leaves: the page is exactly the window, the footer right under the input.
        const gap = () => page.evaluate(() => Math.round(document.querySelector('footer').getBoundingClientRect().top - document.querySelector('button[aria-label="Gönder"]').getBoundingClientRect().bottom))
        assert.equal(m.listStyle.maxHeight, 'none', 'lg: no 60 vh limit')
        assert.ok(m.list.clientHeight > 380, 'lg: the list fills the window ('+m.list.clientHeight+')')
        assert.ok(m.body <= m.view, 'lg: the page does not scroll ('+m.body+' <= '+m.view+')')
        assert.ok(await gap() <= 40, 'lg: no empty band between the input and the footer ('+await gap()+')')
        // A long conversation scrolls inside the list; nothing moves.
        await page.evaluate(() => { const el = document.createElement('div'); el.id = 'probe-long'; el.style.height = '3000px'; document.querySelector('main [aria-live="polite"]').append(el) })
        const long = await measure()
        assert.deepEqual([long.list.clientHeight, long.send.bottom, long.body], [m.list.clientHeight, m.send.bottom, m.body], 'lg: a long conversation keeps the page')
        assert.ok(long.list.scrollHeight > 3000, 'lg: it scrolls inside the list')
        // Picked files and the notice shorten the list: a reader at the end stays there, a reader above is not moved.
        const chatList = page.locator('main [aria-live="polite"]'), picker = page.locator('main input[type=file]')
        const spot = () => chatList.evaluate(el => ({top:Math.round(el.scrollTop), rest:el.scrollHeight - el.scrollTop - el.clientHeight, height:el.clientHeight}))
        const video = {name:'a.mp4',mimeType:'video/mp4',buffer:Buffer.from('x')}
        await chatList.evaluate(el => { el.scrollTop = el.scrollHeight })
        await picker.setInputFiles([video])
        await page.getByRole('button',{name:'Videoyu kaldır'}).waitFor()
        await pause(200)
        const picked = await spot()
        assert.ok(picked.height < long.list.clientHeight - 60, 'lg: the preview takes its height from the list ('+picked.height+')')
        assert.ok(Math.abs(picked.rest) <= 1, 'lg: the end of the conversation stays in view with a picked file ('+picked.rest+')')
        await page.screenshot({path:out+'/assistant-media-'+width+'.png'})
        await chatList.evaluate(el => { el.scrollTop = 500 })
        await picker.setInputFiles([{name:'a.mp3',mimeType:'audio/mpeg',buffer:Buffer.from('x')}])
        await page.locator('main p[role="alert"]').waitFor()
        await pause(200)
        const refused = await spot()
        assert.ok(refused.height < picked.height, 'lg: the notice takes its height from the list ('+refused.height+')')
        assert.equal(refused.top, 500, 'lg: a reader above the end is not moved')
        // An accepted file clears the notice; then both are removed.
        await picker.setInputFiles([video])
        await page.locator('main p[role="alert"]').waitFor({state:'detached'})
        for (let left = 2; left > 0; left--) await page.getByRole('button',{name:'Videoyu kaldır'}).first().click()
        await page.getByRole('button',{name:'Videoyu kaldır'}).waitFor({state:'detached'})
        await chatList.evaluate(el => { el.scrollTop = 0 })
        assert.equal((await measure()).list.clientHeight, m.list.clientHeight, 'lg: the list takes its height back')
        await page.setViewportSize({width:1024,height:600})
        const low = await measure()
        assert.ok(low.list.clientHeight >= 236, 'lg, low window: the list keeps about 240 px ('+low.list.clientHeight+')')
        assert.ok(low.send.bottom <= low.view, 'lg, low window: the input is on the screen ('+low.send.bottom+' <= '+low.view+')')
        await page.screenshot({path:out+'/assistant-1024x600.png'})
        await page.setViewportSize({width,height})
        await page.evaluate(() => document.getElementById('probe-long').remove())
      }
      await page.screenshot({path:out+'/assistant-'+width+'.png'})
    }
    assert.equal(m.nestedLive, false, 'P16-9: no live region inside the live list')
    // P16-9: the Enter that confirms an IME candidate does not send.
    const compose = () => page.getByLabel('Mesajınız').evaluate(el => el.dispatchEvent(new KeyboardEvent('keydown', {key:'Enter', bubbles:true, isComposing:true})))
    await page.getByLabel('Mesajınız').fill('Randevularımı göster')
    await compose(); await pause(200)
    assert.equal(posts, 0, 'P16-9: an IME Enter sends nothing')
    assert.equal(await page.getByLabel('Mesajınız').inputValue(), 'Randevularımı göster', 'P16-9: the text stays')
    // P15-D-06: a long message takes at most 75% of the list, like the mobile bubble (Assistant.tsx maxWidth); below lg the
    // cap is 75% of the screen (AssistantChat.tsx:359), the list being narrower than the screen there.
    await page.getByLabel('Mesajınız').fill('Randevularımı göster. '.repeat(40).trim())
    await page.getByRole('button',{name:'Gönder',exact:true}).click()
    const consent = page.getByRole('button',{name:'Kabul Ediyorum'})
    await consent.waitFor({timeout:3000}).catch(() => {})
    if (await consent.count()) await consent.click()
    await page.waitForFunction(() => document.querySelector('[data-status]'))
    m = await measure()
    assert.deepEqual(m.ticks.slice(0,2),['Gönderildi','Yanıt hazırlanıyor...'],'E06-06: sent while the request is out; E06-05: the typing bubble')
    assert.equal(m.avatars,3,'the typing bubble carries the bot')
    const room = m.bubble && (width < 1024 ? m.bubble.view : m.bubble.list)
    assert.ok(m.bubble && m.bubble.width <= room * 0.75 + 1, 'P15-D-06: the bubble is at most 75% of ' + (width < 1024 ? 'the screen' : 'the list') + ' ('+JSON.stringify(m.bubble)+')')
    assert.ok(m.bubble && m.bubble.width > room * 0.6, 'P15-D-06: the long message fills its 75% ('+JSON.stringify(m.bubble)+')')
    assert.equal(posts,1)
    await page.screenshot({path:out+'/assistant-typing-'+width+'.png'})
    release()
    await page.waitForFunction(() => !document.querySelector('[data-status]') || ![...document.querySelectorAll('[data-status]')].some(el => el.textContent.includes('Yanıt hazırlanıyor')))
    m = await measure()
    assert.deepEqual(m.ticks,['İletildi'],'E06-06: delivered on the answer')
    assert.ok(m.tickContrast.every(value => value >= 4.5), 'P16-9: the status text is at least 4.5:1 ('+m.tickContrast+')')
    console.log(width, 'P16 bubble', JSON.stringify(m.bubble), 'tick contrast', m.tickContrast.join(','), 'list box', JSON.stringify(m.listStyle))
    assert.equal(m.avatars,3,'the answer carries the bot (title, greeting, answer; the typing bubble is gone)')
    if (width < 768) { const after = await measure(); assert.ok(after.body - after.view <= after.footer + 1); assert.ok(after.send.bottom <= after.bar.top) }
    // E06-04: a guest sees the banner under the title; dismissed for good.
    await page.evaluate(() => { localStorage.removeItem('th_user'); window.dispatchEvent(new Event('th-auth')) })
    await page.locator('[aria-label="Misafir"]').waitFor()
    await page.getByRole('button',{name:'Misafir mesajını kapat'}).click()
    await page.locator('[aria-label="Misafir"]').waitFor({state:'detached'})
    await page.reload()
    await page.getByRole('heading',{name:'TamirHanem Asistan'}).waitFor()
    await page.waitForFunction(() => document.querySelector('button[aria-label="Gönder"]'))
    assert.equal(await page.locator('[aria-label="Misafir"]').count(),0,'dismissed once it stays away')
    assert.equal(await page.evaluate(() => localStorage.getItem('guestBannerDismissed')),'true')
    assert.deepEqual(state.errors,[])
    console.log(width,'PASS assistant: screen fill, tab bar, own scroll, sent/delivered, typing bubble, guest banner')
  } catch (error) {
    console.error(width, page.url(), state.errors, (await page.locator('body').innerText()).slice(0,300))
    await page.screenshot({path:out+'/assistant-failure-'+width+'.png'})
    throw error
  } finally { await page.close() }
}
async function run(){
  fs.mkdirSync(out,{recursive:true})
  const state={errors:[]}
  const mock=fixture(state)
  process.env.STRAPI_API_URL=await listen(mock)+'/api'
  process.env.STRAPI_API_TOKEN='fixture-nonuser'
  process.env.NODE_ENV='production'
  const app=require('next')({dev:false,hostname:'127.0.0.1'})
  const server=http.createServer(app.getRequestHandler())
  let browser
  try {
    await app.prepare()
    const origin=await listen(server)
    browser=await chromium.launch({channel:'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']})
    // The first-visit "Bildirim ve konum izinleri" window (PermissionModal, lib/devicePermissions promptKey) covers the
    // page and takes the clicks; no probe of this driver measures it, so every context starts with it already seen.
    const newContext = browser.newContext.bind(browser)
    browser.newContext = async options => {
      const context = await newContext(options)
      await context.addInitScript(() => { try { localStorage.setItem('th-permission-prompt-seen', '1') } catch { /* about:blank */ } })
      return context
    }
    console.log('Build',fs.readFileSync('.next/BUILD_ID','utf8'),'Chrome',browser.version(),observe?'baseline':'verify')
    if (process.argv.includes('--compare-cars')) {
      for(const width of [390,1366]) await require('./compare-cars.browser.cjs')(browser,origin,width)
    } else if (process.argv.includes('--waitlist-concurrency')) {
      await require('./waitlist-concurrency.browser.cjs')(browser,origin,state)
    } else if (process.argv.includes('--selection')) {
      const selection = require('./selection.browser.cjs')
      for (const width of [390,820,1366]) await selection(browser,origin,width,state)
    } else if (process.argv.includes('--discovery')) {
      const discovery = require('./discovery.browser.cjs')
      for (const width of [390,1366]) await discovery(browser,origin,width,state,observe)
    } else if (process.argv.includes('--stories')) {
      const stories = require('./stories.browser.cjs')
      for (const width of [390,1366]) await stories(browser,origin,width,state)
    } else if (process.argv.includes('--discounts')) {
      const discounts = require('./discounts.browser.cjs')
      for (const width of [390,1366]) await discounts(browser,origin,width,state)
    } else if (process.argv.includes('--general-campaigns')) {
      const campaigns = require('./general-campaigns.browser.cjs')
      for (const width of [390,1366]) await campaigns(browser,origin,width,state)
    } else if (process.argv.includes('--providers')) {
      const providers = require('./provider-list.browser.cjs')
      for (const width of [390,1366]) await providers(browser,origin,width,state)
    } else if (process.argv.includes('--search')) {
      const search = require('./search.browser.cjs')
      for (const width of [390,1366]) await search(browser,origin,width,state)
    } else if (process.argv.includes('--favorites')) {
      const favorites = require('./favorites.browser.cjs')
      for (const width of [390,1366]) await favorites(browser,origin,width,state)
    } else if (process.argv.includes('--assistant')) {
      for (const width of [390,820,1366]) await exerciseAssistant(browser,origin,width,state)
    } else if (process.argv.includes('--panel')) {
      const exercisePanel = require('./notification-panel.browser.cjs')
      for (const width of [390,1366]) await exercisePanel(browser,origin,width,state)
    } else if (process.argv.includes('--profile-reloads')) {
      for(const width of [390,1366]){
        const page=await browser.newPage({viewport:{width,height:width===390?844:910},timezoneId:'Europe/Istanbul',serviceWorkers:'block'})
        const issues=[]
        page.on('pageerror',err=>issues.push([page.url(),err.message]))
        page.on('console',m=>{if(/#418|hydration failed|did not match/i.test(m.text()))issues.push([page.url(),m.text()])})
        await page.addInitScript(()=>{
          localStorage.setItem('tamirhanem-intro-seen','1')
          localStorage.setItem('th_user',JSON.stringify({id:71,name:'Test Müşteri',username:'Test',jwt:'fixture-a'}))
          window.loginFlash=false
          new MutationObserver(()=>{
            if(document.body?.textContent.includes('Giriş Gerekli'))window.loginFlash=true
          }).observe(document,{subtree:true,childList:true})
        })
        let delay=0
        await page.route('**/*',async r=>{
          const req=r.request(),u=new URL(req.url())
          if(u.origin!==origin || (u.pathname==='/_next/image'&&!/^\/(?!\/)/.test(u.searchParams.get('url'))))return r.abort()
          if(!u.pathname.startsWith('/api/'))return r.continue()
  if(guestLogin(r))return
  if(req.method()!=='GET'){issues.push(req.method()+' '+u.pathname);return r.abort()}
          const path=u.searchParams.get('path')
          if(path==='account'){
            await pause(delay)
            return r.fulfill({json:{id:71,services:[],service:null}})
          }
          if(path==='notifications/preferences')return r.fulfill({json:{data:{masterEnabled:true,categorySettings:{}}}})
          return r.fulfill({json:{success:true,data:[],disabled:[]}})
        })
        let loads=0
        for(delay of [0,0,250,0,1100,0,0]){
          for(const path of ['/profilim','/profilim/tercihler']){
            await page.goto(origin+path,{waitUntil:'domcontentloaded'})
            await page.locator('main').getByText(path==='/profilim'?'Test Müşteri':'Bildirim Kategorileri',{exact:true}).first().waitFor({timeout:7000})
            assert.equal(await page.evaluate(()=>window.loginFlash),false)
            loads++
          }
        }
        await pause(300)
        await page.close()
        assert.deepEqual(issues,[])
        console.log(width,'PASS',loads,'signed-in profile/preferences loads; account delay 0/250/1100 ms; no login flash or hydration errors')
      }
    } else if (process.argv.includes('--rollover')) {
      const page = await browser.newPage({timezoneId:'Europe/Istanbul',serviceWorkers:'block'})
      const issues = []
      page.on('pageerror',e=>issues.push(e.message))
      await page.route('**/*',route=>{
        const u = new URL(route.request().url())
        if(u.origin!==origin)return route.abort()
        return u.pathname.startsWith('/api/') ? route.fulfill({json:{data:[]}}) : route.continue()
      })
      const year = new Date().getFullYear()+1
      await page.addInitScript(year=>{
        const RealDate = Date
        window.Date=class extends RealDate {
          constructor(...args){ super(...(args.length ? args : [year,0,1,12])) }
          static now(){return new RealDate(year,0,1,12).getTime()}
        }
        localStorage.setItem('tamirhanem-intro-seen','1')
      },year)
      for(const path of ['/profilim','/profilim/tercihler']){
        const response=await page.goto(origin+path)
        const html=await response.text()
        await page.waitForFunction(()=>document.querySelector('footer')?.innerText.includes('TamirHanem'))
        await pause(500)
        const rendered=await page.locator('footer').innerText()
        console.log(path,{year,htmlHasOldYear:html.includes(String(year-1)),clientHasNewYear:rendered.includes(String(year)),issues:issues.map(s=>s.slice(0,60))})
        if(!observe) {
          assert.deepEqual(issues,[])
          assert.ok(rendered.includes(String(year)))
        }
      }
      await page.close()
    } else for (const width of [390,1366]) await exercise(browser,origin,width,state)
    assert.deepEqual(state.errors,[])
  } finally {
    await browser?.close()
    server.close()
    mock.close()
    await app.close()
  }
}
run().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
