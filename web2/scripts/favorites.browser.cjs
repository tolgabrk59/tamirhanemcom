// Run with node scripts/inbox.browser.cjs --favorites. Local Next and synthetic Strapi only.
const assert = require('node:assert/strict')
const { guestLogin } = require('./_guest-session.cjs')
const fs = require('node:fs')
const output = 'output/playwright/favorites'
const pause = ms=>new Promise(r=>setTimeout(r,ms))
const account = {id:71,username:'Örnek',jwt:'fixture-a'}
const other = {id:72,username:'Diğer',jwt:'fixture-b'}
const entry = (id,serviceId,name,extra) => ({id,attributes:{service:{data:{id:serviceId,attributes:{
  name,service_type:'car_wash',rating:4.6,ratingCount:14,latitude:41.0095,longitude:27.3411,
  has_wifi:true,has_parking:true,has_tea_coffee:true,has_waiting_room:true,
  categories:[{id:3142},{id:3150}],car_wash_pricing:{a:{otomobil:{active:true,price:350}}},
  ...extra,
}}}}})
const initial = () => [
  entry(101,51,'İzmir Oto',{address:'Pınar Caddesi',neighborhood:'Bahçelievler'}),
  entry(102,52,'Mavi Köpük',{service_type:'industrial',rating:4.2,latitude:41.0123,location:'Kum Mahallesi',
    car_wash_pricing:{a:{otomobil:{active:true,price:210}}}}),
  entry(103,53,'Örnek Bakım',{service_type:'all',categories:[],rating:0,ratingCount:0,car_wash_pricing:null,
    longitude:null,ornek_isletme:true}),
  entry(104,54,'Sanayi Merkezi',{service_type:'industrial',categories:[]}),
]
module.exports=async function testFavorites(browser,origin,width,state){
  fs.mkdirSync(output,{recursive:true})
  const page=await browser.newPage({viewport:{width,height:900},timezoneId:'Europe/Istanbul',serviceWorkers:'block'})
  page.setDefaultTimeout(6500)
  page.on('pageerror',e=>state.errors.push(e.message))
  const writes=[], distances=[]
  let rows=initial(), rejectDelete=true, fail=true, holdRead, holdRoad, holdDelete, failRoad=false
  state.badAuth=0
  state.panel=async (req,path,user,reply)=>{
    const query=new URL(req.url,'http://localhost').searchParams
    if(path==='/api/favorites' && req.method==='GET'){
      if(fail){fail=false;return reply({},503)}
      const data=structuredClone(user===71?rows:[entry(151,51,'Başka hesap')])
      if(holdRead){const gate=holdRead;holdRead=null;await gate}
      // Deliberately ignore the service filter. The client must locate the matching relation.
      return reply({data})
    }
    if(path==='/api/distance-matrix' && req.method==='GET'){
      distances.push([query.get('origins'),query.get('destinations')])
      if(holdRoad)await holdRoad
      if(failRoad)return reply({},429)
      return reply({durations:query.get('destinations').split('|').map(p=>({km:p.startsWith('41.00950')?3.8:1.4}))})
    }
    if(path==='/api/favorites' && req.method==='POST'){
      let raw=''
      for await (const chunk of req) raw+=chunk
      const body=JSON.parse(raw)
      writes.push(['add',user,body])
      rows.push(entry(151,51,'İzmir Oto'))
      return reply({data:{id:151},meta:{reused:false}},201)
    }
    if(path.startsWith('/api/favorites/') && req.method==='DELETE'){
      const id=Number(path.split('/').pop())
      writes.push(['remove',user,id])
      if(holdDelete)await holdDelete
      if(rejectDelete)return reply({error:{message:'Denied'}},403)
      rows=rows.filter(row=>row.id!==id)
      return reply({data:{id}})
    }
    state.errors.push(req.method+' '+path)
    reply({},404)
  }
  await page.addInitScript(user=>{
    localStorage.setItem('tamirhanem-intro-seen','1')
    localStorage.setItem('th_user',JSON.stringify(user))
    localStorage.setItem('th-service-type-71','car_wash')
    window.locationRequests=0
    const query=navigator.permissions.query.bind(navigator.permissions)
    navigator.permissions.query=p=>p.name==='geolocation'?Promise.resolve({state:'prompt'}):query(p)
    navigator.geolocation.getCurrentPosition=success=>{
      window.locationRequests++
      success({coords:{latitude:41.009,longitude:27.3411}})
    }
  },account)
  await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname
    if(url.origin!==origin)return route.abort()
    if(path==='/_next/image' && /^https?:/.test(url.searchParams.get('url')))return route.abort()
    if(['/api/favorites','/api/user/favorites','/api/user/favorites/distance'].includes(path))return route.continue()
    const json=json=>route.fulfill({json})
  if(guestLogin(route))return // the panel's one guest session (lib/mobil.ts ensureGuest); every other write is still unexpected
  if(req.method()!=='GET'){state.errors.push(req.method()+' '+path);return route.abort()}
    if(!path.startsWith('/api/'))return route.continue()
    const p=url.searchParams.get('path')
    if(p==='account')return json({id:req.headers().authorization==='Bearer fixture-b'?72:71,service:null,services:[]})
    if(p==='service-flags')return json({disabled:['all','roadside','insurance','car_rental']})
    if(path==='/api/home' && url.searchParams.get('kind')==='weather')return json({data:null})
    if(path==='/api/home' && url.searchParams.get('kind')==='favorites')
      return json({data:rows.map(({attributes:{service:{data}}})=>({id:data.id,name:data.attributes.name,district:'İzmir'}))})
    if(path==='/api/services/51')return json({success:true,data:{id:51,name:'İzmir Oto',location:'İzmir',categories:[]}})
    return json({success:true,data:[],features:{paymentMode:'lead_gen'}})
  })
  const btn=name=>page.getByRole('button',{name,exact:true})
  const cards=page.locator('article').filter({has:page.getByRole('button',{name:/detayları$/})})
  const names=()=>cards.evaluateAll(list=>list.map(el=>el.querySelector('button').ariaLabel))
  const login=user=>page.evaluate(user=>{
    localStorage.setItem('th_user',JSON.stringify(user))
    window.dispatchEvent(new Event('th-auth'))
  },user)
  const panel=page.getByRole('dialog',{name:'Favori Yıkamalarım',exact:true})
  const open=async()=>{
    await btn('Favorilerim').click()
    await panel.waitFor()
    await panel.getByRole('searchbox').waitFor()
  }
  try{
    await page.goto(origin+'/profilim/favoriler')
    await btn('Tekrar Dene').click()
    await btn('İzmir Oto detayları').waitFor()
    assert.equal(await cards.count(),3)
    assert.equal(await page.evaluate(()=>window.locationRequests),0)
    assert.equal(distances.length,0)
    assert.equal(await cards.first().locator('[title]').count(),3)
    assert.ok(await cards.last().getByRole('button',{name:'Yol tarifi al'}).isDisabled())
    assert.match(await cards.last().innerText(),/Yeni[\s\S]*Örnek İşletme[\s\S]*Fiyat serviste belirlenir/)
    // E49: the price reads as on mobile, "{price}'den başlayan".
    assert.match(await cards.first().innerText(),/\d[^\n]*'den başlayan/)
    assert.equal(await page.getByText('Başlangıç fiyatı').count(),0)
    assert.equal(await cards.first().getByRole('link',{name:'Yol tarifi al'}).getAttribute('href'),
      'https://www.google.com/maps/dir/?api=1&destination=41.0095,27.3411&travelmode=driving')
    assert.equal(await page.locator('dl dd').nth(1).innerText(),'4,4')
    await btn('En uygun').click()
    assert.deepEqual(await names(),['Mavi Köpük detayları','İzmir Oto detayları','Örnek Bakım detayları'])
    await btn('En yüksek puan').click()
    assert.equal((await names())[0],'İzmir Oto detayları')
    const search=page.getByRole('searchbox',{name:'Favorilerde ara'})
    for(const q of ['  izmir ','pınar','kum mahallesi']){
      await search.fill(q)
      assert.equal(await cards.count(),1)
    }
    await search.fill('yok')
    await page.getByText('Arama Sonucu Bulunamadı').waitFor()
    await btn('Aramayı Temizle').click()
    await btn('En yakın').click()
    let release
    holdRoad=new Promise(r=>{release=r})
    await btn('Mesafeleri görmek için konumu aç').click()
    await cards.first().getByText(/≈ 56 m/).waitFor()
    release()
    holdRoad=null
    await cards.first().getByText('1,4 km').waitFor()
    assert.equal((await names())[0],'Mavi Köpük detayları')
    assert.deepEqual(distances,[['41.0090,27.3411','41.00950,27.34110|41.01230,27.34110']])
    await btn('Favorileri yenile').click()
    await cards.first().getByText('1,4 km').waitFor()
    assert.equal(distances.length,1)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.screenshot({path:output+'/profile-'+width+'.png'})
    const remove=btn('İzmir Oto favorilerden çıkar')
    await remove.click()
    await btn('Vazgeç').click()
    assert.equal(writes.length,0)
    await remove.click()
    await btn('Çıkar').click()
    await page.getByText(/Servis favorilerden çıkarılamadı/).waitFor()
    assert.equal(await cards.count(),3)
    rejectDelete=false
    holdRead=new Promise(r=>{release=r})
    await btn('Favorileri yenile').click()
    for(let i=0;i<80 && holdRead;i++)await pause(15)
    assert.ok(!holdRead)
    await login(other)
    await btn('Başka hesap detayları').waitFor()
    release()
    await pause(200)
    assert.deepEqual(await names(),['Başka hesap detayları'])
    await login(account)
    await remove.waitFor()
    await page.evaluate(()=>{
      localStorage.setItem('th-service-type-71','industrial')
      window.dispatchEvent(new StorageEvent('storage',{key:'th-service-type-71'}))
    })
    await btn('Sanayi Merkezi detayları').waitFor()
    assert.deepEqual(await names(),['Mavi Köpük detayları','Örnek Bakım detayları','Sanayi Merkezi detayları'])
    await page.goto(origin+'/oto-yikama')
    await btn('Favorilerim').waitFor()
    assert.equal(await page.locator('#wash-city').count(),0) // the city list left the home; the search text is the page state now
    const text=page.locator('#wash-search')
    await text.fill('köpük')
    await text.press('Escape') // closes the result menu that covers the buttons on a phone; the text stays
    await open()
    await search.fill('mavi')
    await panel.getByText('1 oto yıkama',{exact:true}).waitFor()
    assert.equal(await panel.locator('dl dd').first().innerText(),'3')
    await btn('Aramayı temizle').click()
    await pause(370)
    assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await page.screenshot({path:output+'/panel-'+width+'.png'})
    await remove.click()
    await page.keyboard.press('Escape')
    await panel.waitFor()
    await remove.click()
    await btn('Çıkar').click()
    await panel.getByText('İzmir Oto favorilerden çıkarıldı.').waitFor()
    assert.deepEqual(writes,[['remove',71,101],['remove',71,101]])
    await panel.getByRole('button',{name:'Geri'}).click()
    await panel.waitFor({state:'detached'})
    assert.equal(await text.inputValue(),'köpük')
    assert.equal(await page.getByText('İzmir Oto',{exact:true}).count(),0)
    await open()
    await btn('Mavi Köpük için randevu al').click()
    await page.waitForURL(url=>url.pathname==='/randevu' && url.searchParams.get('serviceId')==='52' &&
      url.searchParams.get('categoryId')==='3142' && url.searchParams.get('serviceCategoryIds')==='3142,3150')
    await panel.waitFor({state:'detached'})
    await page.goto(origin+'/servis-ara/51')
    // One heart per page, as on mobile service-detail: the text is the state ('Favori' / 'Favoride'), the name the action.
    const add=btn('Favorilere ekle'), saved=btn('Favorilerden çıkar')
    await add.waitFor()
    assert.deepEqual([(await add.innerText()).trim(),await add.getAttribute('aria-pressed'),await saved.count()],['Favori',null,0])
    await add.click()
    // Mobile service-detail.tsx:650: the notice names the service ("İzmir Oto" is /api/services/51 above).
    await page.getByText('İzmir Oto favorilerinize eklendi 🎉',{exact:true}).waitFor()
    assert.deepEqual(writes.at(-1),['add',71,{data:{service:51}}])
    assert.deepEqual([(await saved.innerText()).trim(),await saved.getAttribute('aria-pressed'),await add.count()],['Favoride',null,0])
    holdDelete=new Promise(r=>{release=r})
    await saved.click()
    for(let i=0;i<100 && writes.length<4;i++)await pause(15)
    assert.deepEqual(writes.at(-1),['remove',71,151])
    await login(other)
    await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.innerText.trim()==='Favoride' && !b.disabled))
    release()
    await pause(250)
    await saved.waitFor()
    assert.equal(writes.length,4)
    rows=[]
    await page.goto(origin+'/profilim/favoriler')
    await btn('Servisleri Keşfet').waitFor()
    assert.equal(await search.count(),0)
    rows=Array.from({length:26},(_,i)=>entry(301+i,51+i,'Örnek '+i,{latitude:41.01+i*.001}))
    distances.length=0
    failRoad=true
    await btn('Favorileri yenile').click()
    await btn('Mesafeleri görmek için konumu aç').click()
    for(let i=0;i<150 && distances.length<2;i++)await pause(20)
    assert.deepEqual(distances.map(v=>v[1].split('|').length),[25,1])
    assert.match(await cards.first().innerText(),/≈/)
    failRoad=false
    await btn('Favorileri yenile').click()
    await cards.first().getByText('1,4 km').waitFor()
    for(let i=0;i<150 && distances.length<4;i++)await pause(20)
    assert.deepEqual(distances.map(v=>v[1].split('|').length),[25,1,25,1])
    await btn('Örnek 0 detayları').click()
    await page.waitForURL('**/servis-ara/51')
    await saved.waitFor()
    await page.evaluate(()=>{
      localStorage.removeItem('th_user')
      window.dispatchEvent(new Event('th-auth'))
    })
    await add.click()
    await page.locator('[data-modal-card] input[autocomplete="username"]').waitFor()
    assert.equal(writes.length,4)
    assert.deepEqual(state.errors,[])
    assert.equal(state.badAuth,0)
    console.log(width,'PASS profile, search, price, rating, road vs air, cache, permissions, confirmation, rejected delete, mode/account switch, modal, feed, rebook URL, detail add/delete race, empty, 25+1 429 retry, guest')
  }catch(error){
    console.error(width,page.url(),state.errors,(await page.locator('body').innerText()).slice(0,750),writes)
    await page.screenshot({path:output+'/failure-'+width+'.png'})
    throw error
  }finally{await page.close()}
}
