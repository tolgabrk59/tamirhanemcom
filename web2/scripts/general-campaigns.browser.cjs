// node scripts/inbox.browser.cjs --general-campaigns. Only the local mock receives campaign requests.
const assert=require('node:assert/strict')
const {guestLogin}=require('./_guest-session.cjs')
const fs=require('node:fs')
const out='output/playwright/general-campaigns'
const date=n=>new Date(Date.now()+n*86400000).toISOString()
const shop={id:9,name:'Deniz Oto',address:'Konak',location:'İzmir',categories:[{id:3142,name:'Yıkama'}],
  is_open_24_7:true,available:true,service_type:'car_wash',car_wash_pricing:{dis_yikama:{otomobil:{active:true,price:200,duration:25}}}}
const campaign={id:15,title:'Kış bakımı',description:'Kışa hazırlık fırsatı',start_date:date(-2),end_date:date(2),
  terms_conditions:'**Kapsam**\nTek kullanımlık',discount_percentage:18,service:shop,createdAt:date(-2),service_type_filter:'all'}
const other={...campaign,id:17,title:'Genel fırsat',discount_percentage:40,end_date:date(5),service:null,createdAt:date(-1)}
const entries=[campaign,other,{...campaign,id:22,title:'Başka servis',service:{id:7},service_type_filter:'car_wash'},
  {...campaign,id:18,is_active:false,title:'Pasif'},{...campaign,id:19,start_date:date(1),title:'Gelecek'},
  {...campaign,id:20,end_date:date(-1),title:'Süresi doldu'}]
// Only its own page asks for this one: a campaign with nothing but a title and an end.
const bare={id:23,title:'Yalın fırsat',end_date:date(5),service:null}
module.exports=async function campaigns(browser,origin,width,state){
  fs.mkdirSync(out,{recursive:true})
  const page=await browser.newPage({viewport:{width,height:910},timezoneId:'Europe/Istanbul',serviceWorkers:'block'})
  page.setDefaultTimeout(10000)
  page.on('pageerror',e=>state.errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'&&/#418|TypeError/.test(m.text()))state.errors.push(m.text().slice(0,120))})
  const calls=[],writes=[],accounts=[]
  let refuseList=true,refusePanel=true,refuseDetail=true,hold,release,expire=false,owner=false
  state.search=async(req,path,user,reply)=>{
    const query=new URL(req.url,'http://localhost').searchParams
    if(req.method!=='GET'){writes.push(path);return reply({},405)}
    if(path==='/api/campaigns'){
      const isPanel=query.has('populate[service][populate]')
      calls.push([isPanel?'panel':query.get('filters[service_type_filter][$eq]'),user])
      if(isPanel && refusePanel){refusePanel=false;return reply({},503)}
      if(!isPanel && refuseList){refuseList=false;return reply({},503)}
      if(hold && user===71)await hold
      return reply({data:user===72?[]:entries})
    }
    if(/^\/api\/campaigns\/\d+$/.test(path)){
      if(refuseDetail){refuseDetail=false;return reply({},503)}
      const id=Number(path.split('/').pop())
      const attributes=[...entries,bare].find(c=>c.id===id)
      if(!attributes)return reply({},404)
      return reply({data:{id,attributes:{...attributes,end_date:expire?new Date(Date.now()+2500).toISOString():attributes.end_date}}})
    }
    state.errors.push(path)
    return reply({},404)
  }
  await page.addInitScript(()=>{
    if(!localStorage.getItem('init')){
      localStorage.setItem('init','yes')
      localStorage.setItem('tamirhanem-intro-seen','1')
      localStorage.setItem('th_user',JSON.stringify({id:71,jwt:'fixture-a',username:'Test'}))
      localStorage.setItem('th-service-type-71','all')
    }
    Object.defineProperty(navigator,'share',{value:async data=>{window.shared=data}})
  })
  await page.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url()),p=u.pathname,path=u.searchParams.get('path')
    const json=json=>r.fulfill({json})
    if(u.origin!==origin||(p==='/_next/image'&&!/^\/(?!\/)/.test(u.searchParams.get('url'))))return r.abort()
    if(p==='/api/services/summary')return json({success:true,summary:'Servis özeti'})
 if(guestLogin(r))return // the panel's one guest session (lib/mobil.ts ensureGuest); every other write is still unexpected
    if(req.method()!=='GET'){writes.push(p);return r.abort()}
    if(!p.startsWith('/api/') || /^\/api\/campaigns(\/\d+)?$/.test(p))return r.continue()
    if(p==='/api/services/9')return json({success:true,data:{id:9,attributes:shop}})
    if(p==='/api/user/telafi')return json({data:null})
    if(path==='account')accounts.push(owner)
    if(path==='account')return json({id:req.headers().authorization==='Bearer fixture-b'?72:71,services:owner?[shop]:[],service:owner?shop:null})
    if(path==='app-config')return json({features:{paymentMode:'lead_gen'}})
    if(path==='service-flags')return json({disabled:['roadside','insurance','car_rental']})
    if(path==='service-user-wash-counts/my-loyalty-progress')return json({data:null})
    if(path==='wash-home-campaigns/grouped')return json({data:[{campaigns:[{id:15,service:{id:9},title:'Yıkama indirimi',
      campaign_type:'first_wash',discount_type:'percentage',discount_value:10,applicable_car_wash_services:['dis_yikama']}]}]})
    return json({success:true,data:[]})
  })
  const btn=(name,within=page)=>within.getByRole('button',{name,exact:true})
  const feed=page.getByRole('region',{name:'Tamirhanem Fırsatları'})
  const modal=page.getByRole('dialog',{name:'Aktif Kampanyalar'})
  const see=async text=>page.getByText(text,{exact:true}).first().waitFor()
  const change=async id=>page.evaluate(id=>{
    if(id)localStorage.setItem('th_user',JSON.stringify({id,jwt:id===72?'fixture-b':'fixture-a',username:'Test'}))
    else localStorage.removeItem('th_user')
    window.dispatchEvent(new Event('th-auth'))
  },id)
  const oneTitle=async name=>{
    await page.locator('main').getByRole('heading',{level:1,name,exact:true}).waitFor()
    assert.equal(await page.locator('h1').count(),1,'one h1')
  }
  // The booking button of a campaign: fixed above the tab bar below lg, in the right column from lg. Exactly one is there.
  const bookingBar=async(label,wide)=>{
    const button=btn('Randevu Al')
    assert.equal(await button.count(),1,label+': one booking button')
    const look=()=>button.evaluate(el=>{
      const box=node=>{const r=node.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}}
      const r=el.getBoundingClientRect(),bar=el.parentElement
      // The campaign page is a sub page: below lg no tab bar is drawn (panelTabs.ts isTabBarPath), so tabs is null there.
      const tabs=[...document.querySelectorAll('nav[aria-label="Uygulama"]')].find(nav=>nav.getClientRects().length)
      return {button:box(el),bar:box(bar),fixed:getComputedStyle(bar).position,tabs:tabs?box(tabs):null,
        hit:el.contains(document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2)),
        content:box(document.querySelector('main h2').closest('section')),footer:box([...document.querySelectorAll('footer p')].at(-1))}
    })
    await page.evaluate(()=>scrollTo(0,0))
    await page.waitForTimeout(150)
    const top=await look()
    assert.ok(top.hit,label+': the button is on top '+JSON.stringify(top))
    if(wide){
      assert.equal(top.fixed,'static',label+': no fixed bar')
      assert.ok(top.button.left>=top.content.right,label+': the button is in the right column '+JSON.stringify(top))
    }else{
      assert.equal(top.fixed,'fixed',label+': the bar is fixed')
      // The tab bar may cover the empty strip under the button, never the button; without one (a sub page) the button stays inside the screen.
      assert.ok(top.button.bottom<=(top.tabs?top.tabs.top:await page.evaluate(()=>innerHeight)),label+': the button is above the tab bar or, with none, inside the screen '+JSON.stringify(top))
    }
    await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight))
    await page.waitForTimeout(250)
    const end=await look()
    assert.ok(end.hit,label+': the button stays on top at the end')
    if(!wide){
      assert.equal(end.button.top,top.button.top,label+': the bar does not move')
      assert.ok(end.footer.bottom<=end.bar.top,label+': the footer scrolls clear of the bar '+JSON.stringify(end))
      assert.ok(end.content.bottom<=end.bar.top,label+': the content scrolls clear of the bar')
    }
    await page.screenshot({path:out+'/detail-end-'+label+'.png'})
    await page.evaluate(()=>scrollTo(0,0))
    await page.screenshot({path:out+'/detail-'+label+'.png'})
  }
  // The driver runs 390 and 1366; the tablet width is looked at inside the 390 run.
  const tablet=async check=>{
    if(width!==390)return
    await page.setViewportSize({width:820,height:1100})
    await page.waitForTimeout(250)
    await check()
    await page.setViewportSize({width,height:910})
  }
  try{
    await page.goto(origin+'/firsatlar')
    await feed.getByRole('alert').getByText('Yüklenemedi',{exact:true}).waitFor()
    await btn('Tekrar dene',feed).click()
    await see('Genel fırsat')
    await oneTitle('Tamirhanem Fırsatları')
    await see('Kaçırılmayacak Kampanyalar')
    assert.deepEqual(calls.at(-1),[null,71])
    assert.equal(await feed.getByRole('link').count(),3)
    for(const [label,id] of [['En Yüksek İndirim',17],['Son Günler',15],['En Yeni',17],['Tümü',15]]){
      await btn(label,feed).click()
      assert.equal(await feed.getByRole('link').first().getAttribute('href'),'/firsatlar/kampanya/'+id)
    }
    await page.evaluate(()=>{
      const key='th-service-type-71'
      localStorage.setItem(key,'car_wash')
      window.dispatchEvent(new StorageEvent('storage',{key}))
    })
    // The subtitle no longer names the type: the car-wash request is the sign that the feed followed the stored choice.
    for(let i=0;i<200&&calls.at(-1)[0]!=='car_wash';i++)await page.waitForTimeout(25)
    await feed.getByText('Kış bakımı',{exact:true}).waitFor()
    assert.deepEqual(calls.at(-1),['car_wash',71])
    assert.equal(await feed.getByRole('link').count(),2)
    await page.screenshot({path:out+'/list-'+width+'.png'})
    await tablet(()=>page.screenshot({path:out+'/list-820.png'}))
    await feed.getByText('Kış bakımı',{exact:true}).click()
    await btn('Tekrar dene').click()
    await see('Kış bakımı')
    await see('Kapsam')
    await oneTitle('Kampanya Detayı')
    for(const text of ['Başlangıç','Bitiş','Kampanya Şartları','Geçerli Servisler'])await see(text)
    await bookingBar(String(width),width>=1024)
    await tablet(()=>bookingBar('820',false))
    await btn('Paylaş').click()
    assert.match(await page.evaluate(()=>window.shared.text),/Kış bakımı.*Kışa hazırlık fırsatı/s)
    assert.doesNotMatch(await page.evaluate(()=>window.shared.text),/undefined|null/)
    await page.getByRole('link',{name:/Geçerli Servisler/}).click()
    await btn('Kampanyalar').click()
    await btn('Tekrar dene',modal).click()
    await modal.getByText('Kış bakımı',{exact:true}).waitFor()
    assert.deepEqual(calls.at(-1),['panel',71])
    assert.doesNotMatch(await modal.innerText(),/Başka servis|Genel fırsat|Yıkama indirimi|Pasif|Gelecek|Süresi doldu/)
    assert.ok(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await page.screenshot({path:out+'/panel-'+width+'.png'})
    await page.keyboard.press('Escape')
    await modal.waitFor({state:'hidden'})
    await btn('Kampanyalar').click()
    await modal.waitFor()
    await page.goBack()
    await modal.waitFor({state:'hidden'})
    await btn('Kampanyalar').click()
    await modal.getByText('Kış bakımı',{exact:true}).click()
    await see('Kış bakımı')
    await btn('Randevu Al').click()
    await page.waitForURL(origin+'/randevu?serviceId=9&fromServiceDetail=true&categoryId=3142&serviceCategoryIds=3142')
    assert.equal(new URL(page.url()).searchParams.has('campaign'),false)
    await page.goto(origin+'/firsatlar/kampanya/17')
    await btn('Randevu Al').click()
    const notice=page.getByRole('alertdialog',{name:'Bilgi',exact:true})
    await notice.getByText('Bu kampanyaya ait servis bilgisi bulunamadı.',{exact:true}).waitFor()
    await page.screenshot({path:out+'/no-service-'+width+'.png'})
    await btn('Tamam',notice).click()
    await notice.waitFor({state:'hidden'})
    assert.equal(page.url(),origin+'/firsatlar/kampanya/17')
    await bookingBar('no-service-'+width,width>=1024)
    await page.goto(origin+'/firsatlar/kampanya/23')
    await see('Yalın fırsat')
    await btn('Paylaş').click()
    assert.match(await page.evaluate(()=>window.shared.text),/Yalın fırsat/)
    assert.doesNotMatch(await page.evaluate(()=>window.shared.text),/undefined|null/)
    for(const id of [18,19,20]){
      await page.goto(origin+'/firsatlar/kampanya/'+id)
      await see('Kampanya şu anda geçerli değil.')
      assert.equal(await btn('Randevu Al').count(),0)
    }
    expire=true
    await page.goto(origin+'/firsatlar/kampanya/15')
    await btn('Randevu Al').waitFor()
    await see('Kampanya süresi doldu.')
    assert.equal(await btn('Randevu Al').count(),0)
    const before=calls.length
    hold=new Promise(resolve=>{release=resolve})
    await page.goto(origin+'/servis-ara/9')
    await btn('Kampanyalar').click()
    await modal.waitFor()
    for(let i=0;i<100&&calls.length===before;i++)await page.waitForTimeout(25)
    assert.ok(calls.length>before)
    await change(72)
    await modal.waitFor({state:'hidden'})
    release();hold=null
    await btn('Kampanyalar').click()
    await modal.getByText('Aktif Kampanya Yok',{exact:true}).waitFor()
    assert.deepEqual(calls.at(-1),['panel',72])
    await btn('Tamam',modal).click()
    await modal.waitFor({state:'hidden'})
    await change(null)
    const guestAccounts=accounts.length
    await page.goto(origin+'/firsatlar')
    await see('Genel fırsat')
    assert.deepEqual(calls.at(-1),[null,null])
    assert.equal(await page.locator('main').getByRole('region',{name:'Misafir',exact:true}).count(),1)
    assert.equal(accounts.length,guestAccounts,'no account request for a guest')
    const tabs=page.getByRole('navigation',{name:'Uygulama',exact:true})
    assert.equal(await tabs.getByRole('link',{name:'Fırsatlar'}).getAttribute('href'),'/firsatlar')
    const guestCalls=calls.length
    await page.goto(origin+'/servis-ara/9')
    await btn('Kampanyalar').click()
    // A guest reads the real campaigns of the business: the service dialog is public.
    await modal.getByText('Kış bakımı',{exact:true}).waitFor()
    assert.equal(await modal.getByText('Genel fırsat',{exact:true}).count(),0,'only this business')
    assert.deepEqual(calls.at(-1),['panel',null],'read without a session')
    assert.equal(accounts.length,guestAccounts,'no account request for a guest')
    await btn('Kapat',modal).click()
    await modal.waitFor({state:'hidden'})
    // The calendar is on every width. A guest who taps a slot gets the login window; the chosen day and time
    // wait, and book once the session is there.
    const tomorrow=new Date(Date.now()+27*3600000).toISOString().slice(0,10)
    const dayButton=page.locator('button[aria-label="'+tomorrow+'"]')
    if(!await dayButton.count())await btn('Sonraki ay').click()
    assert.ok(await page.getByRole('heading',{name:'Randevu Takvimi',exact:true}).isVisible(),width+': the calendar is visible')
    await dayButton.click()
    const slotButton=page.locator('button:not([disabled])',{hasText:/^\d{2}:\d{2}$/}).filter({visible:true}).first()
    await slotButton.waitFor()
    const slotTime=(await slotButton.innerText()).trim()
    await slotButton.click()
    await page.locator('[data-modal-card] input[autocomplete="username"]').waitFor()
    assert.equal(new URL(page.url()).pathname,'/servis-ara/9',width+': a guest is not taken to /randevu')
    await slotButton.waitFor()
    assert.equal((await slotButton.innerText()).trim(),slotTime,'the chosen day still shows its slots')
    await page.evaluate(()=>{
      localStorage.setItem('th_user',JSON.stringify({id:71,jwt:'fixture-a',username:'Test'}))
      window.dispatchEvent(new Event('th-auth'))
    })
    await page.waitForURL(url=>url.pathname==='/randevu',{timeout:15000})
    const slotQuery=new URL(page.url()).searchParams
    assert.deepEqual([slotQuery.get('date'),slotQuery.get('time'),slotQuery.get('serviceId')],[tomorrow,slotTime,'9'],width+': the kept choice books after the login')
    await page.goto(origin+'/servis-ara/9')
    owner=true
    await change(72)
    // The new session reloads the service dialog's list once; wait for it before counting the owner's reads.
    for(let i=0;i<200&&calls.at(-1)[1]!==72;i++)await page.waitForTimeout(25)
    // The service page is a sub page: below lg it draws no tab bar (panelTabs.ts isTabBarPath), so the owner's tabs are read
    // on /profilim, a tab root for every role (the bar below lg, the rail from lg).
    await page.goto(origin+'/profilim')
    assert.equal(await tabs.getByRole('link',{name:'Kazanç'}).getAttribute('href'),'/isletmem/kazanc')
    assert.equal(await tabs.getByRole('link',{name:'Fırsatlar'}).count(),0)
    // The campaign tab of an owner is Kazanç: no feed is read on the way and Back does not return to /firsatlar.
    const ownerCalls=calls.length
    await page.goto(origin+'/profilim/destek')
    await page.goto(origin+'/firsatlar')
    await page.waitForURL(origin+'/isletmem/kazanc')
    await page.locator('main [data-owner-panel]').first().waitFor()
    assert.equal(calls.length,ownerCalls,'no campaign request for an owner')
    await page.screenshot({path:out+'/owner-'+width+'.png'})
    await page.goBack()
    await page.waitForTimeout(1200)
    assert.equal(page.url(),origin+'/profilim/destek')
    assert.deepEqual(writes,[])
    assert.deepEqual(state.errors,[])
    console.log(width,'PASS account mode, four sorts, 503 retry list/detail/panel, share, scoped service, Escape/back, booking service and category without discount, empty/expired/disabled/future, expiry in view, delayed account change, guest and owner navigation, booking bar and footer, missing service alert, owner redirect, no writes')
  }catch(e){
    console.error(page.url(),calls,state.errors,writes,(await page.locator('body').innerText()).slice(0,780))
    await page.screenshot({path:out+'/failed-'+width+'.png'})
    throw e
  }finally{release?.();await page.close()}
}
