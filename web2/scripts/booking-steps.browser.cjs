const assert = require('node:assert/strict')
const fs = require('node:fs')
const {runLocal} = require('./card-payment.browser.cjs')
const out = 'output/playwright/booking-steps'

async function run(browser, origin, width, {USER, JWT, SHOP, DATE, CATEGORIES}) {
  fs.mkdirSync(out,{recursive:true})
  const page = await browser.newPage({viewport:{width,height:820}, timezoneId:'Europe/Istanbul',serviceWorkers:'block',reducedMotion:'reduce'})
  page.setDefaultTimeout(12000)
  const posts = [], errors = []
  page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(()=>{
    localStorage.setItem('tamirhanem-intro-seen','1')
    localStorage.setItem('tamirhanem-theme','dark')
  })
  const offer = {id:31,title:'Yıkama fırsatı',campaign_type:'first_wash',service:{id:SHOP.id},discount_type:'percentage',discount_value:10,applicable_car_wash_services:['dis_yikama']}
  const loyalty = {...offer,id:33,campaign_type:'loyalty',loyalty_wash_count:5}
  const offers = [offer,{...offer,id:32,title:'Çoklu fırsat',applicable_car_wash_services:['dis_yikama','motor_yikama']},loyalty]
  // F3: the linked-business list for the link scenarios ('one', or 'two' with a second business for "another
  // business clears the slot"). The real route filters by city, which the link's lookup sets from the fixture's
  // free-form location while its city field says Tekirdağ, so the linked shop is answered directly here; the
  // fixture prices the otomobil class only, so the SUV class (the Tiguan pick) gets the same list 50 ₺ dearer.
  const pricing = Object.fromEntries(Object.entries(SHOP.attributes.car_wash_pricing).map(([key,rows])=>[key,{...rows,suv:{...rows.otomobil,price:rows.otomobil.price+50}}]))
  const listed = id=>({id,...SHOP.attributes,name:id===SHOP.id?SHOP.attributes.name:'Parlak Yıkama',car_wash_pricing:pricing,campaigns:[]})
  let listMode = null
  const dialogs = []
  await page.route('**/*',route=>{
    const request = route.request()
    const url = new URL(request.url())
    if(url.origin!==origin)return route.abort()
    const json = json=>route.fulfill({json})
    const path = url.pathname, api = url.searchParams.get('path')
    if(path==='/api/auth/login')return json({success:true,user:USER,jwt:JWT})
    if(path==='/api/categories')return json({success:true,data:[...CATEGORIES.map(item=>({...item,category_type:'car_wash'})),{id:14,name:'Motor Bakım',category_type:'industrial',slug:'motor-bakim'}]})
    if(path==='/api/brands')return json({success:true,data:[{brand:'SEAT'},{brand:'Volkswagen'}]})
    if(path==='/api/models')return json({success:true,data:url.searchParams.get('brand')==='Volkswagen'?[{model:'Tiguan'}]:[{model:'Arona'},{model:'Ateca'}]})
    if(listMode && path==='/api/services/search' && url.searchParams.get('wash')==='1')return json({success:true,data:[listed(SHOP.id),...(listMode==='two'?[listed(991)]:[])]})
    if(path==='/api/services/search' && url.searchParams.get('categoryType')==='industrial')return json({success:true,data:[{id:811,name:'Motor Servisi',location:'Çorlu',service_type:'industrial'}]})
    if(api==='wash-home-campaigns/grouped')return json({data:[{campaigns:offers}]})
    if(api==='service-user-wash-counts/my-status/'+SHOP.id)return json({data:{total_washes:0,firstWashCampaigns:offers.slice(0,2),loyaltyCampaign:loyalty}})
    if(path==='/api/user/telafi' && url.searchParams.has('id')){
      const id=Number(url.searchParams.get('id')), locked=id===92
      return json({data:{id,locked,vehicleId:4,serviceId:SHOP.id,keys:['dis_yikama'],credit:300,all:false,
        source:locked?'gec_iptal':'noshow',scenario:locked?'late_cancel':'noshow',deadline:Date.now()+600000,
        quote:{free:true,payable:0,credit:300,diff:0}}})
    }
    if(path==='/api/randevu-talebi'){
      posts.push(request.postDataJSON())
      return json({success:true,id:500})
    }
    if(path.startsWith('/api/notifications/'))return json({success:true})
    return route.continue()
  })
  page.on('dialog',dialog=>{dialogs.push(dialog.message());return dialog.accept()})
  const nav = page.getByRole('navigation',{name:'Randevu adımları'})
  const button = name=>page.getByRole('main').getByRole('button',{name,exact:true})
  // 5702afb: the price summary ("Fiyat özeti") is drawn twice from lg — the sticky aside of the page (PanelPage aside) and the
  // card inside the confirm form (randevu/page.tsx:2486); on the phone the aside's card is max-lg:hidden and only the form's
  // is there (a hidden region is no role match). The confirm step reads the aside from lg and the form's card on the phone;
  // the other steps have no card on the phone, the date step names the business under its heading (:2345) instead.
  const summary = ()=>width>=1024?page.locator('aside').getByRole('region',{name:'Fiyat özeti'}):page.getByRole('region',{name:'Fiyat özeti'}).filter({visible:true})
  const escape = text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
  const namesBusiness = name=>width>=1024?summary().getByText(name,{exact:true}):page.getByText(new RegExp('^'+escape(name)+' · '))
  const shot = name=>page.screenshot({path:`${out}/${width}-${name}.png`})
  const heading = label=>page.getByRole('heading',{name:({'Tarih/Saat':'Tarih ve Saat',Onay:'Randevu Onayı'})[label]||label,exact:true})
  // The provider step's action names an applied discount ("Bu indirimle devam et", randevu/page.tsx BAR_NEXT); every
  // other step, and the provider step without a discount, says "Devam Et".
  const proceed = ()=>page.getByRole('main').getByRole('button',{name:/^(Devam Et|Bu indirimle devam et)$/})
  const advance = async label=>{
    await proceed().click()
    await heading(label).waitFor()
  }
  const check = async (labels, index)=>{
    await heading(labels[index]).waitFor()
    await page.waitForTimeout(380)
    assert.deepEqual(await nav.locator('button').evaluateAll(nodes=>nodes.map(node=>node.textContent)),labels.map((label,num)=>`${num+1}${label}`))
    assert.equal(await nav.locator('[aria-current=step]').textContent(),`${index+1}${labels[index]}`)
    const action=button(labels[index]==='Onay'?'Randevu Oluştur':'Devam Et')
    await action.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}))
    const room=await action.evaluate(node=>{
      const box=node.getBoundingClientRect()
      // 5702afb: on the phone the action of a step stands in the sticky bar at the bottom of the screen (randevu/page.tsx
      // BAR), so the floor is the app's tab bar when the page draws one (a tab root), else the screen's bottom edge;
      // the centre of the button must still be the topmost element there (nothing drawn over it).
      // (The rail from lg carries the same label, at the top: a bar is the one drawn at the bottom half of the screen.)
      const bar=[...document.querySelectorAll('nav[aria-label="Uygulama"]')].map(nav=>nav.getBoundingClientRect()).find(box=>box.width>0&&box.top>=innerHeight/2)
      const floor=bar?bar.top:innerHeight
      const top=document.elementFromPoint(box.left+box.width/2,box.top+box.height/2)
      return {bottom:Math.round(box.bottom),floor:Math.round(floor),topmost:node.contains(top),topmostTag:top?.tagName,sideways:document.documentElement.scrollWidth-innerWidth}
    })
    assert.ok(room.sideways<=0&&room.bottom<=room.floor+0.5&&room.topmost,labels[index]+' fits '+JSON.stringify(room))
  }
  // The step's own Geri (randevu/page.tsx BAR_BACK, goToStep(index - 1)) stands in the action bar beside the step's action.
  // 5702afb's titled row carries a round Geri too on the phone (PanelPage PHONE_BACK, first in the DOM) that leaves the page
  // instead: the bar's is the last visible one, and it is told by its bar before it is pressed.
  const back = async ()=>{
    const target=page.getByRole('main').getByRole('button',{name:'Geri',exact:true}).filter({visible:true}).last()
    assert.ok(await target.evaluate(node=>/Devam Et|Bu indirimle devam et|Randevu Oluştur/.test(node.parentElement.textContent)),'the Geri of the action bar, not the one of the title row')
    await target.click()
  }
  const guestUrl = `${origin}/randevu?serviceId=${SHOP.id}&tip=car_wash&hizmet=dis_yikama&campaign=31&date=${DATE}&time=11:00`
  // F3/F4: the service page's slot link with a new vehicle. Returns at the provider step with the linked business listed.
  const link = (query='')=>`${origin}/randevu?serviceId=${SHOP.id}&tip=car_wash${query}`
  // B10: the hours are chips (buttons named by their time, "11:00, kapalı" when closed, "11:00, indirimli saat" when the
  // chosen campaign is valid for the slot); the chosen one is pressed.
  const chip = time=>page.getByRole('button',{name:new RegExp('^'+time+'(, indirimli saat)?$')})
  const timeChips = ()=>page.getByRole('button',{name:/^\d\d:\d\d(, indirimli saat)?$/})
  const chosenChip = ()=>page.getByRole('button',{name:/^\d\d:\d\d(, indirimli saat)?$/,pressed:true})
  // B5: a wash service is a card inside the "Hizmetler" group; B6: a linked business shows as a summary until "Değiştir".
  const serviceCard = name=>page.getByRole('group',{name:'Hizmetler',exact:true}).getByRole('button',{name:new RegExp('^'+name)})
  const openProviders = async()=>{ const change=button('Değiştir'); if(await change.count())await change.click() }
  const pick = (option)=>page.locator(`select:has(option:text-is("${option}"))`).selectOption({label:option})
  const newVehicle = async (query,{brand='SEAT',model='Arona'}={})=>{
    await page.goto(link(query))
    await heading('Araç Seçimi').waitFor()
    await page.getByRole('button',{name:'Yeni araç ekle'}).click()
    await page.locator('label:has-text("Plaka") input').fill('34ABC123')
    await pick(brand)
    await pick(model)
    await pick('2024')
    await pick('Benzin')
  }
  // The new vehicle, the first service, up to the provider step with the linked business listed.
  const arrive = async (query,vehicle)=>{
    await newVehicle(query,vehicle)
    await advance('Hizmetler')
    await serviceCard('Dış Yıkama').click()
    await advance('Servis Seçimi')
    await openProviders()
    await page.getByRole('group',{name:'Servisler',exact:true}).getByRole('button').filter({hasText:SHOP.attributes.name}).waitFor()
  }
  try {
    await page.goto(guestUrl)
    const gate=page.getByRole('dialog',{name:'Giriş Gerekli'})
    await gate.waitFor()
    assert.match(await gate.innerText(),/Randevu oluşturmak için giriş yapmanız gerekiyor. Şimdi giriş yapmak ister misiniz\?/)
    await shot('guest')
    await gate.getByRole('button',{name:'Giriş Yap'}).click()
    await page.locator('input[autocomplete=username]').fill(USER.username)
    await page.locator('input[autocomplete=current-password]').fill('FixtureOnly123')
    await page.locator('form button[type=submit]').click()
    await heading('Araç Seçimi').waitFor()
    assert.equal(page.url(),guestUrl)
    for(const [kind,query,middle] of [
      ['single','',[]],
      ['multi',`serviceId=${SHOP.id}&campaign=32`,['Hizmetler']],
      ['normal','tip=car_wash',['Hizmetler','Servis Seçimi']],
      ['industrial','tip=industrial',['Hizmetler','Servis Seçimi']],
    ]){
      console.log(width,kind)
      const industrial=kind==='industrial'
      if(query)await page.goto(`${origin}/randevu?${query}&date=${DATE}&time=11:00`)
      const labels=['Araç Seçimi',...middle,'Tarih/Saat','Onay']
      await check(labels,0)
      await advance(labels[1])
      await back()
      await check(labels,0)
      await nav.locator('button').nth(1).click()
      if(middle.length){
        await check(labels,1)
        assert.ok(await button('Devam Et').isDisabled())
        assert.ok(await nav.locator('button').last().isDisabled())
        const serviceName=industrial?'Motor Bakım':'Dış Yıkama'
        // A wash service is a card button inside the "Hizmetler" group (B5; randevu/page.tsx HizmetKarti); an industrial one stays a drop-down.
        if(industrial)await page.locator(`select:has(option:text-is("${serviceName}"))`).selectOption({label:serviceName})
        else await serviceCard(serviceName).click()
        if(industrial)await page.locator('select:has(option:text-is("Tekirdağ"))').selectOption({label:'Tekirdağ'})
        await advance(labels[2])
      }
      if(middle.length===2){
        await check(labels,2)
        await page.getByRole('group',{name:'Servisler',exact:true}).getByRole('button').filter({hasText:industrial?'Motor Servisi':SHOP.attributes.name}).click()
        if(!industrial){
          assert.ok(await page.locator('input[name=campaign][value="33"]').isDisabled())
          await page.getByText('5 yıkama sonra aktif olur').waitFor()
          assert.equal(await page.getByRole('progressbar',{name:'Müdavim ilerlemesi'}).getAttribute('aria-valuemax'),'5')
          await page.locator('input[name=campaign][value="0"]').check()
          await shot('options')
        }
        await advance('Tarih/Saat')
      }
      await check(labels,labels.length-2)
      if(kind==='single'){
        assert.equal(await page.locator('input[type=date]').first().inputValue(),DATE)
        assert.equal(await chip('11:00').getAttribute('aria-pressed'),'true')
      }
      const date=page.locator('input[type=date]').first()
      await date.fill(DATE)
      await chip('11:00').click()
      await advance('Onay')
      await check(labels,labels.length-1)
      if(!industrial){
        await summary().getByText('Dış Yıkama',{exact:true}).waitFor()
        assert.match(await summary().innerText(),kind==='normal'?/300 ₺/:/270 ₺/)
        const aside=width>=1024?summary().locator('xpath=ancestor::aside[1]'):summary().locator('xpath=..')
        assert.equal(await aside.evaluate(node=>getComputedStyle(node).position),width>=1024?'sticky':'static')
        if(width>=1024){
          await page.evaluate(()=>scrollTo({top:100,behavior:'instant'}))
          const first=await aside.boundingBox()
          await page.evaluate(()=>scrollTo({top:250,behavior:'instant'}))
          assert.ok(await page.evaluate(()=>scrollY>=240))
          assert.ok(Math.abs(first.y-(await aside.boundingBox()).y)<1)
        }
      }
      await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}))
      await shot(kind)
      const contract=page.getByRole('checkbox',{name:/mesafeli hizmet sözleşmesini kabul ediyorum/})
      if(await contract.count())await contract.check()
      const count=posts.length
      await button('Randevu Oluştur').click()
 await heading(industrial ? 'Randevunuz Alındı!' : 'Randevunuz Oluşturuldu').waitFor()
      assert.equal(posts.length,count+1)
      const body=posts.at(-1)
      assert.equal(body.wash,!industrial)
      assert.equal(body.categoryType,industrial?'industrial':'car_wash')
      assert.equal(Number(body.service_id),industrial?811:SHOP.id)
      assert.deepEqual(body.categories,[industrial?'Motor Bakım':'Dış Yıkama'])
      assert.equal(body.appointment_date,DATE)
      assert.equal(body.appointment_time,'11:00')
      assert.equal(body.campaign,kind==='single'?31:kind==='multi'?32:undefined)
      assert.equal(Number(body.vehicle_id),4)
    }
    console.log(width,'link')
    // F4: the model years start at the shared rule's newest year (next year from October on), not at 2025.
    const newest = String(new Date().getFullYear()+(new Date().getMonth()>=9?1:0))
    await newVehicle('')
    const years = page.locator('select:has(option:text-is("2024")) option')
    assert.equal((await years.nth(1).textContent()).trim(),newest)
    assert.equal(await years.count(),newest-1985+2,'every year down to 1985 plus the placeholder')
    // F3: the linked date and time survive the vehicle (an SUV: another class) and the first service; step 4 opens filled.
    listMode = 'one'
    await arrive(`&date=${DATE}&time=11:00`,{brand:'Volkswagen',model:'Tiguan'})
    await advance('Tarih/Saat')
    await check(['Araç Seçimi','Hizmetler','Servis Seçimi','Tarih/Saat','Onay'],3)
    assert.equal(await page.locator('input[type=date]').first().inputValue(),DATE)
    assert.equal(await chip('11:00').getAttribute('aria-pressed'),'true')
    assert.ok(await button('Devam Et').isEnabled(),'a valid linked slot continues')
    await shot('link')
    // F3: another business clears it, as before; the date step does not continue without a slot.
    listMode = 'two'
    try {
      await arrive(`&date=${DATE}&time=11:00`,{})
      const before = dialogs.length
      await page.getByRole('group',{name:'Servisler',exact:true}).getByRole('button').filter({hasText:'Parlak Yıkama'}).click()
      assert.ok(dialogs.length>before,'the business change asks first (a campaign is chosen)')
      await advance('Tarih/Saat')
      assert.equal(await page.locator('input[type=date]').first().inputValue(),'')
      assert.equal(await timeChips().count(),0,'no hours before a date')
      assert.ok(await button('Devam Et').isDisabled())
      await shot('link-cleared')
    } finally { listMode = 'one' }
    // F3: a time the slot rules refuse (11:10 is off the half-hour grid) is not selected and cannot continue.
    await arrive(`&date=${DATE}&time=11:10`,{})
    await advance('Tarih/Saat')
    assert.equal(await page.locator('input[type=date]').first().inputValue(),DATE,'the date stays')
    assert.equal(await chosenChip().count(),0,'11:10 is not shown as selected')
    assert.ok(await button('Devam Et').isDisabled())
    assert.equal(await chip('11:10').count(),0,'11:10 is not offered')
    await chip('11:00').click()
    assert.ok(await button('Devam Et').isEnabled(),'a listed time continues')
    // F3: yesterday is outside the window: both go.
    const yesterday = new Date(Date.now()-86400000).toISOString().slice(0,10)
    await arrive(`&date=${yesterday}&time=11:00`,{})
    await advance('Tarih/Saat')
    assert.equal(await page.locator('input[type=date]').first().inputValue(),'')
    assert.equal(await timeChips().count(),0,'no hours before a date')
    assert.ok(await button('Devam Et').isDisabled())
    listMode = null
    for(const id of [91,92]){
      await page.goto(`${origin}/randevu?telafi=${id}&serviceId=811`)
      const labels=['Araç Seçimi',...(id===91?['Hizmetler']:[]),'Tarih/Saat','Onay']
      await check(labels,0)
      if(id===91){
        await advance('Hizmetler')
        await check(labels,1)
      }
      await advance('Tarih/Saat')
      await namesBusiness(SHOP.attributes.name).waitFor()
      assert.equal(await page.getByRole('group',{name:'Servisler',exact:true}).count(),0)
      await check(labels,labels.length-2)
      await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}))
      await shot('telafi-'+id)
    }
    assert.equal(posts.length,4)
    assert.deepEqual(errors,[])
    console.log(width,'PASS guest, 3/4/5 steps, industrial, back, validation, sticky summary, request bodies, link slot kept/cleared/refused, model years')
  } catch(error){
    await shot('failure')
    throw error
  } finally {await page.close()}
}
if(require.main===module)runLocal(run).then(()=>process.exit(0),error=>{console.error(error);process.exit(1)})
