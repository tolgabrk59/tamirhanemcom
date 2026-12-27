// node scripts/inbox.browser.cjs --selection. All reads and writes are loopback-only.
const assert=require('node:assert/strict')
const {guestLogin}=require('./_guest-session.cjs')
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
  const scopes=[],findings=[]
  const actions=process.argv.includes('--visit-actions')
  const cancellations=process.argv.includes('--cancellations')
  const earnings=process.argv.includes('--earnings')
  let paymentMode='error',settlements=0,releaseConfig
  // HAKEDIS.md §2: the earnings summary of the fixture business. summaryFault: a status code, or 'shape' for a reply in another shape.
  let summaryFault=0
  // The summary answers when the scenario says so: the rows of a round can then be on the screen's side before it.
  let summaryGate=null
  const holdSummary=()=>{let free;summaryGate=new Promise(resolve=>{free=resolve});return()=>{summaryGate=null;free()}}
  const isRead=name=>res=>(new URL(res.url()).searchParams.get('path')||'').startsWith(name+'/')
  // A long history (17 cards) for the filters and "Daha fazla göster": 6 more waiting, 3 more paid, 4 more that earned nothing.
  let manyRows=false
  // A settlement that was written since the last read: it comes first in the list.
  let newRow=false
  const summaryReads=[],panelDelays=[]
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
  let accountHold=null,releaseAccount=()=>{}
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
        // Live #587 (odemeDurumu.js 299-326): nothing is paid, and tutarlar still carries the estimate with a channel.
        const visit=Number(path.split('/')[3]),none={geriSayim:null,iade:null,iptalOnizleme:null,durduruldu:null,adimlar:[]}
        if(visit===8)return reply({data:{...none,rol:'servis',odemeAraci:'kart',kanal:'nomupay',asama:'kapandi',baslik:'Bu randevudan ödeme yok',
          aciklama:'Müşteri ücretsiz iptal süresinde iptal etti.',tutarlar:{liste:250,kampanya:0,odenen:250,platformPayi:25,platformOrani:10,servisPayi:225,kesin:false},kesinti:null}})
        // Live #579: a late cancellation leaves the business its cut.
        if(visit===20)return reply({data:{...none,rol:'servis',odemeAraci:'kart',kanal:'nomupay',asama:'aktarim_bekliyor',baslik:'Kesinti payınız 30,00 ₺',
          aciklama:'NomuPay hesabınıza aktarılacak.',tutarlar:{liste:100,kampanya:0,odenen:100,platformPayi:10,platformOrani:10,servisPayi:90,kesin:false},kesinti:{toplam:40,servisPayi:30,platformPayi:10}}})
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
      if(path==='/api/randevu-hesaplasmalari/ozet'){
        summaryReads.push([id,q.get('servisId'),q.get('kalemler')])
        if(summaryGate)await summaryGate
        if(typeof summaryFault==='number'&&summaryFault)return reply({error:{message:'Deneme hatası'}},summaryFault)
        return reply({data:{servisId:11,hesaplandi:new Date().toISOString(),
          kazanilan:{bugun:0,hafta:300,ay:300,yil:300,toplam:300,adet:2},
          bekleyen:{toplam:summaryFault==='shape'?'45,00':45,adet:1,nomupay:45,iban:0,incelemede:0},
          odenen:{toplam:255,adet:1},beklenen:{toplam:0,adet:0},askida:{adet:0},
          kalemler:[
            {randevuId:6,sinif:'odendi',tutar:255,kanal:'platform_iban',asama:'odendi',tarih:'2025-01-01T08:00:00.000Z',odemeTarihi:'2025-01-02T09:00:00.000Z'},
            {randevuId:7,sinif:'bekleyen',tutar:45,kanal:'nomupay',asama:'aktarim_bekliyor',tarih:'2025-01-01T08:00:00.000Z',odemeTarihi:null},
            ...(manyRows?[20,21,22,23,24,25,26,27,28].map(randevuId=>({randevuId,sinif:randevuId<26?'bekleyen':'odendi',tutar:30,kanal:'nomupay',asama:randevuId<26?'aktarim_bekliyor':'aktarildi',
              tarih:'2025-01-01T08:00:00.000Z',odemeTarihi:randevuId<26?null:'2025-01-02T09:00:00.000Z'})):[])]}})
      }
      if(path==='/api/randevu-hesaplasmalari'){
        settlements++
        assert.equal(q.get('filters[servis][id][$eq]'),'11')
        const record={id:100,servis:{id:11},durum:'servise_odendi',odenen_tutar:300,komisyon_orani:15,platform_komisyonu:45,servis_payi:255,
          randevu:{data:{id:6,attributes:{status:'Tamamlandı',paymentMethod:'card'}}}}
        return reply({data:[...(newRow?[{...record,id:99,durum:'hesaplandi',senaryo:'tamamlandi',odenen_tutar:0,platform_komisyonu:0,servis_payi:0,
          randevu:{data:{id:39,attributes:{status:'Tamamlandı',paymentMethod:'card'}}}}]:[]),record,{...record,id:101,servis:{id:33}},{...record,id:102,senaryo:'free_rebook_transfer'},
          {...record,id:103,randevu:{data:{id:7,attributes:{status:'Tamamlandı',paymentMethod:'card'}}},odenen_tutar:200,kullanici_iade:140,servis_payi:45,platform_komisyonu:15,komisyon_orani:25,durum:'bekliyor'},
          {...record,id:104,randevu:null,odenen_tutar:100,kullanici_iade:100,servis_payi:0,platform_komisyonu:0,durum:'iptal'},
          // Cancelled after a card payment: servis_payi stays written, the summary lists no item for appointment 8.
          {...record,id:105,randevu:{data:{id:8,attributes:{status:'İptal',paymentMethod:'card'}}},senaryo:'iptal_24plus',odenen_tutar:854,kullanici_iade:854,servis_payi:777,platform_komisyonu:77,durum:'iptal'},
          // Appointments 20-28 have an item in the summary; 29-32 have none, with the codes that stood raw on the live strips.
          ...(manyRows?[...Array.from({length:9},(_,i)=>({})),{senaryo:'iade_kart',servis_payi:0},{senaryo:'iptal_free_rebooking',servis_payi:0},{servis_payi:0},{senaryo:'yeni_senaryo',servis_payi:0}]
            .map((patch,i)=>({...record,id:200+i,durum:'hesaplandi',senaryo:'tamamlandi',odenen_tutar:30,platform_komisyonu:0,servis_payi:30,
              randevu:{data:{id:20+i,attributes:{status:'Tamamlandı',paymentMethod:'card'}}},...patch})):[])]})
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
    if(path==='/api/remote-configs' && configUnavailable)return reply({},503)
    if(path==='/api/remote-configs')return reply({data:[{attributes:{feature_flags:{service_types:Object.fromEntries(types.map(key=>[key,{enabled:true}]))}}}]})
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
    if(sessionStorage.getItem('watch-grid')){
      window.gridSeen=false
      new MutationObserver(()=>{if(document.querySelector('[aria-label="Hizmetlerimiz"]'))window.gridSeen=true}).observe(document,{childList:true,subtree:true})
    }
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
    if(earnings && p==='/api/mobil' && /^business-(settlements|earnings)\//.test(path||'') && req.method()==='GET')return r.continue()
    // The panel reports its overdue visits on its own (the fixture visits are in the past); answered here, never sent on.
    if(earnings && req.method()==='POST' && p==='/api/mobil' && path==='servis-islem-gecikmeleri'){
      panelDelays.push([id,req.postDataJSON()])
      return r.fulfill({json:{ok:true}})
    }
    if(progress && p==='/api/mobil' && /^appointments\/1\/(update-progress|vehicle-received|confirm-completion|report-issue|extend-duration)$/.test(path))return r.continue()
    if(progress && p==='/api/mobil' && path==='servis-islem-gecikmeleri' && req.method()==='POST')return r.continue()
    if(actions && p==='/api/mobil' && /^appointments\/1\/(matchDate|accept|reject)$/.test(path))return r.continue()
    if(['/api/campaigns','/api/user/appointments','/api/user/vehicles','/api/assistant','/api/services/search'].includes(p)
      ||(p==='/api/home'&&['slides','directory','rounds','search'].includes(kind))
      ||(p==='/api/mobil'&&['app-config','service-flags','hizmet-bekleme','bolge-bekleme','bolge-bekleme/durum'].includes(path)))return r.continue()
  if(guestLogin(r))return // the panel's one guest session (lib/mobil.ts ensureGuest); every other write is still unexpected
  if(req.method()!=='GET'){errors.push([req.method(),p,path]);return r.abort()}
    const json=json=>r.fulfill({json})
    if(path==='account'){if(accountHold)await accountHold;return json({id,services:owner?[shop]:[],service:owner?shop:null})}
    if(path==='legal-consent/status')return json({data:{documents:[]}})
    if(path==='services/11')return json({data:process.argv.includes('--timer-retry')||earnings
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
  // From lg the appointment list is two columns (PD): the deep link selects the row and the pane is the detail, no dialog.
  const visitDetail=()=>width>=1024?page.locator('#appointment-1'):popup('Randevu detayı #1')
  const closeDetail=async el=>{if(width<1024)await tap('Kapat',el)}
  const btn=(name,el=page)=>el.getByRole('button',{name,exact:true})
  const tap=(name,el)=>btn(name,el).click()
  const shot=async name=>{await pause(300);await page.screenshot({path:out+'/'+name+'-'+width+'.png'})}
  /** The light screen, then the same screen in the dark theme. */
  const shots=async name=>{
    await shot(name)
    const theme=await page.evaluate(()=>{const root=document.documentElement,before=root.className;root.classList.remove('light');root.classList.add('dark');return before})
    await shot(name+'-koyu')
    await page.evaluate(before=>{document.documentElement.className=before},theme)
  }
  const login=async user=>page.evaluate(user=>{
    if(user)localStorage.setItem('th_user',JSON.stringify(user))
    else localStorage.removeItem('th_user')
    window.dispatchEvent(new Event('th-auth'))
  },user)
  const stored=id=>page.evaluate(id=>localStorage.getItem('th-service-type-'+id),id)
  const close=async name=>{await tap('Kapat',popup(name));await popup(name).waitFor({state:'hidden'})}
  // Dedicated mode pages (lib/serviceMode servicePages); the landing is verified by its own h1 and title
  // (root layout appends " | TamirHanem"), never by the URL alone. /servis-ara variants use the search page heading.
  const PAGES={
    '/oto-sanayi':['Oto Sanayi Rehberi','Oto Sanayi Rehberi | Tamirhanem | TamirHanem'],
    '/oto-sigorta':['Araç Sigortanızı Karşılaştırın','Oto Sigorta Rehberi | Tamirhanem | TamirHanem'],
    '/oto-kiralama':['Güvenilir Araç Kiralama','Oto Kiralama | Tamirhanem | TamirHanem'],
  }
  const landed=async target=>{
    const [heading,title]=PAGES[target]||['Servis Ara','Servis Ara | Tamirhanem | TamirHanem']
    await page.getByRole('heading',{level:1,name:heading,exact:true}).waitFor({timeout:30000})
    assert.equal(await page.title(),title,target+': document title of the mode\'s own page')
    assert.equal(await page.getByRole('heading',{level:1,name:'Profesyonel Oto Yıkama'}).count(),0,target+': not the wash home')
  }
  // The category filter of /servis-ara; "tip=all" opens the unfiltered list with a blank "Ana Kategori".
  // With "all" off and a single open mode the blank option is left out, so the select is found by its mode options too.
  // The bare /servis-ara (no link) is the nearby wash list since P19: its form opens in the "Filtreler" window;
  // every link with a tip keeps the inline filter search this locator reads.
  const categoryFilter=()=>page.locator(['option:text-is("Ana Kategori")',...['car_wash','industrial','roadside','car_rental','insurance'].map(key=>`option[value="${key}"]`)].map(option=>`select:has(${option})`).join(',')).first()
  // The select's value is the client state initialised by the URL; the server HTML carries the default
  // type until hydration. The read waits for the URL's type to settle and still fails if it never does.
  const categoryValue=(expected,key)=>page.waitForFunction(({expected,key})=>{
    const select=[...document.querySelectorAll('select')].find(s=>key && key !== 'all'
      ?[...s.options].some(o=>o.value===key)
      :[...s.options].some(o=>o.value===''&&o.textContent.trim()==='Ana Kategori'))
    return !!select&&select.value===expected
  },{expected,key},{timeout:15000}).then(()=>true,()=>false)
  const openResult=async name=>{
    await go()
    await search.fill('motor')
    await results.getByRole('link',{name}).click()
  }
  // D5: an owner who opens /hizmet-sec lands on /isletmem and never sees the service cards.
  const ownerRedirect=async()=>{
    await page.goto(origin+'/yardim')
    await page.evaluate(()=>sessionStorage.setItem('watch-grid','1'))
    await page.goto(origin+'/hizmet-sec')
    await page.waitForURL(origin+'/isletmem')
    await page.getByRole('heading',{name:shop.name,exact:true}).waitFor()
    assert.equal(await page.evaluate(()=>window.gridSeen),false,'the owner never sees the service cards')
    await page.evaluate(()=>sessionStorage.removeItem('watch-grid'))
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
    // An owner has no service grid or search: /hizmet-sec leads to the business panel. The appointment scope
    // and the closed-out external booking are read on the owner's own list.
    await ownerRedirect()
    await page.goto(origin+'/profilim/randevular')
    if(width>=1024)await page.locator('#appointment-row-1').click()
    await page.locator('#appointment-1').waitFor()
    assert.deepEqual(scopes.at(-1),[72,'11'])
    assert.equal(await page.locator('#appointment-4').count(),0)
    assert.equal(await page.locator('dialog[open]').count(),0)
    assert.doesNotMatch(await page.locator('main').innerText(),/Harici servis/)
    await page.goto(origin+'/profilim/randevular?appointmentId=1')
    // From lg the list is two columns (PD): the link selects the row and its pane shows the visit, once.
    if(width>=1024){
      await page.locator('#appointment-1').waitFor()
      assert.equal(await page.locator('article[id^="appointment-"]').count(),1)
      assert.equal(await page.locator('dialog[open]').count(),0)
    }else await visitDetail().waitFor()
    await shot('owner-appointment')
    for(const flags of [['car_wash'],['industrial','all']]){
      types=flags
      await ownerRedirect()
    }
    assert.deepEqual(writes,[])
    assert.deepEqual(errors,[])
    console.log(width,'PASS customer appointment, owner scope, excluded external appointment, customer campaign link, owner redirect from /hizmet-sec, no writes')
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
          await page.getByText('Katılamayacağım',{exact:true}).waitFor()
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
        const detail=visitDetail()
        await detail.getByText('İPTAL EDİLDİ',{exact:true}).waitFor() // the badge reads the mobile word (carwashStatus.ts 93-95)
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
      await page.addInitScript(user=>{if(location.pathname==='/isletmem/kazanc')localStorage.setItem('th_user',JSON.stringify(user))},userB)
      await page.goto(origin+'/isletmem/kazanc')
      const pending=page.getByRole('tablist',{name:'Kazanç bölümleri'})
      const openTab=name=>page.getByRole('tab',{name}).click()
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
      assert.deepEqual(summaryReads,[])

      // The summary does not answer: as on mobile (OdemeTakibi.tsx:481-520) the old sums over the rows and the old badges, no notice.
      summaryFault=503
      paymentMode='enabled'
      await refresh.click()
      await pending.waitFor()
      const summary=page.locator('#kazanc-ozet')
      const history=page.locator('#kazanc-gecmis')
      await summary.getByText('Toplam Hakediş').waitFor()
      assert.equal(await page.getByRole('alert').filter({hasText:/Hakediş|Tutarlar|yenilenemedi/}).count(),0,'no notice, as on mobile')
      assert.doesNotMatch(await summary.innerText(),/NomuPay hesabınıza aktarılacak|Platformdan IBAN|NaN|Tutarlar gösterilemiyor/)
      assert.match(await summary.innerText(),/Toplam Hakediş\s+300,00/)
      assert.match(await summary.innerText(),/Aktarım Bekleyen\s+45,00/)
      assert.match(await summary.innerText(),/Aktarılan\s+255,00/)
      assert.match(await summary.innerText(),/Platform Payı\s+60,00/)
      await openTab(/^Geçmiş/)
      assert.equal(await page.locator('[data-settlement]').count(),4,'the cards show the old view of their rows')
      assert.match(await page.locator('[data-settlement="100"]').innerText(),/^IBAN'A ÖDENDİ[\s\S]*Hesabınıza geçen\s+255,00/)
      assert.match(await page.locator('[data-settlement="103"]').innerText(),/^AKTARIM SIRADA[\s\S]*Net hakediş\s+45,00/)
      assert.match(await page.locator('[data-settlement="105"]').innerText(),/^İPTAL/)
      // The window rereads on every focus. Without a summary the old view stays while it is asked again and after it failed again:
      // the filter, the open detail and the cards are not taken down for the wait.
      const oldCard=page.locator('[data-settlement="100"]')
      const paidChip=history.getByRole('button',{name:/^Ödenen \(/})
      await paidChip.click()
      await tap('Detayları gör',oldCard)
      await btn('Detayları gizle',oldCard).waitFor()
      const keptOld=async label=>{
        assert.equal(await paidChip.count(),1,label+': the list is on the screen')
        assert.equal(await paidChip.getAttribute('aria-pressed'),'true',label)
        assert.equal(await btn('Detayları gizle',oldCard).count(),1,label)
        assert.doesNotMatch(await history.innerText(),/Kazançlar yükleniyor/,label)
      }
      let freeSummary=holdSummary()
      let rowsRead=page.waitForResponse(isRead('business-settlements')),summaryRead=page.waitForResponse(isRead('business-earnings'))
      await refresh.click()
      await rowsRead
      await pause(300)
      await keptOld('fallback: the summary is on its way')
      freeSummary()
      assert.equal((await summaryRead).status(),503)
      await pause(300)
      await keptOld('fallback: the summary failed again')
      // Failed, then read: the same list goes over to the server's view; the fallback summary stays on the screen until that answer.
      summaryFault=0
      freeSummary=holdSummary()
      rowsRead=page.waitForResponse(isRead('business-settlements'));summaryRead=page.waitForResponse(isRead('business-earnings'))
      await refresh.click()
      await rowsRead
      await pause(300)
      await keptOld('fallback: the summary that will be read is on its way')
      assert.equal(await summary.getByText('NomuPay hesabınıza aktarılacak').count(),0,'still the sums over the rows')
      freeSummary()
      assert.equal((await summaryRead).status(),200)
      await summary.getByText('NomuPay hesabınıza aktarılacak').waitFor({state:'attached'})
      await keptOld('the summary was read: the list was not taken down')
      await tap('Detayları gizle',oldCard)
      await history.getByRole('button',{name:/^Tümü \(/}).click()
      await openTab(/^Özet/)
      await summary.getByText('NomuPay hesabınıza aktarılacak').waitFor()
      assert.match(await summary.innerText(),/Toplam Hakediş\s+300,00/)
      assert.match(await summary.innerText(),/Aktarım Bekleyen\s+45,00/)
      assert.match(await summary.innerText(),/Aktarılan\s+255,00/)
      assert.match(await summary.innerText(),/Platform Payı\s+60,00/)
      assert.match(await summary.innerText(),/NomuPay hesabınıza aktarılacak\s+45,00/)
      assert.match(await summary.innerText(),/Platformdan IBAN'ınıza ödenecek\s+0,00/)
      // A reply in another shape and a refusal after a good read: the amounts that were read stay, with a notice.
      for(const fault of ['shape',403]){
        summaryFault=fault
        await refresh.click()
        const notice=page.getByRole('alert').filter({hasText:/Hakediş özeti yenilenemedi; son okunan tutarlar gösteriliyor\./})
        await notice.waitFor()
        assert.equal(await notice.count(),1,'one box for every tab')
        assert.equal(await notice.evaluate(el=>{const tabs=document.querySelector('[role=tablist]');return !!(tabs&&(el.compareDocumentPosition(tabs)&Node.DOCUMENT_POSITION_FOLLOWING))}),true,'under the title, above the tabs')
        assert.match(await summary.innerText(),/Toplam Hakediş\s+300,00/)
        assert.match(await summary.innerText(),/Aktarım Bekleyen\s+45,00/)
        summaryFault=0
        await refresh.click()
        await page.getByText(/Hakediş özeti yenilenemedi/).waitFor({state:'detached'})
      }
      // Another business: refused by the proxy; the upstream summary is asked for business 11 only, with the owner's session.
      assert.equal(await page.evaluate(async()=>(await fetch('/api/mobil?path=business-earnings/33',{headers:{Authorization:'Bearer fixture-b'}})).status),403)
      assert.ok(summaryReads.length>=6)
      assert.ok(summaryReads.every(read=>read.join()==='72,11,1'),JSON.stringify(summaryReads))
      console.log(width,'PASS summary endpoint: 503 falls back to the row sums 300/45/255/60 with old badges and no notice, a reread keeps that list with its filter and open detail, then 300/45/255/60 with channel rows, one stale box under the title on a bad shape and 403, foreign business 403')
      await openTab(/^Bekleyen/)
      const cards=page.locator('#kazanc-bekleyen article')
      await cards.nth(3).waitFor()
      assert.equal(await cards.count(),4)
      for(const [i,net] of [255,225,254,270].entries())assert.match(await cards.nth(i).innerText(),new RegExp(net+',00'))
      assert.equal(await btn('Tamamla',cards.first()).count(),0)
      await btn('Tamamla',cards.nth(1)).waitFor()
      await openTab(/^Geçmiş/)
      const paid=page.locator('[data-settlement="100"]')
      await paid.waitFor()
      assert.match(await paid.innerText(),/255,00/)
      assert.equal(await page.locator('[data-settlement]').count(),4)
      assert.match(await paid.innerText(),/IBAN'A ÖDENDİ/)
      const partial=page.locator('[data-settlement="103"]')
      assert.match(await partial.innerText(),/AKTARIM SIRADA/)
      assert.match(await partial.innerText(),/Müşteriye iade\s+− 140,00/)
      assert.match(await partial.innerText(),/Net hakediş\s+45,00/)
      const none=page.locator('[data-settlement="104"]')
      assert.match(await none.innerText(),/Bu kayıttan ödeme\s+Yok/)
      for(const label of ['Ödeme durumu','Randevuyu aç'])assert.ok(await btn(label,none).isDisabled())
      // The cancelled row keeps servis_payi 777 on the server; the screen shows none of it, in the card or in a total.
      const cancelled=page.locator('[data-settlement="105"]')
      assert.match(await cancelled.innerText(),/ÖDEME YOK/)
      assert.match(await cancelled.innerText(),/Bu kayıttan ödeme\s+Yok/)
      assert.match(await cancelled.innerText(),/Randevu iptal ya da iade edildi; bu randevudan hakediş doğmadı/)
      assert.doesNotMatch(await page.locator('[data-panel-page]').innerText(),/777|854|77,00/)
      assert.equal(await paid.getByRole('link',{name:'Randevuyu aç'}).getAttribute('href'),'/profilim/randevular?appointmentId=6')
      await tap('Detayları gör',paid)
      await paid.getByText('Detaylı temizlik',{exact:true}).waitFor()
      assert.match(await paid.innerText(),/Detaylı temizlik\s+300,00/)
      await tap('Ödeme durumu',paid)
      const sheet=popup('Ödeme Durumu')
      await sheet.getByText('Ödeme bilgisi doğrulanamadı.').waitFor()
      assert.equal(await page.getByText('Yanlış rol içeriği').count(),0)
      await tap('Tekrar dene',sheet)
      await sheet.getByText('İşletmeye aktarıldı').waitFor()
      await sheet.getByText('Ödeme aktarıldı',{exact:true}).waitFor()
      await shot('linked-payment')
      await sheet.getByLabel('Kapat',{exact:true}).click()
      await openTab(/^Bekleyen/)
      await tap('Ödeme durumu',cards.first())
      await sheet.getByText('İşletmeye aktarıldı').waitFor()
      await sheet.getByText('Kapat',{exact:true}).click()
      assert.deepEqual(paymentReads, [6,6,1].map(n=>[72,'/api/appointments/'+n+'/odeme-durumu','servis']))
      console.log(width,'PASS payment role mismatch, retry, linked and missing visits, partial/full refunds, transfer excluded')
      await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}))
      await openTab(/^Özet/)
      await shots('earnings')
      await openTab(/^Geçmiş/)
      await paid.scrollIntoViewIfNeeded()
      await pause(400)
      await shots('settlement')
      await cancelled.scrollIntoViewIfNeeded()
      await pause(400)
      await shots('settlement-cancelled')
      await openTab(/^Bekleyen/)
      await tap('Tamamla',cards.nth(1))
      await page.getByText(/Tamamlama yanıtı doğrulanamadı/).waitFor()
      await btn('Tamamla',cards.nth(1)).waitFor()
      assert.equal(await btn('Müşteriye hatırlat',cards.nth(1)).count(),0)
      // No question any more: two clicks in one moment still send one request.
      await btn('Tamamla',cards.nth(1)).evaluate(el=>{el.click();el.click()})
      await tap('Müşteriye hatırlat',cards.nth(1))
      await tap('Vazgeç',page.getByRole('dialog'))
      assert.deepEqual(simulated,Array(2).fill(['appointments/2/confirm-completion',72,{}]))
      console.log(width,'PASS intercepted false and confirmed completion responses, reminder cancelled')
      // A long history (live: 38 cards were 14.836 px at 588 px): filters counted from the cards, ten cards at a time, both kept over a reread.
      manyRows=true
      await openTab(/^Geçmiş/)
      const filters=page.getByRole('group',{name:'Geçmiş süzgeci',exact:true})
      const chip=name=>filters.getByRole('button',{name,exact:true})
      const settled=page.locator('#kazanc-gecmis [data-settlement]')
      const shownIds=()=>settled.evaluateAll(list=>list.map(el=>Number(el.getAttribute('data-settlement'))))
      const moreButton=page.locator('#kazanc-gecmis').getByRole('button',{name:/^Daha fazla göster/})
      const reread=async()=>{
        const read=page.waitForResponse(res=>/^business-settlements\//.test(new URL(res.url()).searchParams.get('path')||''))
        await refresh.click()
        await read
      }
      const chipState=()=>filters.getByRole('button').evaluateAll(list=>list.map(el=>[el.textContent,el.getAttribute('aria-pressed'),el.getBoundingClientRect().height>=44]))
      const fits=async label=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label+': no sideways scroll at '+width)
      const extra=Array.from({length:13},(_,i)=>200+i)
      await reread()
      await chip('Tümü (17)').waitFor()
      // The rows may be shown before the summary that judges them: only the new summary gives seven waiting cards.
      await chip('Bekleyen (7)').waitFor()
      assert.deepEqual(await chipState(),[['Tümü (17)','true',true],['Bekleyen (7)','false',true],['Ödenen (4)','false',true],['Ödeme yok (6)','false',true]])
      assert.deepEqual(await shownIds(),[100,103,104,105,...extra.slice(0,6)])
      assert.equal(await moreButton.innerText(),'Daha fazla göster (7)')
      assert.ok(await moreButton.evaluate(el=>el.getBoundingClientRect().height>=44))
      // The tenth card has its detail and its payment window open when the window's focus reread brings a new row to the top:
      // the card stays on the screen (by row, not by count), the window and the detail stay open, the focus returns to its button.
      const tenth=page.locator('[data-settlement="205"]')
      const cardCount=n=>page.waitForFunction(count=>document.querySelectorAll('#kazanc-gecmis [data-settlement]').length===count,n)
      await tap('Detayları gör',tenth)
      await tap('Ödeme durumu',tenth)
      await sheet.waitFor()
      // In the real page: a sheet at the bottom edge on a phone, a window in the middle from 640 px. The spacing of the list must not move it.
      const placed=async label=>{
        const box=await sheet.evaluate(el=>{const r=el.getBoundingClientRect();return{top:Math.round(r.top),bottom:Math.round(r.bottom),view:innerHeight}})
        console.log(width,'INFO payment window '+label+': top '+box.top+', bottom '+box.bottom+', viewport '+box.view)
        if(width<640)assert.ok(Math.abs(box.bottom-box.view)<=1,label+': the sheet stands on the bottom edge at '+width+', '+JSON.stringify(box))
        else assert.ok(Math.abs((box.top+box.bottom)/2-box.view/2)<=1,label+': the window is in the middle at '+width+', '+JSON.stringify(box))
      }
      await placed('opened')
      newRow=true
      rowsRead=page.waitForResponse(isRead('business-settlements'));summaryRead=page.waitForResponse(isRead('business-earnings'))
      await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
      await rowsRead
      await summaryRead
      await cardCount(11)
      assert.deepEqual(await shownIds(),[99,100,103,104,105,...extra.slice(0,6)],'the tenth card is still on the screen')
      assert.ok(await sheet.isVisible(),'the payment window stayed open over the reread')
      assert.equal(await page.locator('dialog[open]').count(),1)
      assert.equal(await tenth.getByText('Detayları gizle',{exact:true}).count(),1,'the detail stayed open')
      assert.equal(await page.locator('#kazanc-gecmis').getByText('Daha fazla göster (7)',{exact:true}).count(),1)
      await placed('after the reread')
      await fits('window over a reread')
      await shot('payment-reread')
      await sheet.getByLabel('Kapat',{exact:true}).click()
      await page.waitForFunction(()=>document.activeElement?.closest('[data-settlement]')?.getAttribute('data-settlement')==='205')
      assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Ödeme durumu','the focus is back on the button of the card')
      newRow=false
      await reread()
      await chip('Tümü (17)').waitFor()
      await chip('Bekleyen (7)').waitFor()
      assert.deepEqual(await shownIds(),[100,103,104,105,...extra.slice(0,6)])
      await tap('Detayları gizle',tenth)
      const tall=await page.evaluate(()=>document.documentElement.scrollHeight)
      await fits('ten cards')
      await moreButton.scrollIntoViewIfNeeded()
      await shot('settlement-more')
      // By keyboard: the button leaves the page with the last cards; the focus goes into the first card it added, not to the body.
      await moreButton.focus()
      await page.keyboard.press('Enter')
      await page.waitForFunction(()=>document.querySelectorAll('#kazanc-gecmis [data-settlement]').length===17)
      assert.equal(await moreButton.count(),0)
      await page.waitForFunction(()=>document.activeElement?.closest('[data-settlement]')?.getAttribute('data-settlement')==='206')
      assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Ödeme durumu','the first control of the first added card')
      assert.deepEqual(await shownIds(),[100,103,104,105,...extra])
      assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight)>tall,'the page grows only when asked')
      await fits('all cards')
      // A reread in the background keeps the opened cards and the filter.
      await reread()
      await pause(300)
      assert.equal(await settled.count(),17,'the opened cards survive a reread')
      assert.equal(await chip('Tümü (17)').getAttribute('aria-pressed'),'true')
      await chip('Ödeme yok (6)').click()
      assert.deepEqual(await chipState(),[['Tümü (17)','false',true],['Bekleyen (7)','false',true],['Ödenen (4)','false',true],['Ödeme yok (6)','true',true]])
      assert.deepEqual(await shownIds(),[104,105,209,210,211,212])
      assert.equal(await moreButton.count(),0)
      // No raw code on a strip, and a note on every card: only a cancelled, refunded or refused appointment is called one.
      const VOID='Randevu iptal ya da iade edildi; bu randevudan hakediş doğmadı',PLAIN='Bu randevudan hakediş doğmadı'
      for(const [id,strip,note] of [[104,'Tamamlandı',VOID],[105,'İptal (24+ saat)',VOID],[209,'Karta iade',VOID],[210,'İptal (ücretsiz telafi)',VOID],[211,'Tamamlandı',PLAIN],[212,'Diğer işlem',PLAIN]]){
        const text=await page.locator('[data-settlement="'+id+'"]').innerText()
        const flat=text.replace(/\s+/g,' ')
        assert.ok(flat.startsWith('ÖDEME YOK '+strip+' '),id+': '+flat)
        assert.ok(text.includes(note),id+': '+text)
        assert.match(text,/Bu kayıttan ödeme\s+Yok/,id+': '+text)
        if(note===PLAIN)assert.doesNotMatch(text,/iptal ya da iade/,id+' was not cancelled')
      }
      assert.doesNotMatch(await page.locator('#kazanc-gecmis').innerText(),/iade_kart|iptal_free_rebooking|yeni_senaryo|iptal_24plus|tamamlandi/)
      // The rows answer before the summary of their round: every card keeps its verdict and its open detail until that summary answers.
      const lateCard=page.locator('[data-settlement="211"]')
      await tap('Detayları gör',lateCard)
      const keptLate=async label=>{
        assert.equal(await chip('Ödeme yok (6)').count(),1,label+': six cards are still without a payment')
        assert.equal(await chip('Ödeme yok (6)').getAttribute('aria-pressed'),'true',label)
        assert.deepEqual(await shownIds(),[104,105,209,210,211,212],label)
        assert.equal(await btn('Detayları gizle',lateCard).count(),1,label)
        assert.doesNotMatch(await page.locator('#kazanc-gecmis').innerText(),/GÜNCELLENEMEDİ|Bu süzgeçte kayıt yok/,label)
      }
      freeSummary=holdSummary()
      summaryRead=page.waitForResponse(isRead('business-earnings'))
      await reread()
      await pause(300)
      await keptLate('rows first: the summary is on its way')
      freeSummary()
      assert.equal((await summaryRead).status(),200)
      await pause(300)
      await keptLate('rows first: the summary answered')
      // The summary of a reread fails while the window of card 211 is open: the card is not judged, so it leaves the filter.
      // The window stays; closed, the focus goes to the filter in use and not to the body.
      await tap('Ödeme durumu',lateCard)
      await sheet.waitFor()
      summaryFault=503
      summaryRead=page.waitForResponse(isRead('business-earnings'))
      await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
      assert.equal((await summaryRead).status(),503)
      await page.waitForFunction(()=>!document.querySelector('#kazanc-gecmis [data-settlement="211"]'))
      assert.ok(await sheet.isVisible(),'the window outlives its card')
      await sheet.getByLabel('Kapat',{exact:true}).click()
      await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-pressed')==='true')
      assert.match(await page.evaluate(()=>document.activeElement.textContent),/^Ödeme yok \(/,'the focus is on the filter in use')
      summaryFault=0
      await reread()
      await chip('Ödeme yok (6)').waitFor()
      await btn('Detayları gizle',lateCard).waitFor()
      await tap('Detayları gizle',lateCard)
      await fits('filtered')
      await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}))
      await shot('settlement-filter')
      // "Ödeme durumu" of an appointment that pays nothing (live #587): the title and the note, no amount, channel or DÖKÜM above them.
      await tap('Ödeme durumu',page.locator('[data-settlement="105"]'))
      await sheet.getByText('Bu randevudan ödeme yok',{exact:true}).waitFor()
      const unpaid=await sheet.innerText()
      assert.match(unpaid,/Bu randevudan ödeme yok\s+Müşteri ücretsiz iptal süresinde iptal etti\./)
      assert.doesNotMatch(unpaid,/Hakedişiniz|Kesinti payınız|Platformdan alacağınız|NomuPay hesabına|Platformdan IBAN|DÖKÜM|Net hakediş|Platform komisyonu|Tahmini|225,00|₺/)
      assert.match(unpaid,/MÜŞTERİ VE ARAÇ/)
      await fits('window without a payment')
      await shot('payment-none')
      await sheet.getByLabel('Kapat',{exact:true}).click()
      // A cut share is a payment (live #579): its window keeps the amount, the channel and DÖKÜM.
      await chip('Bekleyen (7)').click()
      assert.deepEqual(await shownIds(),[103,...extra.slice(0,6)])
      await tap('Ödeme durumu',page.locator('[data-settlement="200"]'))
      await sheet.getByText('Kesinti payınız 30,00 ₺',{exact:true}).waitFor()
      const cut=await sheet.innerText()
      assert.match(cut,/Kesinti payınız\s+30,00 ₺\s+NomuPay hesabına/)
      assert.match(cut,/DÖKÜM[\s\S]*Kesinti\s+40,00 ₺[\s\S]*Size kalan\s+30,00 ₺/)
      await shot('payment-cut')
      await sheet.getByLabel('Kapat',{exact:true}).click()
      assert.deepEqual(paymentReads.slice(-2),[8,20].map(n=>[72,'/api/appointments/'+n+'/odeme-durumu','servis']))
      await chip('Ödenen (4)').click()
      assert.deepEqual(await shownIds(),[100,...extra.slice(6,9)])
      // Another filter starts at ten cards again.
      await chip('Tümü (17)').click()
      assert.equal(await settled.count(),10)
      assert.equal(await moreButton.innerText(),'Daha fazla göster (7)')
      // No filter and no page touched the amounts of the summary.
      await openTab(/^Özet/)
      for(const amount of [/Toplam Hakediş\s+300,00/,/Aktarım Bekleyen\s+45,00/,/Aktarılan\s+255,00/,/Platform Payı\s+60,00/])assert.match(await summary.innerText(),amount)
      await fits('summary')
      console.log(width,'PASS history: 17 rows as Tümü 17 / Bekleyen 7 / Ödenen 4 / Ödeme yok 6 (44 px chips), 10 cards + "Daha fazla göster (7)", Enter moves the focus into card 206, reread keeps filter and cards, rows before their summary keep the verdicts and the open detail, the payment window and the detail outlive a new first row and a card that leaves the filter, focus back to the button or the filter, labels for iade_kart / iptal_free_rebooking / unknown code, a note on every card, "ödeme yok" window without amount, cut share window unchanged, summary 300/45/255/60, no sideways scroll')
      paymentMode='lead_gen'
      await refresh.click()
      await pending.waitFor({state:'detached'})
      await page.getByText(/Komisyon ve hesaplaşma takibi şu anda kapalı/).waitFor()
      assert.equal(await paid.count(),0)
      // The panel: one waiting amount and the period amount from the same summary; no channel split, no settlement page.
      const rowReads=settlements
      summaryFault=503
      await page.goto(origin+'/isletmem')
      await page.locator('[data-summary]').getByText(/Bu hafta/).waitFor()
      const strip=page.locator('[data-summary]')
      const card=page.getByRole('link',{name:/Aktarım bekleyen/})
      await card.waitFor()
      assert.equal(await page.getByRole('alert').filter({hasText:/Hakediş|Tutarlar|yenilenemedi/}).count(),0)
      assert.equal(settlements,rowReads,'the panel reads no settlement page')
      // ServisPaneli.tsx:392-394: without a summary the period amount and the waiting amount are 0, with no notice.
      assert.match(await strip.innerText(),/Bu hafta\s+0 ₺\s+hakediş/)
      assert.match(await card.innerText(),/Aktarım bekleyen\s+0,00 ₺/)
      assert.match(await card.innerText(),/Bu hafta hakediş\s+0 ₺/)
      await shots('panel-failed')
      summaryFault=0
      await page.reload()
      await card.waitFor()
      assert.match(await card.innerText(),/Aktarım bekleyen\s+45,00 ₺/)
      assert.match(await card.innerText(),/Bu hafta hakediş\s+300 ₺/)
      assert.match(await strip.innerText(),/Bu hafta\s+300 ₺\s+hakediş/)
      assert.doesNotMatch(await page.locator('[data-panel-page]').innerText(),/Tutarlar gösterilemiyor|NomuPay|IBAN'ınıza/)
      assert.equal(settlements,rowReads,'the panel reads no settlement page')
      assert.ok(panelDelays.every(([user,body])=>user===72&&Number.isInteger(body?.data?.appointmentId)),JSON.stringify(panelDelays))
      await card.scrollIntoViewIfNeeded()
      await pause(400)
      await shots('panel')
      console.log(width,'PASS panel: summary failure shows 0 with no notice and no settlement read (mobile), reload brings 45,00 waiting and 300 this week, no channel split')
      owner=false
      await page.addInitScript(user=>{if(location.pathname==='/profilim/randevular')localStorage.setItem('th_user',JSON.stringify(user))},userA)
      await page.goto(origin+'/profilim/randevular?appointmentId=1')
      await tap('Ödeme ve iade detayı',visitDetail())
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
      const detail=visitDetail()
      const receipt=detail.getByText('Aracımı Teslim Aldım',{exact:true})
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
        await closeDetail(detail)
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
      await tap('Daha Sonra Karar Vereceğim',detail)
      await detail.getByText('TAMAMLAMA BEKLENİYOR',{exact:true}).waitFor()
      assert.deepEqual(writes[3],['vehicle-received',71,'POST',{}])
      await open(false,'Araç Hazır')
      await receipt.click()
      await tap('Sorun Bildir',detail)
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
      // Mobile CarWashMyAppointments 4301, 4338-4348: "Tamamla" stays while an issue is open; only "Sorun Bildir" hides.
      await open(false,'Tamamlama Bekleniyor',{issueReportedAt:'2026-01-01T10:00:00Z'})
      assert.equal(await btn('Tamamla',detail).count(),1)
      assert.equal(await detail.getByText('Sorun Bildir',{exact:true}).count(),0)
      assert.deepEqual(delayReports,[[72,{data:{appointmentId:1}}]])
      await open(false,'Tamamlama Bekleniyor',{vehicleReceivedAt:new Date().toISOString()})
      await detail.getByText('Sorun Bildir',{exact:true}).click()
      const description=detail.locator('textarea[name=description]')
      await description.fill('     kısa açıklama     ')
      assert.ok(await btn('Gönder',detail).isDisabled())
      const report='İşletme farklı bir ödeme yöntemi önerdi.'
      await description.fill('  '+report+'  ')
      await detail.locator('input[name=offPlatform]').check()
      await detail.getByText(/uyum incelemesi/).waitFor()
      await shot('issue-form')
      await tap('Gönder',detail)
      await description.waitFor({state:'hidden'})
      assert.deepEqual(writes.slice(11),[['report-issue',71,'POST',{description:report,disputeType:'off_platform_payment',offPlatformPaymentSuggested:true}]])
      assert.equal(await btn('Tamamla',detail).count(),1) // the issue is open: "Tamamla" stays, as on the mobile card (4338-4348)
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
        await visitDetail().waitFor()
      }
      const detail=visitDetail()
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
    // Checked to the end of the run and thrown there, so one layout defect does not hide the later checks.
    if(lower.y+lower.height>page.viewportSize().height-56)findings.push('the six cards do not fit the first screen: '+JSON.stringify(lower))
    // The band is one row: a single-line title that is not cut, and a bubble that covers neither it, the button nor the bar above.
    const bandAt=async size=>{
      await page.setViewportSize({...page.viewportSize(),width:size})
      await pause(300)
      const band=await page.evaluate(()=>{
        const box=el=>{const {x,y,right,bottom,height}=el.getBoundingClientRect();return {x,y,right,bottom,height}}
        const title=document.querySelector('main h1'),range=document.createRange()
        range.selectNodeContents(title)
        const button=document.querySelector('main header button[aria-label="Asistan"]')
        const bars=[...document.querySelectorAll('header')].filter(el=>getComputedStyle(el).position==='fixed'&&el.offsetHeight)
        return {lines:range.getClientRects().length,font:getComputedStyle(title).fontSize,text:box(range),title:box(title),button:box(button),bubble:box(button.previousElementSibling),band:box(title.closest('header')),
          bar:Math.max(0,...bars.map(el=>el.getBoundingClientRect().bottom)),wide:document.documentElement.scrollWidth>innerWidth}
      })
      const apart=(a,b)=>a.right<=b.x||b.right<=a.x||a.bottom<=b.y||b.bottom<=a.y
      const text=size+' '+JSON.stringify(band)
      assert.equal(band.lines,1,'one-line title '+text)
      assert.ok(band.text.right<=band.title.right+1&&band.text.right<=band.button.x&&!band.wide,'the title is not cut '+text)
      assert.ok(apart(band.bubble,band.text)&&apart(band.bubble,band.button)&&band.bubble.y>=band.bar&&band.bubble.x>=0,'the bubble covers nothing '+text)
      console.log(size,'band',band.band.height+'px','title',band.font)
      await shot(size===width?'band':'band-'+size)
    }
    if(width===390)await bandAt(360)
    await bandAt(width)
    if(width>=768){
      // Two columns from md: slides beside the cards, the search across both.
      const [slides,cards,field]=await Promise.all([page.getByRole('region',{name:'Duyurular'}),grid,search.locator('xpath=..')].map(el=>el.boundingBox()))
      assert.ok(slides.x+slides.width<=cards.x&&Math.abs(slides.y-cards.y)<3,'slides beside the cards '+JSON.stringify({slides,cards}))
      assert.ok(field.x<=slides.x+1&&field.x+field.width>=cards.x+cards.width-1,'the search spans both columns '+JSON.stringify(field))
    }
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
    assert.ok(await btn('Listedesiniz ✓',popup('Sigorta')).isDisabled())
    await close('Sigorta')
    failList=true
    await tap('Yol Yardım · Yakında',grid)
    const wait=popup('Yol Yardım')
    await btn('Tekrar dene',wait).waitFor()
    failList=false
    await tap('Tekrar dene',wait)
    const join=btn('Açılınca Bana Haber Ver',wait)
    refusePost=true
    await join.click()
    // mobile ServiceTypeSelection.tsx:2377: a refused save shows its own fixed text, never the server's words
    await wait.getByText('Kaydedilemedi',{exact:true}).waitFor()
    await wait.getByText('Lütfen daha sonra tekrar deneyin.').waitFor()
    assert.equal(await wait.getByText('Sınır aşıldı.').count(),0)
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
    // The flags on the server now say the type is open; the join goes through all the same, as on mobile
    // (ServiceTypeSelection.tsx:2363-2376 posts whenever the visitor is not listed; the web route's former 409
    // "Bu hizmet artık açık" is gone) and the window shows the mobile "Listedesiniz" text.
    await popup('Oto Sanayi').getByText('Listedesiniz. Bu hizmet açıldığında size bildirim göndereceğiz.',{exact:true}).waitFor()
    await btn('Listedesiniz ✓',popup('Oto Sanayi')).waitFor()
    assert.equal(writes.length,3)
    assert.deepEqual(writes[2],['/api/hizmet-bekleme',71,{hizmetTuru:'industrial'}])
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
    assert.equal(writes.length,3)
    await tap('Gönder',assistant)
    await tap('Kabul Ediyorum',assistant)
    await assistant.getByText('Yerel yanıt',{exact:true}).waitFor()
    await shot('assistant')
    assert.deepEqual(writes[3],['/api/assistant/chat',71,{text:'Yerel deneme',media:[]}])
    // Closing only hides the chat: the conversation is there when it opens again, without a new request.
    await tap('Kapat',assistant)
    await assistant.waitFor({state:'hidden'})
    await tap('Asistan')
    await assistant.getByText('Yerel deneme',{exact:true}).waitFor()
    await assistant.getByText('Yerel yanıt',{exact:true}).waitFor()
    assert.equal(writes.length,4)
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
    const before=writes.length
    await tap('Oto Yıkama · Aktif',grid)
    // outage: the safe default on screen stays usable, so wash navigates and stores its choice
    await page.waitForURL(origin+'/oto-yikama')
    assert.equal(await stored(72),'car_wash')
    await go()
    // a type shown as closed opens the waiting list from the flags on screen (mobile ServiceTypeSelection.tsx:1697-1704):
    // no navigation, no notice, and opening it alone writes nothing
    await tap('Oto Sanayi · Yakında',grid)
    await popup('Oto Sanayi').waitFor()
    assert.equal(new URL(page.url()).pathname,'/hizmet-sec')
    assert.equal(await page.getByText(/Hizmet durumu doğrulanamadı/).count(),0)
    assert.equal(writes.length,before)
    await close('Oto Sanayi')
    // a wash category opens the filtered list directly during the outage
    await search.fill('vakum')
    await results.getByRole('button',{name:'İç Temizlik'}).click()
    await page.waitForURL(origin+'/servis-ara?tip=car_wash&hizmet=ic_temizlik')
    assert.equal(await stored(72),'car_wash')
    await go()
    configUnavailable=false
    types=[]
    // changed flags: the fresh list closes the wash shown as active, so it only opens the waiting list
    await tap('Oto Yıkama · Aktif',grid)
    await popup('Oto Yıkama').waitFor()
    await close('Oto Yıkama')
    assert.equal(await stored(72),'car_wash')
    assert.equal(writes.length,before)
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
    assert.equal(writes.length,4)
    await city.selectOption('İzmir')
    await district.fill(' Konak ')
    await tap('Eklendiğinde Haber Ver',region)
    await btn('Listedesiniz ✓',region).waitFor()
    assert.deepEqual(writes[4],['/api/bolge-bekleme',72,{il:'İzmir',ilce:'Konak'}])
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
    assert.deepEqual(writes[5],['/api/bolge-bekleme',72,{il:'Bursa',ilce:'Osmangazi'}])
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
    await page.waitForURL(origin+'/oto-sanayi')
    assert.equal(await stored(72),'industrial')
    await landed('/oto-sanayi')
    types=['car_wash']
    await go()
    await search.fill('vakum')
    await results.getByRole('button',{name:'İç Temizlik'}).click()
    await page.waitForURL(origin+'/servis-ara?tip=car_wash&hizmet=ic_temizlik')
    assert.equal(await stored(72),'car_wash')
    assert.equal(writes.length,6)
    for(const [key,label,target] of [['roadside','Yol Yardım','/servis-ara?tip=roadside'],['car_rental','Araç Kiralama','/oto-kiralama'],['insurance','Sigorta','/oto-sigorta'],['all','Tüm Hizmetler','/servis-ara?tip=all']]){
      types=[key]
      await go()
      await tap(label+' · Aktif',grid)
      await page.waitForURL(origin+target)
      assert.equal(await stored(72),key)
      await landed(target)
      if(target.startsWith('/servis-ara')){
        const expected=target.endsWith('tip=all')?'':key
        assert.ok(await categoryValue(expected,key),target+': category filter settles on '+JSON.stringify(expected)+', shown '+JSON.stringify(await categoryFilter().inputValue()))
      }
    }
    // Signed in with the account answer held: the page waits ("Hesap kontrol ediliyor…"), writes no guest key,
    // and once the answer arrives the choice is stored under the user's own key.
    types=['car_wash','industrial']
    accountHold=new Promise(resolve=>{releaseAccount=resolve})
    await login(userA)
    await page.goto(origin+'/hizmet-sec')
    await page.getByText('Hesap kontrol ediliyor…',{exact:true}).waitFor()
    await pause(600)
    assert.equal(await grid.count(),0,'no grid before the account answer')
    assert.equal(await stored(0),null,'no guest write while the signed-in account answer is pending')
    assert.equal(await stored(71),null,'nothing stored before the account answer')
    accountHold=null;releaseAccount()
    await grid.waitFor()
    await tap('Oto Sanayi · Aktif',grid)
    await page.waitForURL(origin+'/oto-sanayi')
    await landed('/oto-sanayi')
    assert.equal(await stored(71),'industrial','the choice is stored under the signed-in user\'s key after the account answer')
    assert.equal(await stored(0),null,'the guest key stays untouched')
    await login(userB)
    types=['car_wash']
    await page.goto(origin+'/profilim')
    // The profile has no service picker (E30-04); the wash home's "Hizmet seç" is the way in.
    await page.getByRole('heading',{level:1,name:'Profilim',exact:true}).waitFor()
    await btn('ÇIKIŞ YAP').waitFor()
    assert.equal(await page.getByText('Yakında açılacak hizmetler',{exact:true}).count(),0,'no upcoming-services entry on the profile')
    assert.equal(await page.locator('main a[href^="/hizmet-sec"]').count(),0,'no service picker link on the profile')
    assert.equal(await grid.count(),0,'no service grid on the profile')
    await page.goto(origin+'/oto-yikama')
    await page.locator('main').getByRole('link',{name:'Hizmet seç',exact:true}).click()
    await page.waitForURL(origin+'/hizmet-sec')
    await grid.waitFor()
    await page.goto(origin+'/asistan')
    await page.getByRole('heading',{name:'TamirHanem Asistan'}).waitFor()
    await btn('Görsel ekle').waitFor()
    await page.getByRole('textbox',{name:'Mesajınız'}).fill('Tam ekran deneme')
    await tap('Gönder')
    await popup('Asistan ve Yapay Zekâ').waitFor()
    await tap('Vazgeç')
    assert.equal(writes.length,6)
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
    if(width<768){
      // Phones: the quick messages are a card opened by the centre button of the tab bar.
      const quick=btn('Hazır Mesajlar'),quickCard=popup('Hızlı Mesajlar')
      const state=async open=>{
        await quickCard.waitFor({state:open?'visible':'hidden'})
        assert.equal(await quick.getAttribute('aria-expanded'),String(open))
        if(!open)await page.waitForFunction(()=>document.activeElement?.textContent==='Hazır Mesajlar')
      }
      assert.equal(await btn('Araçlarımı göster').count(),0,'no inline quick messages on a phone')
      assert.equal(await quick.getAttribute('aria-expanded'),'false')
      const closers={button:()=>quick.click(),backdrop:()=>page.mouse.click(width/2,80),Escape:()=>page.keyboard.press('Escape')}
      for(const [how,shut] of Object.entries(closers)){
        await quick.click()
        await state(true)
        assert.equal(await quickCard.evaluate(el=>el.contains(document.activeElement)),true,how+': the open card holds the focus')
        if(how==='button')await shot('quick-messages')
        await shut()
        await state(false)
      }
      assert.equal(writes.length,6,'opening and closing the card sends nothing')
      await quick.click()
      await state(true)
    }else assert.equal(await btn('Hazır Mesajlar').count(),0,'the quick messages are inline from md')
    await btn('Araçlarımı göster').evaluate(el=>el.click())
    await remove.nth(1).evaluate(el=>el.click())
    await pause(450)
    assert.equal(writes.length,6)
    await page.getByRole('textbox',{name:'Mesajınız'}).fill('Tam ekran deneme')
    await picker.setInputFiles({...file('bozuk.png'),buffer:Buffer.from('invalid')})
    await page.waitForFunction(()=>window.held.length===1)
    await releaseImages()
    await page.getByText('Medya seçilirken bir hata oluştu.').waitFor()
    assert.equal(await remove.count(),2)
    await tap('Gönder')
    await page.getByText('Yerel yanıt',{exact:true}).waitFor()
    const [endpoint,caller,body]=writes[6]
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
    assert.equal(writes.length,7)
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
    await ownerRedirect()
    await page.goto(origin+'/servis-ara?tip=car_wash&hizmet=ic_temizlik')
    // The wash list of one service: its own title and count, the sort chips, no filter form. The fixture shop
    // offers motor_yikama only, so the list names the missing service.
    await page.getByRole('heading',{level:1,name:'İç Temizlik',exact:true}).waitFor()
    await page.getByText('İç Temizlik hizmeti veren 0 servis',{exact:true}).waitFor()
    await page.getByRole('heading',{level:2,name:'İç Temizlik Bulunamadı',exact:true}).waitFor()
    assert.equal(await btn('Puan',page.getByRole('group',{name:'Sıralama',exact:true})).getAttribute('aria-pressed'),'true')
    assert.equal(await page.getByRole('heading',{name:'Servis Ara',exact:true}).count(),0,'not the filter search')
    assert.equal(await categoryFilter().count(),0,'no category filter on the wash list')
    await shot('wash-list')
    assert.equal(page.url(),origin+'/servis-ara?tip=car_wash&hizmet=ic_temizlik')
    console.log(width,'PASS owner category retains ic_temizlik')
    await ownerRedirect()
    // Pending appointments are part of the link's name and of its visible badge.
    const visits=page.getByRole('navigation',{name:'Uygulama',exact:true}).getByRole('link',{name:/^Randevular, \d+ işlem bekliyor$/})
    await visits.waitFor()
    const [,pendingVisits]=(await visits.getAttribute('aria-label')).match(/, (\d+) işlem/)
    assert.equal(await visits.getByText(pendingVisits,{exact:true}).count(),1,'the badge shows the count of the name')
    await pause(400)
    await page.goto(origin+'/isletmem/kazanc')
    await page.getByText(/Komisyon ve hesaplaşma takibi şu anda kapalı/).waitFor()
    assert.ok(calls.some(([path,id])=>path==='/api/app-config'&&id===72))
    assert.equal(writes.length,7)
    assert.deepEqual(errors,[])
    assert.deepEqual(findings,[],'layout findings')
    console.log(width,'PASS intro → selector, guest/member/owner, 6 cards, slider, retry, 429, double tap, reopen pending, config outage, changed flags, closed catalogue search, saved scope, assistant consent and full page, stale user, region outage, welcome, closure, persistence, replacement, no live requests, bottom',lower.y+lower.height)
  }catch(e){
    console.error(page.url(),calls.slice(-12),writes.map(w=>w[0]),errors,(await page.locator('body').innerText()).slice(0,850))
    await shot('failed')
    throw e
  }finally{finishExtension?.();finishJoin?.();release?.();await context.close()}
}
