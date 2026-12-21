// Run in an isolated production build. Only synthetic accounts and the loopback fixture are used.
const assert = require('node:assert/strict')
const http = require('node:http')
const fs = require('node:fs')
const { chromium } = require('playwright')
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
        if (state.failure) return reply({},state.failure)
        const row = {id:10, user, title:'Randevu ' + user, description:'Saat 10.00', type:'appointment', date:'2026-12-20'}
        const rows = [row,{...row,id:11,user:97,title:'Yabancı kayıt'},{...row,id:12,type:'promotion',title:'Kampanya gizli'}]
        if (user === 71) rows.push({...row,id:13,type:'chat',title:'Servisten mesaj'})
        if (state.extra) rows.push({...row,id:14,type:'transaction',title:'Yeni kayıt'})
        const data = rows.filter(r=>!state.deleted.has(r.id)).map(r=>({...r,read:state.seen.has(r.id)}))
        if (state.hold && user === 71) await state.hold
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
    if (pathname === '/api/notifications/13' && req.method === 'DELETE') {
      state.writes.push(['DELETE',user,13])
      state.deleted.add(13)
      return reply({data:{id:13}})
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
      if (text.includes('Bildirim ayarları için giriş yapın.')) window.warnings.push('guest')
      if (text.includes('Standart Üye')) window.warnings.push('customer')
    }).observe(document,{childList:true,subtree:true})
  })
  let delay = 0, owner = false, deny = false
  const reads = []
  await page.route('**/*',async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/api/user/notifications-full' || url.pathname === '/api/user/notifications') {
      if (req.method()==='GET') reads.push(url.pathname)
      return route.continue()
    }
    if (req.method() !== 'GET') { state.errors.push(req.method()+' '+url.pathname); return route.abort() }
    if (!url.pathname.startsWith('/api/')) {
      if (delay && url.pathname.includes('/chunks/app/profilim/')) await pause(delay)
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
    if (path === 'service-flags') return route.fulfill({json:{disabled:['all','roadside','insurance','car_rental']}})
    if (path === 'notifications/preferences') return route.fulfill({json:{data:{masterEnabled:true}}})
    return route.fulfill({json:{data:[],features:{paymentMode:'lead_gen'}}})
  })
  const button = name => page.getByRole('button',{name,exact:true})
  const badge = page.locator('a[aria-label="Bildirimler"]:visible').first()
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
    await navigate('/profilim/bildirimler')
    await page.getByText('2 okunmamış bildirim').waitFor()
    await badge.waitFor()
    await pause(300)
    assert.equal(await badge.innerText(),'2')
    assert.equal(await page.getByText('Yabancı kayıt').count(),0)
    assert.equal(await page.getByText('Kampanya gizli').count(),0)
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
      assert.equal(initial,1)
      assert.equal(manual,1)
      assert.equal(await badge.innerText(),'3')
      assert.equal(state.badAuth,0)
      await page.screenshot({path:out+'/inbox-'+width+'.png'})
      const previous = count()
      state.failure=500
      await button('Yenile').click()
      await page.getByText('Bildirimler yüklenemedi. Yeniden deneyin.').waitFor()
      assert.equal(await badge.innerText(),'3')
      assert.equal(count()-previous,1)
      state.failure=0
      await button('Yenile').click()
      await page.getByText('3 okunmamış bildirim').waitFor()
      const changed = () => page.evaluate(()=>window.dispatchEvent(new Event('th-inbox-updated')))
      state.seen.add(10)
      await changed()
      await page.getByText('2 okunmamış bildirim').waitFor()
      assert.equal(await badge.innerText(),'2')
      await button('Seç').click()
      await page.getByRole('checkbox',{name:'Randevu 71'}).check()
      assert.ok(await button('Okundu işaretle').isDisabled())
      await page.getByRole('checkbox',{name:'Yeni kayıt'}).check()
      await button('Okundu işaretle').click()
      await page.getByText('1 okunmamış bildirim').waitFor()
      assert.deepEqual(state.writes,[['PUT',71,14]])
      state.seen.clear()
      state.writes.length=0
      await changed()
      await page.getByText('3 okunmamış bildirim').waitFor()
      await button('Listedekileri okundu işaretle').click()
      await page.getByRole('alert').filter({hasText:'1 bildirim güncellenemedi'}).waitFor()
      await page.getByText('1 okunmamış bildirim').waitFor()
      await page.waitForFunction(()=>[...document.querySelectorAll('a[aria-label="Bildirimler"]')].every(a=>a.textContent==='1'))
      assert.deepEqual(state.writes.map(w=>w[2]).sort(),[10,13,14])
      await button('Seç').click()
      await page.getByRole('checkbox',{name:'Servisten mesaj'}).check()
      page.once('dialog', d=>d.accept())
      await button('Seçilenleri sil').click()
      await page.getByText('Tüm bildirimler okundu').waitFor()
      assert.deepEqual(state.writes.at(-1),['DELETE',71,13])
      state.extra = false
      state.seen.clear()
      state.deleted.clear()
      let release
      state.hold = new Promise(resolve=>{ release=resolve })
      const before = state.inbox
      await refresh()
      for(let n=0; n<100 && state.inbox===before; n++) await pause(20)
      assert.ok(state.inbox>before)
      await login({id:72,username:'TestB',jwt:'fixture-b'})
      await button('Randevu 72').waitFor()
      release()
      state.hold = null
      await pause(400)
      assert.equal(await button('Randevu 71').count(),0)
      assert.equal(await badge.innerText(),'1')
    }
    owner=true
    let guest=0,wrongRole=0
    const rounds=observe ? 3 : 8
    for(let i=0;i<rounds;i++){
      delay=[0,80,310,650][i%4]
      await navigate('/profilim/tercihler')
      await page.getByText('Bildirim Kategorileri').waitFor()
      guest+=Number(await page.evaluate(()=>window.warnings.includes('guest')))
      await navigate('/profilim')
      await page.getByRole('heading',{name:'Test işletmesi',exact:true}).waitFor()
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
      await page.getByText('Bildirim ayarları için giriş yapın.').waitFor()
      assert.deepEqual(state.errors,[])
      assert.equal(state.badAuth,0)
      console.log(width,'PASS HTTP 500 recovery, notificationUpdated, mixed read selection, soft failure, delete, delayed response, account retry, guest')
    }
  } catch(error) {
    console.error(state.errors,{reads:count(),upstream:state.inbox,badge:await badge.count()?await badge.innerText():null}, (await page.locator('main').innerText()).slice(0,400))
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
    console.log('Build',fs.readFileSync('.next/BUILD_ID','utf8'),'Chrome',browser.version(),observe?'baseline':'verify')
    if (process.argv.includes('--compare-cars')) {
      for(const width of [390,1366]) await require('./compare-cars.browser.cjs')(browser,origin,width)
    } else if (process.argv.includes('--waitlist-concurrency')) {
      await require('./waitlist-concurrency.browser.cjs')(browser,origin,state)
    } else if (process.argv.includes('--selection')) {
      const selection = require('./selection.browser.cjs')
      for (const width of [390,1366]) await selection(browser,origin,width,state)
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
            if(document.body?.textContent.includes('Bildirim ayarları için giriş yapın.'))window.loginFlash=true
          }).observe(document,{subtree:true,childList:true})
        })
        let delay=0
        await page.route('**/*',async r=>{
          const req=r.request(),u=new URL(req.url())
          if(u.origin!==origin || (u.pathname==='/_next/image'&&!/^\/(?!\/)/.test(u.searchParams.get('url'))))return r.abort()
          if(!u.pathname.startsWith('/api/'))return r.continue()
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
