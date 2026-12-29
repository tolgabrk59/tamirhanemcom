// Run with node scripts/inbox.browser.cjs --panel, which supplies the two loopback servers.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { guestLogin } = require('./_guest-session.cjs')
const out = 'output/playwright/notification-panel'
const pause = ms => new Promise(resolve=>setTimeout(resolve,ms))
const makeRows = (size,user=71) => Array.from({length:size},(_,i)=>({
  id:i+1,user,title:['Randevu Onaylandı','Yeni teklif','Servis mesajı','Ödemeniz gönderildi','Sistem duyurusu','Kampanya'][i] || 'Bildirim '+(i+1),
  description:i===0 ? 'Randevunuz için servis bilgilerini kontrol edin. Saat 11.00.'.padEnd(61,'!') : i===1 ? 'Bakım teklifiniz hazır. Ayrıntılar için bildirime dokunun.'.padEnd(60,'.') : 'İçerik '+(i+1),
  relatedId:42, type:['appointment','offer','message','transaction','system','promotion'][i] || 'system',
  date:new Date(Date.now()-i*3600000).toISOString(),read:false,
})).reverse()

module.exports = async function exercisePanel(browser,origin,width,state){
  fs.mkdirSync(out,{recursive:true})
  let rows=makeRows(6), owner=false, blockRead, blockWrite, rejectId=0, panelGets=0, logins=0
  const writes=[]
  state.badAuth=0
  state.panel=async (req,path,user,reply)=>{
    if (req.method==='GET') {
      if(path==='/api/users/me')return reply({id:user})
      if(path==='/api/appointments')return reply([])
      if(path==='/api/notifications/preferences')return reply({data:{masterEnabled:true,categorySettings:{promotions:false}}})
      if(path==='/api/notifications'){
        const data=structuredClone(user===71?rows:[{id:200,user:72,title:'İkinci hesap',type:'system'}])
        data.push({id:201,user:73,title:'Yabancı bildirim'})
        if(blockRead){const gate=blockRead; blockRead=null; await gate}
        return reply({data})
      }
    }
    if(req.method==='PUT' && path==='/api/notifications/mark-as-read'){
      let body=''
      for await (const chunk of req) body+=chunk
      const id=JSON.parse(body).notificationId
      writes.push([req.method,user,id])
      if(blockWrite)await blockWrite
      if(id===rejectId)return reply({success:false})
      const item=rows.find(n=>n.id===id && n.user===user)
      if(item)item.read=true
      return reply({success:!!item})
    }
    if(req.method==='DELETE' && /^\/api\/notifications\/\d+$/.test(path)){
      const id=Number(path.split('/').pop())
      writes.push([req.method,user,id])
      if(id===rejectId)return reply({},403)
      rows=rows.filter(n=>n.id!==id || n.user!==user)
      return reply({data:{id}})
    }
    state.errors.push([req.method,path])
    reply({},404)
  }
  const page=await browser.newPage({viewport:{width,height:870},timezoneId:'Europe/Istanbul',serviceWorkers:'block'})
  page.setDefaultTimeout(6000)
  page.on('pageerror',error=>state.errors.push(error.message))
  page.on('console',msg=>{ if (msg.type()==='error' && /Error:|#418/.test(msg.text())) console.log(msg.text().slice(0,350)) })
  const a={id:71,username:'Test A',jwt:'fixture-a'}
  const b={id:72,username:'Test B',jwt:'fixture-b'}
  await page.addInitScript(user=>{
    localStorage.setItem('tamirhanem-intro-seen','1')
    if(!localStorage.getItem('th_user') && !location.pathname.startsWith('/servis-ara/')) localStorage.setItem('th_user',JSON.stringify(user))
  },a)
  const services=[{id:51,name:'Test işletmesi',service_type:'car_wash'},{id:53,name:'Diğer işletme',service_type:'industrial'}]
  await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname
    if(url.origin!==origin)return route.abort()
    // The panel's one guest session on the first click of a guest (lib/mobil.ts ensureGuest); every other write below still counts.
    if(guestLogin(route))return
    if(path==='/_next/image' && /^https?:/.test(url.searchParams.get('url'))){
      state.errors.push('unexpected remote image request')
      return route.abort()
    }
    if(path==='/api/user/notifications-full'||path==='/api/user/notifications'){
      if(url.searchParams.get('view')==='panel')panelGets++
      return route.continue()
    }
    const json=json=>route.fulfill({json})
    if(path==='/api/auth/login' && req.method()==='POST'){logins++;return json({success:true,user:a,jwt:a.jwt})}
    if(req.method()!=='GET'){state.errors.push([req.method(),path]);return route.abort()}
    if(!path.startsWith('/api/'))return route.continue()
    const routeName=url.searchParams.get('path')
    if(routeName==='service-flags')return json({disabled:['roadside','insurance']})
    if(path==='/api/home' && url.searchParams.get('kind')==='weather')return json({data:null})
    if(routeName==='account'){
      const id=req.headers().authorization==='Bearer fixture-b'?72:71
      return json({id,services:owner?services:[],service:owner?services[0]:null})
    }
    if(routeName==='services/51'||routeName==='services/53')return json({data:services.find(s=>routeName.endsWith(String(s.id)))})
    if(path==='/api/services/51')return json({success:true,data:{...services[0],location:'İzmir',categories:[]}})
    if(routeName==='platform-loyalty/my-status')return json({data:{currentCycleWashes:3,targetWashes:5,availableRewards:0}})
    return json({success:true,data:[],features:{paymentMode:'lead_gen'}})
  })
  const panel=page.getByRole('dialog',{name:'Bildirimler',exact:true})
  const btn=name=>panel.getByRole('button',{name,exact:true})
  const bell=page.locator('button[aria-haspopup="dialog"][aria-label^="Bildirimler"]:visible')
  const waitBell=async count=>{
    await bell.waitFor()
    await page.waitForFunction(n=>[...document.querySelectorAll('button[aria-haspopup="dialog"]')].some(el=>
      el.getBoundingClientRect().width && el.getAttribute('aria-label')===(n?'Bildirimler, '+n+' okunmamış':'Bildirimler')),count)
  }
  const open=async()=>{
    const before=panelGets
    await bell.click()
    await panel.waitFor()
    await panel.locator('[aria-busy=false]').waitFor()
    assert.equal(panelGets,before+1)
  }
  const closed=()=>panel.waitFor({state:'detached'})
  const push=()=>page.evaluate(()=>window.dispatchEvent(new Event('th-inbox-updated')))
  const login=user=>page.evaluate(user=>{
    if(user)localStorage.setItem('th_user',JSON.stringify(user))
    else localStorage.removeItem('th_user')
    window.dispatchEvent(new Event('th-auth'))
  },user)
  try{
    const home=origin+'/oto-yikama'
    assert.deepEqual(rows.slice(-2).map(n=>n.description.length),[60,61])
    await page.goto(home)
    await waitBell(5)
    await page.locator('[data-loyalty-bubble]').waitFor()
    // The city list left the home; the text in the search box shows that the page was not reloaded.
    assert.equal(await page.locator('#wash-city').count(),0)
    const text=page.locator('#wash-search')
    await text.fill('köpük')
    const checkPage=async stage=>{
      const state=await page.evaluate(()=>({time:performance.timeOrigin,text:document.querySelector('#wash-search')?.value,
        nav:performance.getEntriesByType('navigation')[0]?.type,modal:!!history.state?.thHomePanel,scroll:scrollY}))
      console.log(stage,JSON.stringify(state))
    }
    await checkPage('typed')
    await open()
    await panel.getByText('6 bildirim • 6 okunmamış').waitFor()
    assert.equal(await page.locator('[data-loyalty-bubble]').isVisible(),false)
    await checkPage('open')
    assert.equal(await panel.getByText('Yabancı bildirim').count(),0)
    assert.deepEqual(await panel.locator('article button:first-of-type').evaluateAll(els=>els.map(el=>el.ariaLabel)),rows.map(n=>n.title).reverse())
    assert.equal(await btn('Devamını oku').count(),1)
    await btn('Devamını oku').click()
    await btn('Daha az göster').click()
    await panel.locator('[aria-busy]').evaluate(el=>el.scrollTop=0)
    await pause(370)
    assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.contains(document.activeElement)))
    await page.screenshot({path:out+'/home-'+width+'.png'})
    const card=btn('Yeni teklif')
    const box=await card.boundingBox()
    await page.mouse.move(box.x+20,box.y+22)
    await page.mouse.down()
    await pause(610)
    await page.mouse.up()
    await btn('Seçimden çık').waitFor()
    assert.equal(await card.getAttribute('aria-pressed'),'true')
    assert.equal(writes.length,0)
    await btn('Okundu').click()
    await panel.getByText('6 bildirim • 5 okunmamış').waitFor()
    assert.deepEqual(writes,[['PUT',71,2]])
    await btn('Tümünü Sil').click()
    await checkPage('confirm')
    const confirm=page.getByRole('dialog',{name:'Tüm Bildirimleri Sil'})
    await confirm.getByRole('button',{name:'Vazgeç'}).click()
    assert.equal(writes.length,1)
    await btn('Geri').click()
    await closed()
    await checkPage('closed')
    await page.locator('[data-loyalty-bubble]').waitFor()
    assert.equal(page.url(),home)
    assert.equal(await text.inputValue(),'köpük')
    await waitBell(4)
    // Shown once here because this check failed once in five runs on 2026-12-25 without a capture of what had the focus.
    console.log('focus after close', JSON.stringify(await page.evaluate(()=>{const el=document.activeElement;return {tag:el?.tagName,label:el?.getAttribute('aria-label'),guest:localStorage.getItem('th_guest'),bells:[...document.querySelectorAll('button[aria-haspopup="dialog"][aria-label^="Bildirimler"]')].map(b=>({w:b.getBoundingClientRect().width,expanded:b.getAttribute('aria-expanded')}))}})))
    await page.waitForFunction(()=>document.activeElement?.matches('button[aria-haspopup="dialog"][aria-label^="Bildirimler"]'))
    await open()
    await btn('Seç').click()
    await btn('Tümü').click()
    await btn('Hiçbiri').click()
    await btn('Servis mesajı').click()
    await page.screenshot({path:out+'/selection-'+width+'.png'})
    await page.goBack()
    await closed()
    assert.equal(page.url(),home)
    assert.equal(await text.inputValue(),'köpük')
    await open()
    await btn('Seç').waitFor()
    rejectId=3
    await btn('Servis mesajı bildirimini sil').click()
    await panel.getByRole('alert').waitFor()
    await btn('Servis mesajı').waitFor()
    rejectId=0
    await btn('Servis mesajı bildirimini sil').click()
    await panel.getByText('5 bildirim • 4 okunmamış').waitFor()
    rows=[]
    await push()
    await panel.getByText('Henüz bildiriminiz yok').waitFor()
    await page.keyboard.press('Escape')
    await closed()
    await waitBell(0)
    rows=makeRows(100).map(n=>({...n,type:'system'}))
    await push()
    await waitBell(100)
    assert.equal(await bell.innerText(),'99+')
    await open()
    await panel.getByText('100 bildirim • 100 okunmamış').waitFor()
    await btn('Bildirim merkezini aç').click()
    await page.waitForURL('**/profilim/bildirimler')
  // The page's subtitle shows the count; since 5702afb the same sentence is announced by an sr-only aria-live copy
  // (bildirimler/page.tsx), so the visible one is told by the absence of the sr-only class.
  await page.getByText('100 bildirim • 100 okunmamış').and(page.locator(':not(.sr-only)')).waitFor()
  assert.equal(await page.locator('p.sr-only[aria-live="polite"]').getByText('100 bildirim • 100 okunmamış').count(),1,'the count is announced')
    owner=true
    rows=makeRows(10)
    const business=origin+'/isletmem' // the only page with the in-place panel (P07)
    await page.goto(business)
    await waitBell(10)
    assert.equal(await bell.innerText(),'9+')
    const select=page.getByLabel('İşletme seç',{exact:true})
    await select.selectOption('53')
    await page.getByRole('heading',{name:'Diğer işletme',exact:true}).waitFor()
    await open()
    await panel.getByText('10 bildirim • 10 okunmamış').waitFor()
    await btn('Seç').click()
    await btn('Sistem duyurusu').click()
    await btn('Sil').click()
    await panel.getByText('9 bildirim • 9 okunmamış').waitFor()
    await page.keyboard.press('Escape')
    await closed()
    assert.equal(await select.inputValue(),'53')
    await waitBell(9)
    await open()
    rejectId=7
    await btn('Tümü Okundu').click()
    await panel.getByText('9 bildirim • 1 okunmamış').waitFor()
    await panel.getByText('1 bildirim güncellenemedi. Tekrar deneyin.').waitFor()
    assert.deepEqual(rows.filter(n=>!n.read).map(n=>n.id),[7])
    rejectId=0
    await btn('Tümü Okundu').click()
    await panel.getByText('9 bildirim',{exact:true}).waitFor()
    await page.keyboard.press('Escape')
    await closed()
    await waitBell(0)
    let release
    blockRead=new Promise(r=>{release=r})
    await bell.click()
    await panel.getByText('Bildirimler yükleniyor...').waitFor()
    for(let i=0;blockRead && i<100;i++)await pause(10)
    assert.ok(!blockRead)
    rows=makeRows(1)
    await push()
    await panel.getByText('1 bildirim • 1 okunmamış').waitFor()
    release()
    await pause(230)
    assert.equal(await panel.locator('article').count(),1)
    await login(b)
    await closed()
    await waitBell(1)
    await open()
    await btn('İkinci hesap').waitFor()
    assert.equal(await btn('Randevu Onaylandı').count(),0)
    await login(a)
    await closed()
    await waitBell(1)
    await open()
    blockWrite=new Promise(r=>{release=r})
    const started=page.waitForRequest(req=>req.method()==='PUT')
    await btn('Randevu Onaylandı').click()
    await started
    assert.equal(page.url(),business)
    await page.keyboard.press('Escape')
    await closed()
    await open()
    release()
    blockWrite=null
    await panel.getByText('1 bildirim',{exact:true}).waitFor()
    assert.equal(page.url(),business)
    await btn('Tümünü Sil').click()
    await confirm.getByRole('button',{name:'Tümünü Sil'}).click()
    await panel.getByText('Henüz bildiriminiz yok').waitFor()
    rows=[{id:45,user:71,title:'Hakedişiniz Oluştu',type:'appointment',read:false}]
    await push()
    await btn('Hakedişiniz Oluştu').click()
    await page.waitForURL('**/isletmem/kazanc')
    assert.deepEqual(writes.at(-1),['PUT',71,45])
    await closed()
    owner=false // an owner signing in lands on /isletmem (LoginModal), the question resumes for a customer
    await login(null)
    await page.goto(origin+'/servis-ara/51')
    await page.getByRole('button',{name:'Soru Sor',exact:true}).click()
    const loginCard=page.locator('[data-modal-card]').first()
    await loginCard.locator('input[autocomplete="username"]').fill('Test A')
    await loginCard.locator('input[autocomplete="current-password"]').fill('fixture')
    await loginCard.locator('form button[type="submit"]').click()
    await page.getByRole('dialog',{name:'Servise Soru Sor',exact:true}).waitFor()
    assert.equal(logins,1)
    await page.locator('a[aria-label="Bildirimler"]:visible').waitFor()
    assert.deepEqual(state.errors,[])
    assert.equal(state.badAuth,0)
    console.log(width,'PASS modal, counts, 60/61, long press, partial failure, back, role switch, stale reads and writes, delete, settlement navigation, service login',JSON.stringify(writes))
  }catch(e){
    console.error(width,page.url(),state.errors,(await page.locator('body').innerText()).slice(0,400))
    await page.screenshot({path:out+'/failure-'+width+'.png'})
    throw e
  }finally{await page.close()}
}
