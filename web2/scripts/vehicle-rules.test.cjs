const path=require('node:path')
process.chdir(path.join(__dirname,'..')) // the loaders below resolve src/ from the working folder
const { srcPath }=require('./_paths.cjs')
const { createRenderer, read }=require('./_render.cjs')
const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/vehicleRules.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const r={}
new Function('exports',code)(r)
const modes={}
const modeCode=ts.transpileModule(require('fs').readFileSync('src/lib/serviceMode.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
new Function('exports',modeCode)(modes)
test('unavailable configuration uses the mobile car wash default',()=>{
  const enabled=modes.enabledModes(null)
  assert.deepEqual(enabled,['car_wash'])
  assert.equal(modes.selectedMode(enabled,'industrial').type,'car_wash')
})
test('only centrally enabled service choices can be restored',()=>{
  const enabled=modes.enabledModes(['all','roadside','insurance','car_rental'])
  assert.deepEqual(enabled,['car_wash','industrial'])
  assert.equal(modes.selectedMode(enabled,'industrial').type,'industrial')
  assert.equal(modes.selectedMode(enabled,'roadside').type,'car_wash')
  assert.equal(modes.selectedMode(['industrial'],null).type,'industrial')
  assert.equal(modes.selectedMode([],null).choice,undefined)
})
test('insurance uses the general flow and retains the picker label',()=>{
  assert.deepEqual(modes.selectedMode(['insurance'],'insurance'),{choice:'insurance',type:'all'})
  assert.equal(modes.selectedMode(modes.enabledModes([]),null).type,'all')
})
test('model years run from this year down to 1985, next year is added from October',()=>{const sep=r.modelYears(new Date(2026,8,30));assert.equal(sep[0],2026);assert.equal(sep[sep.length-1],1985);assert.equal(sep.length,42);const oct=r.modelYears(new Date(2026,9,1));assert.equal(oct[0],2027);assert.equal(oct[oct.length-1],1985);assert.equal(r.modelYears(new Date(2026,11,19))[0],2027);assert.equal(r.modelYears(new Date(2027,0,1))[0],2027)})
test('plate input rules per plate kind',()=>{assert.equal(r.plateMaxLength(false),12);assert.equal(r.plateMaxLength(true),15);assert.equal(r.platePlaceholder(false),'34 ABC 123');assert.equal(r.platePlaceholder(true),'AB 1234 CD');assert.equal(r.plateCountry(false,'DE'),'TR');assert.equal(r.plateCountry(true,'FR'),'FR');assert.equal(r.plateUpper('34 abc ı i'),'34 ABC I I')})
test('foreign plate toggle defaults to Germany and returns to Turkey',()=>{assert.deepEqual(r.toggleForeign(false),{isForeign:true,country:'DE'});assert.deepEqual(r.toggleForeign(true),{isForeign:false,country:'TR'})})
test('country options are labelled like the mobile picker',()=>{assert.deepEqual(r.countryOptions({TR:{name:'T\u00fcrkiye',code:'TR'},DE:{name:'Almanya'},bad:{name:'x'}}),[{label:'T\u00fcrkiye (TR)',value:'TR'},{label:'Almanya (DE)',value:'DE'}]);assert.deepEqual(r.countryOptions(null),[]);assert.equal(r.isCountryCode('DE'),true);assert.equal(r.isCountryCode('de'),false);assert.equal(r.isCountryCode('DEU'),false)})
test('a wrong plate format blocks only outside car-wash mode',()=>{const bad={valid:false,message:'Ge\u00e7ersiz il kodu'};assert.equal(r.plateFormatError(bad,true),'');assert.equal(r.plateFormatError(bad,false),'Ge\u00e7ersiz il kodu');assert.equal(r.plateFormatError({valid:false},false),'Ge\u00e7ersiz plaka format\u0131');assert.equal(r.plateFormatError({valid:true},false),'');assert.equal(r.plateFormatError(null,false),'');assert.equal(r.plateFormatError(bad,modes.selectedMode(modes.enabledModes(null),null).type==='car_wash'),'')})
test('add flow: car wash creates directly, otherwise the plate check decides',()=>{assert.deepEqual(r.addDecision({valid:false,message:'x'},true),{action:'create'});assert.deepEqual(r.addDecision({valid:false,message:'x'},false),{action:'reject',message:'x'});assert.deepEqual(r.addDecision({valid:false},false),{action:'reject',message:'Ge\u00e7ersiz plaka format\u0131'});assert.deepEqual(r.addDecision({valid:true,exists:true},false),{action:'claim'});assert.deepEqual(r.addDecision({valid:true},false),{action:'create'});assert.deepEqual(r.addDecision(null,false),{action:'create'})})
test('step after create',()=>{assert.equal(r.afterCreate(false,true),'success');assert.equal(r.afterCreate(true,true),'success');assert.equal(r.afterCreate(true,false),'registration');assert.equal(r.afterCreate(false,false),'verifyPrompt')})
test('content preference is asked after the first vehicle, never in car-wash mode',()=>{assert.equal(r.asksPreference(1,false),true);assert.equal(r.asksPreference(2,false),false);assert.equal(r.asksPreference(1,true),false);assert.equal(r.asksPreference(1,modes.selectedMode(modes.enabledModes(null),null).type==='car_wash'),false)})
test('mileage keeps digits only and zero gets the mobile hint',()=>{assert.equal(r.digitsOnly('12.5a0'),'1250');assert.equal(r.mileageHint('0'),'Ge\u00e7erli km girin');assert.equal(r.mileageHint('000'),'Ge\u00e7erli km girin');assert.equal(r.mileageHint(''),'');assert.equal(r.mileageHint('120000'),'')})
test('VIN is capitalised and cut at 17 characters',()=>{assert.equal(r.VIN_MAX,17);assert.equal(r.cleanVin('wvwzzz1jzxw0000019'),'WVWZZZ1JZXW000001')})
test('post-register form reports one field at a time',()=>{const v={brand:'Fiat',model:'Egea',year:2020,plate:'34ABC123',mileage:'5000',fuelType:'Dizel'};assert.equal(r.postRegisterError(v),null);assert.equal(r.postRegisterError({...v,year:''}),'L\u00fctfen marka, model ve y\u0131l se\u00e7in.');assert.equal(r.postRegisterError({...v,plate:'  '}),'L\u00fctfen arac\u0131n\u0131z\u0131n plakas\u0131n\u0131 girin.');assert.equal(r.postRegisterError({...v,mileage:''}),'L\u00fctfen arac\u0131n\u0131z\u0131n kilometresini girin.');assert.equal(r.postRegisterError({...v,fuelType:null}),'L\u00fctfen yak\u0131t t\u00fcr\u00fc se\u00e7in.');assert.equal(r.postRegisterError({...v,mileage:'abc'}),'Kilometre alan\u0131 sadece rakamlardan olu\u015fmal\u0131d\u0131r.');assert.equal(r.postRegisterError({...v,mileage:'0'}),null)})
test('registration document: image up to 10 MB',()=>{for(const type of ['image/jpeg','image/png','image/webp','image/heic','IMAGE/JPEG'])assert.equal(r.registrationFileError({type,size:10*1024*1024}),null);assert.equal(r.registrationFileError(null),r.TEXT.registrationMissing);assert.equal(r.registrationFileError({type:'application/pdf',size:10}),r.TEXT.registrationType);assert.equal(r.registrationFileError({type:'image/png',size:10*1024*1024+1}),r.TEXT.registrationSize);assert.equal(r.registrationFileError({type:'image/png',size:0}),r.TEXT.registrationSize)})
test('vehicle photo: JPEG, PNG or WebP up to 10 MB',()=>{for(const type of ['image/jpeg','image/png','image/webp'])assert.equal(r.vehicleImageError({type,size:10*1024*1024}),null);assert.ok(r.vehicleImageError({type:'image/gif',size:5}));assert.ok(r.vehicleImageError({type:'image/png',size:10*1024*1024+1}));assert.ok(r.vehicleImageError(null))})
test('media url accepts both Strapi shapes',()=>{const o='https://api.example';assert.equal(r.mediaUrl({url:'/uploads/a.jpg'},o),o+'/uploads/a.jpg');assert.equal(r.mediaUrl({data:{attributes:{url:'https://cdn/x.png'}}},o),'https://cdn/x.png');assert.equal(r.mediaUrl(null,o),'');assert.equal(r.mediaUrl({data:null},o),'')})
test('own duplicate code is shown with the mobile text',()=>{assert.equal(r.serverVehicleError('Bu plaka zaten araclariniz arasinda kayitli.','DUPLICATE_PLATE_OWN','x'),'Bu plaka zaten ara\u00e7lar\u0131n\u0131z aras\u0131nda kay\u0131tl\u0131.');assert.equal(r.serverVehicleError('Ge\u00e7ersiz il kodu',undefined,'x'),'Ge\u00e7ersiz il kodu');assert.equal(r.serverVehicleError('',undefined,'x'),'x')})
test('dialog texts match the mobile app',()=>{const t=r.TEXT;assert.equal(t.deleteTitle,'Arac\u0131 Sil?');assert.equal(t.deleteBody,'Bu i\u015flem geri al\u0131namaz. Devam etmek istiyor musunuz?');assert.equal(t.fixPlate,'Plakay\u0131 d\u00fczeltiniz');assert.equal(t.plateTakenTitle,'Plaka Zaten Kay\u0131tl\u0131');assert.equal(t.plateTakenBody,'Bu plaka ba\u015fka bir hesapta kay\u0131tl\u0131. Arac\u0131 \u00fczerinize almak i\u00e7in do\u011frulama yapmal\u0131s\u0131n\u0131z.');assert.equal(t.addedBody,'Servis i\u015flemlerine devam etmek i\u00e7in arac\u0131n\u0131z\u0131 do\u011frulaman\u0131z \u00f6nerilir.');assert.match(r.registrationInfo('Fiat Egea'),/^Fiat Egea arac\u0131n\u0131z\u0131n randevu/)})

const PAGE=srcPath('src/app/profilim/araclar/page.tsx')
const reply=(data,status=200)=>({ok:status<400,status,json:async()=>data})
const BRANDS='/api/user/vehicles/catalog'
const FORMS=['Araç Ekle','Yeni Araç Ekle','Aracı Düzenle']
const CAR={id:5,brand:'Fiat',model:'Egea',year:2020,plate:'34ABC123',mileage:5000,fuelType:'Dizel',package:'Lounge',inspectionDate:'2027-01-02',lastMaintenanceMileage:4000,chassisNumber:'WVW1',countryCode:'TR',isVerified:false,image:''}
// The real page with a fake server and the real stored service type. Industrial by default, so the plate check would run if nothing skipped it.
async function garage({search='?ekle=1',strict=false,brands=()=>reply({success:true,data:['Fiat','Ford','FIAT Professional']}),create=()=>reply({success:true,id:7}),taken=false,late=false,stored='industrial',vehicles=()=>[]}={}){
  let enable
  const calls=[],moves=[],apiCalls=[],picked=[]
  const user={id:1,username:'a',jwt:'x'}
  const fetch=async(url,{method='GET'}={})=>{
    calls.push(method+' '+url)
    if(method==='POST')return create()
    if(url.includes('check=')&&taken)return reply({valid:true,exists:true})
    if(url===BRANDS)return brands()
    if(url.startsWith(BRANDS+'?'))return reply({success:true,data:url.includes('model=')?['Easy','Lounge']:['Egea','Doblo']})
    if(url.includes('check='))return reply({valid:true})
    return reply({success:true,data:url==='/api/user/vehicles'?vehicles():[]})
  }
  const router={replace:url=>moves.push(url)}
  // Focus stand-in: the form's dialog gets its ref like in the browser.
  const document={activeElement:null,addEventListener(){},removeEventListener(){}}
  const box={focused:0,inside:[],contains:el=>el===box||box.inside.includes(el),focus(){box.focused++;document.activeElement=box}}
  const sheet={focus(){document.activeElement=sheet}}
  const runtime=require('react/jsx-runtime')
  const attach=make=>(type,props,key)=>{
    if(props.role==='dialog'&&props.ref)props.ref.current=FORMS.includes(props['aria-label'])?box:sheet
    if(props.type==='file'&&props.ref)props.ref.current={click(){picked.push(props.capture||'gallery')}}
    return make(type,props,key)
  }
  const page=createRenderer({
    strict,
    stubs:{
      'react/jsx-runtime':{...runtime,jsx:attach(runtime.jsx),jsxs:attach(runtime.jsxs)},
      'next/navigation':{useRouter:()=>router},
      'next/link':{default:'a'},
      '@/components/icons':new Proxy({},{get:()=>'svg'}),
      '@/components/icons/mobil':new Proxy({},{get:()=>'svg'}),
      ...(late&&{'@/components/ServiceMode':{useStoredServiceType:()=>{
        const [type,set]=page.react.useState()
        enable=()=>set('industrial')
        return type
      }}}),
      '@/lib/mobil':{token:()=>user.jwt,mobileButton:'mobile-button',api:async(...args)=>{
        apiCalls.push(args)
        if(args[0]==='service-flags')throw new Error('503')
        return {}
      }},
      // The page's title row (and with it the "Araç Ekle" button) is drawn by PanelPage's actions.
      '@/components/panel/PanelPage':{default:({className,children,actions})=>page.react.createElement('div',{className},actions?page.react.createElement('div',null,actions):null,children)},
      '@/components/panel/RequireAccount':{LoginRequired:()=>null},
      '@/components/panel/useGoBack':{useGoBack:()=>()=>{}},
    },
    globals:{fetch,document,URL:{createObjectURL:()=>'blob:photo'},window:{location:{search},addEventListener(){},removeEventListener(){}},
      localStorage:{getItem:key=>key==='th_user'?JSON.stringify(user):key==='th-service-type-1'?stored:null}},
  })
  page.set(page.react.createElement(page.load(PAGE).default))
  await page.settle()
  const field=id=>page.find(node=>node.props.id===id)[0]
  const dialog=name=>page.find(node=>node.props.role==='dialog'&&node.props['aria-label']===name)[0]
  const inside=(name,test)=>page.find((node,parents)=>test(node)&&parents.some(parent=>parent.props.role==='dialog'&&parent.props['aria-label']===name))
  // Bubbles like the browser until a handler stops it.
  const click=async node=>{
    let stopped=false
    for(const target of [node,...[...node.parents].reverse()]){
      target.props.onClick?.({target:node,currentTarget:target,preventDefault(){},stopPropagation(){stopped=true}})
      if(stopped)break
    }
    await page.settle()
  }
  const choose=async(id,title,value)=>{
    await click(field(id))
    await click(inside(title,node=>node.type==='button'&&page.text(node)===value)[0])
  }
  return {
    page,calls,moves,field,document,box,apiCalls,picked,dialog,inside,click,choose,enable:()=>enable(),
    posts:()=>calls.filter(call=>call.startsWith('POST')).length,
    alerts:()=>page.find(node=>node.props.role==='alert').map(node=>page.text(node)),
    async add(){await click(page.find(node=>node.type==='button'&&/Araç Ekle/.test(page.text(node)))[0])},
    async fill(){
      const quick=field('arac-marka').type==='select'
      if(!quick)for(const args of [['arac-marka','Marka Seçin','Fiat'],['arac-model','Model Seçin','Egea'],['arac-yil','Yıl Seçin','2020']])await choose(...args)
      for(const [id,value] of [...(quick?[['arac-marka','Fiat'],['arac-model','Egea'],['arac-yil','2020']]:[]),['arac-plaka','34 ABC 123'],['arac-kilometre','5000']]){
        field(id).props.onChange({target:{value}})
        await page.settle()
      }
      page.press('Dizel')
      await page.settle()
      await field('arac-plaka').props.onBlur()
      await page.settle()
    },
  }
}
const SAVE='Kaydet ve Devam Et'

test('post-register save: two clicks send one POST, the button stays locked until the page changes, no plate check',async()=>{
  let free
  const w=await garage({create:()=>new Promise(done=>{free=()=>done(reply({success:true,id:7}))})})
  await w.fill()
  w.page.press(SAVE); w.page.press(SAVE) // both before the next render
  await w.page.settle()
  assert.equal(w.posts(),1)
  assert.equal(w.page.button('Kaydediliyor...').props.disabled,true,'locked while saving')
  free()
  await w.page.settle()
  assert.deepEqual(w.moves,['/hizmet-sec'])
  const button=w.page.button('Kaydediliyor...')
  assert.equal(button.props.disabled,true,'locked after success')
  await button.props.onClick()
  await w.page.settle()
  assert.equal(w.posts(),1)
  assert.equal(w.calls.filter(call=>call.includes('check=')).length,0)
  assert.equal(w.calls.filter(call=>call==='GET /api/user/vehicles').length,1,'the list is not read again')
  assert.equal(w.page.find(node=>node.props.role==='alertdialog').length,0)
  assert.match(read(PAGE),/addDecision\(check, skip\)/)
})

test('post-register save: a server or network error unlocks the button and a retry works',async()=>{
  const answers=[()=>reply({success:false,error:'Sunucu metni'},400),()=>reply({},500),()=>{throw new TypeError('offline')},()=>reply({success:true,id:7})]
  const w=await garage({create:()=>answers.shift()()})
  await w.fill()
  for(const message of ['Sunucu metni','Araç kaydı sırasında bir hata oluştu.','Araç bilgileri kaydedilirken bir sorun oluştu. Lütfen tekrar deneyin.']){
    w.page.press(SAVE)
    await w.page.settle()
    assert.deepEqual(w.alerts(),[message])
    assert.equal(w.page.button(SAVE).props.disabled,false)
    assert.deepEqual(w.moves,[])
  }
  w.page.press(SAVE)
  await w.page.settle()
  assert.deepEqual([w.posts(),w.moves],[4,['/hizmet-sec']])
})

test('Şimdilik Atla, X and Escape leave without a POST; the backdrop does nothing',async()=>{
  const dialog=w=>w.page.find(node=>node.props.role==='dialog')[0]
  const leave=[
    w=>w.page.press('Şimdilik Atla'),
    w=>w.page.find(node=>node.props['aria-label']==='Kapat')[0].props.onClick(),
    w=>dialog(w).props.onKeyDown({key:'Escape'}),
  ]
  for(const action of leave){
    const w=await garage()
    await w.fill()
    const box={}
    dialog(w).props.onClick({target:box,currentTarget:box})
    await w.page.settle()
    assert.ok(dialog(w))
    assert.deepEqual(w.moves,[])
    action(w)
    await w.page.settle()
    assert.deepEqual([w.posts(),w.moves],[0,['/hizmet-sec']])
  }
})

test('post-register save: Şimdilik Atla, X and Escape wait for the answer; an error opens them again',async()=>{
  let free
  const w=await garage({create:()=>new Promise(done=>{free=()=>done(reply({success:false,error:'Sunucu metni'},400))})})
  await w.fill()
  const close=()=>w.page.find(node=>node.props['aria-label']==='Kapat')[0]
  const skip=()=>w.page.button('Şimdilik Atla')
  const escape=()=>w.page.find(node=>node.props.role==='dialog')[0].props.onKeyDown({key:'Escape'})
  w.page.press(SAVE)
  skip().props.onClick(); close().props.onClick(); escape() // before the disabled buttons are drawn
  await w.page.settle()
  assert.deepEqual([skip().props.disabled,close().props.disabled],[true,true])
  escape()
  await w.page.settle()
  assert.deepEqual(w.moves,[])
  free()
  await w.page.settle()
  assert.deepEqual([skip().props.disabled,close().props.disabled,w.alerts()],[false,false,['Sunucu metni']])
  escape()
  assert.deepEqual(w.moves,['/hizmet-sec'])
})

test('post-register save: a late success moves the user only while the page is open, also in StrictMode',async()=>{
  for(const strict of [false,true])for(const left of [false,true]){
    let free
    const w=await garage({strict,create:()=>new Promise(done=>{free=()=>done(reply({success:true,id:7}))})})
    await w.fill()
    w.page.press(SAVE)
    await w.page.settle()
    if(left){w.page.set(null);await w.page.settle();assert.equal(w.page.instances,0)}
    free()
    await w.page.settle()
    assert.deepEqual([w.posts(),w.moves],[1,left?[]:['/hizmet-sec']],`strict ${strict}, left ${left}`)
  }
})

test('brand list: every failed or empty answer shows an alert; Tekrar dene loads the brands',async()=>{
  const bad={
    http:()=>reply({success:true,data:['Fiat']},500),
    refused:()=>reply({success:false,data:['Fiat']}),
    empty:()=>reply({success:true,data:[]}),
    shape:()=>reply({success:true,data:{length:1}}),
    network:()=>{throw new TypeError('offline')},
  }
  for(const [name,answer] of Object.entries(bad)){
    let current=answer
    const w=await garage({brands:()=>current()})
    assert.deepEqual(w.alerts(),['Markalar yüklenemedi.Tekrar dene'],name)
    current=()=>reply({success:true,data:['Fiat']})
    w.page.press('Tekrar dene')
    await w.page.settle()
    assert.deepEqual(w.alerts(),[],name)
    assert.match(w.page.text(w.field('arac-marka')),/Fiat/)
  }
})

test('brand, model and year have visible labels in the post-register form only; the garage form still checks the plate',async()=>{
  const labels=w=>['arac-marka','arac-model','arac-yil'].map(id=>w.page.find(node=>node.type==='label'&&node.props.htmlFor===id).map(node=>w.page.text(node)).join())
  const quick=await garage()
  assert.deepEqual(labels(quick),['Marka *','Model *','Yıl *'])
  const w=await garage({search:''})
  w.page.find(node=>node.type==='button'&&/Araç Ekle/.test(w.page.text(node)))[0].props.onClick()
  await w.page.settle()
  assert.equal(w.page.find(node=>node.props.role==='dialog')[0].props['aria-label'],'Yeni Araç Ekle')
  assert.deepEqual(labels(w),['','',''])
  assert.match(w.page.text(),/Marka & Model/)
  assert.deepEqual(['arac-marka','arac-model','arac-yil'].map(id=>[w.field(id).type,w.page.text(w.field(id))]),[['button','Marka Seçiniz'],['button','Model Seçiniz'],['button','Yıl Seçiniz']])
  assert.match(w.page.text(),/Araç Fotoğrafı.*Yabancı Plaka.*Şase No/)
  await w.fill()
  assert.equal(w.calls.filter(call=>call.includes('check=')).length,1)
  w.page.press('Ekle')
  await w.page.settle()
  assert.deepEqual([w.posts(),w.moves],[1,[]])
  assert.equal(w.page.find(node=>node.props.role==='alertdialog').length,1)
})

test('legacy vehicle fuel codes are shown with Turkish labels',()=>{
  const page=read(PAGE)
  const source=page.match(/const FUEL_CODES[\s\S]*?const normalizeFuelType = \(value: string\) => FUEL_CODES\[value\] \|\| value/)
  assert.ok(source)
  const javascript=source[0].replace(/: Record<string, string>/,'').replace(/: string/,'')
  const normalize=new Function(`${javascript}; return normalizeFuelType`)()
  assert.equal(normalize('gasoline'),'Benzin')
  assert.equal(normalize('diesel'),'Dizel')
  assert.equal(normalize('electric'),'Elektrik')
  assert.equal(normalize('hybrid'),'Hibrit')
  assert.equal(normalize('lpg'),'Benzin&LPG')
  assert.equal(normalize('cng'),'cng')
})

// ── P10 review ──
test('form focus: the dialog takes it on opening (sign-up, add), typing keeps it, a refused save gives it back',async()=>{
  const add=await garage({search:''})
  assert.equal(add.box.focused,0,'nothing is open')
  add.page.find(node=>node.type==='button'&&/Araç Ekle/.test(add.page.text(node)))[0].props.onClick()
  await add.page.settle()
  assert.equal(add.box.focused,1)
  const w=await garage({create:()=>reply({success:false,error:'Sunucu metni'},400)})
  const dialog=w.page.find(node=>node.props.role==='dialog')[0]
  assert.equal(dialog.props.tabIndex,-1)
  assert.deepEqual([w.box.focused,w.document.activeElement===w.box],[1,true],'Escape reaches the dialog at once')
  const field={}
  w.box.inside.push(field); w.document.activeElement=field
  await w.fill()
  assert.equal(w.box.focused,1,'typing does not lose the field')
  w.page.press(SAVE)
  w.document.activeElement=null // the disabled button drops the focus
  await w.page.settle()
  assert.deepEqual([w.alerts(),w.box.focused],[['Sunucu metni'],2])
  w.document.activeElement=field // saved with the keyboard: the field was never left
  w.page.press(SAVE)
  await w.page.settle()
  assert.deepEqual([w.posts(),w.document.activeElement===field,w.box.focused],[2,true,2])
})

test('form focus: opened before the stored service type is read, the dialog takes it once it is drawn',async()=>{
  const w=await garage({late:true})
  assert.deepEqual([w.page.find(node=>node.props.role==='dialog').length,w.box.focused],[0,0])
  w.enable()
  await w.page.settle()
  assert.deepEqual([w.page.find(node=>node.props.role==='dialog').length,w.box.focused,w.document.activeElement===w.box],[1,1,true])
})

test('no window or toast sits in the animated box: its kept opacity would put it under the panel bars',async()=>{
  const w=await garage({search:'',taken:true})
  w.page.find(node=>node.type==='button'&&/Araç Ekle/.test(w.page.text(node)))[0].props.onClick()
  await w.page.settle()
  await w.fill()
  w.page.press('Ekle')
  await w.page.settle()
  const animated=node=>/animate-fade-in/.test(node.props.className||'')
  const windows=w.page.find(node=>/^(alert)?dialog$/.test(node.props.role||''))
  assert.deepEqual(windows.map(node=>[node.props.role,node.parents.some(animated)]),[['dialog',false],['alertdialog',false]])
  assert.equal(w.page.find(animated).length,1,'the page itself still fades in')
})

test('form focus: the plate question keeps its own; the form takes it back afterwards',async()=>{
  const w=await garage({search:'',taken:true})
  w.page.find(node=>node.type==='button'&&/Araç Ekle/.test(w.page.text(node)))[0].props.onClick()
  await w.page.settle()
  await w.fill()
  w.document.activeElement=null
  w.page.press('Ekle')
  await w.page.settle()
  assert.equal(w.page.find(node=>node.props.role==='alertdialog').length,1)
  assert.equal(w.document.activeElement,null)
  w.page.press('Vazgeç')
  await w.page.settle()
  assert.equal(w.document.activeElement,w.box)
})

test('post-register save: a typed inspection date before today is refused; today, later and empty pass; the garage form has no such rule',async()=>{
  const day=offset=>{const d=new Date();d.setDate(d.getDate()+offset);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
  for(const [value,posts] of [[day(-1),0],['0024-01-01',0],[day(0),1],[day(1),1],['',1]]){
    const w=await garage()
    await w.fill()
    w.field('arac-muayene-tarihi').props.onChange({target:{value}})
    await w.page.settle()
    w.page.press(SAVE)
    await w.page.settle()
    assert.deepEqual([w.posts(),w.alerts()],[posts,posts?[]:['Muayene geçerlilik tarihi bugünden önce olamaz.']],value)
  }
  const w=await garage({search:''})
  w.page.find(node=>node.type==='button'&&/Araç Ekle/.test(w.page.text(node)))[0].props.onClick()
  await w.page.settle()
  await w.fill()
  w.page.find(node=>node.props.type==='date')[0].props.onChange({target:{value:day(-1)}})
  await w.page.settle()
  w.page.press('Ekle')
  await w.page.settle()
  assert.equal(w.posts(),1)
})

// ── P15-B ──
const file=type=>({target:{files:[{type,size:1000}],value:'x'}})

test('E21-02 photo window: gallery or camera, remove only with a photo, cancel and Escape close this window alone',async()=>{
  const w=await garage({search:''})
  await w.add()
  const photo=()=>w.page.find(node=>node.type==='button'&&/Fotoğraf eklemek için dokunun/.test(w.page.text(node)))[0]
  const inputs=()=>w.page.find(node=>node.props.type==='file')
  assert.equal(w.dialog('Araç Fotoğrafı'),undefined)
  await w.click(photo())
  assert.match(w.page.text(w.dialog('Araç Fotoğrafı')),/Aracınızın fotoğrafını ekleyin veya değiştirin.*Galeriden Seç.*Mevcut fotoğraflardan seç.*Fotoğraf Çek.*Kamerayı kullanarak çek.*İptal/)
  assert.deepEqual(inputs().map(node=>[node.props.capture,node.props.accept]),[[undefined,'image/jpeg,image/png,image/webp'],['environment','image/jpeg,image/png,image/webp']])
  assert.doesNotMatch(w.page.text(),/Fotoğrafı Kaldır/)
  await w.click(w.page.button('İptal'))
  assert.deepEqual([!!w.dialog('Araç Fotoğrafı'),!!w.dialog('Yeni Araç Ekle')],[false,true])
  assert.equal(w.document.activeElement,w.box,'the focus goes back to the form')
  await w.click(photo())
  let stopped=false
  w.dialog('Araç Fotoğrafı').props.onKeyDown({key:'Escape',stopPropagation(){stopped=true}})
  await w.page.settle()
  assert.deepEqual([stopped,!!w.dialog('Araç Fotoğrafı'),!!w.dialog('Yeni Araç Ekle')],[true,false,true])
  for(const [name,source] of [['Galeriden Seç','gallery'],['Fotoğraf Çek','environment']]){
    await w.click(photo())
    await w.click(w.inside('Araç Fotoğrafı',node=>node.type==='button'&&w.page.text(node).startsWith(name))[0])
    assert.equal(w.picked.at(-1),source)
    assert.equal(w.dialog('Araç Fotoğrafı'),undefined,'choosing closes the window')
    assert.equal(inputs().length,2,'the inputs wait for the answer of the browser')
  }
  const badge=()=>w.page.find(node=>'data-photo-badge' in node.props).length
  assert.equal(badge(),0)
  inputs()[1].props.onChange(file('image/png'))
  await w.page.settle()
  const preview=w.page.find(node=>node.type==='img'&&node.props.src==='blob:photo')[0]
  assert.ok(preview)
  assert.equal(badge(),1)
  await w.click(preview)
  await w.click(w.page.button('Fotoğrafı Kaldır'))
  assert.deepEqual([badge(),!!w.dialog('Araç Fotoğrafı'),!!photo()],[0,false,true])
})

test('E21-04 car card: no package text; the card opens the edit form, Sil and Aracı Doğrula only their own window',async()=>{
  const w=await garage({search:'',vehicles:()=>[CAR]})
  const title=()=>w.page.find(node=>node.type==='h3'&&w.page.text(node)==='Fiat Egea')[0]
  assert.match(w.page.text(),/2020 Model/)
  assert.doesNotMatch(w.page.text(),/Lounge/)
  assert.deepEqual(w.page.find(node=>node.type==='dd').map(node=>[w.page.text(node),node.children.filter(child=>child.type==='svg').length]),
    [['5.000 km',1],['Dizel',1],['02.01.2027',1],['4.000 km',1],['WVW1',1]])
  await w.click(w.page.find(node=>node.props.title==='Sil')[0])
  assert.deepEqual(w.page.find(node=>/dialog/.test(node.props.role||'')).map(node=>node.props['aria-label']),['Aracı Sil?'])
  await w.click(w.page.button('Vazgeç'))
  await w.click(w.page.button('Aracı Doğrula'))
  assert.deepEqual(w.page.find(node=>/dialog/.test(node.props.role||'')).map(node=>node.props['aria-label']),['Ruhsat Yükle'])
  await w.click(w.page.button('Daha Sonra'))
  await w.click(title())
  assert.ok(w.dialog('Aracı Düzenle'))
  assert.match(w.page.text(w.field('arac-paket')),/Lounge/)
})

test('E21-05 verification follows the stored service type alone and the page never asks for the service flags',async()=>{
  for(const [stored,shown] of [['industrial',true],['car_wash',false],[null,true],['roadside',true]]){
    const w=await garage({search:'',stored,vehicles:()=>[CAR]})
    assert.deepEqual([/Bekliyor/.test(w.page.text()),/Aracı Doğrula/.test(w.page.text())],[shown,shown],String(stored))
    assert.deepEqual(w.apiCalls,[],'no service-flags request')
    assert.doesNotMatch(w.page.text(),/açık hizmet yok|Hizmet türleri/)
  }
  const waiting=await garage({search:'',late:true,vehicles:()=>[CAR]})
  const status=()=>waiting.page.find(node=>node.props.role==='status').map(node=>waiting.page.text(node).trim())
  assert.deepEqual(status(),['Yükleniyor...'])
  waiting.enable()
  await waiting.page.settle()
  assert.deepEqual(status(),[])
})

test('E21-06 garage form: one save button, no İptal, no mileage hint; the sign-up form keeps its buttons and hint',async()=>{
  const w=await garage({search:''})
  await w.add()
  const zero=async page=>{page.field('arac-kilometre').props.onChange({target:{value:'0'}});await page.page.settle()}
  await zero(w)
  assert.doesNotMatch(w.page.text(),/Geçerli km girin/)
  assert.deepEqual(w.inside('Yeni Araç Ekle',node=>node.type==='button'&&/^(İptal|Vazgeç|Ekle|Kaydet)$/.test(w.page.text(node))).map(node=>w.page.text(node)),['Ekle'])
  const quick=await garage()
  await zero(quick)
  assert.match(quick.page.text(),/Geçerli km girin/)
  assert.ok(quick.page.button('Şimdilik Atla'))
  const own=await garage({search:'',vehicles:()=>[CAR]})
  await own.add()
  own.field('arac-plaka').props.onChange({target:{value:'34ABC123'}})
  await own.page.settle()
  await own.field('arac-plaka').props.onBlur()
  await own.page.settle()
  assert.equal(own.page.button('Ekle').props.disabled,true,'a plate error locks the button')
  assert.doesNotMatch(own.page.text(),/Plakayı düzeltiniz/)
  let free
  const slow=await garage({search:'',create:()=>new Promise(done=>{free=()=>done(reply({success:true,id:7}))})})
  await slow.add()
  await slow.fill()
  slow.page.press('Ekle')
  await slow.page.settle()
  assert.equal(slow.page.button('Kaydediliyor...').props.disabled,true)
  free()
  await slow.page.settle()
  assert.equal(slow.posts(),1)
})

test('E21-07 selection window: search with Turkish letters, empty text, reset of model and package, no search for the year',async()=>{
  const w=await garage({search:''})
  await w.add()
  const options=title=>w.inside(title,node=>node.type==='li').map(node=>w.page.text(node))
  const type=async value=>{w.inside('Marka Seçin',node=>node.props.placeholder==='Ara...')[0].props.onChange({target:{value}});await w.page.settle()}
  assert.equal(w.field('arac-model').props.disabled,true,'no model without a brand')
  await w.click(w.field('arac-marka'))
  assert.deepEqual(options('Marka Seçin'),['Fiat','Ford','FIAT Professional'])
  await type('fia')
  assert.deepEqual(options('Marka Seçin'),['Fiat','FIAT Professional'])
  await type('FİAT p')
  assert.deepEqual(options('Marka Seçin'),['FIAT Professional'])
  await type('zzz')
  assert.deepEqual(options('Marka Seçin'),[])
  assert.match(w.page.text(w.dialog('Marka Seçin')),/Sonuç bulunamadı/)
  w.dialog('Marka Seçin').props.onKeyDown({key:'Escape',stopPropagation(){}})
  await w.page.settle()
  assert.deepEqual([!!w.dialog('Marka Seçin'),!!w.dialog('Yeni Araç Ekle')],[false,true])
  await w.choose('arac-marka','Marka Seçin','Fiat')
  assert.equal(w.dialog('Marka Seçin'),undefined)
  await w.choose('arac-model','Model Seçin','Egea')
  await w.choose('arac-paket','Paket Seçin','Easy')
  assert.match(w.page.text(w.field('arac-paket')),/Easy/)
  await w.choose('arac-marka','Marka Seçin','Ford')
  assert.equal(w.page.text(w.field('arac-model')),'Model Seçiniz')
  assert.equal(w.field('arac-paket'),undefined)
  await w.click(w.field('arac-marka'))
  assert.deepEqual(w.inside('Marka Seçin',node=>node.props['aria-pressed']===true).map(node=>w.page.text(node)),['Ford'])
  await w.click(w.inside('Marka Seçin',node=>node.props['aria-label']==='Seçimi kapat')[0])
  await w.click(w.field('arac-yil'))
  assert.equal(w.inside('Yıl Seçin',node=>node.type==='input').length,0)
  assert.equal(options('Yıl Seçin').at(-1),'1985')
})

test('E21-08 first car outside car wash: the mobile texts, and the choice is saved',async()=>{
  for(const [label,value] of [[/^Tüm İçerikler/,false],[/^Sadece Aracıma Özel/,true]]){
    let saved=false
    const w=await garage({search:'',create:()=>{saved=true;return reply({success:true,id:5})},vehicles:()=>saved?[CAR]:[]})
    await w.add()
    await w.fill()
    w.page.press('Ekle')
    await w.page.settle()
    const text=w.page.text(w.page.find(node=>node.props['aria-label']==='Kişiselleştirilmiş Deneyim')[0])
    for(const part of ['İlk aracınızı eklediniz! Size daha iyi hizmet verebilmemiz için tercihinizi belirleyin:','Önerilen','Sadece Fiat Egea aracınıza hizmet veren servisler ve kampanyalar gösterilir','İlgili içerik','Hızlı arama','Özel kampanyalar','Tüm servisler ve kampanyalar gösterilir'])assert.ok(text.includes(part),part)
    await w.click(w.page.find(node=>node.type==='button'&&label.test(w.page.text(node)))[0])
    assert.deepEqual(w.apiCalls,[['user-preference','PUT',{show_only_my_vehicle_content:value},'x']])
  }
})

test('E21-09 registration photo: the source window; its İptal neither closes the upload nor deletes the claimed car',async()=>{
  const w=await garage({search:'',taken:true})
  await w.add()
  await w.fill()
  w.page.press('Ekle')
  await w.page.settle()
  w.page.press('Devam Et')
  await w.page.settle()
  assert.ok(w.dialog('Ruhsat Yükle'))
  const add=()=>w.page.find(node=>node.type==='button'&&/^Ruhsat Fotoğrafı Ekle/.test(w.page.text(node)))[0]
  await w.click(add())
  assert.match(w.page.text(w.dialog('Ruhsat Belgesi')),/Ruhsat belgenizi nasıl eklemek istersiniz\?.*Kameradan Çek.*Galeriden Seç.*İptal/)
  await w.click(w.page.button('İptal'))
  assert.deepEqual([!!w.dialog('Ruhsat Belgesi'),!!w.dialog('Ruhsat Yükle')],[false,true])
  assert.equal(w.calls.some(call=>call.startsWith('DELETE')),false)
  await w.click(add())
  await w.click(w.page.button('Kameradan Çek'))
  assert.equal(w.picked.at(-1),'environment')
  const camera=w.page.find(node=>node.props.type==='file'&&node.props.capture==='environment')
  assert.equal(camera.length,1)
  camera[0].props.onChange(file('image/heic'))
  await w.page.settle()
  assert.equal(w.page.button('Doğrula').props.disabled,false)
  await w.click(w.page.button('Daha Sonra'))
  assert.ok(w.calls.includes('DELETE /api/user/vehicles/7'),'closing the upload itself removes the temporary car')
})
