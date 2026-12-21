// Run via node scripts/inbox.browser.cjs --search. No live tiles, routing or location.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const out = 'output/playwright/search'
const pause = ms=>new Promise(r=>setTimeout(r,ms))
const row = id=>({id,attributes:{
  name:'Servis '+id,location:'İzmir',district:'Konak',service_type:'car_wash',
  latitude:41+id/1000,longitude:27+id/1000,rating:id===3?5:4,ratingCount:10,
  is_open_24_7:true,available:id!==4,ornek_isletme:id===5,is_insured:id===3,
  has_wifi:true,has_parking:true,phone:'5550100',supported_vehicles:{brands:[{brand:'Ford'}]},
  categories:{data:[{id:3142,attributes:{name:'Oto Yıkama'}}]},
  available_service_keys:id===2?['ic_temizlik']:['dis_yikama'],
  car_wash_pricing:{dis_yikama:{otomobil:{active:true,price:200+id,duration:25}},motor_yikama:{otomobil:{active:true,price:100,duration:15}}},
}})
module.exports=async function exercise(browser,origin,width,state){
  fs.mkdirSync(out,{recursive:true})
  const page=await browser.newPage({viewport:{width,height:900},timezoneId:'Europe/Istanbul',serviceWorkers:'block'})
  page.setDefaultTimeout(7500)
  const data=Array.from({length:26},(_,i)=>row(i+1))
  const writes=[], routes=[], searches=[], vehicleReads=[]
  let accountFailure=false
  let release, gate=new Promise(r=>{release=r}), favorite=null, tiles=0, failRoad=false
  state.search=async(req,path,user,reply)=>{
    const q=new URL(req.url,'http://localhost').searchParams
    if (path==='/api/services' && q.has('fields[0]')){
      const ids=[...q].filter(([k])=>k.startsWith('filters[id]')).map(([,id])=>Number(id))
      return reply({data:data.filter(r=>ids.includes(r.id)).reverse()})
    }
    if (path==='/api/services' || path==='/api/services/car-wash'){
      searches.push([path,user,q.get('filters[categories][id][$eq]')])
      return reply({data:[...data,{...row(27),attributes:{...row(27).attributes,latitude:0}}]})
    }
    if(path==='/api/distance-matrix'){
      const targets=q.get('destinations').split('|')
      routes.push(targets)
      if(gate)await gate
      if(failRoad)return reply({},429)
      return reply({durations:targets.map(t=>{
        const id=Math.round((Number(t.split(',')[0])-41)*1000)
        return id===6 ? null : {km:id===2?0.8:10+id,minutes:id+1}
      })})
    }
    if(path==='/api/favorites' && req.method==='GET')return reply({data:favorite?[favorite]:[]})
    if(user===71 && path==='/api/favorites' && req.method==='POST'){
      let raw=''
      for await(const part of req) raw+=part
      const service=JSON.parse(raw).data.service
      favorite={id:91,attributes:{service:{data:row(service)}}}
      writes.push(['add',service])
      return reply({data:{id:91}},201)
    }
    if(user===71 && path==='/api/favorites/91' && req.method==='DELETE'){
      favorite=null
      writes.push(['remove',91])
      return reply({data:{id:91}})
    }
    state.errors.push([req.method,path])
    reply({},404)
  }
  page.on('pageerror',e=>state.errors.push(e.message))
  await page.addInitScript(()=>{
    localStorage.setItem('tamirhanem-intro-seen','1')
    localStorage.setItem('th_user',JSON.stringify({id:71,username:'Örnek',jwt:'fixture-a'}))
    if(location.pathname==='/randevu') localStorage.setItem('th_user',JSON.stringify({id:72,username:'Servis',jwt:'fixture-b'}))
    navigator.geolocation.getCurrentPosition=fn=>fn({coords:{latitude:41,longitude:27}})
    navigator.permissions.query=async()=>({state:'prompt'})
  })
  await page.route('**/*',r=>{
    const req=r.request(), u=new URL(req.url()), p=u.pathname
    if(u.hostname==='tile.openstreetmap.org'){
      tiles++
      return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e1e8eb"/><path d="M0 128H256M128 0V256" stroke="white" stroke-width="5"/></svg>'})
    }
    if(u.origin!==origin)return r.abort()
    if(['/api/services/search','/api/services/distance','/api/user/favorites','/api/favorites'].includes(p))return r.continue()
    const json=json=>r.fulfill({json})
    if(p==='/api/services/summary')return json({success:true,summary:'Örnek'})
    if(req.method()!=='GET'){state.errors.push([req.method(),p]);return r.abort()}
    if(!p.startsWith('/api/'))return r.continue()
    if(p==='/api/services/3')return json({success:true,data:row(3)})
    if(p==='/api/user/vehicles')vehicleReads.push(p)
    const path=u.searchParams.get('path')
    if(path==='account' && accountFailure)return r.fulfill({status:503,json:{error:'offline'}})
    if(path==='account')return json(req.headers().authorization?.includes('fixture-b') ? {id:72,service:{id:12,name:'Servis'}} : {id:71,services:[],service:null})
    if(path==='service-flags')return json({disabled:['industrial','insurance','car_rental','roadside','all']})
    if(p==='/api/home'){
      const kind=u.searchParams.get('kind')
      const cards=data.slice(0,7).map(s=>({...s.attributes,id:s.id,district:'Konak',reviewCount:10}))
      return json({data:kind==='services'?cards:kind==='favorites'?[cards[1]]:kind==='weather'?null:[]})
    }
    if(path==='wash-home-campaigns/grouped')return json({data:[{campaigns:[
      {id:7,title:'Fırsat',service:{id:3},discount_type:'percentage',discount_value:20,applicable_car_wash_services:['dis_yikama'],terms_conditions:'Bir defa geçerlidir.'},
      {id:8,title:'Motor',service:{id:3},discount_type:'fixed_amount',discount_value:35,applicable_car_wash_services:['motor_yikama']},
    ]}]})
    if(path==='service-discounts/active')return json({data:[{service:{id:3},discount_value:17}]})
    return json({success:true,data:[],features:{paymentMode:'lead_gen'}})
  })
  const btn=name=>page.getByRole('button',{name,exact:true})
  const title=name=>page.getByRole('heading',{name,exact:true})
  const sort=page.getByLabel('Sıralama',{exact:true})
  const cards=page.locator('.glass-card').filter({has:page.getByRole('link',{name:'Detayları Gör'})})
  const map=page.getByRole('dialog',{name:'Servis haritası'})
  try{
    await page.goto(origin+'/servis-ara?tip=car_wash&sirala=yakinlik')
    await title('Servis 1').waitFor()
    await cards.first().getByText(/≈ .*m · ≈ 1 dk/).waitFor()
    await sort.selectOption('rating')
    await sort.selectOption('discount')
    release()
    gate=null
    await cards.first().getByText(/13,0 km · 4 dk/).waitFor()
    assert.equal(await sort.inputValue(),'discount')
    assert.deepEqual(searches[0],['/api/services',71,'3142'])
    for(let i=0;i<80 && routes.length<2;i++)await pause(20)
    assert.deepEqual(routes.map(b=>b.length),[25,1])
    await sort.selectOption('distance')
    await cards.first().getByText(/800 m · 3 dk/).waitFor()
    assert.match(await cards.first().innerText(),/Servis 2\b/)
    await title('Servis 6').waitFor()
    assert.match(await cards.filter({has:title('Servis 6')}).innerText(),/≈ .*m · ≈/)
    assert.equal(await title('Servis 27').count(),0)
    const preview=page.locator('.leaflet-container').first()
    await btn('Harita önizlemesini büyüt').scrollIntoViewIfNeeded()
    await preview.locator('.leaflet-marker-icon').first().waitFor({state:'attached'})
    assert.equal(await preview.locator('.leaflet-marker-icon').count(),15)
    await page.getByRole('button',{name:/Haritada görüntüle/}).click()
    await map.waitFor()
    await map.locator('.leaflet-marker-icon').first().waitFor()
    assert.equal(await map.locator('.leaflet-marker-icon').count(),20)
    assert.ok(tiles>0)
    await map.getByLabel('Haritadaki servis').selectOption('2')
    await page.waitForFunction(()=>document.querySelector('dialog [aria-label="Servis 2"]')?.className.includes('selected'))
    assert.equal(await map.getByText('Detayları Gör').getAttribute('href'),'/servis-ara/2')
    assert.match(await map.getByText('Yol tarifi').getAttribute('href'),/destination=41\.002,27\.002/)
    await page.screenshot({path:out+'/map-fixture-'+width+'.png'})
    await page.keyboard.press('Escape')
    await map.waitFor({state:'detached'})
    await btn('Servis 2 favori').click()
    await page.getByText('Favorilere eklendi!').waitFor()
    await btn('Servis 2 favori').click()
    await page.getByText('Favorilerden çıkarıldı.').waitFor()
    assert.deepEqual(writes,[['add',2],['remove',91]])
    await btn('2').click()
    await page.getByText('Sayfa 2 / 3').waitFor()
    await btn('Sadece indirimli').click()
    await title('Servis 3').waitFor()
    assert.equal(await cards.count(),1)
    await btn('Sadece indirimli').click()
    await title('Servis 4').waitFor()
    for(const id of [4,5]){
      const card=cards.filter({has:title('Servis '+id)})
      assert.equal(await card.getByText('Randevu Al').count(),0)
      await card.getByText('Detay',{exact:true}).click()
      await title('Servis Detayları').waitFor()
      assert.equal(await page.locator('a[href*="servis_id='+id+'"]').count(),0)
      await btn('Servis detaylarını kapat').click()
      await title('Servis Detayları').waitFor({state:'detached'})
    }
    await page.getByTitle('Liste görünüm').click()
    await cards.first().scrollIntoViewIfNeeded()
    await pause(420)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.screenshot({path:out+'/list-'+width+'.png'})
    await page.goto(origin+'/servis-ara?tip=car_wash&konum=%C4%B0zmir&hizmet=dis_yikama')
    await title('Servis 3').waitFor()
    assert.deepEqual(searches.at(-1),['/api/services/car-wash',71,null])
    assert.equal(await title('Servis 2').count(),0)
    const active=cards.filter({has:title('Servis 3')})
    assert.match(await active.getByText('Randevu Al').getAttribute('href'),/serviceId=3&hizmet=dis_yikama/)
    await active.getByText('Detay',{exact:true}).click()
    await title('Servis Detayları').waitFor()
    await page.getByText('Ford',{exact:true}).waitFor()
    await page.getByText('Detaylı Bilgilendirme').click()
    await page.waitForURL('**/servis-ara/3?hizmet=dis_yikama')
    await page.locator('a[href*="serviceId=3&hizmet=dis_yikama"]').first().waitFor()
    const choices=page.getByRole('region',{name:'Hizmet seçimi'})
    await choices.waitFor()
    assert.equal(await btn('Dış Yıkama').getAttribute('aria-pressed'),'true')
    await btn('Motor Yıkama').click()
    await choices.getByText('2 hizmet · 40 dk · 303,00 ₺').waitFor()
    await choices.getByText(/toplamı 227,00/).waitFor()
    assert.equal(await choices.getByText('Seçilenlerle devam et').getAttribute('href'),'/randevu?serviceId=3&hizmet=dis_yikama%2Cmotor_yikama')
    await choices.locator('summary').first().click()
    await choices.getByText('Bir defa geçerlidir.').waitFor()
    await choices.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    await pause(380)
    await page.screenshot({path:out+'/detail-'+width+'.png'})
    await btn('Dış Yıkama').click()
    await choices.getByText('1 hizmet · 15 dk · 100,00 ₺').waitFor()
    await page.getByRole('link',{name:'Haritadan yol tarifi al'}).scrollIntoViewIfNeeded()
    await page.locator('.leaflet-marker-icon').first().waitFor()
    failRoad=true
    await page.goto(origin+'/servis-ara?tip=car_wash&sirala=yakinlik')
    await cards.first().getByText(/≈ .*m · ≈ 1 dk/).waitFor()
    await pause(400)
    assert.match(await cards.first().innerText(),/≈ .*m · ≈ 1 dk/)
    failRoad=false
    await page.goto(origin+'/oto-yikama')
    const nearest=page.locator('section').filter({has:title('En Yakın Servisler')})
    await nearest.getByRole('button',{name:'Konumumu kullan'}).click()
    await nearest.getByText('800 m',{exact:true}).waitFor()
    assert.equal(await nearest.locator('a[href^="/servis-ara/"]').first().getAttribute('href'),'/servis-ara/2')
    await page.locator('section').filter({has:title('Favori Servislerim')}).getByText('800 m',{exact:true}).waitFor()
    await page.addInitScript(()=>{
      navigator.geolocation.getCurrentPosition=(_,reject)=>reject({code:1})
    })
    const before=routes.length
    await page.goto(origin+'/servis-ara?tip=car_wash&sirala=yakinlik')
    await btn('Konum izni yok').waitFor()
    await cards.first().waitFor()
    assert.doesNotMatch(await cards.first().innerText(),/≈| dk/)
    assert.equal(routes.length,before)
    const warning=page.getByRole('dialog',{name:'Randevu Oluşturulamıyor'})
    await page.evaluate(()=>{
      localStorage.setItem('th_user',JSON.stringify({id:72,username:'Servis',jwt:'fixture-b'}))
      window.dispatchEvent(new Event('th-auth'))
    })
    const ownerCard=cards.filter({has:title('Servis 3')})
    await ownerCard.getByRole('button',{name:'Randevu Al',exact:true}).click()
    await warning.getByText(/kişisel hesabınız/).waitFor()
    await warning.getByText('İptal').click()
    await ownerCard.getByText('Detay',{exact:true}).click()
    await title('Servis Detayları').waitFor()
    await page.locator('div').filter({has:page.getByText('Detaylı Bilgilendirme',{exact:true})}).filter({has:btn('Randevu Al')}).last().getByRole('button',{name:'Randevu Al',exact:true}).click()
    await warning.getByText(/kişisel hesabınız/).waitFor()
    await warning.getByText('İptal').click()
    await page.goto(origin+'/servis-ara/3?hizmet=dis_yikama')
    await page.getByRole('link',{name:'Randevu Al',exact:true}).first().waitFor()
    await page.evaluate(()=>{
      localStorage.setItem('th_user',JSON.stringify({id:72,username:'Servis',jwt:'fixture-b'}))
      window.dispatchEvent(new Event('th-auth'))
    })
    await choices.locator('summary').first().click()
    for(const name of ['Randevu Al','Seçilenlerle devam et','Kampanyayla randevu al']){
      await page.getByRole('button',{name,exact:true}).first().click()
      await warning.getByText(/kişisel hesabınız/).waitFor()
      await warning.screenshot({path:out+'/booking-access-'+width+'.png'})
      assert.equal(await page.locator('a[href^="/randevu?"]').count(),0)
      await warning.getByText('İptal').click()
    }
    await page.locator('button[aria-label^="20"]:enabled').first().click()
    await page.getByRole('button',{name:/^\d{2}:\d{2}$/}).last().click()
    await warning.getByText(/kişisel hesabınız/).waitFor()
    await warning.getByText('Hesap Değiştir').click()
    assert.equal(await page.evaluate(()=>localStorage.getItem('th_user')),null)
    assert.equal(new URL(page.url()).pathname,'/servis-ara/3')
    vehicleReads.length=0
    accountFailure=true
    await page.goto(origin+'/randevu?serviceId=3')
    await page.getByText(/Oturum bilgileri yenilenemedi/).first().waitFor()
    accountFailure=false
    await page.getByRole('alert').filter({hasText:'Oturum bilgileri'}).getByText('Tekrar dene').click()
    await title('Randevu Oluşturulamıyor').waitFor()
    await page.reload()
    await title('Randevu Oluşturulamıyor').waitFor()
    assert.deepEqual(vehicleReads,[])
    assert.equal(await page.locator('main input[type=tel]').count(),0)
    await page.screenshot({path:out+'/direct-'+width+'.png'})
    await btn('Hesap Değiştir').click()
    await page.locator('input[autocomplete=current-password]').first().waitFor()
    console.log(width,'direct URL, retry, no vehicle read, login, card, panel and calendar PASS')
    assert.deepEqual(state.errors,[])
    console.log(width,'PASS owner booking warning, switch, 3142, late routes, 25+1, fallback, map 15/20, favorites, pagination, filters, blocked bookings, category transfer, detail map, 429, multi-service prices, terms and selection URL, home, location denial')
  }catch(e){
    console.error(width,page.url(),state.errors,searches,routes.map(b=>b.length),(await page.locator('main').innerText()).slice(0,620))
    await page.screenshot({path:out+'/failure-'+width+'.png'})
    throw e
  }finally{release();await page.close()}
}
