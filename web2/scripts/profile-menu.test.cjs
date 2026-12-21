const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/profileMenu.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const r={}
new Function('exports',code)(r)
const labels=(s)=>s.items.map(i=>i.label)
test('non-wash customers see mobile past offers without losing the separate web requests',()=>{
  for(const pay of [true,false]){
    assert.deepEqual(r.profileMenu(false,pay,undefined,'car_wash'),r.profileMenu(false,pay))
    for(const type of ['all','industrial','insurance','roadside','car_rental']){
      const menu=r.profileMenu(false,pay,undefined,type)
      assert.equal(labels(menu[1])[0],'Favori Servislerim')
      assert.ok(menu[1].items.some(i=>i.label==='Geçmiş Tekliflerim' && i.href==='/profilim/teklifler?gecmis=1'))
      assert.ok(menu[3].items.some(i=>i.label==='Tekliflerim' && i.href==='/profilim/teklifler'))
      assert.deepEqual(r.profileMenu(true,pay,'car_wash',type),r.profileMenu(true,pay,'car_wash'))
    }
  }
})
test('selected business type controls owner shortcuts and leaves customer and web links intact',()=>{
  const wash=r.profileMenu(true,true,'car_wash')
  assert.deepEqual(wash,r.profileMenu(true,true))
  for (const type of ['industrial','insurance','all','roadside','car_rental']) {
    const menu=r.profileMenu(true,true,type)
    assert.deepEqual(labels(menu[0]),['Servis Bilgileri','Servis İmkanları','Çalışma Saatleri','Teknisyen Yönetimi'])
    assert.equal(menu[0].items[3].href,'/isletmem?bolum=ayarlar#personel')
    assert.equal(menu[1].items[1].label,'Geçmiş Servis Teklifleri')
    assert.equal(menu[1].items[1].href,'/profilim/randevular#teklifler')
    assert.equal(menu[1].items[2].href,'/isletmem?bolum=ayarlar#indirimler')
    assert.deepEqual(menu.slice(2),wash.slice(2))
    assert.deepEqual(r.profileMenu(false,true,type),r.profileMenu(false,true))
  }
})
test('customer menu carries the mobile sections and items',()=>{const m=r.profileMenu(false,true);assert.deepEqual(m.map(s=>s.title),['GENEL','GE\u00c7M\u0130\u015e VE FAVOR\u0130LER','AYARLAR VE DESTEK','D\u0130\u011eER']);assert.deepEqual(labels(m[0]),['Profili D\u00fczenle','Ara\u00e7lar\u0131m','TamirHanem C\u00fczdan']);assert.deepEqual(labels(m[1]),['Favori Oto Y\u0131kama Servislerim','Ge\u00e7mi\u015f \u00d6demelerim','Ge\u00e7mi\u015f Randevular\u0131m','Yorum ve Be\u011fenilerim','Soru ve Yan\u0131tlar\u0131m']);assert.deepEqual(labels(m[2]),['Bildirimler','Yard\u0131m Merkezi','Bize Ula\u015f\u0131n','Gizlilik ve Veri (KVKK)','Yasal Dok\u00fcmanlar']);assert.equal(m[1].items[1].href,'/profilim/odeme/gecmis');assert.ok(!m.flatMap(labels).includes('Ge\u00e7mi\u015f Tekliflerim'))})
test('lead-gen mode hides wallet, payment history and cards',()=>{const all=r.profileMenu(false,false).flatMap(s=>s.items.map(i=>i.href));for(const href of ['/profilim/cuzdanim','/profilim/odeme/gecmis','/profilim/odeme'])assert.ok(!all.includes(href))})
test('owner menu carries the mobile owner sections',()=>{const m=r.profileMenu(true,true);assert.deepEqual(m.map(s=>s.title),['\u0130\u015eLETME','M\u00dc\u015eTER\u0130LER','AYARLAR VE DESTEK','D\u0130\u011eER']);assert.deepEqual(labels(m[0]),['Servis Bilgileri','Hizmetler ve Fiyatlar','Servis \u0130mkanlar\u0131','\u00c7al\u0131\u015fma Saatleri','Kapal\u0131 Saatler','Personel']);assert.deepEqual(labels(m[1]),['Ge\u00e7mi\u015f Randevular','Servis \u0130ndirimleri','M\u00fc\u015fteri Yorumlar\u0131','Soru ve Yan\u0131tlar\u0131m']);assert.equal(m[1].items[3].href,'/isletmem/sorular');assert.deepEqual(labels(m[2]),labels(r.profileMenu(false,true)[2]));const hrefs=m.flatMap(s=>s.items.map(i=>i.href));for(const href of ['/profilim/araclar','/profilim/cuzdanim','/profilim/favoriler','/profilim/teklifler'])assert.ok(!hrefs.includes(href))})
test('existing web-only entries are kept',()=>{const hrefs=r.profileMenu(false,true)[3].items.map(i=>i.href);assert.deepEqual(hrefs,['/profilim/randevular','/profilim/teklifler','/profilim/odeme','/profilim/bildirimler','/profilim/engellenenler','/iletisim'])})
test('labels inside a menu are unique',()=>{for(const owner of [true,false]){const l=r.profileMenu(owner,true).flatMap(labels);assert.equal(new Set(l).size,l.length)}})
test('guests may open only help, support, legal and contact',()=>{const open=r.profileMenu(false,true).flatMap(s=>s.items).filter(i=>r.guestCanOpen(i.href)).map(i=>i.label);assert.deepEqual(open,['Yard\u0131m Merkezi','Bize Ula\u015f\u0131n','Yasal Dok\u00fcmanlar','\u0130leti\u015fim']);assert.equal(r.guestCanOpen('/profilim/duzenle'),false)})
test('legal list is the mobile seven in order',()=>{assert.deepEqual(r.LEGAL_DOCUMENTS.map(d=>d.slug),['kullanici-sozlesmesi','kvkk','gizlilik-politikasi','acik-riza','mesafeli-hizmet','iptal-iade','etk']);assert.deepEqual(r.LEGAL_DOCUMENTS.map(d=>d.href),['/kullanim-sartlari','/kvkk','/gizlilik','/acik-riza','/mesafeli-satis-sozlesmesi','/iptal-iade','/etk'])})
test('dialog texts',()=>{assert.equal(r.LOGIN_REQUIRED.title,'Giri\u015f Gerekli');assert.equal(r.LOGIN_REQUIRED.message,'Bu \u00f6zelli\u011fi kullanmak i\u00e7in giri\u015f yapman\u0131z gerekiyor. \u015eimdi giri\u015f yapmak ister misiniz?');assert.equal(r.LOGOUT_CONFIRM.message,'Hesab\u0131n\u0131zdan \u00e7\u0131k\u0131\u015f yapmak istedi\u011finize emin misiniz?')})

test('all eight business actions have distinct settings destinations',()=>{
  const links = r.profileMenu(true,true).flatMap(section=>section.items.map(item=>item.href))
    .filter(href=>href.startsWith('/isletmem?bolum=ayarlar'))
  assert.deepEqual(links.map(href=>href.split('#')[1]),
    ['bilgiler','fiyatlar','imkanlar','saatler','kapali','personel','indirimler','yorumlar'])
})

test('owner links keep the business section in the URL',()=>{
 const links=r.profileMenu(true,true).flatMap(x=>x.items).map(x=>x.href).filter(x=>x.includes('bolum=ayarlar'))
 assert.deepEqual(links.map(x=>x.split('#')[1]),['bilgiler','fiyatlar','imkanlar','saatler','kapali','personel','indirimler','yorumlar'])
})
