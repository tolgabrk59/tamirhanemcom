const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/profileMenu.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const r={}
new Function('exports',code)(r)
const labels=(s)=>s.items.map(i=>i.label)
test('only a stored car_wash choice hides the offers; no choice reads as "all", like the mobile store',()=>{
  for(const pay of [true,false]){
    for(const type of [undefined,'all','industrial','insurance','roadside','car_rental']){
      const menu=r.profileMenu(false,pay,undefined,type)
      assert.equal(labels(menu[1])[0],'Favori Servislerim')
      assert.ok(menu[1].items.some(i=>i.label==='Geçmiş Tekliflerim' && i.href==='/profilim/teklifler?gecmis=1'))
    }
    const wash=r.profileMenu(false,pay,undefined,'car_wash')
    assert.equal(labels(wash[1])[0],'Favori Oto Yıkama Servislerim')
    assert.ok(!wash.flatMap(s=>s.items).some(i=>i.href.startsWith('/profilim/teklifler')))
    for(const type of ['all','car_wash'])assert.deepEqual(r.profileMenu(true,pay,'car_wash',type),r.profileMenu(true,pay,'car_wash'))
  }
})
test('selected business type controls owner shortcuts and leaves customer and web links intact',()=>{
  const wash=r.profileMenu(true,true,'car_wash')
  assert.deepEqual(wash,r.profileMenu(true,true))
  for (const type of ['industrial','insurance','all','roadside','car_rental']) {
    const menu=r.profileMenu(true,true,type)
    // Mobile EditServiceProfile.tsx:891-905: the prices card has no type condition, so the link is there for every business.
    assert.deepEqual(labels(menu[0]),['Servis Bilgileri','Hizmetler ve Fiyatlar','Servis İmkanları','Çalışma Saatleri','Teknisyen Yönetimi'])
    assert.equal(menu[0].items[1].href,'/isletmem/fiyatlar')
    assert.equal(menu[0].items[4].href,'/isletmem/personel')
    assert.equal(menu[1].items[1].label,'Geçmiş Servis Teklifleri')
    assert.equal(menu[1].items[1].href,'/profilim/randevular#teklifler')
    assert.equal(menu[1].items[2].href,'/isletmem/indirimler')
    assert.deepEqual(menu.slice(2),wash.slice(2))
    assert.deepEqual(r.profileMenu(false,true,type),r.profileMenu(false,true))
  }
})
test('customer menu carries the mobile sections and items',()=>{const m=r.profileMenu(false,true);assert.deepEqual(m.map(s=>s.title),['GENEL','GE\u00c7M\u0130\u015e VE FAVOR\u0130LER','AYARLAR VE DESTEK','D\u0130\u011eER']);assert.deepEqual(labels(m[0]),['Profili D\u00fczenle','Ara\u00e7lar\u0131m','TamirHanem C\u00fczdan']);assert.deepEqual(labels(m[1]),['Favori Servislerim','Ge\u00e7mi\u015f \u00d6demelerim','Ge\u00e7mi\u015f Randevular\u0131m','Ge\u00e7mi\u015f Tekliflerim','Yorum ve Be\u011fenilerim','Soru ve Yan\u0131tlar\u0131m']);assert.deepEqual(labels(m[2]),['Bildirimler','Yard\u0131m Merkezi','Bize Ula\u015f\u0131n','Gizlilik ve Veri (KVKK)','Yasal Dok\u00fcmanlar']);assert.equal(m[1].items[1].href,'/profilim/odeme/gecmis')})
test('lead-gen mode hides wallet and payment history',()=>{const all=r.profileMenu(false,false).flatMap(s=>s.items.map(i=>i.href));for(const href of ['/profilim/cuzdanim','/profilim/odeme/gecmis'])assert.ok(!all.includes(href))})
test('owner menu carries the mobile owner sections',()=>{const m=r.profileMenu(true,true);assert.deepEqual(m.map(s=>s.title),['İŞLETME','MÜŞTERİLER','AYARLAR VE DESTEK']);assert.deepEqual(labels(m[0]),['Servis Bilgileri','Hizmetler ve Fiyatlar','Servis \u0130mkanlar\u0131','\u00c7al\u0131\u015fma Saatleri','Kapal\u0131 Saatler','Personel']);assert.deepEqual(labels(m[1]),['Ge\u00e7mi\u015f Randevular','Servis \u0130ndirimleri','M\u00fc\u015fteri Yorumlar\u0131','Soru ve Yan\u0131tlar\u0131m']);assert.equal(m[1].items[3].href,'/isletmem/sorular');assert.deepEqual(labels(m[2]),['Profili Düzenle',...labels(r.profileMenu(false,true)[2])]);const hrefs=m.flatMap(s=>s.items.map(i=>i.href));for(const href of ['/profilim/araclar','/profilim/cuzdanim','/profilim/favoriler','/profilim/teklifler'])assert.ok(!hrefs.includes(href))})
test('E31-05/06: only the customer has the web-only section; the owner has one personal data row in the settings; removed entries are gone',()=>{assert.deepEqual(r.profileMenu(false,true)[3].items.map(i=>i.href),['/profilim/bildirimler']);const own=r.profileMenu(true,true);assert.equal(own.length,3);assert.equal(own.flatMap(s=>s.items).filter(i=>i.href==='/profilim/duzenle').length,1);assert.ok(!own.flatMap(s=>s.items).some(i=>i.href==='/profilim/bildirimler'));for(const owner of [true,false]){const all=r.profileMenu(owner,true).flatMap(s=>s.items);for(const href of ['/profilim/odeme','/profilim/engellenenler','/profilim/randevular','/profilim/teklifler','/iletisim','/yardim'])assert.ok(!all.some(i=>i.href===href),href);assert.ok(all.every(i=>!('desc' in i)))}})
test('labels inside a menu are unique',()=>{for(const owner of [true,false]){const l=r.profileMenu(owner,true).flatMap(labels);assert.equal(new Set(l).size,l.length)}})
test('guests may open only help, support and legal',()=>{const open=r.profileMenu(false,true).flatMap(s=>s.items).filter(i=>r.guestCanOpen(i.href)).map(i=>i.href);assert.deepEqual(open,['/profilim/yardim','/profilim/destek','/profilim/yasal']);assert.equal(r.guestCanOpen('/profilim/duzenle'),false)})
test('legal list is the mobile seven in order',()=>{assert.deepEqual(r.LEGAL_DOCUMENTS.map(d=>d.slug),['kullanici-sozlesmesi','kvkk','gizlilik-politikasi','acik-riza','mesafeli-hizmet','iptal-iade','etk']);assert.deepEqual(r.LEGAL_DOCUMENTS.map(d=>d.href),['/kullanim-sartlari','/kvkk','/gizlilik','/acik-riza','/mesafeli-satis-sozlesmesi','/iptal-iade','/etk'])})
test('dialog texts',()=>{assert.equal(r.LOGIN_REQUIRED.title,'Giri\u015f Gerekli');assert.equal(r.LOGIN_REQUIRED.message,'Bu \u00f6zelli\u011fi kullanmak i\u00e7in giri\u015f yapman\u0131z gerekiyor. \u015eimdi giri\u015f yapmak ister misiniz?');assert.equal(r.LOGOUT_CONFIRM.message,'Hesab\u0131n\u0131zdan \u00e7\u0131k\u0131\u015f yapmak istedi\u011finize emin misiniz?')})

test('all eight business actions have their own page',()=>{
  const links = r.profileMenu(true,true).flatMap(section=>section.items.map(item=>item.href))
    .filter(href=>href.startsWith('/isletmem') && href!=='/isletmem/sorular')
  assert.deepEqual(links.map(href=>href.split('/')[2]),
    ['servis-bilgileri','fiyatlar','imkanlar','calisma-saatleri','kapali-saatler','personel','indirimler','yorumlar'])
})

test('owner links are plain paths: no section in the query or the hash',()=>{
 const links=r.profileMenu(true,true).flatMap(x=>x.items).map(x=>x.href).filter(x=>x.startsWith('/isletmem'))
 assert.equal(links.length,9)
 assert.deepEqual(links.filter(x=>/[?#]/.test(x)),[])
})

test('P08: history and legal texts have their own routes; only the legal list is open to guests',()=>{
  const find=(owner,label)=>r.profileMenu(owner,true).flatMap(s=>s.items).find(i=>i.label===label).href
  assert.equal(find(false,'Geçmiş Randevularım'),'/profilim/randevular/gecmis')
  assert.equal(find(true,'Geçmiş Randevular'),'/profilim/randevular/gecmis')
  for(const owner of [true,false])assert.equal(find(owner,'Yasal Dokümanlar'),'/profilim/yasal')
  assert.equal(r.guestCanOpen('/profilim/yasal'),true)
  assert.equal(r.guestCanOpen('/profilim/randevular/gecmis'),false)
})

// ---- E31: the page ----
const {jsx}=require('react/jsx-runtime')
const {createRenderer}=require('./_render.cjs')
const {appPath}=require('./_paths.cjs')
async function page(service,{fails=false,type='car_wash'}={}){
  const calls=[],box=({children})=>jsx('main',{children})
  const w=createRenderer({
    stubs:{'../../../../package.json':{default:require('../package.json')},'@/components/panel/PanelPage':{default:box},'@/app/(panel)/oto-yikama/HomeCards':{GuestBanner:()=>null},'@/components/account/ProfilePhotoDialog':{default:()=>null},
      '@/components/ServiceMode':{useStoredServiceType:()=>'car_wash'},'next/link':{default:({href,children,className,...rest})=>jsx('a',{href,className,'aria-label':rest['aria-label'],children})},
      '@/lib/mobil':{useAccount:()=>({account:service?{id:7,services:[{id:12}],service:{id:12,name:'Oto 12',service_type:type,picture:''}}:{id:7},checking:false,error:'',retryAccount(){}}),
        api:async path=>{calls.push(path);if(path.startsWith('services/')){if(fails)throw Error('500');return {data:{id:12,attributes:service}}}return {user:{}}}}},
    globals:{StorageEvent:class{},localStorage:{getItem:()=>JSON.stringify({id:7,username:'ali',jwt:'mock'}),removeItem(){}},fetch:async()=>Response.json({features:{paymentMode:'lead_gen'}}),
      window:{location:new URL('https://web.invalid/profilim'),addEventListener(){},removeEventListener(){},dispatchEvent(){}}},
  })
  w.set(jsx(w.load(appPath('profilim/page.tsx')).default,{}))
  await w.settle()
  return Object.assign(w,{calls,warning:()=>w.find(n=>n.type==='a'&&n.props.href==='/isletmem/calisma-saatleri'&&w.text(n).includes('tanımlı değil'))})
}
test('E31-01 a business without opening hours is warned above the menu; otherwise and after a failed read it is not',async()=>{
  const w=await page({working_hours:null})
  assert.equal(w.warning().length,1)
  assert.equal(w.text(w.warning()[0]),'Çalışma saatleriniz tanımlı değilTanımlanana kadar servisinize randevu alınamaz. Ayarlamak için dokunun.')
  assert.ok(w.text().indexOf('tanımlı değil')<w.text().indexOf('Servis Bilgileri'))
  for(const [record,options] of [[{is_open_24_7:true}],[{working_hours:{monday:{open:'09:00',close:'18:00'}}}],[{working_hours:null},{fails:true}]])
    assert.equal((await page(record,options)).warning().length,0)
  const customer=await page(null)
  assert.equal(customer.warning().length,0)
  assert.ok(!customer.calls.some(path=>path.startsWith('services/')),'a customer asks for no business')
})
test('E31-02/03/05/09 owner page: title, settings bell, no web-only blocks, brand and version',async()=>{
  const w=await page({is_open_24_7:true})
  assert.deepEqual(w.find(n=>n.type==='h1').map(n=>w.text(n)),['İşletmem'])
  assert.equal(w.find(n=>n.props['aria-label']==='Bildirim ayarları')[0].props.href,'/profilim/tercihler')
  assert.doesNotMatch(w.text(),/DİĞER|Gelen Bildirimler|E-POSTA/)
  assert.ok(w.text().includes('Tamirhanemv'+require('../package.json').version))
})
