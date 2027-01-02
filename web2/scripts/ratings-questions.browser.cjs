'use strict'
// Loopback-only probe of the ratings and the questions pages (P15-C). Run it in a built copy:
// `PROBE_WIDTH=390 node scripts/ratings-questions.browser.cjs` runs one width; without it 390, 820 and 1366.
// The server, its free ports and the loopback guard are those of card-payment.browser.cjs; every /api call of the page is answered here.
//
// RATINGS   : stored type filter, summary, likes tab, a failing profile.
// HEADERS   : both pages draw the same header: place, size and gap (mobile: one GlobalHeader). From lg it is the PanelPage row:
//             44px arrow, 30px title beside it, no icon box.
// CUSTOMER  : lists per type, the floating button, the ask window with its result windows, search and filter.
// OWNER     : report and block menu, the answer window, the full-page error and retry, dark theme.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {runLocal}=require('./card-payment.browser.cjs')
const out=path.join('output','playwright','ratings-questions')
const pause=ms=>new Promise(r=>setTimeout(r,ms))
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')
const wash={id:12,name:'Parlak Oto Yıkama ve Detaylı Temizlik Merkezi',ProfilePicture:{url:'/uploads/a.png'}},ind={id:20,name:'Usta Sanayi',ProfilePicture:null}
const q=(id,service,more={})=>({id,question:'Soru '+id+': iç dış yıkama ne kadar sürer, araç başında beklemem gerekiyor mu ve randevusuz gelebilir miyim acaba?',status:'pending',createdAt:'2026-12-19T09:05:42.000Z',customer:{id:id%2?45:46,username:id%2?'mert':'can'},service,...more})
const questions=()=>[q(1,wash),q(2,wash,{status:'answered',answer:'Yaklaşık 40 dakika sürer.',answeredAt:'2026-12-20T07:00:00.000Z'}),q(3,wash),q(4,ind),q(5,wash),q(6,wash)]
const catalog=[{id:12,name:wash.name,location:'Çorlu, Tekirdağ',rating:4.56,ratingCount:8,picture:'https://api.tamirhanem.net/uploads/a.png'},...Array.from({length:30},(_,i)=>({id:20+i,name:'Usta Sanayi '+i,location:'',rating:0,ratingCount:0,picture:''}))]
const rate=(id,more={})=>({id,serviceName:'Parlak Oto Yıkama '+id,serviceLocation:'Çorlu, Tekirdağ',serviceImage:id%2?null:'https://api.tamirhanem.net/uploads/a.png',rating:4,comment:'Çok temiz ve hızlı bir hizmetti.',createdAt:'2026-12-19T09:00:00.000Z',...more})
async function run(browser,origin,width){
  fs.mkdirSync(out,{recursive:true})
  let current=''; const passed=[],step=name=>{if(current)passed.push(current);current=name}
  const errors=[],writes=[],asked=[],state={owner:false,failList:false,failProfile:false,failWrite:false}
  const ctx=await browser.newContext({viewport:{width,height:width===390?844:900},timezoneId:'Europe/Istanbul',serviceWorkers:'block'})
  try{
  const page=await ctx.newPage(); page.setDefaultTimeout(10000)
  page.on('pageerror',e=>errors.push(e.message)); page.on('console',m=>{if(/Minified React|hydration|same key/i.test(m.text()))errors.push(m.text())})
  await page.addInitScript(()=>{localStorage.setItem('tamirhanem-intro-seen','1');localStorage.setItem('th_user',JSON.stringify({id:71,username:'t',jwt:'aaa.bbb.ccc'}))})
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),json=(b,s=200)=>route.fulfill({status:s,json:b})
    if(url.href==='https://api.tamirhanem.net/uploads/a.png')return route.fulfill({contentType:'image/png',body:PNG})
    if(url.origin!==origin)return route.abort()
    if(!url.pathname.startsWith('/api/'))return route.continue()
    const p=url.searchParams.get('path')||url.pathname
    if(req.method()!=='GET'){writes.push([req.method(),p,req.postDataJSON()]);await pause(150);return state.failWrite?json({message:'Kayıt yapılamadı'},500):json({success:true,data:{}})}
    asked.push(p+(url.searchParams.get('tip')||''))
    const service=state.owner?{id:12,name:wash.name,service_type:'car_wash',picture:'https://api.tamirhanem.net/uploads/a.png'}:null
    if(p==='account')return json({id:71,service,services:service?[service]:[]})
    if(p==='/api/auth/profile')return state.failProfile?json({success:false,error:'x'},500):json({success:true,user:{id:71,name:'Ayşe Yılmaz',avatar:'https://api.tamirhanem.net/uploads/a.png'}})
    if(p==='questions/my-questions'||p==='questions/service-questions')return state.failList?json({message:'Sunucu yanıt vermedi'},500):json({data:questions()})
    if(p==='questions/services')return json({data:catalog}); if(p==='questions/wash-services')return json({data:catalog.slice(0,1)})
    if(p==='/api/user/likes')return json({success:true,data:url.searchParams.get('kind')==='ratings'?[1,2,3,4,5].map(i=>rate(i)):[rate(9)]})
    if(p==='legal-consent/status')return json({success:true,data:{documents:[]}})
    return json({success:true,data:[],disabled:[],features:{paymentMode:'lead_gen'}})
  })
  const main=page.locator('main'),shot=n=>page.screenshot({path:path.join(out,width+'-'+n+'.png')})
  const go=async(p,type)=>{await page.goto(origin+p,{waitUntil:'domcontentloaded'});if(type!==undefined){await page.evaluate(t=>t?localStorage.setItem('th-service-type-71',t):localStorage.removeItem('th-service-type-71'),type);asked.length=0;await page.reload({waitUntil:'domcontentloaded'})}}
  const fits=async n=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),n+' sideways')
  const box=l=>l.boundingBox(),region=n=>main.getByRole('region',{name:n,exact:true})
  const layout=async(first,list)=>{const a=await box(first),b=await box(list);if(width>=1024){assert.ok(b.x>=a.x+a.width,'list right');assert.ok(Math.abs(a.y-b.y)<8,'same top')}else assert.ok(b.y>=a.y+a.height,'summary first')}
  const ask=()=>page.getByRole('button',{name:'Soru Sor',exact:true}).locator('visible=true')
  const look=async(l,want)=>assert.deepEqual(await l.evaluate(n=>{const s=getComputedStyle(n);return [s.color,s.fontSize]}),want)
  // Place and size of the header parts; the two pages must agree.
  const header=async()=>{await page.evaluate(()=>document.fonts.ready);return main.evaluate(root=>{
    const h1=root.querySelector('h1'),r=n=>{const b=n.getBoundingClientRect();return [b.left,b.top,b.height].map(Math.round)},s=getComputedStyle(h1),sub=h1.nextElementSibling
    // The Geri that is drawn: the round phone one (aria-label) below lg, the arrow with its hidden word from lg.
    const back=[...root.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')==='Geri'||b.textContent.trim()==='Geri')&&b.getBoundingClientRect().width>0)
    // The icon slot only when it is drawn: 5702afb draws none on either page (the app's header has no icon), and the h1's
    // previous sibling is a Geri button at both widths.
    const icon=h1.parentElement.previousElementSibling
    return {title:r(h1),font:[s.fontFamily,s.fontSize,s.fontWeight,s.letterSpacing],sub:r(sub),subSize:getComputedStyle(sub).fontSize,icon:icon&&icon.tagName!=='BUTTON'&&icon.getBoundingClientRect().width>0?r(icon):null,back:back?r(back):null,summary:r(root.querySelector('[aria-label="Profil Özeti"]')).slice(0,2)}
  })}
  const uncut=async n=>assert.deepEqual(await main.getByRole('group',{name:'Durum'}).locator('button span').evaluateAll(list=>list.filter(x=>x.scrollWidth>x.clientWidth).map(x=>x.textContent)),[],'filter label cut '+n)
  step('RATINGS')
  await go('/profilim/degerlendirmeler','car_wash'); await region('Değerlendirmeler').waitFor(); await main.getByText('Ayşe Yılmaz').waitFor(); await pause(400)
  assert.ok(asked.includes('/api/user/likescar_wash')); await main.getByText('Oto yıkama değerlendirmeleriniz').waitFor(); await fits('ratings'); await layout(region('Profil Özeti'),region('Değerlendirmeler')); await look(main.getByRole('heading',{name:'Profil Özeti'}),['rgb(245, 158, 11)','14px']); await shot('degerlendirmeler'); const ratingsHeader=await header()
  if(width>=1024){const {title,back,icon,font}=ratingsHeader;assert.deepEqual([back[2],icon,font[1],title[0]-back[0]],[44,null,'30px',56],'desktop title row, no icon drawn');assert.ok(back[1]<title[1]+title[2]&&back[1]+back[2]>title[1],'arrow beside the title')}
  // 5702afb: on the phone the page is the app's bar (AccountPage → PanelPage PHONE_BAR, phoneBar.ts): the round 44px Geri at its
  // left, the 20px bold title centred (PHONE_H1), no icon; the word "Geri" of the lg arrow is not drawn there.
  else assert.deepEqual([ratingsHeader.back[2],ratingsHeader.icon,ratingsHeader.font[1],ratingsHeader.font[2]],[44,null,'20px','700'],'phone header')
  await main.getByRole('tab',{name:/Beğeni/}).click(); await region('Beğeniler').waitFor(); await pause(400); await shot('begeniler')
  state.failProfile=true; await go('/profilim/degerlendirmeler',''); await region('Değerlendirmeler').waitFor(); await main.getByText('Kullanıcı',{exact:true}).waitFor(); await main.getByText('Tüm değerlendirmeleriniz').waitFor(); assert.ok(asked.includes('/api/user/likes')&&!asked.includes('/api/user/likescar_wash')); assert.equal(await region('Profil Özeti').locator('[data-photo-placeholder]').count(),1); await shot('degerlendirmeler-profil-hatasi'); state.failProfile=false
  for(const owner of [false,true]){
    state.owner=owner; const url=owner?'/isletmem/sorular':'/profilim/sorular',who=owner?'isletme':'musteri'; step(owner?'OWNER':'HEADERS')
    await go(url,'car_wash'); await region('Soru ve Yanıtlar').waitFor(); await pause(400)
    const h1=main.getByRole('heading',{level:1}); assert.equal(await h1.innerText(),'Soru ve Yanıtlarım'); assert.ok(await h1.evaluate(n=>n.scrollWidth<=n.clientWidth),'h1 cut')
    // The business page has a notice between the header and the summary.
    const own=await header(); if(owner)own.summary=ratingsHeader.summary
    if(width<1024){
      // Below lg this page is the app's bar (AccountPage → PanelPage PHONE_BAR): the title and its subtitle inside the
      // 88px yellow bar (PHONE_BAR grid-rows minmax(88px,auto) since 5702afb), 20px bold (phoneBar.ts PHONE_H1 text-xl); the
      // ratings page keeps its own header under the bar, so the two are compared from lg only.
      assert.ok(own.title[1]>=0&&own.title[1]+own.title[2]<=88&&own.sub[1]+own.sub[2]<=88,'bar header: title '+own.title+', sub '+own.sub)
      assert.deepEqual([own.font[1],own.font[2]],['20px','700'],'the bar title is 20px bold')
    } else assert.deepEqual(own,ratingsHeader,'same header as the ratings page')
    await uncut('at rest')
    // Every choice, bold when chosen: no label is cut and no button moves.
    for(const w of {390:[360,390],1366:[1024,1280,1366]}[width]||[width]){
      await page.setViewportSize({width:w,height:width===390?844:900}); await pause(200); let places
      for(const name of ['Yanıtlananlar','Bekleyenler','Tümü']){
        const button=main.getByRole('button',{name,exact:true}); await button.click(); await pause(200)
        assert.equal(await button.getAttribute('aria-pressed'),'true'); await uncut(w+' '+name); await fits(w+' '+name)
        const now=await main.getByRole('group',{name:'Durum'}).evaluate(group=>{const g=group.getBoundingClientRect();return [...group.children].map(n=>{const b=n.getBoundingClientRect();return {x:b.left-g.left,width:b.width,inside:b.right<=g.right&&n.scrollWidth<=n.clientWidth}})})
        assert.ok(now.every(b=>b.inside),'filter buttons inside the row '+w+' '+name)
        if(places)assert.deepEqual(now,places,'filter buttons moved '+w+' '+name); places=now
        if(name==='Yanıtlananlar'&&!owner)await shot('suzgec-'+w)
      }
    }
    if(!owner)step('CUSTOMER')
    await fits(url); assert.equal(await main.locator('article').count(),owner?6:5)
    await layout(region('Profil Özeti'),region('Soru ve Yanıtlar')); const s=await box(region('Ara ve Filtrele')),l=await box(region('Soru ve Yanıtlar')); if(width<1024)assert.ok(l.y>=s.y+s.height); if(width===390)assert.ok(s.y>=(await box(region('Profil Özeti'))).y+100)
    for(const [n,c,z] of [['Profil Özeti','rgb(245, 158, 11)','14px'],['Ara ve Filtrele','rgb(59, 130, 246)','14px'],['Soru ve Yanıtlar',width>=1024?'rgb(4, 120, 87)':'rgb(16, 185, 129)','15px']])await look(main.getByRole('heading',{name:n,exact:true}),[c,z])
    assert.equal(await region('Soru ve Yanıtlar').evaluate(n=>getComputedStyle(n).backgroundColor),width>=1024?'rgb(255, 255, 255)':'rgba(220, 252, 231, 0.95)','list ground: green below 1024 only')
    await shot('sorular-'+who); assert.equal(await ask().count(),owner?0:1)
    // The questions pages are sub pages: below lg no tab bar is drawn (panelTabs.ts isTabBarPath); the FAB stays inside the screen, above the bar when there is one.
    if(width<1024&&!owner){
      if(width===390){const shown=page.locator('nav').filter({has:page.locator('a[href="/profilim"]')}).locator('visible=true'),f=await box(page.locator('[data-ask-button]')),n=await shown.count()?await box(shown.last()):null,screen=await page.evaluate(()=>innerHeight);assert.ok(f.y+f.height<=(n?n.y:screen),'FAB above bar '+JSON.stringify([f,n,screen]))
      const last=main.locator('article').last();await last.evaluate(n=>n.scrollIntoView({block:'end'}));await page.evaluate(()=>scrollBy(0,170));await pause(200);const c=await box(last);assert.ok(c.y+c.height<=f.y,'last card '+JSON.stringify([c,f]));await shot('sorular-son-kart');await page.evaluate(()=>scrollTo(0,0))}
    }
    if(!owner){
      await go(url,'industrial'); await region('Soru ve Yanıtlar').waitFor(); assert.equal(await main.locator('article').count(),6); assert.ok(asked.includes('questions/services')&&!asked.includes('questions/wash-services'))
      await ask().click(); const dlg=page.locator('dialog[open]').first(); await pause(250); await shot('soru-sor')
      const d=await box(dlg); if(width===390)assert.ok(Math.abs(d.y+d.height-844)<2&&d.width===390,'sheet '+JSON.stringify(d)); else assert.ok(d.y>40&&d.width<=520)
      await page.getByLabel('Sorunuz').fill('Açık mısınız?'); await page.getByRole('button',{name:'Gönder',exact:true}).click(); await page.getByRole('dialog',{name:'Eksik Bilgi'}).waitFor(); await pause(150); await shot('eksik-bilgi')
      await page.keyboard.press('Escape'); await page.getByText('Eksik Bilgi').waitFor({state:'detached'}); assert.ok(await dlg.isVisible(),'Escape closed only the result'); assert.equal(writes.length,0)
      await page.getByRole('button',{name:/Bir servis seçin/}).click(); await page.getByText('31 servis').waitFor(); assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Servis ara'); await shot('servis-sec')
      await page.keyboard.press('Escape'); await page.getByText('Servis Seçin:').waitFor(); assert.ok(await dlg.isVisible(),'Escape goes one step back')
      await page.getByRole('button',{name:/Bir servis seçin/}).click(); await page.getByLabel('Servis ara',{exact:true}).fill('çorlu'); await page.getByText('1 sonuç').waitFor(); await dlg.getByRole('button',{name:/Parlak/}).click()
      assert.equal(await page.getByLabel('Sorunuz').inputValue(),'Açık mısınız?'); await shot('soru-hazir')
      state.failWrite=true; await page.getByRole('button',{name:'Gönder',exact:true}).click(); await page.getByRole('dialog',{name:'Gönderim Hatası'}).waitFor(); await page.getByRole('button',{name:'Tamam'}).click(); assert.equal(await page.getByLabel('Sorunuz').inputValue(),'Açık mısınız?'); state.failWrite=false
      await page.getByRole('button',{name:'Gönder',exact:true}).dblclick(); await page.getByRole('dialog',{name:'Soru Gönderildi'}).waitFor(); await pause(150); await shot('soru-gonderildi'); assert.equal(writes.length,2,'one failed, one sent'); assert.deepEqual(writes[1][2],{serviceId:12,question:'Açık mısınız?'})
      await page.getByRole('button',{name:'Tamam'}).click(); await pause(1000); assert.equal(await page.locator('dialog[open]').count(),0)
      await main.getByRole('button',{name:'Bekleyenler'}).click(); await page.getByLabel('Sorularda ara').fill('zzz'); await main.getByText('Arama kriterlerine uygun soru bulunamadı').waitFor(); await shot('bos'); await main.getByRole('button',{name:'Aramayı temizle'}).click(); assert.equal(await main.locator('article').count(),5)
    }else{
      const menu=main.getByLabel('Soruyu bildir veya müşteriyi engelle'); assert.equal(await menu.count(),6); await menu.first().click(); await pause(150); await fits('menu'); await shot('bildir-menusu')
      // P16-4: the menu closes on Escape (the focus goes back to its button) and on a press anywhere else.
      const opened=()=>main.locator('details[open]').count()
      assert.equal(await opened(),1)
      await page.keyboard.press('Escape'); await pause(150)
      assert.equal(await opened(),0,'Escape closes the menu')
      assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Soruyu bildir veya müşteriyi engelle','the focus returns to the menu button')
      await menu.first().click(); await pause(100); assert.equal(await opened(),1)
      await main.getByRole('heading').first().click(); await pause(150)
      assert.equal(await opened(),0,'a press outside closes the menu')
      await main.getByRole('button',{name:'Yanıtla',exact:true}).first().click(); const dlg=page.getByRole('dialog',{name:'Soru Yanıtla'}); await dlg.waitFor(); await dlg.getByText('0/500').waitFor(); assert.ok(await dlg.getByRole('button',{name:'Yanıtı Gönder'}).isDisabled()); await dlg.getByLabel('Yanıtınız').fill('abc'); await dlg.getByText('3/500').waitFor(); await pause(150); await shot('yanitla')
      // Selecting text and releasing on the backdrop keeps the window; a click on the backdrop closes it.
      const t=await box(dlg.getByLabel('Yanıtınız')); await page.mouse.move(t.x+20,t.y+20); await page.mouse.down(); await page.mouse.move(5,5); await page.mouse.up(); assert.ok(await dlg.isVisible(),'drag'); 
      writes.length=0; await dlg.getByRole('button',{name:'Yanıtı Gönder'}).click(); await page.getByRole('dialog',{name:'Yanıt Gönderildi'}).waitFor(); await page.getByRole('button',{name:'Tamam'}).click(); assert.deepEqual(writes,[['PUT','questions/1/answer',{answer:'abc'}]]); await pause(800)
      await main.getByRole('button',{name:'Yanıtla',exact:true}).first().click(); await dlg.waitFor(); await page.mouse.click(5,5); await pause(150); assert.equal(await page.locator('dialog[open]').count(),0,'backdrop')
      writes.length=0; page.once('dialog',d=>d.accept()); await menu.first().click(); await main.getByRole('button',{name:'Kullanıcıyı Engelle'}).locator('visible=true').click(); await page.getByRole('dialog',{name:'Kullanıcı Engellendi'}).waitFor(); assert.equal(await main.locator('article').count(),3); assert.deepEqual(writes[0],['POST','kullanici-engelleri',{kullaniciId:45}]); await page.getByRole('button',{name:'Tamam'}).click()
      await menu.first().click(); const form=main.locator('details[open] form'); await form.getByLabel('Bildirim nedeni').selectOption('spam'); await form.getByRole('button',{name:'Bildir',exact:true}).click(); await main.getByText('Bildiriminiz alındı.').waitFor(); assert.deepEqual(writes[1],['POST','icerik-bildirimleri',{tur:'soru',icerikId:2,sebep:'spam'}]); await fits('reported'); await shot('bildirildi')
      state.failList=true; await go(url); await main.getByRole('heading',{name:'Bir Hata Oluştu'}).waitFor(); await shot('hata'); state.failList=false; await main.getByRole('button',{name:'Tekrar Dene'}).click(); await region('Soru ve Yanıtlar').waitFor()
      await page.evaluate(()=>{document.documentElement.classList.remove('light');document.documentElement.classList.add('dark')}); await pause(200); await shot('sorular-koyu')
    }
  }
  assert.deepEqual(errors,[]); step(''); console.log(width,'PASS',passed.join(' | '))
  }catch(error){
    console.error('ratings-questions',width,'FAIL at',current,{passed,errors})
    for(const p of ctx.pages())await p.screenshot({path:path.join(out,width+'-FAIL.png')}).catch(()=>{})
    throw error
  }finally{await ctx.close().catch(()=>{})}
}
module.exports=run
if(require.main===module)runLocal(run).then(()=>process.exit(0),error=>{console.error(error);process.exit(1)})
