// node scripts/inbox.browser.cjs --selection. All reads and writes are loopback-only.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const out='output/playwright/selection'
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const userA={id:71,jwt:'fixture-a',username:'Test A',phone:'fixture'}
const userB={id:72,jwt:'fixture-b',username:'Test B',phone:'fixture'}
const shop={id:11,name:'Motor Merkezi',address:'Konak',service_type:'car_wash',location:'İzmir',available_service_keys:['motor_yikama'],
  is_open_24_7:true,available:true,car_wash_pricing:{motor_yikama:{otomobil:{price:200,active:true,duration:15}}}}
module.exports=async function runSelection(browser,origin,width,state){
  fs.mkdirSync(out,{recursive:true})
  assert.match(process.env.STRAPI_API_URL,/^http:\/\/127\.0\.0\.1:\d+\/api$/)
  const context=await browser.newContext({viewport:{width,height:width===390?844:910},timezoneId:'Europe/Istanbul',serviceWorkers:'block'})
  const page=await context.newPage()
  const errors=state.errors,calls=[],writes=[],members={71:new Set(['insurance']),72:new Set()}
  const scopes=[]
  const actions=process.argv.includes('--visit-actions')
  const cancellations=process.argv.includes('--cancellations')
  const earnings=process.argv.includes('--earnings')
  let paymentMode='error',settlements=0,releaseConfig
  const simulated=[]
  const paymentReads=[]
  const configGate=new Promise(resolve=>{releaseConfig=resolve})
  const progress=process.argv.includes('--visit-progress')
  let readyFailure=false,extensionFailure=false
  let visitFlags={},receiptFailure=false,completionFailure=false
  const delayReports=[]
  let extensionGate,finishExtension
  const slot={date:'2030-04-02',timeSlot:'10:00-11:00'}
  let status='Beklemede'
  let blockedJoin,finishJoin
  let configUnavailable=false
  let regionUnavailable=false
  let types=['car_wash'],failList=false,refusePost=false,blockRead,release,deny=false,hideArea=false,owner=false
  page.setDefaultTimeout(9000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'&&/TypeError|#418/.test(m.text()))errors.push(m.text().slice(0,100))})
  state.search=async(req,path,id,reply)=>{
    const q=new URL(req.url,'http://localhost').searchParams
    calls.push([path,id])
    if(earnings){
      if(path.endsWith('/odeme-durumu') && req.method==='GET'){
        paymentReads.push([id,path,q.get('rol')])
        if(id===71)return reply({data:{rol:'musteri',odemeAraci:'kart',kanal:null,asama:'iade',baslik:'Kısmi iade',
          aciklama:'Yerel müşteri görünümü',adimlar:[],tutarlar:{liste:300,kampanya:0,odenen:300},
          iade:{tutar:150,yuzde:50,arac:'kart',durum:'tamamlandi'}}})
        const wrong=paymentReads.length===1
        return reply({data:{rol:wrong?'musteri':'servis',odemeAraci:'kart',kanal:'nomupay',asama:'aktarildi',
          baslik:wrong?'Yanlış rol içeriği':'İşletmeye aktarıldı',aciklama:'Yerel ödeme denemesi',
          adimlar:[{key:'paid',label:'Ödeme aktarıldı',durum:'tamam'}],
          tutarlar:{liste:300,kampanya:0,odenen:300,platformPayi:45,platformOrani:15,servisPayi:255,kesin:true}}})
      }
      if(path==='/api/app-config'){
        await configGate
        if(paymentMode==='error')return reply({},503)
        return reply({features:{paymentMode}})
      }
      if(path==='/api/users/me')return reply({id,services:[shop]})
      if(path==='/api/randevu-hesaplasmalari'){
        settlements++
        assert.equal(q.get('filters[servis][id][$eq]'),'11')
        const record={id:100,servis:{id:11},durum:'servise_odendi',odenen_tutar:300,komisyon_orani:15,platform_komisyonu:45,servis_payi:255,
          randevu:{data:{id:6,attributes:{status:'Tamamlandı',paymentMethod:'card'}}}}
        return reply({data:[record,{...record,id:101,servis:{id:33}},{...record,id:102,senaryo:'free_rebook_transfer'},
          {...record,id:103,randevu:null,odenen_tutar:200,kullanici_iade:140,servis_payi:45,platform_komisyonu:15,komisyon_orani:25,durum:'bekliyor'},
          {...record,id:104,randevu:null,odenen_tutar:100,kullanici_iade:100,servis_payi:0,platform_komisyonu:0,durum:'iptal'}]})
      }
      if(path==='/api/appointments'){
        const visit={id:1,service:shop,user:{id:71},status:'Onaylandı',paymentMethod:'card',payment_status:'paid',
          total_price:300,commission_rate:15,commission_amount:0,matchedDate:[{date:'2025-01-01',timeSlot:'10:00-11:00'}]}
        if(id===71)return reply({data:[{...visit,status:'İptal'}]})
        return reply({data:[visit,{...visit,id:2,status:'Araç Hazır',commission_amount:75},
          {...visit,id:3,paymentMethod:'wallet',platform_kredi_servis_tutari:254},
          {...visit,id:4,commission_rate:null},{...visit,id:5,service:{id:33}},
          {...visit,id:6,status:'Tamamlandı',user:{id:71,name:'Deneme sürücüsü'},selected_services:[{serviceName:'Detaylı temizlik',price:300}]}]})
      }
    }
    if(path==='/api/users/me'&&id&&req.method==='GET')return reply({id})
    if(progress && path==='/api/services/11' && req.method==='GET')return reply({data:{id:11,attributes:shop}})
    if(progress && /^\/api\/appointments\/1\/(update-progress|vehicle-received|confirm-completion|report-issue|extend-duration)$/.test(path)){
      let raw=''
      for await(const bytes of req)raw+=bytes
      const body=JSON.parse(raw)
      const type=path.split('/').pop()
      writes.push([type,id,req.method,body])
      if(type==='extend-duration'){
        if(extensionGate)await extensionGate
        if(extensionFailure)return reply({error:{message:'Uzatma reddedildi'}},400)
        visitFlags.estimatedDuration+=body.extraMinutes
        visitFlags.estimatedCompletionTime=new Date(Date.parse(visitFlags.estimatedCompletionTime)+body.extraMinutes*60000).toISOString()
      }else if(type==='report-issue'){
        visitFlags.issueStatus='under_review'
      }else if(type==='update-progress'){
        if(readyFailure)return reply({error:{message:'Hazır kaydedilemedi'}},503)
        status=body.newStatus
        visitFlags.vehicleDelivered=true
      }else if(type==='vehicle-received'){
        if(receiptFailure)return reply({appointment:{id:2,status:'Tamamlama Bekleniyor',vehicleReceivedAt:new Date().toISOString()}})
        status='Tamamlama Bekleniyor'
        visitFlags.vehicleReceivedAt=new Date().toISOString()
      }else{
        if(completionFailure)return reply({error:{message:'Deneme hatası'}},503)
        visitFlags.serviceCompletionConfirmed=true
        if(!owner){
          status='Tamamlandı'
          visitFlags.userCompletionConfirmed=true
        }
      }
      return reply({success:true,appointment:{id:1,status,...visitFlags}})
    }
    if(req.method==='POST'){
      let raw=''
      for await(const bytes of req)raw+=bytes
      const body=JSON.parse(raw)
      if(progress && path==='/api/servis-islem-gecikmeleri'){
        delayReports.push([id,body])
        return reply({success:true})
      }
      writes.push([path,id,body])
      if(actions && /^\/api\/appointments\/1\/(matchDate|accept|reject)$/.test(path)){
        if(path.endsWith('/matchDate')&&!body.data?.force)return reply({error:{message:'Saat dolu',details:{code:'SLOT_CONFLICT'}}},409)
        status=path.endsWith('/reject')?(owner?'Reddedildi':'İptal'):'Onaylandı'
        const appointment={id:1,status,matchedDate:[slot]}
        return reply(path.endsWith('/matchDate')?{data:{appointment}}:{success:true,appointment})
      }
      if(id && path==='/api/hizmet-bekleme'){
        if(refusePost)return reply({error:{message:'Sınır aşıldı.'}},429)
        if(blockedJoin)await blockedJoin
        members[id].add(body.hizmetTuru)
        return reply({ok:true,mesaj:'Listedesiniz.'},201)
      }
      if(id && path==='/api/bolge-bekleme')return reply({ok:true,mesaj:'Bölge kaydınız alındı.'},201)
      if(id && path==='/api/assistant/chat')return reply({success:true,response:'**Yerel yanıt**'})
      errors.push('Unexpected POST '+path)
      return reply({},405)
    }
    if(path==='/api/configs' && configUnavailable)return reply({},503)
    if(path==='/api/configs')return reply({data:[{attributes:{feature_flags:{service_types:Object.fromEntries(types.map(key=>[key,{enabled:true}]))}}}]})
    if(path==='/api/app-config')return reply({features:{paymentMode:'lead_gen'}})
    if(path==='/api/legal-documents'&&!id&&q.get('filters[is_active][$eq]')==='true'){
      const slug=q.get('filters[slug][$eq]')
      if(!slug)errors.push('missing document slug')
      return reply({data:[{id:91,attributes:{slug,title:'Test belgesi',version:'1',effective_date:'2026-01-01',content_md:'Yerel test belgesi'}}]})
    }
    if(path==='/api/home-page-sliders')return reply({data:['Bahara hazır','Yaza hazır'].map((Title,i)=>({id:i+1,attributes:{Title,SubTitle:'Yerel duyuru',Badge:'Kampanya',
      SlideImage:{data:{attributes:{url:origin+'/discount-backgrounds/'+(i+1)+'.webp'}}}}}))})
    if(path==='/api/hizmet-bekleme' && id){
      if(failList)return reply({},503)
      if(blockRead&&id===71)await blockRead
      return reply({data:[...members[id]]})
    }
    if(path==='/api/bolge-bekleme/durum'){
      if(regionUnavailable)return reply({},503)
      if(deny && q.get('il')==='Bursa')return reply({},503)
      return reply({goster:!hideArea&&q.get('il')!=='Ankara'})
    }
    if(path==='/api/services/car-wash')return reply({data:[shop]})
    if(path==='/api/services')return reply({data:[{id:55,name:'Motor Sanayi',address:'İzmir'},shop]})
    if(path==='/api/campaigns')return reply({data:[{id:2,title:'Motor sanayi fırsatı',service_type_filter:'industrial'},{id:3,title:'Motor temizliği',service_type_filter:'car_wash'}]})
    if(path==='/api/wash-home-campaigns/grouped')return reply({data:[{id:'first_wash',type:'first_wash',campaigns:[{id:3,title:'Yeni fırsat',service:shop,applicable_car_wash_services:['motor_yikama']}]}]})
    if(path==='/api/appointments'){
      if(cancellations)return reply({data:[{id:1,service:shop,user:{id},status:'Onaylandı',payment_mode:'online',payment_status:'paid',paymentMethod:'wallet',total_price:300,...visitFlags,
        matchedDate:[slot],createdAt:'2026-01-01T10:00:00Z',category:{name:'Motor bakım'}}]})
      if(progress)return reply({data:[{id:1,service:shop,user:{id:71,name:'Test müşteri'},status,...visitFlags,
        matchedDate:[{date:'2025-01-01',timeSlot:'10:00-11:00'}],createdAt:'2025-01-01T10:00:00Z',category:{name:'Motor bakım'}}]})
      if(q.has('includeArchived'))scopes.push([id,q.get('serviceId')])
      if(actions)return reply({data:[{id:1,service:shop,user:{id:71,name:'Test müşteri'},status,
        matchedDate:[slot],createdAt:'2026-01-01T10:00:00Z',category:{name:'Motor bakım'}}]})
      return reply({data:[
      {id:1,user:{id},service:shop,category:{name:'Motor bakım'},status:'Beklemede'},
      {id:2,user:{id:98},service:shop,category:{name:'Motor yabancı'},status:'Beklemede'},
      {id:3,user:{id},service:{...shop,service_type:'industrial'},category:{name:'Motor tamir'},status:'Beklemede'},
      {id:4,user:{id},service:{...shop,id:44,name:'Harici servis'},category:{name:'Motor dış servis'},status:'Beklemede'},
    ].map(row=>({...row,createdAt:'2026-01-01T10:00:00Z'}))})
    }
    if(path==='/api/vehicles')return reply({data:[{id:4,attributes:{brand:'Motor',model:'B',plate:'TEST'}}]})
    errors.push('Unexpected '+path);return reply({},404)
  }
  await context.addInitScript(()=>{
    if(location.pathname!=='/')localStorage.setItem('tamirhanem-intro-seen','1')
    for(const id of ['guest',71,72]) localStorage.setItem('th-home-tour-'+id,'done')
    navigator.permissions.query=async()=>({state:'denied'})
  })
  await context.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url()),p=u.pathname,path=u.searchParams.get('path'),kind=u.searchParams.get('kind')
    if(u.origin!==origin || (p==='/_next/image'&&!/^\/(?!\/)/.test(u.searchParams.get('url'))))return r.abort()
    if(!p.startsWith('/api/'))return r.continue()
    const id=req.headers().authorization==='Bearer fixture-b'?72:71
    if(earnings && p==='/api/mobil' && req.method()==='GET' && path?.endsWith('/odeme-durumu'))return r.continue()
    if(cancellations && p==='/api/mobil' && req.method()==='POST' && path==='appointments/1/cancel'){
      simulated.push([id,req.postDataJSON()])
      return r.fulfill({json:{success:true,appointment:{id:1,status:'İptal'}}})
    }
    if(earnings && req.method()==='POST' && p==='/api/mobil' && path==='appointments/2/confirm-completion'){
      simulated.push([path,id,req.postDataJSON()])
      return r.fulfill({json:{success:true,appointment:{id:2,status:'Araç Hazır',serviceCompletionConfirmed:simulated.length===2}}})
    }
    if(earnings && p==='/api/mobil' && path?.startsWith('business-settlements/') && req.method()==='GET')return r.continue()
    if(progress && p==='/api/mobil' && /^appointments\/1\/(update-progress|vehicle-received|confirm-completion|report-issue|extend-duration)$/.test(path))return r.continue()
    if(progress && p==='/api/mobil' && path==='servis-islem-gecikmeleri' && req.method()==='POST')return r.continue()
    if(actions && p==='/api/mobil' && /^appointments\/1\/(matchDate|accept|reject)$/.test(path))return r.continue()
    if(['/api/campaigns','/api/user/appointments','/api/user/vehicles','/api/assistant','/api/services/search'].includes(p)
      ||(p==='/api/home'&&['slides','directory','rounds','search'].includes(kind))
      ||(p==='/api/mobil'&&['app-config','service-flags','hizmet-bekleme','bolge-bekleme','bolge-bekleme/durum'].includes(path)))return r.continue()
    if(req.method()!=='GET'){errors.push([req.method(),p,path]);return r.abort()}
    const json=json=>r.fulfill({json})
    if(path==='account')return json({id,services:owner?[shop]:[],service:owner?shop:null})
    if(path==='legal-consent/status')return json({data:{documents:[]}})
    if(path==='services/11')return json({data:process.argv.includes('--timer-retry')
      ?{...shop,phone:'5550100',latitude:38,longitude:27,ProfilePicture:{url:'/fixture.png'}}:shop})
    if(kind==='services')return json({data:[{...shop,district:'Konak',reviewCount:1}]})
    if(kind==='weather')return json({data:null})
    if(p==='/api/categories')return json({success:true,data:[]})
    return json({success:true,data:[]})
  })
  const go=async()=>{await page.goto(origin+'/hizmet-sec');await grid.waitFor()}
  const grid=page.getByRole('region',{name:'Hizmetlerimiz',exact:true})
  const search=page.getByRole('searchbox',{name:'Hizmet ara'})
  const region=page.getByRole('region',{name:'Bölge bekleme listesi'})
  const results=page.getByRole('region',{name:'Hizmet arama sonuçları'})
  const popup=name=>page.getByRole('dialog',{name,exact:true})
  const btn=(name,el=page)=>el.getByRole('button',{name,exact:true})
  const tap=(name,el)=>btn(name,el).click()
  const shot=async name=>{await pause(300);await page.screenshot({path:out+'/'+name+'-'+width+'.png'})}
  const login=async user=>page.evaluate(user=>{
    if(user)localStorage.setItem('th_user',JSON.stringify(user))
    else localStorage.removeItem('th_user')
    window.dispatchEvent(new Event('th-auth'))
  },user)
  const stored=id=>page.evaluate(id=>localStorage.getItem('th-service-type-'+id),id)
  const close=async name=>{await tap('Kapat',popup(name));await popup(name).waitFor({state:'hidden'})}
  const openResult=async name=>{
    await go()
    await search.fill('motor')
    await results.getByRole('link',{name}).click()
  }
  async function roleLinks(){
    await login(userA)
    await openResult(/Motor dış servis/)
    await popup('Randevu detayı #4').waitFor()
    assert.deepEqual(scopes.at(-1),[71,null])
    await shot('customer-appointment')
    await openResult(/Motor temizliği/)
    await page.waitForURL(origin+'/oto-yikama')
    await page.getByRole('region',{name:'Flaş İndirimler'}).waitFor()
    owner=true
    await login(userB)
    await page.waitForURL(origin+'/isletmem')
    await openResult(/Motor dış servis/)
    await page.waitForURL(origin+'/profilim/randevular')
    await page.locator('#appointment-1').waitFor()
    assert.deepEqual(scopes.at(-1),[72,'11'])
    assert.equal(await page.locator('#appointment-4').count(),0)
    assert.equal(await page.locator('dialog[open]').count(),0)
    assert.doesNotMatch(await page.locator('main').innerText(),/Harici servis/)
    await openResult(/Motor bakım/)
    await popup('Randevu detayı #1').waitFor()
    await shot('owner-appointment')
    for(const flags of [['car_wash'],['industrial','all']]){
      types=flags
      await openResult(/Motor temizliği/)
      await page.waitForURL(origin+'/isletmem')
      await page.getByRole('heading',{name:shop.name,exact:true}).waitFor()
    }
    assert.deepEqual(writes,[])
    assert.deepEqual(errors,[])
    console.log(width,'PASS customer appointment, owner scope, excluded external appointment, customer and owner campaign links, no writes')
  }
  try{
    if(cancellations){
      const at=minutes=>new Date(Date.parse('2030-04-02T10:00:00+03:00')-minutes*60000)
      await page.addInitScript(user=>localStorage.setItem('th_user',JSON.stringify(user)),userA)
      page.on('dialog',d=>d.accept())
      const summary=page.getByText('Randevuyu iptal et',{exact:true})
      const choice=page.locator('[name=cancelChoice]')
      const open=async(minutes,flags={})=>{
        visitFlags=flags
        await page.clock.setFixedTime(at(minutes))
        await page.goto(origin+'/profilim/randevular?appointmentId=1')
        if(minutes<=180){
          await page.getByText('Katılamayacağım · İptal ve telafi').waitFor()
          assert.equal(await summary.count(),0)
          return
        }
        await summary.click()
        await page.locator('[name=cancelReasonKey]').selectOption('plans_changed')
      }
      const send=async(expected)=>{
        const count=simulated.length
        if(expected)await choice.selectOption(expected)
        else assert.equal(await choice.count(),0)
        await page.getByRole('button',{name:'İptali onayla'}).click()
        for(let i=0;i<50&&simulated.length===count;i++)await pause(50)
        assert.equal(simulated.length,count+1)
        const [id,body]=simulated[count]
        assert.equal(id,71)
        assert.equal(body.cancelReasonKey,'plans_changed')
        assert.equal(body.cancelChoice,expected)
      }
      await open(1440)
      await page.getByText('Tahmini iade: 300,00 ₺ (%100)').waitFor()
      await send()
      await open(360,{payment_provider:'NOMUPAY_SGATE'})
      assert.match(await choice.innerText(),/Karta 210,00 ₺/)
      await choice.selectOption('card_refund')
      await choice.scrollIntoViewIfNeeded()
      await shot('cancel-card')
      await send('card_refund')
      await open(361)
      await choice.selectOption('wallet_refund')
      const sent=simulated.length
      await page.clock.setFixedTime(at(359))
      await page.getByRole('button',{name:'İptali onayla'}).click()
      await page.getByText('Tahmini iade: 150,00 ₺ (%50)').waitFor()
      assert.equal(await choice.inputValue(),'')
      assert.equal(simulated.length,sent)
      await open(359)
      assert.match(await choice.innerText(),/Cüzdana 150,00 ₺/)
      await send('wallet_refund')
      await open(181)
      await send('free_rebooking')
      await open(180)
      await open(350,{isNoShowReplacement:true})
      await page.getByText(/telafi hakkınız kullanılmış sayılır/).waitFor()
      await send()
      await open(350,{payment_mode:'lead_gen'})
      await page.getByText(/iade edilecek bir ödeme bulunmuyor/).waitFor()
      assert.equal(await choice.count(),0)
      const lateCancel={status:'İptal',cancelledBy:'user',cancelChoice:'free_rebooking',refund_status:'unavailable',refundPercentage:0,free_rebook_deadline:'2030-04-08T07:00:00Z'}
      for(const used of [false,true]){
        visitFlags={...lateCancel,free_rebook_used:used}
        await page.goto(origin+'/profilim/randevular?appointmentId=1')
        const detail=page.getByRole('dialog').filter({hasText:'Randevu detayı #1'})
        await detail.getByText('İptal',{exact:true}).waitFor()
        const link=detail.getByRole('link',{name:'Ücretsiz Yeniden Randevu Al'})
        if(used)assert.equal(await link.count(),0)
        else {
          assert.equal(await link.getAttribute('href'),'/randevu?serviceId=11&telafi=1')
          await link.scrollIntoViewIfNeeded()
          await shot('cancel-rebook')
        }
        assert.equal(await detail.getByText(/Başka Servisten Al|iade talebi/i).count(),0)
      }
      assert.deepEqual(errors,[])
      console.log(width,'PASS cancellation preview, card, wallet, free rebooking, attendance, replacement and offline')
      return
    }
    if(earnings){
      owner=true
      await page.addInitScript(user=>{if(location.pathname==='/isletmem')localStorage.setItem('th_user',JSON.stringify(user))},userB)
      await page.goto(origin+'/isletmem?bolum=kazanc')
      const pending=page.getByRole('heading',{name:'Bekleyen Hakediş'})
      const refresh=btn('Kazançları yenile')
      await page.getByText('Ödeme ayarları kontrol ediliyor…').waitFor()
      assert.equal(await pending.count(),0)
      releaseConfig()
      await page.getByText(/Ödeme ayarları doğrulanamadı/).waitFor()
      for(const mode of ['unknown','lead_gen']){
        paymentMode=mode
        const read=page.waitForResponse(res=>new URL(res.url()).searchParams.get('path')==='app-config')
        await refresh.click()
        await read
        await page.getByText(mode==='lead_gen'?/Komisyon ve hesaplaşma takibi şu anda kapalı/:/Ödeme ayarları doğrulanamadı/).waitFor()
        assert.equal(await pending.count(),0)
      }
      assert.equal(settlements,0)
      paymentMode='enabled'
      await refresh.click()
      await pending.waitFor()
      const cards=page.locator('section').filter({has:pending}).last().locator('article')
      await cards.nth(3).waitFor()
      assert.equal(await cards.count(),4)
      for(const [i,net] of [255,225,254,270].entries())assert.match(await cards.nth(i).innerText(),new RegExp(net+',00'))
      assert.equal(await btn('Tamamla',cards.first()).count(),0)
      await btn('Tamamla',cards.nth(1)).waitFor()
      const paid=page.locator('[data-settlement="100"]')
      await paid.waitFor()
      assert.match(await paid.innerText(),/255,00/)
      assert.equal(await page.locator('[data-settlement]').count(),3)
      const ledger=page.locator('section').filter({has:page.getByRole('heading',{name:'Mali Hesaplaşmalar'})}).last()
      assert.match(await ledger.innerText(),/Toplam Hakediş: .*300,00/)
      assert.match(await ledger.innerText(),/İade: .*240,00/)
      assert.match(await ledger.innerText(),/Aktarım Bekleyen: .*45,00/)
      assert.match(await ledger.innerText(),/Platform komisyonu: .*60,00/)
      const partial=page.locator('[data-settlement="103"]')
      assert.match(await partial.innerText(),/140,00/)
      for(const label of ['Ödeme durumu','Randevuyu aç'])assert.ok(await btn(label,partial).isDisabled())
      assert.equal(await paid.getByRole('link',{name:'Randevuyu aç'}).getAttribute('href'),'/profilim/randevular?appointmentId=6')
      await tap('Detayları gör',paid)
      await paid.getByText(/Detaylı temizlik · 300,00/).waitFor()
      await tap('Ödeme durumu',paid)
      const sheet=popup('Ödeme Durumu')
      await sheet.getByText('Ödeme bilgisi doğrulanamadı.').waitFor()
      assert.equal(await page.getByText('Yanlış rol içeriği').count(),0)
      await tap('Tekrar dene',sheet)
      await sheet.getByText('İşletmeye aktarıldı').waitFor()
      await sheet.getByText('Ödeme aktarıldı',{exact:true}).waitFor()
      await shot('linked-payment')
      await sheet.getByLabel('Kapat',{exact:true}).click()
      await tap('Ödeme durumu',cards.first())
      await sheet.getByText('İşletmeye aktarıldı').waitFor()
      await sheet.getByText('Kapat',{exact:true}).click()
      assert.deepEqual(paymentReads, [6,6,1].map(n=>[72,'/api/appointments/'+n+'/odeme-durumu','servis']))
      console.log(width,'PASS payment role mismatch, retry, linked and missing visits, partial/full refunds, transfer excluded')
      await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}))
      await shot('earnings')
      await paid.scrollIntoViewIfNeeded()
      await pause(400)
      await shot('settlement')
      page.once('dialog',dialog=>dialog.accept())
      await tap('Tamamla',cards.nth(1))
      await page.getByText(/Tamamlama yanıtı doğrulanamadı/).waitFor()
      await btn('Tamamla',cards.nth(1)).waitFor()
      assert.equal(await btn('Müşteriye hatırlat',cards.nth(1)).count(),0)
      page.once('dialog',dialog=>dialog.accept())
      await tap('Tamamla',cards.nth(1))
      await tap('Müşteriye hatırlat',cards.nth(1))
      await tap('Vazgeç',page.getByRole('dialog'))
      assert.deepEqual(simulated,Array(2).fill(['appointments/2/confirm-completion',72,{}]))
      console.log(width,'PASS intercepted false and confirmed completion responses, reminder cancelled')
      paymentMode='lead_gen'
      await refresh.click()
      await pending.waitFor({state:'detached'})
      await page.getByText(/Komisyon ve hesaplaşma takibi şu anda kapalı/).waitFor()
      assert.equal(await paid.count(),0)
      owner=false
      await page.addInitScript(user=>{if(location.pathname==='/profilim/randevular')localStorage.setItem('th_user',JSON.stringify(user))},userA)
      await page.goto(origin+'/profilim/randevular?appointmentId=1')
      await tap('Ödeme ve iade detayı',popup('Randevu detayı #1'))
      const refund=popup('Ödeme ve İade')
      await refund.getByText('Kısmi iade',{exact:true}).waitFor()
      assert.match(await refund.innerText(),/150,00/)
      assert.match(await refund.innerText(),/İade edildi/)
      assert.doesNotMatch(await refund.innerText(),/İşletmeye aktarıldı|Hakedişiniz|Platform komisyonu/)
      assert.deepEqual(paymentReads.at(-1),[71,'/api/appointments/1/odeme-durumu','musteri'])
      await shot('customer-refund')
      console.log(width,'PASS customer refund view, 150 TL, no owner breakdown')
      assert.deepEqual(writes,[])
      assert.deepEqual(errors,[])
      console.log(width,'PASS delayed/503/unknown/lead_gen/enabled, 255/225/254/270, service scope, settlement and completion gate, no writes')
      return
    }
    if(progress){
      await go()
      const detail=popup('Randevu detayı #1')
      const receipt=detail.getByText('Aracımı teslim aldım',{exact:true})
      const open=async(business,next,flags={})=>{
        owner=business
        status=next
        visitFlags=flags
        await login(owner?userB:userA)
        await page.goto(origin+'/profilim/randevular?appointmentId=1')
        await detail.waitFor()
      }
      page.on('dialog',d=>d.accept())
      if(process.argv.includes('--timer-retry')){
        const end=Date.now()+60000
        const timed={serviceStartedAt:new Date(end-30*60000).toISOString(),estimatedDuration:30,estimatedCompletionTime:new Date(end).toISOString()}
        const wake=async()=>{
          await page.evaluate(value=>{
            Date.now=()=>value
            for(let i=0;i<3;i++)window.dispatchEvent(new Event('focus'))
          },end+1)
          await pause(350)
        }
        await open(true,'İşlem Başladı',{...timed})
        readyFailure=true
        await wake()
        await detail.getByText(/Otomatik araç hazır bildirimi doğrulanamadı/).waitFor()
        assert.equal(writes.length,1)
        await wake()
        assert.equal(writes.length,1)
        readyFailure=false
        await tap('Kapat',detail)
        await tap('Yenile')
        await btn('Teslim ettim',page.locator('#appointment-1')).waitFor()
        assert.deepEqual(writes.map(w=>w[0]),['update-progress','update-progress'])
        await open(true,'İşlem Başladı',{...timed})
        extensionFailure=true
        await detail.getByText('Süre uzat',{exact:true}).click()
        await tap('Süreyi uzat',detail)
        await detail.getByText('Uzatma reddedildi',{exact:true}).waitFor()
        await wake()
        await btn('Teslim ettim',detail).waitFor()
        assert.deepEqual(writes.slice(2).map(w=>w[0]),['extend-duration','update-progress'])
        status='İşlem Başladı'
        visitFlags={...timed}
        await page.goto(origin+'/isletmem')
        await page.getByRole('heading',{name:shop.name,exact:true}).waitFor()
        await page.getByRole('region',{name:'Şimdi yapılacaklar'}).waitFor()
        await page.waitForLoadState('networkidle')
        await wake()
        await wake()
        assert.deepEqual(writes.slice(4),[['update-progress',72,'PUT',{newStatus:'Araç Hazır'}]])
        extensionFailure=false
        const nextEnd=Date.now()+90000
        await open(true,'İşlem Başladı',{serviceStartedAt:new Date(nextEnd-30*60000).toISOString(),estimatedDuration:30,estimatedCompletionTime:new Date(nextEnd).toISOString()})
        const panel=await context.newPage()
        panel.on('pageerror',e=>errors.push(e.message))
        await panel.goto(origin+'/isletmem')
        await panel.getByRole('heading',{name:shop.name,exact:true}).waitFor()
        await panel.getByRole('region',{name:'Şimdi yapılacaklar'}).waitFor()
        await panel.waitForLoadState('networkidle')
        assert.ok(await panel.evaluate(()=>!!navigator.locks))
        extensionGate=new Promise(resolve=>{finishExtension=resolve})
        await detail.getByText('Süre uzat',{exact:true}).click()
        await tap('Süreyi uzat',detail)
        for(let i=0;i<100 && writes.length<6;i++)await pause(25)
        assert.equal(writes[5][0],'extend-duration')
        const advance=(tab,t)=>tab.evaluate(ms=>{
          Date.now=()=>ms
          window.dispatchEvent(new Event('focus'))
        },t)
        await advance(panel,nextEnd+100)
        await panel.waitForFunction(async()=> (await navigator.locks.query()).pending.some(lock=>lock.name==='th-visit-11-1'),null,{timeout:5000})
        assert.equal(writes.length,6)
        finishExtension()
        await Promise.all([panel,page].map(tab=>tab.waitForLoadState('networkidle')))
        await pause(400)
        assert.equal(writes.length,6)
        assert.equal(status,'İşlem Başladı')
        await Promise.all([panel,page].map(tab=>advance(tab,nextEnd+30*60000+1)))
        await btn('Teslim ettim',detail).waitFor()
        await pause(400)
        assert.deepEqual(writes.slice(6),[['update-progress',72,'PUT',{newStatus:'Araç Hazır'}]])
        console.log(width,'PASS two tabs: panel waited on extension, stale deadline skipped, only one ready PUT')
        assert.deepEqual(errors,[])
        console.log(width,'PASS auto-ready failed, no focus storm, verified refresh retry, failed extension resumes, embedded single PUT')
        return
      }
      await open(true,'Onaylandı')
      await detail.getByText('İşleme başla',{exact:true}).click()
      await tap('30 dk sonra hazır',detail)
      await tap('Araç hazır',detail)
      await tap('Teslim ettim',detail)
      await btn('Hatırlat',detail).waitFor()
      assert.deepEqual(writes,[
        ['update-progress',72,'PUT',{newStatus:'İşlem Başladı',estimatedDuration:30}],
        ['update-progress',72,'PUT',{newStatus:'Araç Hazır'}],
        ['confirm-completion',72,'POST',{}],
      ])
      await open(false,'Araç Hazır')
      await receipt.click()
      await shot('receipt-options')
      assert.equal(writes.length,3)
      await tap('Daha sonra karar vereceğim',detail)
      await detail.getByText('Tamamlama Bekleniyor',{exact:true}).waitFor()
      assert.deepEqual(writes[3],['vehicle-received',71,'POST',{}])
      await open(false,'Araç Hazır')
      await receipt.click()
      await tap('Sorun bildir',detail)
      await detail.locator('details[open] textarea').first().waitFor()
      assert.deepEqual(writes.slice(4),[['vehicle-received',71,'POST',{}]])
      await open(false,'Araç Hazır')
      await receipt.click()
      receiptFailure=true
      await tap('Tamamla',detail)
      await detail.getByText(/değişikliği doğrulanamadı/).waitFor()
      assert.deepEqual(writes.slice(5),[['vehicle-received',71,'POST',{}]])
      receiptFailure=false
      completionFailure=true
      await open(false,'Araç Hazır')
      await receipt.click()
      await tap('Tamamla',detail)
      await detail.getByText(/Teslim kaydedildi/).waitFor()
      assert.equal(status,'Tamamlama Bekleniyor')
      assert.deepEqual(writes.slice(6),[['vehicle-received',71,'POST',{}],['confirm-completion',71,'POST',{}]])
      completionFailure=false
      await tap('Tamamla',detail)
      await detail.waitFor({state:'hidden'})
      assert.equal(status,'Tamamlandı')
      assert.deepEqual(writes.slice(8),[['confirm-completion',71,'POST',{}]])
      await open(false,'Araç Hazır')
      await receipt.click()
      await tap('Tamamla',detail)
      await detail.waitFor({state:'hidden'})
      assert.equal(status,'Tamamlandı')
      assert.deepEqual(writes.slice(9),[['vehicle-received',71,'POST',{}],['confirm-completion',71,'POST',{}]])
      await open(false,'Tamamlama Bekleniyor',{issueReportedAt:'2026-01-01T10:00:00Z'})
      assert.equal(await btn('Tamamla',detail).count(),0)
      assert.deepEqual(delayReports,[[72,{data:{appointmentId:1}}]])
      await open(false,'Tamamlama Bekleniyor',{vehicleReceivedAt:new Date().toISOString()})
      await detail.getByText('Sorun bildir',{exact:true}).click()
      const description=detail.locator('textarea[name=description]')
      await description.fill('     kısa açıklama     ')
      assert.ok(await btn('Bildirimi gönder',detail).isDisabled())
      const report='İşletme farklı bir ödeme yöntemi önerdi.'
      await description.fill('  '+report+'  ')
      await detail.locator('input[name=offPlatform]').check()
      await detail.getByText(/uyum incelemesi/).waitFor()
      await shot('issue-form')
      await tap('Bildirimi gönder',detail)
      await description.waitFor({state:'hidden'})
      assert.deepEqual(writes.slice(11),[['report-issue',71,'POST',{description:report,disputeType:'off_platform_payment',offPlatformPaymentSuggested:true}]])
      assert.equal(await btn('Tamamla',detail).count(),0)
      const end=Date.now()+60000
      await open(true,'İşlem Başladı',{serviceStartedAt:new Date(end-30*60000).toISOString(),estimatedDuration:30,estimatedCompletionTime:new Date(end).toISOString()})
      await detail.getByText('Süre uzat',{exact:true}).click()
      const minutes=detail.getByLabel('Ek süre (dakika)')
      for(const bad of ['4','451','5.5']){
        await minutes.fill(bad)
        assert.ok(await btn('Süreyi uzat',detail).isDisabled())
      }
      await tap('+45 dk',detail)
      assert.equal(await minutes.inputValue(),'45')
      await minutes.fill('17')
      await detail.getByText(/Tahmini bitiş .*→/).waitFor()
      await shot('extension')
      extensionGate=new Promise(resolve=>{finishExtension=resolve})
      await tap('Süreyi uzat',detail)
      for(let i=0;i<100&&writes.length<13;i++)await pause(20)
      assert.deepEqual(writes.slice(12),[['extend-duration',72,'POST',{extraMinutes:17}]])
      const tick=ms=>page.evaluate(t=>{
        Date.now=()=>t
        window.dispatchEvent(new Event('focus'))
      },ms)
      await tick(end+1000)
      await pause(300)
      assert.equal(writes.length,13)
      finishExtension()
      await page.waitForFunction(()=>!document.querySelector('button[aria-busy=true]'))
      await btn('Süreyi uzat',detail).waitFor()
      await page.waitForFunction(()=>!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Süreyi uzat')?.disabled)
      await tick(end+16*60000)
      await pause(300)
      assert.equal(writes.length,13)
      await tick(end+17*60000+1)
      await btn('Teslim ettim',detail).waitFor()
      await tick(end+18*60000)
      await pause(200)
      assert.deepEqual(writes.slice(13),[['update-progress',72,'PUT',{newStatus:'Araç Hazır'}]])
      console.log(width,'PASS issue validation and body, +45/custom limits, delayed extension, exactly one auto-ready after new deadline')
      assert.deepEqual(errors,[])
      console.log(width,'PASS start, ready, service confirmation, later, issue form, wrong receipt, partial retry, completion and issue lock')
      return
    }
    if(actions){
      await go()
      const prompts=[]
      page.on('dialog',async d=>{
        prompts.push(d.message())
        if(d.message().includes('dolu işaretlensin'))await d.dismiss()
        else await d.accept()
      })
      const open=async(business,next)=>{
        owner=business
        status=next
        await login(owner?userB:userA)
        await page.goto(origin+'/profilim/randevular?appointmentId=1')
        await popup('Randevu detayı #1').waitFor()
      }
      const detail=popup('Randevu detayı #1')
      const done=async()=>{
        await btn('Onayla',detail).waitFor({state:'hidden'})
        await page.waitForFunction(()=>!new URL(location.href).searchParams.has('appointmentId'))
      }
      await open(true,'Beklemede')
      await shot('service-pending')
      await tap('Onayla',detail)
      await done()
      assert.deepEqual(writes,[
        ['/api/appointments/1/matchDate',72,{data:{matchedDate:[slot]}}],
        ['/api/appointments/1/matchDate',72,{data:{matchedDate:[slot],force:true}}],
      ])
      assert.match(prompts[1],/devam etmek/)
      assert.match(prompts[2],/dolu işaretlensin/)
      await open(true,'Tarih Belirlendi')
      await detail.getByText(/Müşterinin onayı bekleniyor/).waitFor()
      assert.equal(await btn('Reddet',detail).count(),0)
      await open(true,'Beklemede')
      await tap('Reddet',detail)
      await done()
      assert.deepEqual(writes.at(-1),['/api/appointments/1/reject',72,{}])
      await open(false,'Tarih Belirlendi')
      await shot('customer-proposal')
      await tap('Onayla',detail)
      await done()
      assert.deepEqual(writes.at(-1),['/api/appointments/1/accept',71,{}])
      await open(false,'Tarih Belirlendi')
      await detail.getByText('Reddet',{exact:true}).click()
      await tap('Evet, Reddet',detail)
      await done()
      assert.deepEqual(writes.at(-1),['/api/appointments/1/reject',71,{}])
      assert.equal(writes.length,5)
      assert.deepEqual(errors,[])
      console.log(width,'PASS owner slot conflict, forced approval, declined closure, pending rejection, proposal lock, customer accept/reject')
      return
    }
    if(process.argv.includes('--role-links')){
      await go()
      hideArea=true
      return await roleLinks()
    }
    await page.goto(origin+'/')
    await tap('Geç',popup('TamirHanem tanıtımı'))
    await page.waitForURL(origin+'/hizmet-sec')
    await grid.waitFor()
    await page.getByText('Bahara hazır',{exact:true}).waitFor()
    await shot('guest')
    assert.equal(await grid.getByRole('button').count(),6)
    const lower=await grid.getByRole('button').last().boundingBox()
    assert.ok(lower.y+lower.height<=page.viewportSize().height-56,JSON.stringify(lower))
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await tap('2. duyuru')
    await page.getByText('Yaza hazır',{exact:true}).waitFor()
    await tap('Oto Sanayi · Yakında',grid)
    await tap('Haber Almak İçin Giriş Yapın',popup('Oto Sanayi'))
    const card=page.locator('[data-modal-card]')
    await card.waitFor()
    await tap('Kapat',card)
    await card.waitFor({state:'hidden'})
    await search.fill('motor')
    await results.getByText('Motor Yıkama',{exact:true}).waitFor()
    await pause(450)
    assert.equal(calls.filter(([p])=>['/api/appointments','/api/vehicles','/api/hizmet-bekleme','/api/services/car-wash'].includes(p)).length,0)
    assert.equal(writes.length,0)
    await search.fill('Yol Yardım')
    await results.getByRole('button',{name:/Yol Yardım/}).click()
    await close('Yol Yardım')
    assert.equal(await stored(0),null)
    await search.fill('')
    await tap('Asistan')
    const assistant=popup('TamirHanem Asistan')
    await assistant.getByRole('textbox',{name:'Mesajınız'}).fill('Test')
    await tap('Gönder',assistant)
    await popup('Giriş Yapmanız Gerekiyor').waitFor()
    await tap('İptal',assistant)
    await tap('Kapat',assistant)
    assert.equal(writes.length,0)
    await login(userA)
    await grid.waitFor()
    await tap('Sigorta · Yakında',grid)
    assert.ok(await btn('Listedesiniz ✓',popup('Sigorta / Kasko')).isDisabled())
    await close('Sigorta / Kasko')
    failList=true
    await tap('Yol Yardım · Yakında',grid)
    const wait=popup('Yol Yardım')
    await btn('Tekrar dene',wait).waitFor()
    failList=false
    await tap('Tekrar dene',wait)
    const join=btn('Açılınca Bana Haber Ver',wait)
    refusePost=true
    await join.click()
    await wait.getByText('Sınır aşıldı.').waitFor()
    refusePost=false
    blockedJoin=new Promise(resolve=>{finishJoin=resolve})
    await join.evaluate(el=>{el.click();el.click()})
    for(let i=0;i<100&&writes.length<2;i++)await pause(30)
    assert.equal(writes.length,2)
    await close('Yol Yardım')
    await tap('Yol Yardım · Yakında',grid)
    await wait.waitFor()
    await pause(450)
    assert.equal(await join.count(),0,'pending registration must not offer a second POST')
    finishJoin()
    blockedJoin=null
    await btn('Listedesiniz ✓',wait).waitFor()
    assert.equal(writes.length,2)
    assert.deepEqual(writes[1],['/api/hizmet-bekleme',71,{hizmetTuru:'roadside'}])
    await shot('joined')
    const box=await wait.boundingBox()
    assert.ok(Math.abs(box.y*2+box.height-page.viewportSize().height)<3,JSON.stringify(box))
    await close('Yol Yardım')
    await tap('Yol Yardım · Yakında',grid)
    await btn('Listedesiniz ✓',wait).waitFor()
    await close('Yol Yardım')
    await tap('Oto Sanayi · Yakında',grid)
    await btn('Açılınca Bana Haber Ver',popup('Oto Sanayi')).waitFor()
    types.push('industrial')
    await tap('Açılınca Bana Haber Ver',popup('Oto Sanayi'))
    await popup('Oto Sanayi').getByText(/artık açık/).waitFor()
    assert.equal(writes.length,2)
    await close('Oto Sanayi')
    types=['car_wash']
    await search.fill('motor')
    await results.getByText('Motor bakım',{exact:true}).waitFor()
    await results.getByText('Motor B',{exact:true}).waitFor()
    await results.getByText('Yeni fırsat',{exact:true}).waitFor()
    assert.doesNotMatch(await results.innerText(),/Motor yabancı|Motor tamir|Motor Sanayi|Motor sanayi fırsatı/)
    assert.equal(await results.getByRole('link',{name:/Motor bakım/}).getAttribute('href'),'/profilim/randevular?appointmentId=1')
    assert.equal(await results.getByRole('link',{name:/Motor B/}).getAttribute('href'),'/profilim/araclar')
    assert.equal(await results.getByRole('link',{name:/Motor temizliği/}).getAttribute('href'),'/oto-yikama')
    await shot('search')
    await search.fill('')
    await tap('Asistan')
    const message=assistant.getByRole('textbox',{name:'Mesajınız'})
    await message.fill('Yerel deneme')
    await tap('Gönder',assistant)
    await shot('consent')
    await tap('Vazgeç',assistant)
    assert.equal(writes.length,2)
    await tap('Gönder',assistant)
    await tap('Kabul Ediyorum',assistant)
    await assistant.getByText('Yerel yanıt',{exact:true}).waitFor()
    await shot('assistant')
    assert.deepEqual(writes[2],['/api/assistant/chat',71,{text:'Yerel deneme',media:[]}])
    await tap('Kapat',assistant)
    const n=calls.filter(([p])=>p==='/api/hizmet-bekleme').length
    blockRead=new Promise(r=>{release=r})
    await tap('Yol Yardım · Yakında',grid)
    for(let i=0;i<100&&calls.filter(([p])=>p==='/api/hizmet-bekleme').length===n;i++)await pause(30)
    assert.ok(calls.filter(([p])=>p==='/api/hizmet-bekleme').length>n)
    await login(userB)
    await wait.waitFor({state:'hidden'})
    release();blockRead=null
    await grid.waitFor()
    await tap('Yol Yardım · Yakında',grid)
    await join.waitFor()
    await close('Yol Yardım')
    configUnavailable=true
    await tap('Oto Yıkama · Aktif',grid)
    await page.getByText(/Hizmet durumu doğrulanamadı/).waitFor()
    assert.equal(await stored(72),null)
    configUnavailable=false
    types=[]
    await tap('Oto Yıkama · Aktif',grid)
    await popup('Oto Yıkama').waitFor()
    await close('Oto Yıkama')
    assert.equal(await stored(72),null)
    await search.fill('motor')
    await results.getByText('Yeni fırsat',{exact:true}).waitFor()
    await results.locator('a[href="/servis-ara/11"]').waitFor()
    await results.getByText('Motor bakım',{exact:true}).waitFor()
    assert.doesNotMatch(await results.innerText(),/Motor yabancı|Motor tamir|Motor Sanayi/)
    await results.getByRole('button',{name:/Motor Yıkama.*Yakında/}).click()
    await close('Oto Yıkama')
    await search.fill('')
    types=['car_wash']
    await tap('Oto Yıkama · Yakında',grid)
    await page.waitForURL(origin+'/oto-yikama')
    assert.equal(await stored(72),'car_wash')
    assert.equal(await stored(71),null)
    const welcome=popup('Bölge duyurusu')
    await welcome.waitFor()
    await shot('welcome')
    await tap('Bölgemi seç',welcome)
    const city=region.getByLabel('İl',{exact:true}),district=region.getByLabel('İlçe',{exact:true})
    await city.selectOption('Ankara')
    await region.getByText(/bekleme listesi kapalı/).waitFor()
    deny=true
    await city.selectOption('Bursa')
    await btn('Tekrar dene',region).waitFor()
    deny=false
    await tap('Tekrar dene',region)
    await district.fill('!123')
    await tap('Eklendiğinde Haber Ver',region)
    await region.getByText(/Geçerli bir il/).waitFor()
    assert.equal(writes.length,3)
    await city.selectOption('İzmir')
    await district.fill(' Konak ')
    await tap('Eklendiğinde Haber Ver',region)
    await btn('Listedesiniz ✓',region).waitFor()
    assert.deepEqual(writes[3],['/api/bolge-bekleme',72,{il:'İzmir',ilce:'Konak'}])
    await region.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    await shot('region')
    await page.reload()
    await btn('Listedesiniz ✓',region).waitFor()
    await pause(1200)
    assert.equal(await welcome.count(),0)
    await city.selectOption('Bursa')
    await district.fill('Osmangazi')
    await tap('Eklendiğinde Haber Ver',region)
    await btn('Listedesiniz ✓',region).waitFor()
    assert.deepEqual(writes[4],['/api/bolge-bekleme',72,{il:'Bursa',ilce:'Osmangazi'}])
    await go()
    types=['industrial','insurance']
    await page.reload()
    await grid.waitFor()
    await search.fill('motor')
    await results.getByText('Motor tamir',{exact:true}).waitFor()
    await results.getByText('Motor Sanayi',{exact:true}).waitFor()
    assert.doesNotMatch(await results.innerText(),/Motor yabancı/)
    await results.getByRole('button',{name:/Motor Yıkama/}).click()
    await popup('Oto Yıkama').waitFor()
    await close('Oto Yıkama')
    assert.equal(await stored(72),'car_wash')
    await search.fill('sanayi')
    await results.getByRole('button',{name:/Oto Sanayi/}).click()
    await page.waitForURL(origin+'/oto-yikama')
    assert.equal(await stored(72),'industrial')
    types=['car_wash']
    await go()
    await search.fill('vakum')
    await results.getByRole('button',{name:'İç Temizlik'}).click()
    await page.waitForURL(origin+'/servis-ara?tip=car_wash&hizmet=ic_temizlik')
    assert.equal(await stored(72),'car_wash')
    assert.equal(writes.length,5)
    for(const [key,label] of [['roadside','Yol Yardım'],['car_rental','Araç Kiralama'],['insurance','Sigorta'],['all','Tüm Hizmetler']]){
      types=[key]
      await go()
      await tap(label+' · Aktif',grid)
      await page.waitForURL(origin+'/oto-yikama')
      assert.equal(await stored(72),key)
    }
    types=['car_wash']
    await page.goto(origin+'/profilim')
    await page.getByRole('link',{name:'Yakında açılacak hizmetler',exact:true}).click()
    await page.waitForURL(origin+'/hizmet-sec')
    await grid.waitFor()
    await page.goto(origin+'/asistan')
    await page.getByRole('heading',{name:'TamirHanem Asistan'}).waitFor()
    await btn('Görsel ekle').waitFor()
    await page.getByRole('textbox',{name:'Mesajınız'}).fill('Tam ekran deneme')
    await tap('Gönder')
    await popup('Asistan ve Yapay Zekâ').waitFor()
    await tap('Vazgeç')
    assert.equal(writes.length,5)
    assert.equal(await page.getByRole('textbox',{name:'Mesajınız'}).inputValue(),'Tam ekran deneme')
    await login(userA)
    await page.waitForFunction(()=>document.querySelector('textarea[aria-label="Mesajınız"]')?.value==='')
    await page.getByRole('textbox',{name:'Mesajınız'}).fill('Tam ekran deneme')
    const picker=page.locator('input[type=file][multiple]').first()
    const imageData=await page.evaluate(()=>{
      const canvas=document.createElement('canvas')
      canvas.width=4
      canvas.height=4
      const Original=window.Image
      window.held=[]
      window.Image=class extends Original{
        set src(url){
          if(url.startsWith('blob:'))window.held.push(()=>{super.src=url})
          else super.src=url
        }
      }
      return canvas.toDataURL().split(',')[1]
    })
    const file=name=>({name,mimeType:'image/png',buffer:Buffer.from(imageData,'base64')})
    const releaseImages=()=>page.evaluate(()=>window.held.splice(0).forEach(start=>start()))
    await picker.setInputFiles(file('ilk.png'))
    await page.waitForFunction(()=>window.held.length===1)
    assert.ok(await btn('Gönder').isDisabled(),'send must wait for image conversion')
    assert.ok(await btn('Görsel ekle').isDisabled())
    await page.getByRole('textbox',{name:'Mesajınız'}).press('Enter')
    await releaseImages()
    const remove=btn('Görseli kaldır')
    await remove.first().waitFor()
    await picker.setInputFiles([file('ikinci.png'),file('üçüncü.png')])
    await page.waitForFunction(()=>window.held.length===2)
    assert.ok(await remove.first().isDisabled())
    await releaseImages()
    await remove.nth(2).waitFor()
    await btn('Araçlarımı göster').evaluate(el=>el.click())
    await remove.nth(1).evaluate(el=>el.click())
    await pause(450)
    assert.equal(writes.length,5)
    await page.getByRole('textbox',{name:'Mesajınız'}).fill('Tam ekran deneme')
    await picker.setInputFiles({...file('bozuk.png'),buffer:Buffer.from('invalid')})
    await page.waitForFunction(()=>window.held.length===1)
    await releaseImages()
    await page.getByText('Medya seçilirken bir hata oluştu.').waitFor()
    assert.equal(await remove.count(),2)
    await tap('Gönder')
    await page.getByText('Yerel yanıt',{exact:true}).waitFor()
    const [endpoint,caller,body]=writes[5]
    assert.deepEqual([endpoint,caller,body.text,body.media.map(m=>m.name)],['/api/assistant/chat',71,'Tam ekran deneme',['ilk.png','üçüncü.png']])
    assert.ok(body.media.every(m=>m.data.startsWith('data:image/jpeg;base64,')))
    await picker.setInputFiles(file('eski.png'))
    await page.waitForFunction(()=>window.held.length===1)
    await login(null)
    await releaseImages()
    await page.getByText('Yerel yanıt',{exact:true}).waitFor({state:'hidden'})
    await pause(250)
    assert.equal(await remove.count(),0)
    console.log(width,'PASS held conversion, Enter, multiple images, removal, JPEG payload and logout')
    await page.goto(origin+'/oto-yikama')
    await tap('Bölgemi seç',welcome)
    await city.selectOption('İzmir')
    await tap('Haber almak için giriş yapın',region)
    await card.waitFor()
    assert.equal(writes.length,6)
    regionUnavailable=true
    const failedRegion=page.waitForResponse(response=>{
      const url=new URL(response.url())
      return url.searchParams.get('path')==='bolge-bekleme/durum' && response.status()===502
    })
    await page.reload()
    await failedRegion
    await page.getByRole('region',{name:'Flaş İndirimler'}).waitFor()
    assert.equal(await region.count(),0)
    assert.equal(await welcome.count(),0)
    regionUnavailable=false
    hideArea=true
    await page.reload()
    await page.getByRole('region',{name:'Flaş İndirimler'}).waitFor()
    await pause(600)
    assert.equal(await region.count(),0)
    owner=true
    await login(userB)
    await page.waitForURL(origin+'/isletmem')
    await page.getByRole('heading',{name:shop.name,exact:true}).waitFor()
    await go()
    await search.fill('vakum')
    await results.getByRole('button',{name:'İç Temizlik'}).click()
    await page.waitForURL(origin+'/servis-ara?tip=car_wash&hizmet=ic_temizlik')
    await page.getByRole('heading',{name:/Servis/}).first().waitFor()
    console.log(width,'PASS owner category retains ic_temizlik')
    await go()
    await tap('Oto Yıkama · Aktif',grid)
    await page.waitForURL(origin+'/isletmem')
    await page.getByRole('heading',{name:shop.name,exact:true}).waitFor()
    await pause(400)
    await page.goto(origin+'/isletmem?bolum=kazanc')
    await page.getByText(/Komisyon ve hesaplaşma takibi şu anda kapalı/).waitFor()
    assert.ok(calls.some(([path,id])=>path==='/api/app-config'&&id===72))
    assert.equal(writes.length,6)
    assert.deepEqual(errors,[])
    console.log(width,'PASS intro → selector, guest/member/owner, 6 cards, slider, retry, 429, double tap, reopen pending, config outage, changed flags, closed catalogue search, saved scope, assistant consent and full page, stale user, region outage, welcome, closure, persistence, replacement, no live requests, bottom',lower.y+lower.height)
  }catch(e){
    console.error(page.url(),calls.slice(-12),writes.map(w=>w[0]),errors,(await page.locator('body').innerText()).slice(0,850))
    await shot('failed')
    throw e
  }finally{finishExtension?.();finishJoin?.();release?.();await context.close()}
}
