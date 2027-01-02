// node scripts/inbox.browser.cjs --discovery. --observe measures the previous isolated build.
const assert = require('node:assert/strict')
const { guestLogin } = require('./_guest-session.cjs')
const fs = require('node:fs')
const out='output/playwright/discovery'
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const customer={id:71,jwt:'fixture-a',username:'Örnek'}
function service(id,name,address,keys){
  return {id,attributes:{name,address,location:'İzmir',service_type:'car_wash',available:true,is_open_24_7:true,
    categories:{data:[{id:3142,attributes:{name:'Oto Yıkama'}}]},available_service_keys:keys,rating:4.5,ratingCount:4,
    car_wash_pricing:Object.fromEntries(keys.map(key=>[key,{otomobil:{price:100,active:true,duration:30}}]))}}
}
const shops=[service(1,'Parlak','Atatürk Sokak',['ic_temizlik']),service(2,'Işıltı','Konak',['motor_yikama'])]
const deal={id:13,title:'Kış fırsatı',applicable_car_wash_services:['ic_temizlik'],service:{id:1,name:'Parlak'}}
const rounds=[{id:'first_wash',type:'first_wash',campaignCount:2,campaigns:[deal,{...deal,id:14,title:'Kış kampanyası',service:null}]}]
// The /kvkk document page as LegalDocument.tsx draws it (one h1, the "Sürüm" line, one article.legal-md): what the
// in-screen reader (shared/LegalReader.tsx) reads. The built copy prerendered the page without a document (Strapi is
// absent at build, ISR), so the harness serves this to the reader's own fetch; the real pages are still asked below.
const LEGAL_PAGE='<!DOCTYPE html><html lang="tr"><head><title>KVKK Aydınlatma Metni</title></head><body><section>' +
  '<h1 class="text-3xl">KVKK Aydınlatma Metni</h1><p class="text-th-fg-muted text-sm">Sürüm 1 · Yürürlük: 1 Ocak 2026</p>' +
  '<article class="glass-card p-6 legal-md min-w-0"><p>Yerel test belgesi: okuma onay değildir.</p></article></section></body></html>'
module.exports=async function discovery(browser,origin,width,state,observe){
  fs.mkdirSync(out,{recursive:true})
  const page=await browser.newPage({viewport:{width,height:width===390?844:910},hasTouch:width===390,serviceWorkers:'block',timezoneId:'Europe/Istanbul'})
  page.setDefaultTimeout(8500)
  const calls=[],writes=[],legalReads=[]
  let gate,release,failSearch=false,failRounds=false,legal=false,owner=false
  const routes=[],acceptances=[],registrations=[]
  let codes=0
  page.on('pageerror',e=>state.errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'&&/#418|TypeError/.test(m.text()))state.errors.push(m.text().slice(0,140))})
  state.search=async(req,path,id,reply)=>{
    if(req.method!=='GET'){writes.push(path);return reply({},405)}
    calls.push([path,id])
    if(path==='/api/services/car-wash'){
      if(gate)await gate
      if(failSearch)return reply({},503)
      return reply({data:shops})
    }
    if(path==='/api/wash-home-campaigns/grouped'){
      if(failRounds)return reply({},503)
      return reply({data:rounds})
    }
    if(path==='/api/services')return reply({data:shops})
    state.errors.push(path)
    return reply({},404)
  }
  await page.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url()),p=u.pathname,path=u.searchParams.get('path'),kind=u.searchParams.get('kind')
    const json=json=>r.fulfill({json})
    if(u.origin!==origin||(p==='/_next/image'&&!/^\/(?!\/)/.test(u.searchParams.get('url'))))return r.abort()
    if(p==='/api/auth/availability')return json({available:true})
    if(p==='/kvkk'){legalReads.push(u.pathname+u.search);return r.fulfill({status:200,contentType:'text/html; charset=utf-8',body:LEGAL_PAGE})}
    if(p==='/api/auth/otp/send'&&req.method()==='POST'){codes++;return json({success:true})}
    if(p==='/api/auth/register'&&req.method()==='POST'){
      registrations.push(req.postDataJSON().consents)
      return json({success:true,user:{id:71,username:'deneme',firstName:'Ada'},jwt:'fixture-a'})
    }
    if(path==='legal-consent/accept' && req.method()==='POST'){
      acceptances.push(req.postDataJSON().data.documents)
      if(acceptances.length===1)return json({data:{documents:[]}})
      legal=false
      return json({data:{documents:[{slug:'kvkk',title:'Aydınlatma',version:'1',accepted:true}]}})
    }
  if(guestLogin(r))return // the panel's one guest session (lib/mobil.ts ensureGuest); every other write is still unexpected
  if(req.method()!=='GET'){writes.push(p);return r.abort()}
    if(p==='/api/services/search')routes.push(u.searchParams)
    if(!p.startsWith('/api/')||p==='/api/services/search'||p==='/api/home'&&['search','rounds'].includes(kind))return r.continue()
    if(p==='/api/home'&&kind==='categories')return json({data:[{id:3151,name:'İç Temizlik',icon:'/discount-backgrounds/2.webp'}]})
    if(p==='/api/home'&&kind==='services')return json({data:shops.map(row=>({id:row.id,...row.attributes,reviewCount:4,district:'İzmir'}))})
    if(p==='/api/home'&&kind==='weather')return json({data:null})
    if(p==='/api/services/1'||p==='/api/services/2')return json({success:true,data:shops[Number(p.at(-1))-1]})
    if(path==='account'){
      const shop={id:51,name:'Örnek İşletme',service_type:'car_wash'}
      return json({id:req.headers().authorization==='Bearer fixture-b'?72:71,service:owner?shop:null,services:owner?[shop]:[]})
    }
    if(path==='legal-consent/status')return json({data:{documents:legal?[{slug:'kvkk',title:'Aydınlatma',version:'1',accepted:false}]:[]}})
    if(path==='services/51')return json({data:{id:51,name:'Örnek İşletme'}})
    if(path==='service-flags')return json({disabled:['industrial','roadside','insurance','car_rental','all']})
    if(path==='app-config')return json({features:{paymentMode:'lead_gen'}})
    return json({success:true,data:[]})
  })
  const btn=(name,el=page)=>el.getByRole('button',{name,exact:true})
  const input=page.locator('#wash-search')
  const results=page.getByRole('listbox',{name:'Arama sonuçları'})
  const card=page.locator('[data-modal-card]')
  const login=async user=>page.evaluate(user=>{
    if(user)localStorage.setItem('th_user',JSON.stringify(user))
    else localStorage.removeItem('th_user')
    window.dispatchEvent(new Event('th-auth'))
  },user)
  // The sign-up form opens directly; e-mail and referral code wait in a closed optional section.
  const openOptional=async()=>{
    await card.getByRole('heading',{name:'Yeni Hesap Oluşturun'}).waitFor()
    const more=btn('Opsiyonel bilgiler ekle',card)
    assert.equal(await more.getAttribute('aria-expanded'),'false')
    assert.equal(await card.locator('#reg-referral,[autocomplete="email"]').count(),0)
    await more.click()
    await card.locator('#reg-referral').waitFor()
    assert.equal(await btn('Opsiyonel bilgileri gizle',card).getAttribute('aria-expanded'),'true')
  }
  const shot=async name=>{await pause(290);await page.screenshot({path:out+'/'+name+'-'+width+'.png'})}
  try{
    await page.goto(origin+'/oto-yikama')
    await btn('5. slayt').waitFor()
    if(observe){
      if(width===390)await page.setViewportSize({width:320,height:568})
      await btn('5. slayt').click()
      await page.getByText('Hemen Başla',{exact:true}).waitFor()
      const start=btn('Haydi Başlayalım')
      await shot('before-intro')
      const box=await start.boundingBox()
      await start.evaluate(el=>el.click())
      await pause(600)
      console.log(width,'before intro CTA bottom',box.y+box.height,'viewport',page.viewportSize().height,'register cards',await card.count())
      await login(customer)
      await page.reload()
      await page.getByText('Araçlarım',{exact:true}).first().waitFor()
      await input.fill('iç yıkama')
      await results.getByText('Parlak',{exact:true}).waitFor()
      const subtitle=await results.getByText('Parlak',{exact:true}).evaluate(el=>el.nextElementSibling.innerText)
      await input.fill('Atatürk Sokak')
      const stale=await results.getByText('İç Temizlik',{exact:true}).count()
      await pause(650)
      const count=await page.evaluate(async()=> (await(await fetch('/api/services/search?categoryType=car_wash&catalog=wash&q=Atat%C3%BCrk%20Sokak',{headers:{Authorization:'Bearer fixture-a'}})).json()).data.length)
      console.log(width,'before: subtitle',subtitle,'stale category',stale,'address full results',count)
      return
    }
    const intro=page.getByRole('dialog',{name:'TamirHanem tanıtımı'})
    const guide=page.getByRole('dialog',{name:'Ana sayfa rehberi'})
    const guest=page.getByRole('region',{name:'Misafir'})
    const services=()=>calls.filter(c=>c[0]==='/api/services/car-wash')
    const option=name=>results.getByRole('option',{name})
    const goHome=async()=>{await page.goto(origin+'/oto-yikama');await input.waitFor()}
    const resetIntro=async()=>{
      await page.evaluate(()=>localStorage.removeItem('tamirhanem-intro-seen'))
      await page.reload()
      await intro.waitFor()
    }
    const waitStep=async(name,target)=>{
      await guide.getByRole('heading',{name,exact:true}).waitFor()
      const ring=guide.locator('[data-tour-highlight="'+target+'"]')
      await ring.waitFor()
      await pause(150)
      const rect=await page.locator('[data-tour="'+target+'"]').filter({visible:true}).boundingBox()
      const highlight=await ring.boundingBox()
      // The bell and the sign-in button sit in the phone header below lg and in the rail from lg.
      if(['login','notification'].includes(target))assert.equal(await page.locator('header [data-tour="'+target+'"]').filter({visible:true}).count(),width<1024?1:0)
      const tip=await guide.getByRole('heading').evaluate(el=>el.parentElement.parentElement.getBoundingClientRect().toJSON())
      assert.ok(rect && highlight && Math.abs(rect.x-highlight.x-4)<4 && Math.abs(rect.y-highlight.y-4)<4,JSON.stringify({target,rect,highlight}))
      assert.ok(tip.y>=0 && tip.bottom<=page.viewportSize().height+1 && (tip.bottom<rect.y || tip.top>rect.y+rect.height),JSON.stringify({target,tip,rect}))
    }
    await intro.waitFor()
    // The intro footer is the mobile deck's (Onboarding.tsx:4015-4042): each slide its own button, "Keşfet" first; the
    // last one, "Haydi Başlayalım", opens the registration; no "Geri".
    assert.equal(await btn('Geri',intro).count(),0,'the intro has no "Geri"')
    await btn('Keşfet',intro).click()
    await intro.getByText(/Oto Yıkama ile Tanışın/).waitFor()
    await page.keyboard.press('ArrowRight')
    await intro.getByText('Nasıl Çalışır?',{exact:true}).waitFor()
    await page.reload()
    await intro.getByText('Nasıl Çalışır?',{exact:true}).waitFor()
    if(width===390){
      await page.setViewportSize({width:320,height:568})
      const cdp=await page.context().newCDPSession(page)
      for(const [type,x] of [['touchStart',240],['touchMove',155],['touchMove',75],['touchEnd',0]]){
        await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:250,id:1}]:[]})
      }
      await intro.getByText('İndirimler ve Kampanyalar',{exact:true}).waitFor()
      await page.keyboard.press('ArrowLeft')
      await intro.getByText('Nasıl Çalışır?',{exact:true}).waitFor()
    }
    await btn('5. slayt',intro).click()
    await intro.getByText('Hemen Başla',{exact:true}).waitFor()
    await shot('intro')
    for(const name of ['Geç','Haydi Başlayalım','Giriş yap']){
      const box=await btn(name,intro).boundingBox()
      assert.ok(box.y>=0 && box.y+box.height<=page.viewportSize().height && box.height>=44,JSON.stringify(box))
    }
    await btn('Haydi Başlayalım',intro).click()
    await openOptional()
    await pause(650)
    assert.equal(await guide.count(),0)
    await shot('register')
    assert.equal(await page.evaluate(()=>localStorage.getItem('tamirhanem-intro-seen')),'1')
    await btn('Kapat',card).click()
    await card.waitFor({state:'hidden'})
    if(width===390)await page.setViewportSize({width,height:844})
    await resetIntro()
    await btn('5. slayt',intro).click()
    await btn('Giriş yap',intro).click()
    await card.locator('[autocomplete="username"]').waitFor()
    await btn('Kapat',card).click()
    await card.waitFor({state:'hidden'})
    await resetIntro()
    await btn('Geç',intro).click()
    await waitStep('Giriş Yap','login')
    await shot('guest-tour')
    await btn('İleri',guide).click()
    await waitStep('Randevularım','appointments')
    await page.reload()
    await waitStep('Randevularım','appointments')
    await btn('Geri',guide).click()
    await waitStep('Giriş Yap','login')
    for(const [name,target] of [['Randevularım','appointments'],['TamirHanem Asistan','assistant'],['Kampanyalar','campaigns'],['Profilim','profile']]){
      await btn('İleri',guide).click()
      await waitStep(name,target)
    }
    await btn('Geç',guide).click()
    await guest.waitFor()
    await btn('Misafir mesajını kapat',guest).click()
    await page.reload()
    await input.waitFor()
    await pause(1000)
    assert.equal(await guide.count()+await intro.count()+await guest.count(),0)
    await input.fill('iç yıkama')
    await option(/İç Temizlik/).waitFor()
    await option(/Kış fırsatı/).waitFor()
    assert.equal(await services().length,0)
    assert.equal(await option(/İç Temizlik/).locator('img').getAttribute('src'),'/discount-backgrounds/2.webp')
    await input.press('Escape')
    assert.equal(await results.count(),0)
    assert.equal(await input.inputValue(),'iç yıkama')
    await input.fill('')
    legal=true
    await login(customer)
    const consent=page.getByRole('dialog',{name:'Yasal Metinlerimizi Güncelledik'})
    await consent.waitFor()
    await pause(700)
    assert.equal(await guide.count(),0)
    const accept=btn('Onayla ve Devam Et',consent)
    assert.ok(await accept.isDisabled())
    await consent.getByRole('checkbox').check()
    await accept.click()
    await page.waitForFunction(()=>!document.querySelector('[aria-labelledby="legal-gate-title"] input')?.checked)
    assert.ok(await accept.isDisabled())
    assert.equal(await guide.count(),0)
    await consent.getByRole('checkbox').check()
    await accept.click()
    assert.deepEqual(acceptances,[[{slug:'kvkk',version:'1'}],[{slug:'kvkk',version:'1'}]])
    await waitStep('Bildirimler','notification')
    await btn('İleri',guide).click()
    await waitStep('Favoriler','favourite')
    await shot('customer-tour')
    for(const [name,target] of [['Randevularım','appointments'],['TamirHanem Asistan','assistant'],['Kampanyalar','campaigns'],['Profilim','profile']]){
      await btn('İleri',guide).click()
      await waitStep(name,target)
    }
    await btn('Tamamla',guide).click()
    await guide.waitFor({state:'hidden'})
    await page.evaluate(()=>localStorage.removeItem('tamirhanem-intro-seen'))
    await page.reload()
    await input.waitFor()
    await pause(1050)
    assert.equal(await intro.count()+await guide.count(),0)
    await page.evaluate(()=>localStorage.setItem('tamirhanem-intro-seen','1'))
    const requests=services().length
    await input.fill('iç')
    await input.fill('iç yıkama')
    await pause(80)
    assert.equal(services().length,requests)
    await input.press('Enter')
    await option(/^Parlak/).waitFor()
    assert.equal(services().length,requests+1)
    assert.match(await option(/^Parlak/).innerText(),/İç Temizlik hizmeti sunar/)
    assert.equal(await option(/Kış kampanyası/).getAttribute('href'),'/firsatlar/indirimler')
    await shot('results')
    const area=await results.evaluate(el=>el.parentElement.getBoundingClientRect().toJSON())
    assert.ok(area.bottom<page.viewportSize().height-64 && area.top>=64,JSON.stringify(area))
    assert.equal(await page.locator('[data-loyalty-bubble]:visible').count(),0)
    await input.fill('Atatürk Sokak')
    assert.equal(await option(/İç Temizlik/).count(),0)
    await option(/^Parlak/).waitFor()
    // The city list and 'Yıkama Bul' left the home; a link with an address and a city still searches both.
    assert.equal(await page.locator('#wash-city').count()+await page.getByRole('link',{name:'Yıkama Bul',exact:true}).count(),0)
    await page.goto(origin+'/servis-ara?tip=car_wash&q=Atat%C3%BCrk%20Sokak&konum=%C4%B0zmir')
    await page.getByRole('heading',{name:'Parlak',exact:true}).waitFor()
    assert.equal(routes.at(-1).get('city'),'İzmir')
    assert.equal(routes.at(-1).get('q'),'Atatürk Sokak')
    await goHome()
    failSearch=true
    await input.fill('iç yıkama')
    await btn('Tekrar dene').waitFor()
    await option(/Kış fırsatı/).waitFor()
    assert.equal(await option(/^Parlak/).count(),0)
    failSearch=false
    await btn('Tekrar dene').click()
    await option(/^Parlak/).waitFor()
    failRounds=true
    await input.fill('ISILTI')
    await btn('Tekrar dene').waitFor()
    await option(/Işıltı/).waitFor()
    failRounds=false
    await input.press('ArrowDown')
    await input.press('Enter')
    await page.waitForURL(origin+'/servis-ara/2')
    await goHome()
    await input.fill('vakum')
    await option(/^İç Temizlik Oto/).click()
    await page.waitForURL(origin+'/servis-ara?hizmet=ic_temizlik')
    await page.getByRole('heading',{name:'Parlak',exact:true}).waitFor()
    assert.equal(await page.getByRole('heading',{name:'Işıltı',exact:true}).count(),0)
    await goHome()
    await input.fill('olmayanarama')
    await page.getByText(/için sonuç bulunamadı/).waitFor()
    await page.getByRole('link',{name:'Hizmet seç',exact:true}).focus()
    await results.waitFor({state:'hidden'})
    const n=services().length
    gate=new Promise(r=>{release=r})
    await input.fill('Parlak')
    for(let i=0;i<80 && services().length===n;i++)await pause(20)
    assert.ok(services().length>n)
    await login({id:72,username:'Test B',jwt:'fixture-b'})
    release();gate=null
    await waitStep('Bildirimler','notification')
    await btn('Geç',guide).click()
    assert.equal(await input.inputValue(),'')
    assert.equal(await results.count(),0)
    await login(null)
    await resetIntro()
    await btn('5. slayt',intro).click()
    await btn('Haydi Başlayalım',intro).click()
    await openOptional()
    const submit=card.locator('form button[type="submit"]') // the tab is called 'Kayıt Ol' too
    assert.equal((await submit.innerText()).trim(),'Kayıt Ol')
    const field=name=>card.locator('[autocomplete="'+name+'"]')
    const docs=await card.locator('form label a[target="_blank"]').evaluateAll(links=>links.map(link=>link.getAttribute('href')))
    assert.deepEqual(docs,['/kullanim-sartlari','/gizlilik','/mesafeli-satis-sozlesmesi','/iptal-iade','/kvkk','/acik-riza','/etk'])
    for(const path of docs){
      const r=await page.request.get(origin+path,{maxRedirects:0})
      assert.equal(r.status(),200,path)
    }
    // P19: a plain click on a name opens the text in the screen (shared/LegalReader.tsx reads the document page, which
    // the harness serves to its fetch: LEGAL_PAGE), not a tab; Escape closes it, the focus is back on the name, the
    // sign-in window stays and no box was ticked.
    const kvkk=card.locator('form label a[href="/kvkk"]')
    const before=await card.locator('form input[type="checkbox"]').evaluateAll(bs=>bs.map(b=>b.checked))
    const givenBefore=await field('given-name').inputValue()
    const readsBefore=legalReads.length, tabsBefore=page.context().pages().length
    await kvkk.click()
    const reader=page.getByRole('dialog',{name:/KVKK/}).filter({has:page.getByRole('article')})
    await reader.waitFor()
    assert.deepEqual(legalReads.slice(readsBefore),['/kvkk'],'the reader read the document page itself')
    assert.equal((await reader.getByRole('article').innerText()).trim(),'Yerel test belgesi: okuma onay değildir.','the text is in the screen')
    assert.equal(await reader.getByText('Sürüm 1 · Yürürlük: 1 Ocak 2026',{exact:true}).count(),1,'with its version')
    await page.keyboard.press('Escape')
    await reader.waitFor({state:'detached'})
    assert.ok(await kvkk.evaluate(el=>document.activeElement===el),'the focus is back on the name')
    assert.equal(page.context().pages().length,tabsBefore,'no tab was opened')
    assert.equal(await card.isVisible(),true,'the sign-in window stays under the reader')
    assert.deepEqual(await card.locator('form input[type="checkbox"]').evaluateAll(bs=>bs.map(b=>b.checked)),before,'reading ticks nothing')
    assert.equal(await field('given-name').inputValue(),givenBefore,'the form is as it was')
    await field('given-name').fill('Ada')
    await field('family-name').fill('Örnek')
    await field('username').fill('deneme')
    await field('tel-national').fill('5000000000')
    await field('email').fill('ada@example.invalid')
    await field('bday').fill('2000-01-01')
    for(const password of await field('new-password').all())await password.fill('FixtureOnly123')
    await submit.click()
    await card.getByText(/Kullanıcı Sözleşmesi.*onaylamalısınız/).waitFor()
    assert.equal(codes,0)
    await card.getByRole('checkbox').nth(0).check()
    await card.getByRole('checkbox').nth(1).check()
    await submit.click()
    await field('one-time-code').waitFor()
    assert.equal(codes,1)
    assert.ok(await btn('Doğrula',card).isDisabled())
    await field('one-time-code').fill('123456')
    await btn('Doğrula',card).click()
    // P19: the app's vehicle step sits inside the window (Onboarding.tsx:3560-3807): "Kaydet ve Bitir" / "Daha sonra ekleyeceğim".
    await btn('Kaydet ve Bitir',card).waitFor()
    assert.deepEqual(registrations,[{terms:true,kvkk:true,explicit:false,marketing:false}])
    await shot('welcome')
    if(width===390){
      await card.getByLabel('Marka').waitFor()
      await btn('Kaydet ve Bitir',card).click()
      await card.getByText('Lütfen marka, model ve yıl seçin.').waitFor()
    }
    await btn('Daha sonra ekleyeceğim',card).click()
    await card.waitFor({state:'hidden'})
    assert.ok(page.url().includes('/oto-yikama'),'the window closes in place, the garage route is no longer opened from here')
    owner=true
    await page.goto(origin+'/oto-yikama')
    await page.waitForURL(origin+'/isletmem')
    await page.getByRole('heading',{name:'Örnek İşletme',exact:true}).waitFor()
    assert.equal(await input.count()+await guide.count()+await intro.count(),0)
    assert.deepEqual(writes,[])
    assert.deepEqual(state.errors,[])
    console.log(width,'PASS intro skip/login/register, mocked OTP and registration, welcome',width===390?'add vehicle, closed to the service hub':'skip','step restore, banner, guest 5 and customer 6 targets, two intercepted consent checks, signed in, Enter, groups, real offered subtitle, address + city, retry both, keyboard and category targets, stale account, business, no backend writes, menu bottom',area.bottom)
  }catch(e){
    console.error(page.url(),calls.slice(-8),writes,state.errors,(await page.locator('body').innerText()).slice(0,640))
    await shot('failed')
    throw e
  }finally{release?.();await page.close()}
}
