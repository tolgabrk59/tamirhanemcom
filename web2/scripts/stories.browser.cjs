// node scripts/inbox.browser.cjs --stories. All API and asset requests are local.
const assert=require('node:assert/strict')
const {guestLogin}=require('./_guest-session.cjs')
const fs=require('node:fs')
const out='output/playwright/stories'
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const entry=price=>({otomobil:{active:true,price,duration:15}})
const keys=['dis_yikama','motor_yikama','jant_temizligi','far_parlatma']
const shop={id:8,name:'Deniz Oto',location:'İzmir',is_insured:true,is_open_24_7:true,ProfilePicture:{url:'/uploads/deniz.svg'},
  car_wash_pricing:Object.fromEntries(keys.map((k,i)=>[k,entry([200,100,75,25][i])]))}
const first={id:17,title:'Kışa hazır, ışıl ışıl',description:'Dört hizmeti birlikte seçin, kışa temiz bir başlangıç yapın.',
  createdAt:new Date(Date.now()-7200000).toISOString(),campaign_type:'first_wash',discount_type:'fixed_amount',
  applicable_car_wash_services:keys,discount_value:50,story_background_key:'bg_3',story_images:[{url:'/uploads/ignored.svg'}],service:shop}
const staticStory={...first,id:18,title:'Görsel fırsat',story_background_key:null,
  story_images:[{formats:{large:{url:'/uploads/poster.svg'}}},{url:'/uploads/ignored.svg'}],
  service:{...shop,id:9,name:'Güneş',ProfilePicture:{url:'/uploads/gunes.svg'}}}
const fallback={...first,id:19,title:'Hafta sonu fırsatı',story_background_key:null,story_images:[],
  gradient_start_color:'#0E6167',gradient_end_color:'#172442',discount_type:'percentage',discount_value:25,
  service:{...shop,id:10,name:'Yakamoz',ProfilePicture:{url:'/uploads/yakamoz.svg'}}}
const sample={...first,id:22,campaign_type:'vip_package',title:'Örnek',service:{...shop,id:11,ornek_isletme:true}}
const loyalty={...first,id:23,campaign_type:'loyalty',loyalty_wash_count:5,title:'Müdavime özel'}
const grouped={first_wash:[first,staticStory,fallback],loyalty:[loyalty],happy_hours:[],vip_package:[sample]}
module.exports=async function stories(browser,origin,width,state){
  fs.mkdirSync(out,{recursive:true})
  const page=await browser.newPage({viewport:{width,height:width===390?844:900},hasTouch:width===390,
    timezoneId:'Europe/Istanbul',serviceWorkers:'block'})
  page.setDefaultTimeout(9000)
  const taps=[],reads=[],writes=[],images=[],bookings=[]
  assert.match(process.env.STRAPI_API_URL,/^http:\/\/127\.0\.0\.1:\d+\/api$/)
  let fail=true,gate,release,pending=false,statusError=false
  state.search=async(req,path,id,reply)=>{
    if(req.method==='POST' && /^\/api\/wash-home-campaigns\/\d+\/click$/.test(path)){
      taps.push([id,Number(path.split('/')[3])])
      return reply({},503)
    }
    if(req.method==='POST'&&path==='/api/appointments'&&id===71){
      let raw=''
      for await(const chunk of req)raw+=chunk
      bookings.push(JSON.parse(raw).data)
      return reply({data:{id:9201}})
    }
    if(req.method!=='GET'){writes.push(path);return reply({},405)}
    if(id===71){
      if(path==='/api/users/me')return reply({id})
      if(path==='/api/appointments')return reply({data:[]})
      if(path==='/api/services/8')return reply({data:shop})
      if(path==='/api/vehicles')return reply({data:[{id:71,attributes:{model:'Focus'}}]})
      if(path==='/api/app-config')return reply({features:{paymentMode:'lead_gen'}})
      if(path==='/api/saat-kapatmalari/servis/8')return reply({data:[]})
      if(path==='/api/service-user-wash-counts/my-status/8')return reply({data:{is_first_wash_used:false,total_washes:0,firstWashCampaigns:[first]}})
    }
    if(path==='/api/wash-home-campaigns/grouped')
      return reply({data:Object.entries(grouped).map(([type,campaigns])=>({type,id:type,
        campaigns:type==='vip_package'?[...campaigns,{...sample,service:null,id:71,title:'Yıldız kampanyası'}]:campaigns,
        campaignCount:campaigns.length}))})
    if(path.startsWith('/api/wash-home-campaigns/type/')){
      const type=path.split('/').pop()
      reads.push([id,type])
      if(type==='first_wash'&&fail){fail=false;return reply({},503)}
      if(gate)await gate
      return reply({data:grouped[type]})
    }
    state.errors.push(path)
    return reply({},404)
  }
  page.on('pageerror',e=>state.errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'&&/#418|TypeError/.test(m.text()))state.errors.push(m.text().slice(0,140))})
  await page.addInitScript(()=>{
    localStorage.setItem('tamirhanem-intro-seen','1')
    // The first-visit home guide is a modal over the stories; it is not under test.
    for(const id of ['guest',71,72])localStorage.setItem('th-home-tour-'+id,'done')
    localStorage.setItem('th_user',JSON.stringify({id:71,jwt:'fixture-a',username:'Deneme'}))
    navigator.permissions.query=async()=>({state:'prompt'})
  })
  await page.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url()),p=u.pathname,path=u.searchParams.get('path'),kind=u.searchParams.get('kind')
    if(u.hostname==='127.0.0.1'&&p.startsWith('/uploads/')){
      images.push(p)
      const poster=p==='/uploads/poster.svg'
      const art=poster?'GÖRSEL FIRSAT':p.slice(9,10).toUpperCase()
      return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 '+(poster?740:400)+'"><rect width="400" height="740" fill="'+(poster?'#182f65':'#0b766d')+'"/><text fill="white" font-family="Arial" text-anchor="middle" font-size="'+(poster?32:230)+'" x="200" y="'+(poster?380:280)+'">'+art+'</text></svg>'})
    }
    if(u.origin!==origin||(p==='/_next/image'&&!/^\/(?!\/)/.test(u.searchParams.get('url'))))return r.abort()
    if(p==='/api/home'&&['rounds','round','click'].includes(kind))return r.continue()
    if(p==='/api/randevu-talebi'&&req.method()==='POST'&&req.postDataJSON().jwt==='fixture-a'&&req.postDataJSON().mode==='lead_gen')return r.continue()
 if(guestLogin(r))return // the panel's one guest session (lib/mobil.ts ensureGuest); every other write is still unexpected
    if(req.method()!=='GET'){writes.push(p);return r.abort()}
    if(!p.startsWith('/api/'))return r.continue()
    const json=json=>r.fulfill({json})
    if(path==='account')return json({id:71,services:[],service:null})
    if(path==='service-flags')return json({disabled:['industrial','insurance','car_rental','roadside','all']})
    if(path==='app-config')return json({features:{paymentMode:'lead_gen'}})
    if(path==='service-user-wash-counts/my-all-service-stats')return json({data:{services:[{serviceId:8,totalWashes:0,availableRewards:0}]}})
    if(p==='/api/user/appointments')return statusError?r.fulfill({status:503,json:{}}):json({data:pending?[{id:8,status:'Beklemede',campaign:'first_wash',serviceId:8}]:[]})
    if(p==='/api/home'&&kind==='weather')return json({data:null})
    if(p==='/api/home'&&kind==='services')return json({data:[{...shop,district:'İzmir',reviewCount:10}]})
    if(p==='/api/user/vehicles')return json({success:true,data:[{id:71,brand:'Ford',model:'Focus',year:2021,fuelType:'Benzin',plate:'TEST'}]})
    if(p==='/api/categories')return json({success:true,data:keys.map((key,i)=>({id:i+1,name:['Dış Yıkama','Motor Yıkama','Jant Temizliği','Far Parlatma'][i],slug:key.replaceAll('_','-'),category_type:'car_wash'}))})
    if(p==='/api/user/telafi')return json({data:null})
    if(path==='wash-home-campaigns/grouped')return json({data:[{campaigns:[first]}]})
    if(path==='services/8')return json({data:shop})
    if(path==='service-user-wash-counts/my-status/8')return json({data:{is_first_wash_used:false,total_washes:0,firstWashCampaigns:[first]}})
    return json({data:[],success:true})
  })
  const feed=page.getByRole('region',{name:'Flaş İndirimler'})
  const modal=page.getByRole('dialog',{name:'Flaş İndirimler'})
  const btn=(name,el=modal)=>el.getByRole('button',{name,exact:true})
  const surface=modal.locator('[data-story-surface]')
  const frame=i=>modal.locator('[data-index="'+i+'"]')
  const show=async(name='İlk Yıkama')=>{await btn(name,feed).click();await frame(0).waitFor()}
  const shot=async name=>{await pause(260);await page.screenshot({path:out+'/'+name+'-'+width+'.png'})}
  const cdp=width===390?await page.context().newCDPSession(page):null
  async function pointer(type,x,y){
    if(cdp)return cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:type==='End'?[]:[{x,y,id:1}]})
    if(type==='Start'){await page.mouse.move(x,y);return page.mouse.down()}
    if(type==='Move')return page.mouse.move(x,y,{steps:4})
    return page.mouse.up()
  }
  const time=async()=>modal.locator('header i').last().evaluate(el=>Number(el.getAnimations()[0]?.currentTime))
  const gesture=async(xRatio,dy=0)=>{
    const b=await surface.boundingBox(),x=b.x+b.width*xRatio,y=b.y+b.height*.45
    if(!dy){
      // A tap: send press and release back to back. Awaiting the press first lets a loaded machine exceed HOLD_MS.
      if(cdp)return Promise.all([pointer('Start',x,y),pointer('End',x,y)])
      await page.mouse.move(x,y)
      return Promise.all([page.mouse.down(),page.mouse.up()])
    }
    await pointer('Start',x,y)
    await pointer('Move',x,y+dy)
    await pointer('End',x,y+dy)
  }
  try{
    await page.goto(origin+'/oto-yikama')
    await btn('İlk Yıkama',feed).waitFor()
    await feed.locator('img').nth(2).waitFor()
    assert.equal(reads.length,0)
    await page.locator('#wash-search').fill('Yıldız')
    const search=page.getByRole('listbox',{name:'Arama sonuçları'})
    assert.equal(await search.getByRole('option',{name:/Yıldız kampanyası/}).getAttribute('href'),'/firsatlar/indirimler')
    await page.locator('#wash-search').fill('ışıl')
    assert.equal(await search.getByRole('option',{name:/Kışa hazır/}).getAttribute('href'),'/servis-ara/8')
    await page.locator('#wash-search').fill('')
    assert.equal(reads.length,0)
    await feed.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    await shot('rounds')
    await btn('Fırsat Saati',feed).click()
    await feed.getByText(/henüz kampanya yok/).waitFor()
    await btn('İlk Yıkama',feed).click()
    await feed.getByText(/yüklenemedi/).waitFor()
    await show()
    assert.deepEqual(reads,[[71,'happy_hours'],[71,'first_wash'],[71,'first_wash']])
    await modal.getByText('350,00 ₺',{exact:true}).waitFor()
    assert.equal(await modal.locator('header > div').first().locator('span').count(),3)
    assert.equal(await modal.locator('img[src="/discount-backgrounds/3.webp"]').count(),1)
    await modal.getByText('+1',{exact:true}).waitFor()
    assert.ok(await frame(0).evaluate(el=>el.scrollHeight<=el.clientHeight+1 && el.scrollWidth<=el.clientWidth+1))
    assert.ok(await modal.locator('img[src="/discount-backgrounds/3.webp"]').evaluate(async el=>{await el.decode();return el.naturalWidth>0}))
    await shot('dynamic')
    if(width===390){
      await page.setViewportSize({width:320,height:568})
      await pause(250)
      assert.ok(await frame(0).evaluate(el=>el.scrollHeight<=el.clientHeight+1 && el.scrollWidth<=el.clientWidth+1))
      await shot('short')
      await page.setViewportSize({width,height:844})
    }
    await gesture(.2)
    await frame(0).waitFor()
    const b=await surface.boundingBox()
    await pointer('Start',b.x+b.width*.7,b.y+b.height*.45)
    await modal.locator('[data-paused="true"]').waitFor()
    const p=await time()
    await pause(480)
    assert.ok(Math.abs(await time()-p)<75)
    await pointer('End',b.x+b.width*.7,b.y+b.height*.45)
    await modal.locator('[data-paused="false"]').waitFor()
    await pause(210)
    assert.ok(await time()>p+70)
    await gesture(.65)
    await frame(1).waitFor()
    await modal.locator('img[src$="/poster.svg"]').waitFor()
    await shot('static')
    assert.ok(images.includes('/uploads/poster.svg'))
    assert.ok(!images.includes('/uploads/ignored.svg'))
    await gesture(.1)
    await frame(0).waitFor()
    await page.keyboard.press('ArrowRight')
    await frame(1).waitFor()
    await gesture(.8)
    await frame(2).waitFor()
    await modal.getByRole('heading',{name:'Hafta sonu fırsatı'}).waitFor()
    await shot('fallback')
    await gesture(.7)
    await modal.waitFor({state:'hidden'})
    await show()
    await gesture(.5,70)
    await pause(330)
    await frame(0).waitFor()
    await gesture(.5,140)
    await modal.waitFor({state:'hidden'})
    await show('Müdavim')
    await modal.getByText(/5 yıkama sonra/).waitFor()
    assert.ok(await btn('Randevu Al').isDisabled())
    await page.keyboard.press('Escape')
    await modal.waitFor({state:'hidden'})
    await show('İndirimler')
    assert.ok(await btn('Randevu Al').isDisabled())
    const start=Date.now()
    await modal.waitFor({state:'hidden',timeout:14500})
    const duration=Date.now()-start
    assert.ok(duration>=9500 && duration<14000,'auto close '+duration)
    pending=true;statusError=true
    await show()
    await btn('Tekrar dene').waitFor()
    const beforeRetry=reads.length
    statusError=false
    await btn('Tekrar dene').click()
    await modal.getByText(/Bekleyen veya onaylanmış/).waitFor()
    assert.equal(reads.length,beforeRetry)
    assert.ok(await btn('Randevu Al').isDisabled())
    await page.goBack()
    await modal.waitFor({state:'hidden'})
    pending=false
    await show()
    await btn('Kampanya listesi').click()
    await modal.getByRole('button',{name:/Yakamoz/}).click()
    await frame(2).waitFor()
    assert.ok(await btn('Kampanya listesi').evaluate(el=>document.activeElement===el))
    await page.keyboard.press('ArrowLeft')
    await frame(1).waitFor()
    await btn('Duraklat').click()
    await modal.locator('[data-paused="true"]').waitFor()
    await btn('Oynat').click()
    await modal.locator('[data-paused="false"]').waitFor()
    await page.keyboard.press('ArrowLeft')
    await frame(0).waitFor()
    assert.deepEqual(taps,[])
    await btn('Randevu Al').click()
    await page.waitForURL(origin+'/randevu?serviceId=8&campaign=17')
    await page.getByText('Ford Focus',{exact:true}).waitFor()
    await btn('Devam Et',page).click()
    await page.getByText(first.title,{exact:true}).first().waitFor()
    for(const label of ['Dış Yıkama','Motor Yıkama','Jant Temizliği','Far Parlatma']){
      // B5: a wash service is a card (a tap adds or removes it).
      await page.getByRole('group',{name:'Hizmetler',exact:true}).getByRole('button',{name:new RegExp('^'+label)}).click()
    }
    await btn('Devam Et',page).click()
    const date=page.locator('input[type="date"]').first()
    await date.waitFor()
    await date.fill(new Date(Date.parse(await date.getAttribute('min'))+86400000).toISOString().slice(0,10))
    await page.getByRole('button',{name:'11:00',exact:true}).click()
    await btn('Devam Et',page).click()
    // The price summary on the last step: the desktop's sticky aside, and since 5702afb the card inside the step (the
    // phone's; from lg both are drawn, the step's card first in the document). Read from the step's card: no "%13"
    // anywhere, the campaign line, the total and the duration.
    const summary=page.getByRole('region',{name:'Fiyat özeti'}).first()
    await summary.waitFor()
    assert.doesNotMatch(await page.locator('main').innerText(),/%13/)
    for(const value of ['-50 ₺','350 ₺','Tahmini süre: 60 dakika'])await summary.getByText(value,{exact:true}).waitFor()
    await summary.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    await shot('summary')
    assert.ok(await btn('Randevu Oluştur',page).isDisabled())
    await page.getByRole('checkbox',{name:/Ön bilgilendirmeyi okudum/}).check()
    await btn('Randevu Oluştur',page).click()
    await page.getByText(/^Talebiniz başarıyla servise iletildi\s*Randevu numaranız #9201$/).waitFor()
    await page.getByText('50 ₺ tasarruf · '+first.title,{exact:true}).waitFor()
    await pause(380)
 const result=page.getByRole('heading',{name:'Randevunuz Oluşturuldu'})
    assert.ok(await result.evaluate(el=>document.activeElement===el))
    await page.getByText('Deniz Oto',{exact:true}).first().waitFor()
    const gap=await page.getByText('Hizmet',{exact:true}).evaluate(el=>el.nextElementSibling.getBoundingClientRect().left-el.getBoundingClientRect().right)
    assert.ok(gap>=12,'label gap '+gap)
    for(const target of [result,page.getByText(/^Talebiniz başarıyla servise iletildi\s*Randevu numaranız #9201$/),page.getByText('50 ₺ tasarruf · '+first.title,{exact:true})]){
      const box=await target.boundingBox()
      assert.ok(box.y>=64 && box.y+box.height<page.viewportSize().height-64,JSON.stringify(box))
    }
    assert.equal(bookings.length,1)
    const booking=bookings[0]
    assert.deepEqual([booking.service,booking.vehicle,booking.original_price,booking.discount_amount,booking.total_price,booking.total_duration],[8,71,400,50,350,60])
    assert.deepEqual([booking.status,booking.campaign_type_applied,booking.paymentMethod,booking.distance_contract_accepted],['Beklemede','first_wash',null,true])
    assert.equal(booking.matchedDate[0].timeSlot,'11:00-12:00')
    assert.deepEqual(booking.selected_services.map(s=>s.serviceKey),keys)
    assert.equal(booking.selected_services.reduce((total,s)=>total+s.price,0),350)
    await shot('mock-confirmation')
    assert.deepEqual(taps,[[71,17]])
    await page.goto(origin+'/oto-yikama')
    gate=new Promise(r=>{release=r})
    const before=reads.length
    await btn('İlk Yıkama',feed).waitFor()
    await btn('İlk Yıkama',feed).evaluate(el=>{el.click();el.click()})
    for(let i=0;i<100&&reads.length===before;i++)await pause(20)
    assert.equal(reads.length,before+1)
    await page.evaluate(()=>{localStorage.removeItem('th_user');window.dispatchEvent(new Event('th-auth'))})
    release();gate=null
    await pause(450)
    assert.equal(await modal.count(),0)
    await show()
    assert.deepEqual(reads.at(-1),[null,'first_wash'])
    const autoStart=Date.now()
    await frame(1).waitFor({timeout:14000})
    const autoNext=Date.now()-autoStart
    assert.ok(autoNext>=9500 && autoNext<14000,'auto next '+autoNext)
    assert.equal(reads.length,before+2)
    console.log(width,'auto next',autoNext,'ms')
    await btn('Kapat').click()
    await modal.waitFor({state:'hidden'})
    assert.deepEqual(writes,[])
    assert.deepEqual(state.errors,[])
    console.log(width,'PASS',cdp?'touch':'mouse','auto close',duration,'ms, hold, previous/next, swipe, static, dynamic, fallback, list, guest, stale auth, pending retry, loyalty, one mock click, 400-50=350 summary and one local mock booking, no payment')
  }catch(e){
    console.error(page.url(),reads,taps,writes,images,state.errors,(await page.locator('body').innerText()).slice(0,710))
    await shot('failed')
    throw e
  }finally{release?.();await page.close()}
}
