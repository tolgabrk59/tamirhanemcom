// node scripts/inbox.browser.cjs --discounts. Synthetic accounts and local Strapi only.
const assert=require('node:assert/strict')
const {guestLogin}=require('./_guest-session.cjs')
const fs=require('node:fs')
const out='output/playwright/discounts'
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const first={id:31,campaignType:'first_wash',discountType:'percentage',discountValue:30,title:'İlk fırsat',applicableServices:['dis_yikama']}
const loyal={...first,id:32,campaignType:'loyalty',loyaltyWashCount:5,discountValue:20,title:'Düzenli müşteri',
  applicableVehicleTypes:['otomobil','suv'],minOrderAmount:200,maxDiscountAmount:45,endDate:new Date(Date.now()+86400000*2).toISOString()}
const special={...first,id:33,campaignType:'vip_package',title:'Dış yıkama paketi',discountValue:10}
const legacy={...first,id:34,campaignType:'discount',title:'Özel gün'}
function shop(id,name,rating,campaigns,extra={}){
  const c=campaigns[0]
  return {id,name,location:'İzmir',rating,ratingCount:rating?14:0,discountPercentage:c.discountValue,
    discountType:c.discountType,campaignId:c.id,campaignTitle:c.title,campaignCount:campaigns.length,
    allCampaigns:campaigns,is_open_24_7:true,is_insured:true,
    car_wash_pricing:{dis_yikama:{otomobil:{active:true,price:300,duration:30}}},...extra}
}
const rows=[shop(1,'Deniz',4.4,[first,loyal,special,legacy]),shop(2,'Kıyı',4.8,[{...first,id:35}]),
  shop(3,'Bulut',0,[special],{ornekIsletme:true}),shop(4,'Park',4.1,[{...special,id:41,discountValue:60}])]
module.exports=async function runDiscounts(browser,origin,width,state){
  fs.mkdirSync(out,{recursive:true})
  const page=await browser.newPage({viewport:{width,height:910},timezoneId:'Europe/Istanbul',serviceWorkers:'block'})
  page.setDefaultTimeout(9000)
  page.on('pageerror',e=>state.errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'&&/#418|TypeError/.test(m.text()))state.errors.push(m.text().slice(0,140))})
  const writes=[],clicks=[],reads=[],road=[]
  let refuse=true,mode='pending',gate,release,statusCalls=0
  const personal=id=>({total_washes:mode==='earned'||mode==='spent'?5:mode==='progress'?4:mode==='used'?1:0,
    is_first_wash_used:false,loyalty_rewards_earned:mode==='earned'||mode==='spent'?1:0,
    loyalty_rewards_used:mode==='spent'?1:0,loyaltyCampaign:{id:32,discount_value:20,discount_type:'percentage'},
    firstWashCampaigns:[{id:id===2?35:31}]})
  await page.addInitScript(()=>{
    if(!localStorage.getItem('init')){
      localStorage.setItem('init','1')
      localStorage.setItem('th_user',JSON.stringify({id:71,jwt:'fixture-a',username:'Test'}))
      localStorage.setItem('tamirhanem-intro-seen','1')
    }
    window.asks=0
    navigator.permissions.query=async()=>({state:'prompt'})
    navigator.geolocation.getCurrentPosition=(ok,fail)=>{window.asks++; if(window.asks===1)fail({code:1});else ok({coords:{latitude:41,longitude:27}})}
  })
  state.search=async(req,path,id,reply)=>{
    const q=new URL(req.url,'http://localhost').searchParams
    if(req.method==='POST'&&/^\/api\/wash-home-campaigns\/\d+\/click$/.test(path)){
      clicks.push([id,Number(path.split('/')[3])]);return reply({success:true})
    }
    if(req.method!=='GET'){writes.push(path);return reply({},405)}
    if(path==='/api/wash-home-campaigns/services-with-campaigns'){
      reads.push(id)
      if(refuse){refuse=false;return reply({},503)}
      return reply({data:id===72?rows.slice(2):rows})
    }
    if(path==='/api/services')return reply({data:rows.map(({id})=>({id,attributes:{latitude:41+id/1000,longitude:27}})).reverse()})
    if(path==='/api/distance-matrix'){
      road.push(q.get('destinations'))
      return reply({durations:q.get('destinations').split('|').map(dest=>({km:dest.startsWith('41.003')?0.4:6,minutes:10}))})
    }
    // Public flag read of a page that was closing: it can slip past page.route. Strapi answers 403 here too.
    if(path==='/api/remote-configs'&&!id)return reply({},403)
    state.errors.push(path);return reply({},404)
  }
  await page.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url()),p=u.pathname,path=u.searchParams.get('path'),kind=u.searchParams.get('kind')
    if(u.origin!==origin||(p==='/_next/image'&&!/^\/(?!\/)/.test(u.searchParams.get('url'))))return r.abort()
    const json=json=>r.fulfill({json})
    if(p==='/api/services/distance'||p==='/api/campaigns/wash-services'||(p==='/api/home'&&['click','discounted'].includes(kind)))return r.continue()
 if(guestLogin(r))return // the panel's one guest session (lib/mobil.ts ensureGuest); every other write is still unexpected
    if(req.method()!=='GET'){writes.push(p);return r.abort()}
    if(!p.startsWith('/api/'))return r.continue()
    if(p==='/api/campaigns'){
      await pause(240)
      return json({data:[{id:53,title:'Genel fırsat',service:null,services:[],service_type_filter:'car_wash'}]})
    }
    if(path==='account')return json({id:req.headers().authorization==='Bearer fixture-b'?72:71,services:[],service:null})
    if(path==='app-config')return json({features:{paymentMode:'lead_gen'}})
    if(path==='service-flags')return json({disabled:['industrial','roadside','insurance','car_rental','all']})
    if(path==='service-user-wash-counts/my-loyalty-progress')return json({data:null})
    if(path==='service-user-wash-counts/my-all-service-stats')return json({data:{services:[{serviceId:1,totalWashes:0,availableRewards:1}]}})
    if(path?.startsWith('service-user-wash-counts/my-status/')){
      statusCalls++
      const data=personal(Number(path.split('/').pop()))
      if(gate)await gate
      if(mode==='failure')return r.fulfill({status:503,json:{message:'Geçici hata'}})
      return json({data})
    }
    if(p==='/api/user/appointments')return json({data:mode==='pending'?[{id:88,status:'Onaylandı',campaign:'first_wash',serviceId:1}]:[]})
    if(p==='/api/user/vehicles')return json({success:true,data:[{id:11,brand:'Ford',model:'Focus',year:2021,fuelType:'Benzin',plate:'TEST'}]})
    // Categories always answer after the campaigns: the campaign link must still preselect its service.
    if(p==='/api/categories')await pause(900)
    if(p==='/api/categories')return json({success:true,data:[{id:1,name:'Dış Yıkama',slug:'dis-yikama',category_type:'car_wash'}]})
    if(p==='/api/user/telafi')return json({data:null})
    if(path==='services/1')return json({data:rows[0]})
    if(path==='wash-home-campaigns/grouped')return json({data:[{campaigns:[first,loyal,special].map(c=>({
      id:c.id,title:c.title,service:{id:1},campaign_type:c.campaignType,discount_type:c.discountType,discount_value:c.discountValue,
      applicable_car_wash_services:c.applicableServices,max_discount_amount:c.maxDiscountAmount,min_order_amount:c.minOrderAmount,
    }))}]})
    if(p==='/api/home'&&kind==='weather')return json({data:null})
    if(p==='/api/home'&&kind==='services')return json({data:rows.map(s=>({...s,reviewCount:s.ratingCount,district:s.location}))})
    return json({success:true,data:[]})
  })
  const feed=page.getByRole('region',{name:'Tüm İndirimler',exact:true})
  const btn=(name,where=page)=>where.getByRole('button',{name,exact:true})
  const card=name=>feed.getByRole('article').filter({hasText:name})
  const firstCard=()=>feed.getByRole('article').first().locator('strong.truncate')
  const dialog=page.getByRole('dialog')
  const item=title=>dialog.getByRole('listitem').filter({hasText:title})
  const book=title=>btn('Randevu Al',item(title))
  const open=async(name='Deniz')=>{await btn('Detaylar',card(name)).click();await page.getByRole('dialog',{name,exact:true}).waitFor()}
  const close=async()=>{await btn('Kapat',dialog).click();await dialog.waitFor({state:'hidden'})}
  const modeSwitch=async b=>page.evaluate(b=>{
    if(b)localStorage.setItem('th_user',JSON.stringify({id:72,jwt:'fixture-b',username:'Test B'}))
    else localStorage.removeItem('th_user')
    window.dispatchEvent(new Event('th-auth'))
  },b)
  // Below lg the funnel button opens the three choices; from lg they are a select.
  const sortBy=async(value,label)=>{
    if(width>=1024)return page.locator('#campaign-sort').selectOption(value)
    assert.equal(await page.locator('#campaign-sort').isVisible(),false)
    await btn('Sıralama',feed).click()
    const sheet=page.getByRole('dialog',{name:'Sıralama',exact:true})
    assert.deepEqual(await sheet.locator('button').allInnerTexts(),['En Yüksek İndirim','En Yüksek Puan','En Yakın'])
    await btn(label,sheet).click()
    await sheet.waitFor({state:'hidden'})
    assert.equal(await page.locator('#campaign-sort').inputValue(),value)
  }
  const columns=async()=>new Set(await feed.getByRole('article').evaluateAll(items=>items.map(item=>Math.round(item.getBoundingClientRect().left)))).size
  try{
    await page.goto(origin+'/firsatlar/indirimler')
    await feed.getByRole('alert').getByText('Yüklenemedi',{exact:true}).waitFor()
    await btn('Tekrar dene',feed).click()
    await card('Deniz').waitFor()
    assert.deepEqual(reads,[71,71])
    assert.deepEqual(await page.locator('h1').allInnerTexts(),['İndirimli Yıkamalar'])
    assert.equal(await firstCard().innerText(),'Park')
    await btn('Müdavim',feed).click()
    assert.equal(await feed.getByRole('article').count(),1)
    await btn('%50+',feed).click()
    await btn('Filtreleri Temizle',feed).click()
    assert.equal(await feed.getByRole('article').count(),4)
    await sortBy('rating','En Yüksek Puan')
    assert.equal(await firstCard().innerText(),'Kıyı')
    assert.equal(await page.evaluate(()=>window.asks),0)
    await sortBy('distance','En Yakın')
    await btn('Konumu tekrar dene',feed).click()
    await card('Bulut').getByText(/400 m/).waitFor()
    assert.equal(await firstCard().innerText(),'Bulut')
    assert.equal(road.length,1)
    assert.equal(road[0].split('|').length,4)
    await feed.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}))
    await pause(270)
    await page.screenshot({path:out+'/list-'+width+'.png'})
  // The chip row bleeds to the screen edges on the phone (AllDiscounts "max-md:-mx-4 … overflow-x-auto", since 5702afb)
  // and scrolls on its own, so the feed's box is wider than its client width there by design; what must hold is that
  // nothing of the feed reaches past the screen and the page itself does not scroll sideways.
  const spill=await feed.evaluate(el=>({feed:el.scrollWidth-el.clientWidth,page:document.documentElement.scrollWidth-innerWidth,right:Math.round(el.getBoundingClientRect().left+el.scrollWidth)-innerWidth}))
  assert.ok(spill.page<=1&&spill.right<=1,'feed overflow '+JSON.stringify(spill))
  // The list is the mobile app's two columns up to lg and three from xl (AllDiscounts "grid-cols-2 … xl:grid-cols-3",
  // since 5702afb); before it was one column on the phone.
  assert.equal(await columns(),width===390?2:3)
  // The driver runs 390 and 1366; the tablet width is looked at inside the 390 run.
    if(width===390){
      await page.setViewportSize({width:820,height:1100})
      await pause(270)
      assert.equal(await columns(),2)
      await page.evaluate(()=>scrollTo(0,0))
      await page.screenshot({path:out+'/list-820.png'})
      await btn('Sıralama',feed).click()
      await pause(270)
      await page.screenshot({path:out+'/sort-820.png'})
      await page.keyboard.press('Escape')
      await page.setViewportSize({width,height:910})
      await btn('Sıralama',feed).click()
      await pause(270)
      await page.screenshot({path:out+'/sort-390.png'})
      await page.keyboard.press('Escape')
      await page.getByRole('dialog',{name:'Sıralama',exact:true}).waitFor({state:'hidden'})
    }
    await open('Bulut')
    assert.ok(await book(special.title).isDisabled())
    await close()
    await open()
    await dialog.getByText(/bekleyen veya onaylanmış/).waitFor()
    assert.ok(await book(first.title).isDisabled())
    assert.ok(await book(legacy.title).isDisabled())
    assert.ok(await book(special.title).isEnabled())
    await close()
    mode='progress'
    await open()
    await dialog.getByText(/4\/5 yıkama tamamlandı/).waitFor()
    assert.ok(await book(loyal.title).isDisabled())
    mode='spent'
    const already=statusCalls
    await page.evaluate(()=>['th-booking','th-appointment-refresh','th-inbox-push'].forEach(name=>window.dispatchEvent(new Event(name))))
    await dialog.getByText(/0\/5 yıkama tamamlandı/).waitFor()
    assert.equal(statusCalls,already+1)
    assert.ok(await book(loyal.title).isDisabled())
    await close()
    mode='used'
    await open('Kıyı')
    await dialog.getByText('Kampanyayı daha önce kullandın').waitFor()
    assert.equal(await dialog.getByText('Randevu Al').count(),0)
    await close()
    mode='failure'
    await open()
    await btn('Tekrar dene',dialog).waitFor()
    assert.ok(await book(loyal.title).isDisabled())
    mode='earned'
    await btn('Tekrar dene',dialog).click()
    await dialog.getByText('3 Aktif Kampanya',{exact:true}).waitFor()
    assert.equal(await item(first.title).count(),0)
    assert.ok(await book(loyal.title).isEnabled())
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    const box=await dialog.boundingBox()
    assert.ok(width===390?Math.abs(box.y+box.height-910)<2:Math.abs(2*box.y+box.height-910)<2)
    await pause(300)
    await page.screenshot({path:out+'/panel-'+width+'.png'})
    // Mobile hint (CarWashHome.tsx 4039): a tap on the card itself opens the same terms as its button.
    await item(loyal.title).getByText('Detaylar için karta dokun',{exact:true}).waitFor()
    await item(loyal.title).getByText(loyal.title,{exact:true}).click()
    await dialog.getByText('Otomobil, SUV').waitFor()
    await page.keyboard.press('Escape')
    await btn('Kullanım Koşulları',item(loyal.title)).click()
    await dialog.getByText('Otomobil, SUV').waitFor()
    assert.match(await dialog.innerText(),/Minimum sepet tutarı 200,00 ₺/)
    assert.match(await dialog.innerText(),/En fazla 45,00 ₺ indirim/)
    await pause(300)
    await page.screenshot({path:out+'/terms-'+width+'.png'})
    await page.keyboard.press('Escape')
    await btn('Kullanım Koşulları',item(loyal.title)).click()
    await book(loyal.title).click()
    await page.waitForURL(origin+'/randevu?serviceId=1&campaign=32')
    await page.getByText('Ford Focus',{exact:true}).waitFor()
    await btn('Devam Et').click()
    await page.getByText('Düzenli müşteri',{exact:true}).first().waitFor()
    const date=page.locator('input[type="date"]').first()
    await date.waitFor()
    const tomorrow=new Date(Date.parse(await date.getAttribute('min'))+86400000).toISOString().slice(0,10)
    await date.fill(tomorrow)
    await page.getByRole('button',{name:/^11:00(, indirimli saat)?$/}).click()
    await btn('Devam Et').click()
  // The price summary of the last step: the desktop's sticky aside and, since 5702afb, the card inside the step (the
  // phone's; from lg both are drawn, the step's card first in the document). "Fiyat Detayı" alone now matches two.
  const summary=page.getByRole('region',{name:'Fiyat özeti'}).first()
    await summary.waitFor()
    // The confirm step writes the day as on mobile, dayjs "D MMMM dddd" with the time beside it (lib/wash.ts appointmentLabel).
    const dayLabel=new Date(tomorrow+'T12:00:00Z').toLocaleDateString('tr-TR',{day:'numeric',month:'long',weekday:'long',timeZone:'UTC'})
  for(const value of ['300 ₺','-45 ₺','255 ₺'])await summary.getByText(value,{exact:true}).waitFor()
  // The day: from lg the summary card writes "D MMMM dddd, 11:00" (lib/wash.ts appointmentLabel). On the phone the
  // summary card is folded away (max-lg:hidden since 5702afb) and the day is the preferences list's "D MMMM dddd"
  // (Takvim gunAdi) with the time beside it.
  if(width>=1024)await page.getByText(dayLabel+', 11:00',{exact:true}).first().waitFor()
  else assert.match(await page.getByRole('listitem').filter({hasText:dayLabel}).first().innerText(),/11:00/,'the day with the time beside it')
    await summary.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    await pause(330)
    await page.screenshot({path:out+'/summary-'+width+'.png'})
    assert.deepEqual(clicks,[[71,32]])
    mode='pending'
    await page.goto(origin+'/oto-yikama')
    const home=page.locator('section').filter({has:page.getByRole('heading',{name:'İndirimli Yıkamalar'})}).last()
    await btn('Detaylar',home).first().click()
    await dialog.getByText(/bekleyen veya onaylanmış/).waitFor()
    await close()
    await home.getByRole('link',{name:'Tümünü Gör'}).click()
    await page.waitForURL(origin+'/firsatlar/indirimler')
    await card('Deniz').waitFor()
    await pause(600)
    // The list is a page now: it opens at its top, with the title and the start of the list under the header.
    assert.equal(await page.evaluate(()=>scrollY),0)
    const title=await page.getByRole('heading',{level:1,name:'İndirimli Yıkamalar',exact:true}).boundingBox()
    const top=await feed.evaluate(el=>el.getBoundingClientRect().top)
    // 390: the title is the app's bar title now (PanelPage PHONE_BAR): inside the 80px yellow bar, the list under it.
    assert.ok((width===390?title.y>=0&&title.y<80:title.y>=0) && top>title.y+title.height && top<280,'title '+title.y+', list '+top)
    console.log(width,'home link list top',top)
    await page.screenshot({path:out+'/landing-'+width+'.png'})
    const before=statusCalls
    gate=new Promise(r=>{release=r})
    await open()
    for(let i=0;i<100&&statusCalls===before;i++)await pause(25)
    assert.ok(statusCalls>before)
    assert.ok(await book(first.title).isDisabled())
    await modeSwitch(true)
    await dialog.waitFor({state:'hidden'})
    release();gate=null
    await card('Park').waitFor()
    assert.equal(await card('Deniz').count(),0)
    assert.equal(reads.at(-1),72)
    await modeSwitch(false)
    await card('Deniz').waitFor()
    await open()
    assert.ok(await book(loyal.title).isDisabled())
    await btn('Giriş yap',dialog).waitFor()
    assert.ok(await book(first.title).isEnabled())
    await book(first.title).click()
    await page.waitForURL(origin+'/randevu?serviceId=1&campaign=31')
    assert.deepEqual(clicks,[[71,32],[null,31]])
    assert.deepEqual(writes,[])
    assert.deepEqual(state.errors,[])
    console.log(width,'PASS retry, filters, rating, location denial and 4 roads, sample, pending, 4/5, live refresh, spent, earned, used, failure, terms, 300-45=255 summary, home, stale user, guest, no booking writes')
  }catch(e){
    console.error(page.url(),reads,clicks,state.errors,writes,(await page.locator('body').innerText()).slice(-1200))
    await page.screenshot({path:out+'/failed-'+width+'.png'})
    throw e
  }finally{release?.();await page.close()}
}
