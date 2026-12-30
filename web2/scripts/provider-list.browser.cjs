// node scripts/inbox.browser.cjs --providers. Stop before any booking or payment mutation.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const out = 'output/playwright/providers'
const pause = ms=>new Promise(resolve=>setTimeout(resolve,ms))
const entry = (price,duration)=>({price,duration,active:true})
function business(id,name,price,rating,extra={}) {
  return {id,attributes:{name,service_type:'car_wash',available:true,is_insured:true,is_open_24_7:true,
    rating,ratingCount:12,latitude:41+id/1000,longitude:27,location:'İzmir',has_wifi:true,
    car_wash_pricing:{
      dis_yikama:{otomobil:entry(price-100,25),suv:entry(price+50,25)},
      motor_yikama:{otomobil:entry(100,15),suv:entry(150,15)},
      ic_dis_yikama:{otomobil:entry(350,45)},
    },...extra}}
}
const data = [business(1,'Kıyı',242.2,4.3),business(2,'Mavi',303,4.6),business(3,'Çınar',360,4.9),
  business(4,'Park',400,4.1,{is_open_24_7:false,working_hours:null}),business(5,'Bulut',390,4.2,{ratingCount:0})]
const first={id:32,title:'İlk fırsat',service:{id:2},campaign_type:'first_wash',discount_type:'percentage',
  discount_value:20,applicable_car_wash_services:['dis_yikama','motor_yikama']}
const other={...first,id:33,title:'Alternatif',discount_value:10}
const loyalty={...first,id:34,title:'Müdavim',campaign_type:'loyalty',loyalty_wash_count:5}
const categories=[{id:1,name:'Dış Yıkama',slug:'dis-yikama',category_type:'car_wash'},
  {id:2,name:'Motor Yıkama',slug:'motor-yikama',category_type:'car_wash'}]
const user={id:71,username:'Örnek',jwt:'fixture-a'}
module.exports=async function runProviders(browser,origin,width,state){
  fs.mkdirSync(out,{recursive:true})
  let scenario='normal',gate,release,routeCalls=0
  const configRecovery=process.argv.includes('--config-recovery')
  let configReads=0, recoverConfig=false
  const rebook=process.argv.includes('--rebook')
  let paid=400,failQuote=true
  const types=[],writes=[]
  const page=await browser.newPage({viewport:{width,height:910},timezoneId:'Europe/Istanbul',serviceWorkers:'block'})
  page.setDefaultTimeout(8000)
  page.on('pageerror',e=>state.errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error' && /TypeError|#418/.test(m.text()))state.errors.push(m.text().slice(0,140))})
  await page.addInitScript(user=>{
    localStorage.setItem('tamirhanem-intro-seen','1')
    localStorage.setItem('th_user',JSON.stringify(user))
    const d=new Date()
    localStorage.setItem('ucretsizHakErtelendi_91',[d.getFullYear(),d.getMonth()+1,d.getDate()].join('-'))
    window.requests=0
    navigator.permissions.query=async()=>({state:'prompt'})
    navigator.geolocation.getCurrentPosition=success=>{window.requests++;success({coords:{latitude:41,longitude:27}})}
  },user)
  state.search=async(req,path,id,reply)=>{
    if (req.method!=='GET'){writes.push(path);return reply({},405)}
    const query=new URL(req.url,'http://localhost').searchParams
    if(path==='/api/legal-documents')return reply({data:[]})
    if(rebook && path==='/api/users/me')return reply({id})
    if(rebook && path==='/api/appointments')return reply({data:[{
      id:92,user:{id},service:{id:2,name:'Mavi'},vehicle:{id:7},status:'İptal',cancelledBy:'user',cancelChoice:'free_rebooking',
      total_price:paid,paymentMethod:'card',refundPercentage:0,refund_status:'unavailable',free_rebook_deadline:'2099-03-12',
      selected_services:[{serviceKey:categories[0].slug.replace('-', '_'),price:paid-100},{serviceKey:'motor_yikama',price:100}],
    }]})
    if(path==='/api/services/car-wash' && id===71){
      types.push(query.get('vehicleType'))
      return reply({data})
    }
    if(path==='/api/services')return reply({data:[...data].reverse()})
    if(path==='/api/distance-matrix'){
      routeCalls++
      const durations=query.get('destinations').split('|').map(dest=>{
        const id=Math.round((Number(dest.split(',')[0])-41)*1000)
        return {km:id===3?0.55:6+id,minutes:12}
      })
      if(scenario==='timeout')await pause(3000)
      return reply({durations})
    }
    if(path==='/api/vehicles' && id===71)return reply({data:[
      {id:7,attributes:{brand:'Ford',model:'Focus',plate:'TEST',year:2021,fuelType:'Benzin'}},
      {id:8,attributes:{brand:'Ford',model:'Puma',plate:'TEST2',year:2023,fuelType:'Benzin',vehicle_type:'suv'}},
    ]})
    state.errors.push(path)
    reply({},404)
  }
  await page.route('**/*',async r=>{
    const req=r.request(),url=new URL(req.url()),p=url.pathname,route=url.searchParams.get('path') || ''
    if(url.origin!==origin)return r.abort()
    if(p==='/_next/image' && /^https?:/.test(url.searchParams.get('url')))return r.abort()
    const json=json=>r.fulfill({json})
    if(p==='/api/services/summary')return json({success:true,summary:'Örnek'})
    if(p==='/api/services/distance' && req.method()==='POST')return r.continue()
    if(req.method()!=='GET'){writes.push(p);return r.abort()}
    if(!p.startsWith('/api/'))return r.continue()
    if(['/api/user/vehicles','/api/services/search'].includes(p))return r.continue()
    if(p==='/api/brands')return json({success:true,data:[{brand:'Volkswagen'}]})
    if(p==='/api/models')return json({success:true,data:[{model:'Tiguan'},{model:'Golf'}]})
    if(p==='/api/categories'){
      if(gate)await gate
      return json({success:true,data:scenario==='missing'?categories.slice(0,1):[
        {id:3,name:'Motor Yıkama',slug:'industrial-engine',category_type:'industrial'},...categories]})
    }
    if(rebook && p==='/api/user/telafi'){
      if(failQuote && url.searchParams.has('net'))return json({data:null})
      return r.continue()
    }
    if(p==='/api/user/telafi' && scenario==='transfer') return json({data:{
      id:92,vehicleId:7,source:'servis_iptal',serviceId:5,service:'Bulut',keys:['dis_yikama','motor_yikama'],
      services:['Dış Yıkama','Motor Yıkama'],all:true,scenario:'other',credit:250,paymentMethod:'card',deadline:Date.now()+600000,
    }})
    if(p==='/api/user/telafi')return json({data:scenario==='right'?{
      id:91,source:'noshow',serviceId:5,service:'Bulut',keys:['ic_temizlik'],services:['İç Temizlik'],
      all:false,credit:40,value:40,deadline:Date.now()+600000,
    }:null})
    if(p==='/api/user/appointments')return json({data:scenario==='pending'?
      [{id:133,serviceId:2,status:'Beklemede',campaign:'first_wash'}]:[]})
    if (p==='/api/services/2')return json({success:true,data:data[1]})
    if(route==='account')return json({id:user.id,services:[],service:null})
    if(route==='app-config' && configRecovery){
      configReads++
      if(recoverConfig)return json({features:{paymentMode:'enabled'}})
      if(configReads%2===1)return r.fulfill({status:502,json:{message:'unavailable'}})
      return json({features:{paymentMode:'unknown'}})
    }
    if(route==='app-config')return json({features:{paymentMode:scenario==='transfer'?'enabled':'lead_gen'}})
    if(scenario==='used'){
      if(route==='wash-home-campaigns/grouped')return json({data:[{campaigns:[loyalty]}]})
      if(route==='service-user-wash-counts/my-all-service-stats')return json({data:{services:[{serviceId:2,totalWashes:5,availableRewards:1}]}})
      if(route==='service-user-wash-counts/my-status/2')return json({data:{loyaltyCampaign:loyalty,total_washes:5,loyalty_rewards_earned:1,loyalty_rewards_used:1}})
    }
    if(route==='wash-home-campaigns/grouped')return json({data:[{campaigns:[first,other]}]})
    if(route==='service-user-wash-counts/my-all-service-stats')return json({data:{services:[{serviceId:2,totalWashes:0}]}})
    if(route==='service-user-wash-counts/my-status/2')return json({data:{is_first_wash_used:false,firstWashCampaigns:[first,other]}})
    if(route==='platform-loyalty/eligible-services')return json({data:{services:['gift','empty'].includes(scenario)?[{id:2},{id:3}]:[],availableRewards:scenario==='empty'?0:1}})
    if(route==='platform-loyalty/my-status')return json({data:{availableRewards:scenario==='gift'?1:0}})
    if(route.startsWith('services/')){
      const record=data.find(s=>s.id===Number(route.split('/')[1]))
      return json({data:{id:record.id,attributes:{...record.attributes,is_platform_loyalty_eligible:true}}})
    }
    return json({success:true,data:[]})
  })
  const btn=name=>page.getByRole('button',{name,exact:true})
  const providers=page.getByRole('group',{name:'Servisler',exact:true})
  const card=name=>providers.getByRole('button').filter({has:page.getByText(name,{exact:true})})
  const firstCard=()=>providers.getByRole('button').first()
  const waitFirst=async name=>firstCard().getByText(name,{exact:true}).waitFor()
  // B6: a business chosen before the step (a link, a right) shows as a summary; the list opens on "Değiştir".
  // The summary is drawn after the step heading: wait for it, or for the list itself, before asking.
  const openProviders=async()=>{
    await page.locator('[role="group"][aria-label="Servisler"], button:text-is("Değiştir")').first().waitFor()
    const change=btn('Değiştir')
    if(await change.count())await change.click()
    await providers.waitFor()
  }
  const next=async()=>{
    await btn('Devam Et').click()
    await page.getByRole('heading',{name:'Hizmetler',exact:true}).waitFor()
    if(scenario==='missing')return
    await btn('Devam Et').click()
    if(scenario==='empty')return
    await openProviders()
  }
  // The step's own Geri (randevu/page.tsx BAR_BACK, goToStep(index - 1)) stands in the action bar beside the step's action.
  // The titled row's round Geri (PanelPage PHONE_BACK, the phone only; first in the DOM) leaves the page instead, so the
  // bar's is the last visible one, and it is told by its bar before it is pressed.
  const back=async()=>{
    const target=page.getByRole('main').getByRole('button',{name:'Geri',exact:true}).filter({visible:true}).last()
    assert.ok(await target.evaluate(el=>/Devam Et|Bu indirimle devam et|Randevu Oluştur/.test(el.parentElement.textContent)), 'the Geri of the action bar, not the one of the title row')
    await target.click()
  }
  const start=async (mode,url='?hizmet=dis_yikama%2Cmotor_yikama')=>{
    scenario=mode
    await page.goto(origin+'/randevu'+url)
    await page.getByText('Ford Focus',{exact:true}).waitFor()
    await next()
  }
  try {
    if(rebook){
      scenario='transfer'
      const open=async()=>{
        await page.goto(origin+'/randevu?serviceId=2&telafi=92')
        await btn('Devam Et').click()
        const date=page.locator('input[type="date"]').first()
        await date.fill(new Date(Date.parse(await date.getAttribute('min'))+86400000).toISOString().slice(0,10))
        await page.getByRole('button',{name:/^11:00(, indirimli saat)?$/}).click()
        await btn('Devam Et').click()
        await page.getByText('Telafi randevusu',{exact:true}).waitFor()
      }
      await open()
      await page.getByText('Telafi tutarı doğrulanamadı.').waitFor()
      failQuote=false
      await btn('Tekrar dene').click()
      const refund=page.getByText(/Artan 97,00 ₺ tutarın ödeme yaptığım karta/)
      await refund.waitFor()
      await refund.click()
      assert.equal(await refund.locator('input').isChecked(),true)
      await page.screenshot({path:out+'/rebook-refund-'+width+'.png'})
      paid=303
      await open()
      await page.getByText(/Fiyatlar eşit/).waitFor()
      assert.equal(await refund.count(),0)
      paid=250
      await open()
      await page.getByText(/Fiyat farkı 53,00 ₺/).waitFor()
      assert.equal(await btn('Randevu Oluştur').isDisabled(),true)
      assert.deepEqual(writes,[])
      assert.deepEqual(state.errors,[])
      console.log(width,'PASS locked rebooking link, quote retry, 97 TL card refund, equal and 53 TL excess, no writes')
      return
    }
    await page.goto(origin+'/servis-ara/2?hizmet=dis_yikama')
    // The wash link opens the price list with its service chosen; the bar shows count, duration and total apart.
    const bar=page.getByRole('region',{name:'Randevu',exact:true})
    await page.getByRole('tab',{name:'Hizmetler',exact:true,selected:true}).waitFor()
    assert.equal(await btn('Dış Yıkama').getAttribute('aria-pressed'),'true')
    await bar.getByText('1 hizmet seçildi',{exact:true}).waitFor()
    assert.match(await bar.innerText(),/25 dk/)
    await btn('Motor Yıkama').click()
    assert.equal(await btn('İç + Dış Yıkama').isDisabled(),true)
    await bar.getByText('2 hizmet seçildi',{exact:true}).waitFor()
    assert.match(await bar.innerText(),/40 dk/)
    assert.equal(await bar.locator('s').innerText(),'303,00 ₺','the list price of both services')
    await bar.getByText('242,00 ₺',{exact:true}).waitFor()
    await bar.getByText(/KDV Dahil/).waitFor()
    await page.screenshot({path:out+'/detail-'+width+'.png'})
    assert.match(await page.locator('a[href*="servis="][href*="serviceId=2"]').first().getAttribute('href'),/dis_yikama%2Cmotor_yikama/)
    gate=new Promise(r=>{release=r})
    await bar.getByRole('link',{name:'Devam Et',exact:true}).click()
    await page.getByText('Ford Focus',{exact:true}).waitFor()
    release();gate=null
    // 5702afb: from lg the price summary is the aside ("Fiyat özeti", randevu/page.tsx:1634); on the phone the card is
    // max-lg:hidden (:1668), the price stands in the action bar of every step (barInfo :1614-1630: the payable, the
    // struck list price, "N hizmet • M dk") and the date step names the business with its services (:2345).
    const summary=()=>page.getByRole('region',{name:'Fiyat özeti'}).filter({visible:true})
    const stepBar=()=>btn('Devam Et').locator('xpath=..')
    if(width>=1024)await summary().getByText('Mavi').waitFor()
    await btn('Devam Et').click()
    await page.getByRole('heading',{name:'Tarih ve Saat'}).waitFor()
    assert.equal(await providers.count(),0)
    if(width>=1024)for(const name of ['Dış Yıkama','Motor Yıkama'])await summary().getByText(name,{exact:true}).waitFor()
    else{
      await page.getByText('Mavi · Dış Yıkama, Motor Yıkama',{exact:true}).waitFor()
      const info=(await stepBar().innerText()).replace(/\s+/g,' ')
      assert.match(info,/303(?:,00)? ₺/,'the price of both services on the bar: '+info)
      assert.match(info,/2 hizmet • 40 dk/,'both services counted on the bar: '+info)
    }
    await start('normal','?serviceId=2&hizmet=dis_yikama%2Cmotor_yikama')
    await waitFirst('Mavi')
    await card('Mavi').getByText('242 ₺',{exact:true}).waitFor()
    assert.equal(await card('Mavi').getAttribute('aria-pressed'),'true')
    assert.match(await card('Mavi').innerText(),/Net 242,4 ₺/)
    assert.match(await card('Mavi').innerText(),/40 dk/)
    assert.equal(await card('Park').isDisabled(),true)
    assert.match(await card('Bulut').innerText(),/Yeni/)
    assert.equal(await btn('En Uygun').getAttribute('aria-pressed'),'true')
    assert.equal(await page.evaluate(()=>window.requests),0)
    await btn('En İyi Puan').click()
    await waitFirst('Çınar')
    await btn('En Yakın').click()
    await card('Çınar').getByText('550 m',{exact:true}).waitFor()
    await waitFirst('Çınar')
    assert.equal(await card('Mavi').getAttribute('aria-pressed'),'true')
    await btn('En Uygun').click()
    await waitFirst('Mavi')
    await page.locator('input[name=campaign][value="33"]').check()
    await card('Mavi').getByText('Seçiminiz 272,7 ₺',{exact:true}).waitFor()
    assert.match(await card('Mavi').innerText(),/242 ₺/)
    await providers.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    await pause(380)
    await page.screenshot({path:out+'/prices-'+width+'.png'})
    assert.ok(await providers.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    // A discount is chosen (33): the step's action names it, before a day too (randevu/page.tsx BAR_NEXT).
    await btn('Bu indirimle devam et').click()
    const date=page.locator('input[type="date"]').first()
    const tomorrow=new Date(Date.parse(await date.getAttribute('min'))+86400000).toISOString().slice(0,10)
    await date.fill(tomorrow)
    await page.getByRole('button',{name:/^11:00(, indirimli saat)?$/}).click()
    await btn('Devam Et').click()
    await page.getByRole('heading',{name:'Randevu Onayı'}).waitFor()
    const detail=page.getByText('Fiyat Detayı',{exact:true}).filter({visible:true}).first()
    await detail.waitFor()
    // The confirm step writes the day as on mobile, dayjs "D MMMM dddd" with the time beside it (lib/wash.ts appointmentLabel).
    const dayLabel=new Date(tomorrow+'T12:00:00Z').toLocaleDateString('tr-TR',{day:'numeric',month:'long',weekday:'long',timeZone:'UTC'})
    // On the phone the slot stands in the "Randevu Tercihleri" list of the form (randevu/page.tsx:2478-2484), the day
    // then the time; from lg in the "Randevu Özeti" card (:2520, max-lg:hidden) as one line.
    const slot=width>=1024?page.getByText(dayLabel+', 11:00',{exact:true}):page.getByRole('heading',{level:3,name:/Randevu Tercihleri/}).locator('xpath=following-sibling::ol[1]/li[1]')
    for (const value of ['203 ₺','100 ₺','-30,3 ₺','272,7 ₺','Tahmini süre: 40 dakika',slot])
      await (typeof value==='string'?page.getByText(value,{exact:true}):value).filter({visible:true}).first().waitFor()
    if(width<1024){
      // The first preference: its number badge, the day, then the time beside it.
      const line=(await slot.innerText()).replace(/\s+/g,' ')
      assert.match(line,new RegExp('^1\\s*'+dayLabel.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*11:00$'),'the chosen day and time: '+line)
    }
    if(configRecovery){
      const retry=btn('Ödeme ayarlarını tekrar yükle')
      await retry.waitFor()
      assert.ok(configReads>=4)
      const boxes=page.getByRole('main').getByRole('checkbox')
      for(const box of await boxes.all())await box.check()
      assert.equal(await btn('Randevu Oluştur').isDisabled(),true)
      const reads=configReads
      recoverConfig=true
      await retry.click()
      await btn('Banka / Kredi Kartı').waitFor()
      assert.equal(configReads,reads+1)
      assert.equal(await retry.count(),0)
      for(const box of await boxes.all())assert.equal(await box.isChecked(),true)
      assert.equal(await btn('Randevu Oluştur').isEnabled(),true)
      // The slot as above: on the phone in the "Randevu Tercihleri" list, from lg as one line of the summary card.
      await slot.filter({visible:true}).first().waitFor()
      if(width<1024)assert.match((await slot.innerText()).replace(/\s+/g,' '),new RegExp('^1\\s*'+dayLabel.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*11:00$'),'the day and time survive the retry')
      assert.deepEqual(writes,[])
      assert.deepEqual(state.errors,[])
      console.log(width,'PASS failed config, unknown mode, retry, card available, date and checks preserved, no writes')
      return
    }
    await detail.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    await pause(380)
    await page.screenshot({path:out+'/summary-'+width+'.png'})
    await back()
    await page.getByRole('heading',{name:'Tarih ve Saat'}).waitFor()
    await back()
    await openProviders()
    await back()
    // Back on the services step the two services are still chosen: for a wash each is a pressed card (randevu/page.tsx:1924-1957,
    // mobile CarWashAppointment.tsx:4654-4700 HizmetKarti); the chips with a remove button are the non-wash list only.
    const services=page.getByRole('group',{name:'Hizmetler',exact:true})
    for (const name of ['Dış Yıkama','Motor Yıkama']) {
      const chosen=services.getByRole('button').filter({has:page.getByText(name,{exact:true})})
      await chosen.waitFor()
      assert.equal(await chosen.getAttribute('aria-pressed'),'true',name+' stays chosen')
    }
    await back()
    await page.getByText('Ford Puma',{exact:true}).click()
    assert.equal(await btn('SUV').getAttribute('aria-pressed'),'true')
    await next()
    await card('Mavi').getByText('402 ₺',{exact:true}).waitFor()
    assert.match(await card('Mavi').innerText(),/Net 402,4 ₺/)
    await card('Mavi').getByText('Seçiminiz 452,7 ₺',{exact:true}).waitFor()
    assert.equal(types.at(-1),'suv')
    await back()
    await page.getByRole('heading',{name:'Hizmetler',exact:true}).waitFor()
    await back()
    // The add-vehicle card: on the phone (5702afb) its text carries the app's subtitle under the title, and the "+" of
    // the desktop is an aria-hidden glyph; the button's name is what stays the same.
    await page.getByRole('button',{name:/^Yeni araç ekle/}).click()
    const body=page.getByRole('group',{name:'Kasa Tipi'})
    assert.equal(await body.getByRole('button',{name:'Otomobil'}).getAttribute('aria-pressed'),'true')
    await page.locator('select').filter({has:page.locator('option[value="Volkswagen"]')}).selectOption('Volkswagen')
    const models=page.locator('select').filter({has:page.locator('option[value="Tiguan"]')})
    await models.selectOption('Tiguan')
    await body.getByRole('button',{name:'SUV',pressed:true}).waitFor()
    await body.getByRole('button',{name:'Pickup'}).click()
    await page.getByText(/Bu sınıfın fiyatlarını karşılaştırabilirsiniz/).waitFor()
    await models.selectOption('Golf')
    await body.getByRole('button',{name:'Otomobil',pressed:true}).waitFor()
    await start('pending')
    await waitFirst('Kıyı')
    await card('Mavi').getByText('303 ₺',{exact:true}).waitFor()
    await start('right')
    await waitFirst('Bulut')
    await card('Bulut').getByText('350 ₺',{exact:true}).waitFor()
    await btn('En İyi Puan').click()
    await waitFirst('Bulut')
    await start('gift','?hediye=1')
    await providers.getByText('Ücretsiz',{exact:true}).first().waitFor()
    assert.equal(await providers.getByRole('button').count(),2)
    await start('gift','?hizmet=motor_yikama&serviceId=2')
    await card('Mavi').getByText('100 ₺',{exact:true}).waitFor()
    assert.doesNotMatch(await providers.innerText(),/HEDİYE|Ücretsiz/)
    scenario='empty'
    await start('empty','?hediye=1')
    await page.getByText(/Kullanılabilir hediye yıkama hakkınız bulunmuyor/).waitFor()
    await start('used')
    await card('Mavi').getByText('242 ₺',{exact:true}).waitFor()
    await card('Mavi').click()
    await card('Mavi').getByText('303 ₺',{exact:true}).waitFor()
    // 303 ₺ is also the struck-through price, so wait for the used-up reward's price to go once my-status answers.
    await card('Mavi').getByText('242 ₺',{exact:true}).waitFor({state:'detached'})
    assert.doesNotMatch(await card('Mavi').innerText(),/Müdavim|242 ₺/)
    scenario='transfer'
    await start('transfer','?telafi=92')
    await card('Mavi').click()
    const picker=value=>page.locator(`input[name=campaign][value="${value}"]`)
    await picker('32').check()
    await card('Mavi').getByText('Fark iadesi var').waitFor()
    await picker('0').check()
    await card('Mavi').getByText('Fark ödemesi alınamıyor').waitFor()
    assert.match(await card('Mavi').innerText(),/Seçiminiz 303 ₺/)
    await start('missing')
    await page.getByText(/Bağlantıdaki hizmetlerin tamamı/).waitFor()
    assert.equal(await providers.count(),0)
    assert.equal(await btn('Devam Et').isDisabled(),true)
    assert.doesNotMatch(await page.getByRole('main').innerText(),/303 ₺|203 ₺/)
    // The point shared once is kept across pages (lib/devicePermissions th-location-point, useBookingLocation "used at
    // once"; given above on "En Yakın"), so the list asks for the roads as it opens, before "En Yakın" is pressed here.
    const before=routeCalls
    await start('timeout')
    await btn('En Yakın').click()
    await waitFirst('Kıyı')
    await card('Kıyı').getByText('≈ 111 m',{exact:true}).waitFor()
    await pause(3250)
    assert.ok(routeCalls>before)
    await waitFirst('Kıyı')
    assert.match(await card('Kıyı').innerText(),/≈ 111 m/)
    scenario='campaign'
    await page.goto(origin+'/randevu?serviceId=2&campaign=32')
    await page.getByText('Ford Focus',{exact:true}).waitFor()
    await btn('Devam Et').click()
    await page.getByText('İlk fırsat',{exact:true}).first().waitFor()
    assert.equal(await providers.count(),0)
    assert.deepEqual(state.errors,[])
    assert.deepEqual(writes,[])
    console.log(width,'PASS detail → booking → 11:00 summary, two services, 242/242.4, rating and route, 272.7/452.7 selection, saved SUV and new vehicle, pending, priority, gift/exterior, empty and used rewards, transfer difference, missing category, 2.5s cutoff, fixed campaign, no mutations')
  } catch(e) {
    console.error(width,scenario,types,state.errors,writes,(await page.locator('main').innerText()).slice(-1000))
    await page.screenshot({path:out+'/failure-'+width+'.png'})
    throw e
  }finally{release?.();await page.close()}
}
