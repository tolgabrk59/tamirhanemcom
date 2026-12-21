// node scripts/inbox.browser.cjs --general-campaigns. Only the local mock receives campaign requests.
const assert=require('node:assert/strict')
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
module.exports=async function campaigns(browser,origin,width,state){
  fs.mkdirSync(out,{recursive:true})
  const page=await browser.newPage({viewport:{width,height:910},timezoneId:'Europe/Istanbul',serviceWorkers:'block'})
  page.setDefaultTimeout(10000)
  page.on('pageerror',e=>state.errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'&&/#418|TypeError/.test(m.text()))state.errors.push(m.text().slice(0,120))})
  const calls=[],writes=[]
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
      const attributes=entries.find(c=>c.id===id)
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
    if(req.method()!=='GET'){writes.push(p);return r.abort()}
    if(!p.startsWith('/api/') || /^\/api\/campaigns(\/\d+)?$/.test(p))return r.continue()
    if(p==='/api/services/9')return json({success:true,data:{id:9,attributes:shop}})
    if(p==='/api/user/telafi')return json({data:null})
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
  try{
    await page.goto(origin+'/firsatlar')
    await btn('Tekrar dene',feed).click()
    await see('Genel fırsat')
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
    await feed.getByText('Oto Yıkama · Kaçırılmayacak Kampanyalar',{exact:true}).waitFor()
    await feed.getByText('Kış bakımı',{exact:true}).waitFor()
    assert.deepEqual(calls.at(-1),['car_wash',71])
    assert.equal(await feed.getByRole('link').count(),2)
    await page.screenshot({path:out+'/list-'+width+'.png'})
    await feed.getByText('Kış bakımı',{exact:true}).click()
    await btn('Tekrar dene').click()
    await see('Kış bakımı')
    await see('Kapsam')
    await btn('Paylaş').click()
    assert.match(await page.evaluate(()=>window.shared.text),/Kış bakımı.*Kışa hazırlık fırsatı/s)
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
    await see('Bu kampanyaya ait servis bilgisi bulunamadı.')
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
    await page.goto(origin+'/firsatlar')
    await see('Genel fırsat')
    assert.deepEqual(calls.at(-1),[null,null])
    const tabs=page.getByRole('navigation',{name:'Uygulama',exact:true})
    assert.equal(await tabs.getByRole('link',{name:'Fırsatlar'}).getAttribute('href'),'/firsatlar')
    const guestCalls=calls.length
    await page.goto(origin+'/servis-ara/9')
    await btn('Kampanyalar').click()
    await modal.getByText('Aktif Kampanya Yok',{exact:true}).waitFor()
    assert.equal(calls.length,guestCalls)
    await btn('Kapat',modal).click()
    await modal.waitFor({state:'hidden'})
    owner=true
    await change(72)
    assert.equal(await tabs.getByRole('link',{name:'Kazanç'}).getAttribute('href'),'/isletmem?bolum=kazanc')
    assert.equal(await tabs.getByRole('link',{name:'Fırsatlar'}).count(),0)
    assert.deepEqual(writes,[])
    assert.deepEqual(state.errors,[])
    console.log(width,'PASS account mode, four sorts, 503 retry list/detail/panel, share, scoped service, Escape/back, booking service and category without discount, empty/expired/disabled/future, expiry in view, delayed account change, guest and owner navigation, no writes')
  }catch(e){
    console.error(page.url(),calls,state.errors,writes,(await page.locator('body').innerText()).slice(0,780))
    await page.screenshot({path:out+'/failed-'+width+'.png'})
    throw e
  }finally{release?.();await page.close()}
}
