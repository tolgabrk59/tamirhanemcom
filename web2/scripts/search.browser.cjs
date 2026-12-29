// Run via node scripts/inbox.browser.cjs --search. No live tiles, routing or location.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const {guestLogin}=require('./_guest-session.cjs')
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
// Second data set, for the wash views: 4 takes no bookings, 5 is a sample, 6 has no hours, 7 has neither a place nor reviews.
const shop=(id,extra)=>{const r=row(id);Object.assign(r.attributes,extra);return r}
const shops=[
  shop(1,{rating:4.8,ratingCount:40}),shop(2,{rating:5,ratingCount:1}),row(3),row(4),row(5),
  shop(6,{is_open_24_7:false,working_hours:null}),shop(7,{latitude:null,longitude:null,rating:null,ratingCount:0}),
]
const review=(id,service,value,comment,user)=>({id,attributes:{value,comment,createdAt:new Date(Date.now()-2*86400000).toISOString(),
  user:{data:{id:900+id,attributes:user}},appointment:{data:id===1?{id:5}:null},service:{data:{id:service}}}})
const ratings=[
  review(1,1,5,'Tertemiz oldu.',{name:'Ayşe',surname:'yılmaz',username:'gizli_hesap_1'}),
  review(2,2,4,'Hızlıydı.',{name:'gizli_hesap_2',surname:null,username:'gizli_hesap_2'}),
  review(3,1,3,'',{name:'Can',surname:'Er',username:'gizli_hesap_3'}),
]
// The distance and the drive of a wash card (WashCard): from lg one line, "800 m · 3 dk sürüş"; on the phone (since
// 5702afb) the badge over the photo carries the distance with the drive under it — two text nodes of one paragraph, no
// " · " — so the badge paragraph is the one that carries both.
const distanceLine=(width,card,distance,drive)=>{
  if(width>=1024)return card.getByText(typeof distance==='string'?distance+' · '+drive:new RegExp(distance.source+' · '+drive))
  return card.locator('p').filter({hasText:distance}).filter({hasText:drive}).filter({visible:true})
}
module.exports=async function exercise(browser,origin,width,state){
  fs.mkdirSync(out,{recursive:true})
  const page=await browser.newPage({viewport:{width,height:900},timezoneId:'Europe/Istanbul',serviceWorkers:'block'})
  page.setDefaultTimeout(7500)
  const data=Array.from({length:26},(_,i)=>row(i+1))
  const writes=[], routes=[], searches=[], vehicleReads=[]
  let accountFailure=false, failRatings=false
  let list=[...data,{...row(27),attributes:{...row(27).attributes,latitude:0}}]
  let disabled=['industrial','insurance','car_rental','roadside','all']
  let release, gate=new Promise(r=>{release=r}), favorite=null, tiles=0, failRoad=false
  state.search=async(req,path,user,reply)=>{
    const q=new URL(req.url,'http://localhost').searchParams
    if (path==='/api/services' && q.has('fields[0]')){
      const ids=[...q].filter(([k])=>k.startsWith('filters[id]')).map(([,id])=>Number(id))
      return reply({data:data.filter(r=>ids.includes(r.id)).reverse()})
    }
    if(/^\/api\/services\/\d+$/.test(path))return reply({data:list.find(r=>r.id===Number(path.split('/').pop()))})
    if(path==='/api/ratings')return failRatings ? reply({},500) : reply({data:ratings})
    if (path==='/api/services' || path==='/api/services/car-wash'){
      searches.push([path,user,q.get('filters[categories][id][$eq]')])
      return reply({data:list})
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
  const serve=r=>{
    const req=r.request(), u=new URL(req.url()), p=u.pathname
    if(u.hostname==='tile.openstreetmap.org'){
      tiles++
      return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e1e8eb"/><path d="M0 128H256M128 0V256" stroke="white" stroke-width="5"/></svg>'})
    }
    if(u.origin!==origin)return r.abort()
    if(['/api/services/search','/api/services/distance','/api/user/favorites','/api/favorites'].includes(p) || /^\/api\/services\/\d+$/.test(p))return r.continue()
    const json=json=>r.fulfill({json})
    if(guestLogin(r))return // the panel's one guest session (lib/mobil.ts ensureGuest); every other write is still unexpected
    if(req.method()!=='GET'){state.errors.push([req.method(),p]);return r.abort()}
    if(!p.startsWith('/api/'))return r.continue()
    if(p==='/api/user/vehicles')vehicleReads.push(p)
    const path=u.searchParams.get('path')
    if(path==='ratings/car-wash')return r.continue()
    if(path==='account' && accountFailure)return r.fulfill({status:503,json:{error:'offline'}})
    if(path==='account')return json(req.headers().authorization?.includes('fixture-b') ? {id:72,service:{id:12,name:'Servis'}} : {id:71,services:[],service:null})
    if(path==='service-flags')return json({disabled})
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
  }
  await page.route('**/*',serve)
  const btn=name=>page.getByRole('button',{name,exact:true})
  const title=name=>page.getByRole('heading',{name,exact:true})
  const sort=page.getByLabel('Sıralama',{exact:true})
  const cards=page.locator('.glass-card').filter({has:page.getByRole('link',{name:'Detayları Gör'})})
  const map=page.getByRole('dialog',{name:'Servis haritası'})
  const wide=width>=1024
  // A wash link with a place is the filter search; the plain links are the three wash views (lib/discovery.listView).
  const search=origin+'/servis-ara?tip=car_wash&konum=%C4%B0zmir&sirala=yakinlik'
  const near=origin+'/servis-ara?tip=car_wash&sirala=yakinlik'
  const nearCards=page.locator('article').filter({has:page.getByRole('heading',{name:/^Servis \d+$/})})
  const chip=name=>page.getByRole('group',{name:'Sıralama'}).getByRole('button',{name,exact:true})
  const asOwner=()=>page.evaluate(()=>{
    localStorage.setItem('th_user',JSON.stringify({id:72,username:'Servis',jwt:'fixture-b'}))
    window.dispatchEvent(new Event('th-auth'))
  })
  try{
    await page.goto(search)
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
    assert.equal(await map.getByText('Detayları Gör').getAttribute('href'),'/servis-ara/2?tip=car_wash')
    assert.match(await map.getByText('Yol tarifi').getAttribute('href'),/destination=41\.002,27\.002/)
    await page.screenshot({path:out+'/map-fixture-'+width+'.png'})
    await page.keyboard.press('Escape')
    await map.waitFor({state:'detached'})
    await btn('Servis 2 favori').click()
    await page.getByText('Favorilere eklendi!').waitFor()
    await btn('Servis 2 favori').click()
    await page.getByText('Favorilerden çıkarıldı.').waitFor()
    assert.deepEqual(writes,[['add',2],['remove',91]])
    await btn('Sayfa 2').click()
    await page.getByText('Sayfa 2 / 3').waitFor()
    assert.equal(await btn('Sayfa 2').getAttribute('aria-current'),'page')
    await btn('Sadece indirimli').click()
    await title('Servis 1').waitFor({state:'detached'})
    await title('Servis 3').waitFor()
    assert.equal(await cards.count(),1)
    await btn('Sadece indirimli').click()
    await title('Servis 4').waitFor()
    for(const id of [4,5]){
      const card=cards.filter({has:title('Servis '+id)})
      assert.equal(await card.getByText('Randevu Al').count(),0)
      assert.ok(await card.getByRole('button',{name:id===4?'Randevuya kapalı':'Örnek İşletme',exact:true}).isDisabled())
      // Below lg the side panel is gone: the card opens the detail page, checked after the list.
      assert.equal(await card.getByText('Detay',{exact:true}).isVisible(),wide)
      if(!wide)continue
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
    for(const [id,reason] of [[4,'Kapalı'],[5,'Örnek İşletme']]){
      await cards.filter({has:title('Servis '+id)}).getByRole('link',{name:'Detayları Gör'}).click()
      await page.waitForURL('**/servis-ara/'+id+'?tip=car_wash')
      assert.ok(await page.getByRole('region',{name:'Randevu',exact:true}).getByRole('button',{name:reason,exact:true}).isDisabled())
      assert.equal(await page.locator('a[href*="serviceId='+id+'"]').count(),0)
      await page.goto(search)
      await title('Servis '+id).waitFor()
    }
    await page.goto(origin+'/servis-ara?tip=car_wash&konum=%C4%B0zmir&hizmet=dis_yikama')
    await title('Servis 3').waitFor()
    assert.deepEqual(searches.at(-1),['/api/services/car-wash',71,null])
    assert.equal(await title('Servis 2').count(),0)
    const active=cards.filter({has:title('Servis 3')})
    assert.match(await active.getByText('Randevu Al').getAttribute('href'),/serviceId=3&tip=car_wash&hizmet=dis_yikama/)
    if(wide){
      await active.getByText('Detay',{exact:true}).click()
      await title('Servis Detayları').waitFor()
      await page.getByText('Ford',{exact:true}).waitFor()
      await page.getByText('Detaylı Bilgilendirme').click()
    }else await active.getByRole('link',{name:'Detayları Gör'}).click()
    await page.waitForURL('**/servis-ara/3?tip=car_wash&hizmet=dis_yikama')
    await page.locator('a[href*="serviceId=3&tip=car_wash&hizmet=dis_yikama"]').first().waitFor()
    const choices=page.getByRole('region',{name:'Hizmet seçimi'})
    await choices.waitFor() // hizmet= opens the services tab
    assert.equal(await page.getByRole('tab',{name:'Hizmetler'}).getAttribute('aria-selected'),'true')
    await page.locator('#araclar').getByText('Ford',{exact:true}).waitFor()
    const booking=page.getByRole('region',{name:'Randevu',exact:true})
    assert.equal(await btn('Dış Yıkama').getAttribute('aria-pressed'),'true')
    await btn('Motor Yıkama').click()
    await booking.getByText('2 hizmet seçildi',{exact:true}).waitFor()
    assert.match((await booking.getByRole('status').innerText()).replace(/\s+/g,' '),/2 hizmet seçildi 40 dk 303,00 ₺ 227,00 ₺ KDV Dahil/)
    assert.equal(await booking.getByRole('link',{name:'Devam Et'}).getAttribute('href'),'/randevu?servis=Servis%203&serviceId=3&tip=car_wash&hizmet=dis_yikama%2Cmotor_yikama')
    const offers=page.getByRole('dialog',{name:'Mevcut İndirimler'}), terms=page.getByRole('dialog',{name:'Fırsat',exact:true})
    await btn('Dış Yıkama: %20 indirim').click()
    await offers.getByText('162,00 ₺',{exact:true}).waitFor()
    await offers.getByRole('button',{name:'Fırsat ayrıntıları'}).click()
    await terms.getByText('Bir defa geçerlidir.').waitFor()
    await terms.getByRole('button',{name:'Tamam'}).click()
    await terms.waitFor({state:'detached'})
    await offers.getByRole('button',{name:'Kapat'}).click()
    await offers.waitFor({state:'detached'})
    await choices.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    await pause(380)
    await page.screenshot({path:out+'/detail-'+width+'.png'})
    await btn('Dış Yıkama').click()
    await booking.getByText('1 hizmet seçildi',{exact:true}).waitFor()
    assert.match((await booking.getByRole('status').innerText()).replace(/\s+/g,' '),/15 dk 100,00 ₺ 65,00 ₺/)
    await page.getByRole('tab',{name:'Genel Bakış'}).click() // below lg the map belongs to the overview
    await page.getByRole('link',{name:'Haritadan yol tarifi al'}).scrollIntoViewIfNeeded()
    await page.locator('.leaflet-marker-icon').first().waitFor()
    gate=new Promise(r=>{release=r})
    routes.length=0
    await page.goto(near)
  await distanceLine(width,nearCards.first(),/≈ .*m/,'≈ 1 dk sürüş').waitFor()
    await chip('En uygun fiyat').click()
    await chip('En yüksek puan').click()
    release()
    gate=null
  await distanceLine(width,nearCards.first(),'13,0 km','4 dk sürüş').waitFor()
    assert.equal(await chip('En yüksek puan').getAttribute('aria-pressed'),'true')
    for(let i=0;i<80 && routes.length<2;i++)await pause(20)
    assert.deepEqual(routes.map(b=>b.length),[25,1])
    await chip('En yakın').click()
  await distanceLine(width,nearCards.first(),'800 m','3 dk sürüş').waitFor()
    assert.match(await nearCards.first().innerText(),/Servis 2\b/)
  assert.match(await nearCards.filter({has:title('Servis 6')}).innerText(),width>=1024?/≈ .*m · ≈/:/≈ .*m\s*≈ /,'the distance with the drive')
    // Every row is listed, without pages; the one without a place comes last and has no distance.
    assert.equal(await nearCards.count(),27)
    assert.match(await nearCards.last().innerText(),/Servis 27\b/)
    assert.doesNotMatch(await nearCards.last().innerText(),/≈| km|\d dk/)
    assert.equal(await page.getByText(/^Sayfa \d/).count(),0)
    await page.getByRole('button',{name:'Haritada görüntüle 27 oto yıkama · en yakını 800 m'}).waitFor()
    failRoad=true
    await page.goto(near)
  await distanceLine(width,nearCards.first(),/≈ .*m/,'≈ 1 dk').waitFor()
    await pause(400)
  assert.match(await nearCards.first().innerText(),width>=1024?/≈ .*m · ≈ 1 dk/:/≈ .*m\s*≈ 1 dk/)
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
    await page.goto(search)
    await btn('Konum izni yok').waitFor()
    await cards.first().waitFor()
    assert.doesNotMatch(await cards.first().innerText(),/≈| dk/)
    await page.goto(near)
    await page.getByRole('button',{name:/^Konum alınamadı/}).waitFor()
    await nearCards.first().waitFor()
    assert.doesNotMatch(await nearCards.first().innerText(),/≈| dk/)
    assert.equal(routes.length,before)
    const warning=page.getByRole('dialog',{name:'Randevu Oluşturulamıyor'})
    for(const [url,items] of [[near,nearCards],[search,cards]]){
      await page.goto(url)
      const ownerCard=items.filter({has:title('Servis 3')})
      await ownerCard.waitFor()
      await asOwner()
      await ownerCard.getByRole('button',{name:'Randevu Al',exact:true}).click()
      await warning.getByText(/kişisel hesabınız/).waitFor()
      await warning.getByText('İptal').click()
      if(url===near || !wide)continue
      await ownerCard.getByText('Detay',{exact:true}).click()
      await title('Servis Detayları').waitFor()
      await page.locator('div').filter({has:page.getByText('Detaylı Bilgilendirme',{exact:true})}).filter({has:btn('Randevu Al')}).last().getByRole('button',{name:'Randevu Al',exact:true}).click()
      await warning.getByText(/kişisel hesabınız/).waitFor()
      await warning.getByText('İptal').click()
    }
    await page.goto(origin+'/servis-ara/3?hizmet=dis_yikama')
    await booking.getByRole('link',{name:'Devam Et'}).waitFor()
    await asOwner()
    // The selection, the page without a selection and a campaign: three ways to a booking, all stopped.
    for(const press of [
      ()=>booking.getByRole('button',{name:'Devam Et'}).click(),
      async()=>{await btn('Dış Yıkama').click();await booking.getByRole('button',{name:'Randevu Oluştur'}).click()},
      async()=>{await btn('Dış Yıkama: %20 indirim').click();await offers.getByRole('button',{name:'Randevu Al',exact:true}).click()},
    ]){
      await press()
      await warning.getByText(/kişisel hesabınız/).waitFor()
      await warning.screenshot({path:out+'/booking-access-'+width+'.png'})
      assert.equal(await page.locator('a[href^="/randevu?"]').count(),0)
      await warning.getByText('İptal').click()
    }
    assert.ok(await page.getByText('Randevu Takvimi',{exact:true}).isVisible(),'the calendar is on every width')
    if(wide){
      // Tomorrow: late in the evening today has no slot left (one hour of notice), and the month may end today.
      const day=page.locator('button[aria-label="'+new Date(Date.now()+27*3600000).toISOString().slice(0,10)+'"]')
      if(!await day.count())await btn('Sonraki ay').click()
      await day.click()
      await page.getByRole('button',{name:/^\d{2}:\d{2}$/}).last().click()
    }else await booking.getByRole('button',{name:'Randevu Oluştur'}).click()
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
    console.log(width,'direct URL, retry, no vehicle read, login, card, '+(wide?'panel and calendar':'no panel and no calendar')+' PASS')
    list=shops
    disabled=['car_wash','industrial','insurance','car_rental','roadside','all'] // the wash flag gates only /hizmet-sec
    for(const size of width===390?[390,820]:[width]){
      failRatings=false
      await washViews(browser,origin,size,state,{serve,flags:value=>{disabled=value},ratingsDown:()=>{failRatings=true},closed:disabled})
    }
    assert.deepEqual(state.errors,[])
    console.log(width,'PASS owner booking warning, switch, 3142, late routes, 25+1, fallback, map 15/20, favorites, pagination, filters, blocked bookings, category transfer, detail map, 429, multi-service prices, terms and selection URL, home, location denial')
  }catch(e){
    console.error(width,page.url(),state.errors,searches,routes.map(b=>b.length),(await page.locator('main').innerText()).slice(0,620))
    await page.screenshot({path:out+'/failure-'+width+'.png'})
    throw e
  }finally{release();await page.close()}
}

/** The three wash views of a visitor who is not signed in: plain list, near and top, with the wash flag off. */
async function washViews(browser,origin,width,state,{serve,flags,ratingsDown,closed}){
  flags(closed)
  const page=await browser.newPage({viewport:{width,height:900},timezoneId:'Europe/Istanbul',serviceWorkers:'block'})
  page.setDefaultTimeout(7500)
  page.on('pageerror',e=>state.errors.push(e.message))
  await page.addInitScript(()=>{
    localStorage.setItem('tamirhanem-intro-seen','1')
    window.asked=0
    navigator.permissions.query=async()=>({state:'prompt'})
    navigator.geolocation.getCurrentPosition=(ok,no)=>{
      window.asked++
      const mode=localStorage.getItem('probe-location')
      window.answer=()=>mode==='deny'?no({code:1}):ok({coords:{latitude:41,longitude:27}})
      if(mode!=='hold')window.answer()
    }
  })
  await page.route('**/*',serve)
  const link=origin+'/servis-ara?tip=car_wash'
  const cards=page.locator('article')
  const card=id=>cards.filter({has:page.getByRole('heading',{name:'Servis '+id,exact:true})})
  const nearCards=cards.filter({has:page.getByRole('heading',{name:/^Servis \d+$/})})
  const h1=name=>page.getByRole('heading',{level:1,name,exact:true}).waitFor()
  const chips=name=>page.getByRole('group',{name,exact:true})
  const chip=(name,group='Sıralama')=>chips(group).getByRole('button',{name,exact:true})
  const pressed=locator=>locator.getAttribute('aria-pressed')
  const asked=()=>page.evaluate(()=>window.asked)
  const location=mode=>page.evaluate(mode=>localStorage.setItem('probe-location',mode),mode)
  const names=()=>cards.getByRole('heading').allInnerTexts()
  // Cards whose top edge equals the first card's: the columns the visitor really sees.
  const columns=()=>cards.evaluateAll(list=>{
    const tops=list.map(el=>el.getBoundingClientRect().top)
    return tops.filter(top=>Math.abs(top-tops[0])<3).length
  })
  const layout=async(group,expected)=>{
    assert.equal(await columns(),expected,'columns at '+width)
    // One row of chips that scrolls sideways; the page itself never does.
    const row=await chips(group).evaluate(el=>({overflow:getComputedStyle(el).overflowX,lines:new Set([...el.querySelectorAll('button')].map(b=>Math.round(b.getBoundingClientRect().top))).size}))
    assert.deepEqual(row,{overflow:'auto',lines:1})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    // No filter form and no pages in a wash view.
    assert.equal(await page.getByPlaceholder('Servis adı veya hizmet ara...').count()+await page.locator('main select').count()+await page.getByText(/^Sayfa \d/).count(),0)
  }
  const shot=async name=>{await pause(350);await page.screenshot({path:out+'/'+name+'-'+width+'.png',fullPage:true})}
  try{
    // --- plain list ---
    await page.goto(link)
    await location('deny')
    await h1('Oto Yıkama Servisleri')
    await page.getByText('Toplam 6 servis bulundu',{exact:true}).waitFor() // the list endpoint drops the closed shop
    await layout('Sıralama',width<1024?2:3)
    assert.equal(await pressed(chip('Puan')),'true')
    assert.equal(await asked(),0)
    assert.match(await card(1).innerText(),/4,8\s*\(40\)/)
    assert.match(await card(7).innerText(),/Yeni/)
    assert.equal(await card(1).getByRole('link',{name:'Randevu Al'}).getAttribute('href'),'/randevu?serviceId=1&tip=car_wash')
    assert.equal(await card(1).getByRole('link',{name:'Detayları Gör'}).getAttribute('href'),'/servis-ara/1?tip=car_wash')
    for(const [id,reason] of [[5,'Örnek İşletme'],[6,'Uygun değil']]){
      assert.ok(await card(id).getByRole('button',{name:reason,exact:true}).isDisabled())
      assert.equal(await card(id).getByText('Randevu Al').count(),0)
    }
    await shot('wash')
    await chip('Yakınlık').click()
    await page.getByRole('status').filter({hasText:'Konum alınamadı. Yakınlığa göre sıralamak için konum izni verin.'}).waitFor()
    assert.equal(await asked(),1)
    await shot('wash-denied')
    await chip('İndirim').click()
    await page.waitForFunction(()=>document.querySelector('article h2')?.innerText==='Servis 3')
    await card(3).getByText('%17 İndirim',{exact:true}).waitFor()
    await chip('Sadece İndirimli (1)').click()
    await card(1).waitFor({state:'detached'})
    assert.deepEqual(await names(),['Servis 3'])
    await chip('Sadece İndirimli (1)').click()
    await card(1).waitFor()
    await location('grant')
    await chip('Yakınlık').click()
  // The grid card carries its distance twice: a span on the phone and a line from lg (WashCard); the drawn one counts.
  await card(1).getByText(/^≈ \d+ m$|^11,0 km$/).filter({visible:true}).waitFor()
    assert.equal(await asked(),2)
    assert.equal((await names()).at(-1),'Servis 7')
    await page.goto(link+'&hizmet=ic_temizlik')
    await h1('İç Temizlik')
    await page.getByText('İç Temizlik hizmeti veren 1 servis',{exact:true}).waitFor()
    assert.deepEqual(await names(),['Servis 2'])

    // --- near ---
    await location('deny')
    await page.goto(link+'&sirala=yakinlik')
    await h1('Yakındaki Oto Yıkamalar')
    const banner=page.getByRole('button',{name:/^(Konum|Mesafeleri)/})
    await page.getByRole('button',{name:'Konum alınamadı Tarayıcınızın konum iznini kontrol edip tekrar dokunun'}).waitFor()
    await card(4).waitFor()
    assert.equal(await asked(),1)
    await shot('near-denied')
    await location('hold')
    await banner.click()
    await page.getByRole('button',{name:'Konumunuz bulunuyor… Size en yakın yıkamacıları sıralayalım'}).waitFor()
    assert.ok(await banner.isDisabled())
    assert.equal(await asked(),2)
    await page.evaluate(()=>window.answer())
    await banner.waitFor({state:'detached'})
    await card(1).getByText('Mesafe',{exact:true}).waitFor()
  await distanceLine(width,cards.first(),'800 m','3 dk sürüş').waitFor()
    await page.getByText('7 oto yıkama bulundu',{exact:true}).waitFor()
    await cards.first().getByText('En yakın',{exact:true}).waitFor()
    await page.getByRole('button',{name:'Haritada görüntüle 7 oto yıkama · en yakını 800 m'}).waitFor()
    await layout('Sıralama',width<768?1:2)
    assert.equal((await names()).at(-1),'Servis 7')
    assert.ok(await card(4).getByRole('button',{name:'Kapalı',exact:true}).isDisabled())
    assert.ok(await card(5).getByRole('button',{name:'Örnek İşletme',exact:true}).isDisabled())
    await card(2).getByRole('link',{name:'Randevu Al'}).waitFor()
    const preview=page.locator('.leaflet-container').first()
    const place=async()=>({map:await preview.boundingBox(),first:await cards.first().boundingBox(),
      right:await cards.evaluateAll(list=>Math.max(...list.map(el=>el.getBoundingClientRect().right)))})
    const at=await place()
    if(width<1024)assert.ok(at.map.y+at.map.height<=at.first.y,JSON.stringify(at))
    else assert.ok(at.map.x>=at.right && Math.abs(at.map.width-360)<=2,JSON.stringify(at))
    await shot('near')
    if(width>=1024){
      await page.mouse.move(at.first.x+20,at.first.y+20)
      await page.mouse.wheel(0,700)
      await page.waitForFunction(()=>document.querySelector('article').getBoundingClientRect().top<0)
      const after=await preview.boundingBox()
      assert.ok(after.y>=0 && after.y<80,'the map stays in view: '+JSON.stringify(after))
      await page.evaluate(()=>window.scrollTo(0,0))
    }
    await page.getByRole('button',{name:'Haritada görüntüle',exact:true}).click()
    const map=page.getByRole('dialog',{name:'Servis haritası'})
    await map.locator('.leaflet-marker-icon').first().waitFor()
    assert.equal(await map.locator('.leaflet-marker-icon').count(),6)
    await page.keyboard.press('Escape')
    await map.waitFor({state:'detached'})
    await chip('En uygun fiyat').click()
    await cards.first().getByText('En uygun',{exact:true}).waitFor()

    // --- top ---
    await location('deny')
    await page.goto(link+'&sirala=puan')
    await h1('En Beğenilenler')
    await page.getByText('Müşteri puanlarına göre',{exact:true}).waitFor()
    const podium=page.getByRole('region',{name:'Bu dönemin en beğenilenleri'}).getByRole('link')
    await podium.first().waitFor()
    // Fair score with m=3: 5,0 from 10 reviews = 4,89; 4,8 from 40 = 4,78; 5,0 from one review only 4,65. The first stands in the middle.
    assert.deepEqual((await podium.evaluateAll(list=>list.map(el=>el.ariaLabel.split(',')[0]))),['2. Servis 1','1. Servis 3','3. Servis 2'])
    await layout('Filtre',width<768?1:width<1280?2:3)
    const steps=await podium.evaluateAll(list=>list.map(el=>el.getBoundingClientRect().toJSON()))
    assert.ok(steps[0].right<=steps[1].left && steps[1].right<=steps[2].left && steps[2].bottom<(await cards.first().boundingBox()).y,JSON.stringify(steps))
    assert.equal(await asked(),0)
    await card(1).getByText('Tertemiz oldu.').waitFor()
    assert.match(await card(1).innerText(),/Ayşe Y\.\s·\s2 gün önce\s*Randevu sonrası/)
    assert.match(await card(2).innerText(),/Hızlıydı\.[\s\S]*Müşteri\s·/)
    assert.doesNotMatch(await page.locator('body').innerText(),/gizli_hesap|yılmaz/i)
    assert.match(await card(7).innerText(),/Yeni servis[\s\S]*Henüz değerlendirme yok/)
    assert.ok(await card(4).getByRole('button',{name:'Kapalı',exact:true}).isDisabled())
    await card(1).getByRole('link',{name:'Randevu Al'}).waitFor()
    await shot('top')
    const close=chip('Yakınımda','Filtre'), refused=page.getByRole('status').filter({hasText:'Konum alınamadı. Tarayıcınızın konum iznini kontrol edip tekrar dokunun.'})
    await close.click()
    await refused.waitFor()
    assert.equal(await asked(),1)
    assert.equal(await pressed(chip('Tümü','Filtre')),'true')
    await shot('top-denied')
    await location('hold')
    await close.click()
    await page.waitForFunction(()=>window.asked===2)
    assert.ok(await close.isDisabled() && await pressed(close)==='true')
    await page.evaluate(()=>window.answer())
    await refused.waitFor({state:'detached'})
    await cards.first().getByText('800 m',{exact:true}).waitFor()
    assert.equal(await pressed(close),'true')
    await chip('Tümü','Filtre').click()
    await close.click()
    assert.equal(await asked(),2) // a known location is not asked for again
    await chip('4★ ve üzeri','Filtre').click()
    assert.ok(!(await names()).includes('Servis 7'))
    ratingsDown()
    await page.goto(link+'&sirala=puan')
    await podium.first().waitFor()
    assert.equal(await cards.count(),7)
    assert.equal(await page.getByText('Tertemiz oldu.').count(),0)

    // --- what the browser receives, and the filter search ---
    for(const path of ['/api/services/search?categoryType=car_wash&catalog=wash','/api/services/search?categoryType=car_wash&catalog=nearby','/api/services/search?categoryType=car_wash','/api/services/1']){
      const text=await (await page.request.get(origin+path)).text()
      assert.match(text,/"name":"Servis 1"/,path)
      assert.doesNotMatch(text,/5550100|"phone"/,path)
    }
    flags(['industrial','insurance','car_rental','roadside','all'])
    // The bare page is the nearby wash list (lib/discovery.listView; mobile CarWashHome "Yakındaki Oto Yıkamalar"
    // → nearbyservices): map, chips and list come first and the filters open in the "Filtreler" window.
    await page.goto(origin+'/servis-ara')
    await h1('Yakındaki Oto Yıkamalar')
    await nearCards.first().waitFor()
    assert.equal(await chips('Sıralama').count(),1)
    assert.equal(await page.getByPlaceholder('Servis adı veya hizmet ara...').count(),0,'no inline filter form on the landing')
    await page.getByRole('button',{name:'Filtreler',exact:true}).click()
    await page.getByRole('dialog').getByPlaceholder('Servis adı veya hizmet ara...').waitFor()
    await page.getByRole('button',{name:'Kapat',exact:true}).click()
    await page.getByRole('dialog').waitFor({state:'hidden'})
    // Every link that names a type, a text, a place or a category is still the filter search.
    for(const query of ['?q=Servis','?konum=%C4%B0zmir','?kategori=Oto%20Y%C4%B1kama','?tip=industrial','?tip=car_wash&q=Servis']){
      await page.goto(origin+'/servis-ara'+query)
      await page.getByPlaceholder('Servis adı veya hizmet ara...').waitFor()
      await h1('Servis Ara')
      assert.equal(await chips('Sıralama').count()+await chips('Filtre').count(),0,query)
      if(query==='?tip=industrial')continue
      const first=page.locator('.glass-card').filter({has:page.getByRole('heading',{name:'Servis 1',exact:true})})
      await first.waitFor()
      const text=await first.innerText()
      assert.match(text,/4,8/,query)
      assert.doesNotMatch(text,/5550100|4\.8/,query)
      assert.equal(await first.getByRole('button',{name:'Detay',exact:true}).isVisible(),width>=1024)
      assert.match(await first.getByRole('link',{name:'Detayları Gör'}).getAttribute('href'),/^\/servis-ara\/1(\?|$)/)
      // One horizontal padding: the cards start where the page box ends its own.
      const gap=await page.locator('.glass-card').filter({has:page.getByRole('link',{name:'Detayları Gör'})}).first().evaluate(el=>{
        const box=el.closest('[data-panel-page]')
        return el.getBoundingClientRect().left-box.getBoundingClientRect().left-parseFloat(getComputedStyle(box).paddingLeft)
      })
      assert.ok(Math.abs(gap)<2,query+' padding '+gap)
    }
    console.log(width,'PASS wash, near and top views: columns, chips, denied and granted location, blocked shops, sticky map, podium, review names, ratings down, no phone, flag off; filter search links')
  }catch(e){
    console.error('views',width,page.url(),state.errors,(await page.locator('main').innerText()).slice(0,900))
    await page.screenshot({path:out+'/failure-views-'+width+'.png',fullPage:true})
    throw e
  }finally{await page.close()}
}
