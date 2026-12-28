const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const fs=require('node:fs')
const code=ts.transpileModule(require('fs').readFileSync('src/lib/assistantRules.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const r={}
new Function('exports',code)(r)
const img=(n=8,mime='image/jpeg')=>({type:'image',mimeType:mime,data:'data:'+mime+';base64,'+'A'.repeat(n),name:'a.jpg'})

test('server messages of the session layer are kept, everything else is plain',()=>{
  for(const m of ['Asistanı kullanmak için giriş yapmalısınız.','Çok fazla mesaj gönderdiniz. Lütfen biraz bekleyin.','Mesaj boş olamaz.','Asistanı kullanmak için profilinize telefon numarası ekleyin.'])assert.equal(r.assistantErrorText(429,m),m)
  assert.equal(r.assistantErrorText(0),'Bağlantı kurulamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.')
  assert.equal(r.assistantErrorText(502,'OpenAI API Error: billing'),'Asistan şu anda yanıt veremiyor. Lütfen biraz sonra tekrar deneyin.')
  assert.equal(r.assistantErrorText(503,{message:'x'}),'Asistan şu anda yanıt veremiyor. Lütfen biraz sonra tekrar deneyin.')
  assert.equal(r.assistantErrorText(0,'Mesaj boş olamaz.'),'Mesaj boş olamaz.')
})
test('send needs text or media and no running request',()=>{
  assert.equal(r.canSend('',0),false);assert.equal(r.canSend('   ',0),false);assert.equal(r.canSend(null,0),false)
  assert.equal(r.canSend('a',0),true);assert.equal(r.canSend('',1),true);assert.equal(r.canSend('a',1,true),false)
})
test('bold parts',()=>{
  assert.deepEqual(r.splitBold('a **b** c').filter(p=>p.text),[{text:'a ',bold:false},{text:'b',bold:true},{text:' c',bold:false}])
  assert.deepEqual(r.splitBold('**x****y**').filter(p=>p.text),[{text:'x',bold:true},{text:'y',bold:true}])
  assert.deepEqual(r.splitBold('no ** bold'),[{text:'no ** bold',bold:false}])
  assert.deepEqual(r.splitBold(null),[{text:'',bold:false}])
})
test('six quick messages and limits',()=>{
  assert.deepEqual(r.QUICK_MESSAGES.map(q=>q.text),['Randevularımı göster','Araçlarımı göster','Oto yıkama kampanyaları','Yakın oto yıkamalar','Favori yıkamalarım','Cüzdanım'])
  assert.equal(r.QUICK_MESSAGES[1].message,'Kayıtlı araçlarımı göster')
  assert.equal(r.MAX_TEXT,1000);assert.equal(r.MAX_MEDIA,4)
})
test('six chips always; wash wording only when the selected type is car_wash',()=>{
  const texts=(open)=>r.quickMessages(open).map(q=>q.text)
  assert.deepEqual(texts('car_wash'),r.QUICK_MESSAGES.map(q=>q.text))
  assert.deepEqual(texts(undefined),['Randevularımı göster','Araçlarımı göster','Aktif kampanyalar','Yakın servisler','Favorilerim','Cüzdanım'])
  for(const mode of ['industrial','roadside','car_rental','all'])assert.deepEqual(texts(mode),texts(undefined))
  assert.deepEqual(r.quickMessages('industrial').map(q=>q.message),['Randevularımı göster','Kayıtlı araçlarımı göster','Aktif kampanyaları göster','Yakınımdaki servisleri göster','Favori servislerimi göster','Cüzdan bilgilerimi göster'])
  assert.equal(r.quickMessages('car_wash').length,6)
  const chatSource=fs.readFileSync('src/components/AssistantChat.tsx','utf8')
  assert.equal(chatSource.includes('washOpen'),false,'the chat never reads the flag')
  assert.equal(chatSource.includes('useServiceMode'),false,'E06-01: the quick texts read the stored type, not the flags')
})
test('picked files: the app images and videos (MediaTypeOptions.All), four at most; audio and other files stay closed',()=>{
  assert.equal(r.mediaError(0,[{type:'image/png'}]),null)
  assert.equal(r.mediaError(0,[{type:'video/mp4'}]),null)
  assert.equal(r.mediaError(0,[{type:'video/quicktime'}]),null)
  assert.equal(r.mediaError(0,[{type:'image/heic'},{type:'video/webm'}]),null)
  assert.match(r.mediaError(0,[{type:'audio/mpeg'}]),/görsel veya video/)
  assert.match(r.mediaError(0,[{type:'application/pdf'}]),/görsel veya video/)
  assert.match(r.mediaError(3,[{type:'image/png'},{type:'image/png'}]),/En fazla 4/)
  assert.equal(r.mediaError(3,[{type:'image/png'}]),null)
  assert.equal(r.mediaError(0,[{type:'image/heic'},{type:'image/heif'}]),null)
  assert.deepEqual(r.chatBody({text:'a',media:[{...img(),mimeType:'image/heic',data:'data:image/heic;base64,AAAA'}]}).media[0].mimeType,'image/heic')
  assert.equal(r.chatBody({text:'a',media:[{...img(),mimeType:'image/heic',data:'data:image/jpeg;base64,AAAA'}]}),null)
  assert.equal(r.mediaTooLarge([img(100)]),false);assert.equal(r.mediaTooLarge([img(1000000),img(1000000)]),true)
})
test('video MIME types: what the app picker hands over, nothing else',()=>{
  for(const mime of ['video/mp4','video/quicktime','video/webm','video/3gpp'])assert.equal(r.isVideoType(mime),true,mime)
  for(const mime of ['audio/mpeg','audio/mp4','image/jpeg','video','video/','text/plain',null,undefined,4])assert.equal(r.isVideoType(mime),false,String(mime))
  assert.ok(r.MEDIA_ACCEPT.includes('video/*'),'the file input offers every video')
  assert.ok(r.MEDIA_ACCEPT.includes('image/heic'),'and the app image list stays')
})
test('chat body keeps a video as the app sends it (type video, video MIME, base64 data); audio and mismatched kinds are refused',()=>{
  const clip={type:'video',mimeType:'video/mp4',data:'data:video/mp4;base64,AAAA',name:'a.mp4'}
  assert.deepEqual(r.chatBody({text:'',media:[clip]}).media,[clip])
  assert.equal(r.chatBody({text:'a',media:[{...clip,mimeType:'video/quicktime',data:'data:video/quicktime;base64,AAAA'}]}).media[0].type,'video')
  assert.equal(r.chatBody({text:'a',media:[{...clip,type:'image'}]}),null,'an image label on a video file')
  assert.equal(r.chatBody({text:'a',media:[{...clip,type:'audio'}]}),null,'audio is never picked on the app')
  assert.equal(r.chatBody({text:'a',media:[{...clip,mimeType:'audio/mpeg',data:'data:audio/mpeg;base64,AAAA'}]}),null)
  assert.equal(r.chatBody({text:'a',media:[{...clip,data:'data:image/jpeg;base64,AAAA'}]}),null)
})
// A video or HEIC is sent as picked: base64 is 4/3 of the bytes, so a file that cannot fit MAX_MEDIA_CHARS is known
// before it is read. The gate route (api/assistant/route.ts:18) checks the same chatBody, so a fitting video passes there too.
test('a picked file must fit the request once base64 (4/3) is added; the limit is known from file.size before reading',()=>{
  assert.equal(r.MAX_FILE_BYTES,1424904)
  assert.equal(r.fileTooLarge(0),false);assert.equal(r.fileTooLarge(r.MAX_FILE_BYTES),false)
  assert.equal(r.fileTooLarge(r.MAX_FILE_BYTES+1),true);assert.equal(r.fileTooLarge(50_000_000),true)
  assert.equal(r.fileTooLarge(NaN),false);assert.equal(r.fileTooLarge(undefined),false,'an unknown size is left to the check after reading')
  const dataUrl='data:video/mp4;base64,'+'A'.repeat(Math.ceil(r.MAX_FILE_BYTES/3)*4)
  assert.equal(r.mediaTooLarge([{data:dataUrl}]),false,'the largest accepted file still fits the request')
  assert.equal(r.chatBody({text:'',media:[{type:'video',mimeType:'video/mp4',data:dataUrl,name:'a.mp4'}]}).media[0].type,'video','and through the gate')
  assert.match(r.PICKED_TOO_LARGE,/1,4 MB/,'the alert names the limit in Turkish')
})
test('chat body is checked strictly',()=>{
  assert.deepEqual(r.chatBody({text:' Araçlarımı göster ',media:[]}),{text:'Araçlarımı göster',media:[]})
  assert.deepEqual(r.chatBody({text:'',media:[img()]}).media[0],img())
  assert.equal(r.chatBody({text:'',media:[]}),null)
  assert.equal(r.chatBody({text:'a'.repeat(1001)}),null)
  assert.equal(r.chatBody({text:1}),null)
  assert.equal(r.chatBody({text:'a',media:[img(),img(),img(),img(),img()]}),null)
  assert.equal(r.chatBody({text:'a',media:[{...img(),type:'video'}]}),null)
  assert.equal(r.chatBody({text:'a',media:[{...img(),mimeType:'image/svg+xml'}]}),null)
  assert.equal(r.chatBody({text:'a',media:[{...img(),data:'https://x/y.jpg'}]}),null)
  assert.equal(r.chatBody({text:'a',media:[{...img(),data:'data:image/jpeg;base64,<script>'}]}),null)
  assert.equal(r.chatBody({text:'a',media:[img(1000000),img(1000000)]}),null)
  assert.equal(r.chatBody({text:'a',media:'x'}),null)
  assert.equal(r.chatBody(null),null)
  assert.deepEqual(Object.keys(r.chatBody({text:'a',userId:5,from:'x'})),['text','media'])
})

// P17: the phone card with the quick messages, on the real component.
const {createRenderer}=require('./_render.cjs')
const React=require('react')
// The page draws the app's bar (Geri through useGoBack) and the app's icons (components/icons/mobil): stand-ins, one type per icon.
const shell={'@/components/panel/useGoBack':{useGoBack:()=>()=>{}},'@/components/icons/mobil':new Proxy({},{get:(_,name)=>'svg:'+String(name)})}
function chat(props={}){
  const events=new EventTarget(),state={jwt:'mock'}
  const store={}
  const w=createRenderer({
    stubs:{
      ...shell,
      '@/lib/mobil':{api:()=>new Promise(()=>{}),login(){},token:()=>state.jwt},
      '@/components/layout/MobileTabs':{QUICK_EVENT:'th-assistant-quick',QUICK_PANEL_ID:'assistant-quick',ASSISTANT_IMAGE:'/testbott.webp'},
      '@/components/panel/PanelPage':{default:({children})=>children},
      '@/components/ServiceMode':{useStoredServiceType:()=>store.type},
    },
    globals:{window:events,localStorage:{getItem:()=>JSON.stringify({jwt:'mock',id:1,phone:'5550100'})}},
  })
  w.set(React.createElement(w.load(require('node:path').resolve('src/components/AssistantChat.tsx')).default,props))
  const send=async open=>{events.dispatchEvent(new CustomEvent('th-assistant-quick',{detail:open}));await w.settle()}
  return {w,events,state,store,send,card:()=>w.find(n=>n.props.id==='assistant-quick')}
}
const inCard=(n,parents)=>parents.some(p=>p.props.id==='assistant-quick')
const options=w=>w.find((n,parents)=>n.type==='button'&&inCard(n,parents)&&n.props['aria-label']!=='Kapat')


test('quick messages: a card on phones opened by th-assistant-quick; backdrop, Escape and a choice close it; inline from md',async()=>{
  const {w,events,state,send,card}=chat()
  const QUICK_ICONS=['IonCalendar','IonCar','IonPricetag','IonLocation','IonHeart','IonWallet'].map(name=>'svg:'+name)
  const told=[]
  events.addEventListener('th-assistant-quick',e=>told.push(e.detail))
  await w.settle()
  assert.equal(card().length,0)
  const inline=w.find(n=>n.type==='button'&&w.text(n)==='Cüzdanım')
  assert.equal(inline.length,1)
  assert.match(inline[0].parents.at(-1).props.className,/^hidden md:flex /)
  // E06-01: no stored type yet → the general texts; the service flags are never asked.
  assert.deepEqual(w.find((n,parents)=>n.type==='button'&&parents.includes(inline[0].parents.at(-1))).map(w.text),['Randevularımı göster','Araçlarımı göster','Aktif kampanyalar','Yakın servisler','Favorilerim','Cüzdanım'])
  await send(true)
  assert.equal(card()[0].props.role,'dialog')
  assert.match(w.text(card()[0]),/^Hızlı MesajlarAşağıdaki seçeneklerden birini seçebilirsiniz/)
  // E06-02: one column, an icon before every text, the close X beside the title.
  assert.equal(options(w).length,6)
  assert.equal(w.find(n=>n.type==='div'&&n.props.className==='grid grid-cols-1 gap-2').length,1)
  for(const option of options(w)){
    assert.deepEqual(w.find((n,parents)=>QUICK_ICONS.includes(n.type)&&parents.includes(option)).map(n=>n.type),[QUICK_ICONS[options(w).indexOf(option)]],w.text(option))
    assert.ok(w.text(option).length>0)
  }
  events.dispatchEvent(Object.assign(new Event('keydown'),{key:'a'}));await w.settle()
  assert.equal(card().length,1)
  events.dispatchEvent(Object.assign(new Event('keydown'),{key:'Escape'}));await w.settle()
  assert.equal(card().length,0)
  await send(true)
  w.find(n=>n.type==='button'&&n.props['aria-label']==='Kapat')[0].props.onClick();await w.settle()
  assert.equal(card().length,0,'E06-02: the X closes the card')
  assert.equal(told.at(-1),false,'E06-02: and the tab bar hears it')
  await send(true)
  w.find(n=>/fixed inset-0 z-30/.test(n.props.className||''))[0].props.onClick();await w.settle()
  assert.equal(card().length,0)
  await send(true)
  w.find((n,parents)=>n.type==='button'&&w.text(n)==='Araçlarımı göster'&&parents.some(p=>p.props.id==='assistant-quick'))[0].props.onClick();await w.settle()
  assert.equal(card().length,0)
  assert.equal(w.input('Mesajınız').props.value,'Kayıtlı araçlarımı göster','the existing quick() got the message')
  assert.deepEqual(told,[true,false,true,false,true,false,true,false],'every close is told to the tab bar')
  await send(true)
  state.jwt='other';events.dispatchEvent(new Event('th-auth'));await w.settle()
  assert.equal(card().length,0,'another account closes it')
  assert.equal(told.at(-1),false,'and the tab bar hears it')
})
test('the chat inside a window has no quick messages and does not listen',async()=>{
  const {w,send,card}=chat({compact:true})
  await w.settle()
  await send(true)
  assert.equal(card().length,0)
})

async function listBox(props,wide){
  const list={clientHeight:300,scrollHeight:1000,scrollTop:0},watched=[]
  let resized,stopped=0
  const events=new EventTarget()
  if(wide!==undefined)events.matchMedia=query=>({matches:query==='(min-width: 1024px)'&&wide})
  const runtime=require('react/jsx-runtime')
  const attach=make=>(type,props,key)=>{if(type==='div'&&props.ref)props.ref.current={parentElement:list};return make(type,props,key)}
  const w=createRenderer({
    stubs:{
      'react/jsx-runtime':{...runtime,jsx:attach(runtime.jsx),jsxs:attach(runtime.jsxs)},
      ...shell,
      '@/lib/mobil':{api:()=>new Promise(()=>{}),login(){},token:()=>'mock'},
      '@/components/layout/MobileTabs':{QUICK_EVENT:'th-assistant-quick',QUICK_PANEL_ID:'assistant-quick',ASSISTANT_IMAGE:'/testbott.webp'},
      '@/components/panel/PanelPage':{default:({children})=>children},
      '@/components/ServiceMode':{useStoredServiceType:()=>undefined},
    },
    globals:{window:events,localStorage:{getItem:()=>null},ResizeObserver:class{constructor(run){resized=run}observe(el){watched.push(el)}disconnect(){stopped++}}},
  })
  w.set(React.createElement(w.load(require('node:path').resolve('src/components/AssistantChat.tsx')).default,props))
  await w.settle()
  assert.deepEqual(watched,[list])
  return {w,list,size:height=>{list.clientHeight=height;resized()},stopped:()=>stopped}
}
test('the message list goes to its end when it is shown again; other size changes keep the position',async()=>{
  const {w,list,size,stopped}=await listBox({compact:true})
  list.scrollTop=200
  size(300);size(180);size(420)
  assert.equal(list.scrollTop,200,'keyboard or rotation: the reader stays')
  size(0)
  list.scrollTop=0;list.scrollHeight=1600 // the browser forgets the position, the answer arrives
  size(420)
  assert.equal(list.scrollTop,1600)
  list.scrollTop=500;size(300)
  assert.equal(list.scrollTop,500)
  w.set(null);await w.settle()
  assert.equal(stopped(),1)
})
test('/asistan from lg: picked files or a notice shorten the list, a reader at the end stays at the end; below lg and in the window nothing moves',async()=>{
  const lg=await listBox({},true)
  lg.list.scrollTop=700;lg.size(220)
  assert.equal(lg.list.scrollTop,1000,'at the end: the last message stays in view')
  lg.list.scrollTop=400;lg.size(180)
  assert.equal(lg.list.scrollTop,400,'reading above: the position stays')
  lg.list.scrollTop=820;lg.size(300)
  assert.equal(lg.list.scrollTop,820,'a taller list is left to the browser')
  for(const [props,wide] of [[{},false],[{compact:true},true]]){
    const box=await listBox(props,wide)
    box.list.scrollTop=700;box.size(220)
    assert.equal(box.list.scrollTop,700,JSON.stringify([props,wide]))
  }
})

const page=(api,saved,props={},guest=false)=>{
  const w=createRenderer({
    stubs:{
      ...shell,
      '@/lib/mobil':{api,login(){},token:()=>'mock'},
      '@/components/layout/MobileTabs':{QUICK_EVENT:'th-assistant-quick',QUICK_PANEL_ID:'assistant-quick',ASSISTANT_IMAGE:'/testbott.webp'},
      '@/components/panel/PanelPage':{default:({children})=>children},
      '@/components/ServiceMode':{useStoredServiceType:()=>undefined},
      '@/lib/aiConsent':{AI_CONSENT_TEXT:'x',AI_CONSENT_TITLE:'y',hasAiConsent:()=>true,setAiConsent(){}},
    },
    globals:{window:new EventTarget(),localStorage:{
      getItem:key=>key in saved?saved[key]:guest&&!key.startsWith('th-ai')?null:JSON.stringify({jwt:'mock',id:1,phone:'555'}),
      setItem:(key,value)=>{saved[key]=String(value)},
    }},
  })
  w.set(React.createElement(w.load(require('node:path').resolve('src/components/AssistantChat.tsx')).default,props))
  return w
}
const statuses=w=>w.find(n=>'data-status' in n.props).map(w.text)

test('E06-04: the guest banner sits under the title for a guest only; dismissed once it stays away; never in the window',async()=>{
  const saved={}
  const banner=w=>w.find(n=>n.props['aria-label']==='Misafir')
  const guest=page(()=>new Promise(()=>{}),saved,{},true)
  await guest.settle()
  assert.equal(banner(guest).length,1)
  guest.find(n=>n.props['aria-label']==='Misafir mesajını kapat')[0].props.onClick();await guest.settle()
  assert.equal(saved.guestBannerDismissed,'true')
  assert.equal(banner(guest).length,0)
  const again=page(()=>new Promise(()=>{}),saved) // reload
  await again.settle()
  assert.equal(banner(again).length,0)
  const window_=page(()=>new Promise(()=>{}),{}, {compact:true})
  await window_.settle()
  assert.equal(banner(window_).length,0)
  const {w,card}=chat(); // signed in
  await w.settle()
  assert.equal(banner(w).length,0)
  assert.equal(card().length,0)
})
test('E06-05/06: the bot beside the title and the assistant answers, the typing bubble while waiting; sending → sent → delivered, sent on an error',async()=>{
  let answer
  const w=page(()=>new Promise((resolve,reject)=>{answer={resolve,reject}}),{})
  const avatars=()=>w.find(n=>n.type==='img'&&n.props.src==='/testbott.webp'&&n.props.alt==='').length
  await w.settle()
  assert.equal(avatars(),2,'title + the greeting')
  const type=async text=>{w.input('Mesajınız').props.onChange({target:{value:text}});await w.settle()}
  const submit=async()=>{w.find(n=>n.type==='button'&&n.props['aria-label']==='Gönder')[0].props.onClick();await w.settle()}
  await type('Merhaba');await submit()
  assert.ok(answer,'one request is out')
  assert.deepEqual(statuses(w),['Gönderildi','Yanıt hazırlanıyor...'])
  assert.equal(avatars(),3,'the typing bubble carries the bot too')
  answer.resolve({response:'**Selam**',tool_used:'randevu'});await w.settle()
  assert.deepEqual(statuses(w),['İletildi'],'the typing bubble is gone and the tick is green')
  assert.equal(avatars(),3)
  const rows=w.find(n=>/^flex gap-2 max-lg:mb-1 max-lg:items-center md:gap-3 justify-(start|end)$/.test(n.props.className||''))
  assert.equal(rows.length,3,'greeting, the question, the answer')
  for(const row of rows)assert.equal(w.find((n,parents)=>n.type==='img'&&n.props.src==='/testbott.webp'&&parents.includes(row)).length,row.props.className.includes('justify-start')?1:0)
  await type('Tekrar');await submit()
  answer.reject(Object.assign(new Error('bad gateway'),{code:502}));await w.settle()
  assert.deepEqual(statuses(w),['İletildi','Gönderildi'],'E06-06: an error never shows delivered')
  assert.ok(w.text().includes('Asistan şu anda yanıt veremiyor'))
})

// Mobile Assistant.tsx:302-322 picks with MediaTypeOptions.All; the asset type (image | video) and MIME type go to
// /assistant/chat as they came (420-428). The web picker does the same with a File: no canvas step, type "video".
test('the picker offers videos; a picked video shows a "Video" tile and is sent with type "video" and its MIME type',async()=>{
  const sent=[]
  const w=createRenderer({
    stubs:{
      ...shell,
      '@/lib/mobil':{api:(path,method,body)=>{sent.push({path,method,body});return new Promise(()=>{})},login(){},token:()=>'mock'},
      '@/components/layout/MobileTabs':{QUICK_EVENT:'th-assistant-quick',QUICK_PANEL_ID:'assistant-quick',ASSISTANT_IMAGE:'/testbott.webp'},
      '@/components/panel/PanelPage':{default:({children})=>children},
      '@/components/ServiceMode':{useStoredServiceType:()=>undefined},
      '@/lib/aiConsent':{AI_CONSENT_TEXT:'x',AI_CONSENT_TITLE:'y',hasAiConsent:()=>true,setAiConsent(){}},
    },
    globals:{window:new EventTarget(),localStorage:{getItem:()=>JSON.stringify({jwt:'mock',id:1,phone:'555'})},
      FileReader:class{readAsDataURL(file){this.result='data:'+file.type+';base64,AAAA';queueMicrotask(()=>this.onload())}},
  }})
  w.set(React.createElement(w.load(require('node:path').resolve('src/components/AssistantChat.tsx')).default,{}))
  await w.settle()
  const picker=w.find(n=>n.type==='input'&&n.props.type==='file')[0]
  assert.ok(picker.props.accept.includes('video/*'),'the file input offers videos')
  assert.ok(picker.props.accept.includes('image/jpeg'),'and the images as before')
  picker.props.onChange({target:{files:[{type:'video/mp4',name:'a.mp4'}],value:''}});await w.settle()
  assert.ok(w.text().includes('Video'),'the tile is labelled like the app placeholder')
  assert.equal(w.find(n=>n.props['aria-label']==='Videoyu kaldır').length,1)
  assert.equal(w.find(n=>n.props['aria-label']==='Görseli kaldır').length,0)
  w.find(n=>n.type==='button'&&n.props['aria-label']==='Gönder')[0].props.onClick();await w.settle()
  assert.equal(sent.length,1,'one request')
  assert.equal(sent[0].path,'/api/assistant');assert.equal(sent[0].method,'POST')
  assert.deepEqual(sent[0].body.media.map(m=>[m.type,m.mimeType,m.name]),[['video','video/mp4','a.mp4']])
  assert.match(sent[0].body.media[0].data,/^data:video\/mp4;base64,/)
})

// A 50 MB clip read as a data URL would become a 67 MB string before the size check; it is refused unloaded instead.
test('a video or HEIC too big for the request is refused before it is read, with a Turkish alert; nothing is added',async()=>{
  let reads=0
  const w=createRenderer({
    stubs:{
      ...shell,
      '@/lib/mobil':{api:()=>new Promise(()=>{}),login(){},token:()=>'mock'},
      '@/components/layout/MobileTabs':{QUICK_EVENT:'th-assistant-quick',QUICK_PANEL_ID:'assistant-quick',ASSISTANT_IMAGE:'/testbott.webp'},
      '@/components/panel/PanelPage':{default:({children})=>children},
      '@/components/ServiceMode':{useStoredServiceType:()=>undefined},
      '@/lib/aiConsent':{AI_CONSENT_TEXT:'x',AI_CONSENT_TITLE:'y',hasAiConsent:()=>true,setAiConsent(){}},
    },
    globals:{window:new EventTarget(),localStorage:{getItem:()=>JSON.stringify({jwt:'mock',id:1,phone:'555'})},
      FileReader:class{readAsDataURL(){reads++}},
  }})
  w.set(React.createElement(w.load(require('node:path').resolve('src/components/AssistantChat.tsx')).default,{}))
  await w.settle()
  const picker=w.find(n=>n.type==='input'&&n.props.type==='file')[0]
  const alert=()=>w.find(n=>n.props.role==='alert').map(w.text).join('|')
  picker.props.onChange({target:{files:[{type:'video/mp4',name:'big.mp4',size:50_000_000}],value:''}});await w.settle()
  assert.equal(reads,0,'the clip is not read')
  assert.equal(alert(),r.PICKED_TOO_LARGE)
  assert.equal(w.find(n=>n.props['aria-label']==='Videoyu kaldır').length,0,'nothing was added')
  picker.props.onChange({target:{files:[{type:'image/heic',name:'big.heic',size:50_000_000}],value:''}});await w.settle()
  assert.equal(reads,0,'a HEIC goes as picked too: refused unloaded')
  assert.equal(alert(),r.PICKED_TOO_LARGE)
})

test('/asistan from lg: the list grows into the window (at least 240px) and scrolls inside; below lg and in the compact window nothing changes',async()=>{
  const classes=async props=>{
    const w=page(()=>new Promise(()=>{}),{},props);await w.settle()
    const list=w.find(n=>n.props['aria-live']==='polite')[0].props.className.split(' ')
    const frame=w.find(n=>/100dvh/.test(n.props.className||''))[0]?.props.className.split(' ')
    return {list,frame}
  }
  const split=list=>[list.filter(c=>!c.startsWith('lg:')).join(' '),list.filter(c=>c.startsWith('lg:'))]
  const full=await classes({}),[below,lg]=split(full.list),[frameBelow,frameLg]=split(full.frame)
  // A zero basis: the conversation never makes the page taller. (0% would count as the content height here.)
  assert.deepEqual(lg,['lg:flex-[1_0_0px]','lg:min-h-[240px]','lg:max-h-none'])
  assert.deepEqual(frameLg,['lg:[&>div]:flex-auto'])
  // Below lg the app's yellow top line sits on the composer (Assistant.tsx), and the bar is drawn by the page: 65px is the tab bar alone.
  assert.equal(below,'rounded-2xl border border-th-border/30 p-4 space-y-3 overflow-y-auto min-h-0 flex-1 md:flex-none md:min-h-[320px] md:max-h-[60vh] max-md:rounded-none max-md:border-0 max-md:px-0 max-md:py-1','below lg')
  assert.equal(frameBelow,'flex h-[calc(100dvh_-_65px_-_env(safe-area-inset-bottom)_-_2rem)] flex-col md:contents [&>div]:flex [&>div]:h-full [&>div]:min-h-0 [&>div]:flex-col [&>div]:md:h-auto','below lg')
  const small=await classes({compact:true})
  assert.equal(small.list.join(' '),'rounded-2xl border border-th-border/30 p-4 space-y-3 overflow-y-auto h-[42dvh]')
  assert.equal(small.frame,undefined)
  // Every box between the shell and the list must grow, else the list stays at its 240px.
  const shell=fs.readFileSync('src/components/panel/PanelShell.tsx','utf8')
  assert.ok(shell.includes(' lg:has-[[data-full-screen]]:[&>main]:flex lg:has-[[data-full-screen]]:[&>main]:flex-col '),'main is a column for this page only, from lg')
})

// P16-11: E06-07 (the phone page fills the screen, only the list scrolls, on the tablet the fixed box, from lg the rest of the window) and P15-D-06 (the
// bubble at most 75% wide, the status text at 4.5:1) are measured in the browser: scripts/inbox.browser.cjs --assistant.
// A className regex here passed by coincidence (the rule changed under it), so it is not a proof.
