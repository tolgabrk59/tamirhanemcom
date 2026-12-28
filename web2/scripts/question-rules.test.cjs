// "Soru ve Yanıtlarım" (E32): the rules, the catalog proxy, the shared account shell and the real page with test answers.
const test = require('node:test')
const assert = require('node:assert/strict')
const { jsx } = require('react/jsx-runtime')
const { createRenderer } = require('./_render.cjs')
const { appPath, srcFile } = require('./_paths.cjs')

const r = createRenderer().load(srcFile('src/lib/questionRules'))
const services = [{id:12,name:'Yıkama',location:'Çorlu'}, {id:13,name:'Temiz'}]
const rows = [
 {id:1,question:'Pasta?',service:services[0],status:'pending',customer:{username:'Mert'}},
 {id:2,question:'Saat?',service:services[1],status:'answered',answer:'Pasta'},
 {id:3,question:'Bakım?',service:{id:20},status:'pending'},
]
test('mobile filters match question, business and username but not answer text',()=>{
 for(const text of ['pasta','Yıkama','mert'])assert.deepEqual(r.questionList(rows,text,'all'),[rows[0]])
 assert.deepEqual(r.questionList(rows,'','answered'),[rows[1]])
 assert.deepEqual(r.questionList(rows,'Temiz','pending'),[])
})
test('customer wash filter uses catalog ids only when available',()=>{
 assert.deepEqual(r.washQuestions(rows,services),rows.slice(0,2))
 assert.deepEqual(r.washQuestions(rows,[]),rows)
})
test('business picker matches location or name and opens with full list',()=>{
 assert.equal(r.serviceOptions(services,'').length,2)
 assert.deepEqual(r.serviceOptions(services,'çorlu'),[services[0]])
 assert.deepEqual(r.serviceOptions(services,'temiz'),[services[1]])
})
test('the stored type picks the customer catalog; the owner never loads one',()=>{
 assert.equal(r.questionCatalog(false,true),'questions/wash-services')
 assert.equal(r.questionCatalog(false,false),'questions/services')
 for(const wash of [true,false])assert.equal(r.questionCatalog(true,wash),null)
})
test('empty texts are the mobile ones; only the wide customer text names the header button',()=>{
 const text=(...args)=>{const {title,subtitle}=r.emptyQuestionText(...args);return [title,subtitle]}
 for(const owner of [true,false])for(const wash of [true,false])assert.deepEqual(text(owner,wash,true),['Arama kriterlerine uygun soru bulunamadı',''])
 assert.deepEqual(text(true,true,false),['Henüz size oto yıkama soru sorulmamış',''])
 assert.deepEqual(text(true,false,false),['Henüz size soru sorulmamış',''])
 assert.deepEqual(text(false,true,false),['Henüz oto yıkama servisi hakkında soru sormamışsınız','İlk oto yıkama sorunuzu sormak için aşağıdaki butona tıklayın'])
 assert.deepEqual(text(false,false,false),['Henüz soru sormamışsınız','İlk sorunuzu sormak için aşağıdaki butona tıklayın'])
 assert.equal(r.emptyQuestionText(false,false,false).wide,'İlk sorunuzu sormak için Soru Sor düğmesine tıklayın')
})
test('photo address and date',()=>{
 const full='https://api.tamirhanem.net/uploads/a.png'
 for(const picture of ['/uploads/a.png',full,{url:'/uploads/a.png'},{data:{attributes:{url:'/uploads/a.png'}}}])assert.equal(r.pictureUrl(picture),full)
 for(const none of [null,undefined,'',{},{data:null}])assert.equal(r.pictureUrl(none),'')
 assert.equal(r.questionDate(new Date(2026,11,19,12,5,42).toISOString()),'19.12.2026 12:05')
 for(const none of [undefined,null,'','x'])assert.equal(r.questionDate(none),'')
})

// ---- Catalog proxy ----
const row=(id,type,more={})=>({id,attributes:{name:'Servis '+id,service_type:type,...more}})
async function proxy(path,{method='GET',auth='Bearer user.jwt.mock',data=[],status=200}={}){
 const calls=[]
 const route=createRenderer({
  stubs:{'next/server':{NextResponse:{json:(body,init)=>Response.json(body,init)}}},
  globals:{process:{env:{STRAPI_API_URL:'https://mock.invalid/api',STRAPI_API_TOKEN:'server-fixture'}},
   fetch:async(url,options)=>{calls.push([new URL(url),new Headers(options.headers).get('authorization')]);return Response.json({data},{status})}},
 }).load(appPath('api/mobil/route.ts'))
 const response=await route[method]({method,headers:new Headers(auth?{authorization:auth}:{}),nextUrl:new URL('https://web.invalid/api/mobil?path='+encodeURIComponent(path)),json:async()=>({})})
 return {status:response.status,body:await response.json(),calls}
}
test('questions/services: every type, the session of the user and only the fields of the picker',async()=>{
 const data=[
  row(12,'car_wash',{location:'Çorlu',rating:4.56,ratingCount:8,phone:'GIZLI',ProfilePicture:{data:{attributes:{url:'/uploads/a.png'}}}}),
  row(20,'industrial',{ProfilePicture:{url:'https://cdn.invalid/b.png'}}),row('x','industrial'),{id:21,attributes:{service_type:'industrial'}},
 ]
 const {status,body,calls}=await proxy('questions/services',{data})
 assert.equal(status,200)
 assert.deepEqual(body.data,[
  {id:12,name:'Servis 12',location:'Çorlu',rating:4.56,ratingCount:8,picture:'https://mock.invalid/uploads/a.png'},
  {id:20,name:'Servis 20',location:'',rating:0,ratingCount:0,picture:'https://cdn.invalid/b.png'},
 ])
 assert.equal(calls.length,1)
 const [url,authorization]=calls[0]
 assert.equal(url.pathname,'/api/services')
 assert.deepEqual([...url.searchParams],[['populate','ProfilePicture'],['pagination[pageSize]','1000'],['sort','name:asc']])
 assert.equal(authorization,'Bearer user.jwt.mock')
 const wash=await proxy('questions/wash-services',{data})
 assert.equal(wash.calls[0][0].searchParams.get('filters[service_type][$eq]'),'car_wash')
 assert.deepEqual(wash.body.data.map(s=>s.id),[12])
})
test('questions/services: refused without a session, with another method or a longer path',async()=>{
 assert.deepEqual([(await proxy('questions/services',{auth:''})).status,(await proxy('questions/services',{auth:''})).calls.length],[401,0])
 for(const method of ['POST','PUT','PATCH','DELETE']){const {status,calls}=await proxy('questions/services',{method});assert.deepEqual([status,calls.length],[404,0],method)}
 for(const path of ['questions/services/1','questions/services?x=1','questions/all-services','questions','questions/service','xquestions/services','questions/services/../users']){
  const {status,calls}=await proxy(path)
  assert.deepEqual([status,calls.length],[404,0],path)
 }
 assert.equal((await proxy('questions/services',{status:403})).status,403)
})

// ---- Shared account shell ----
const box=tag=>({children,className})=>jsx(tag,{className,children})
function shell(props){
 const moves=[]
 const page=createRenderer({stubs:{
  'next/navigation':{useRouter:()=>({push:url=>moves.push('push '+url)})},'@/lib/mobil':{api:async()=>({})},
  '@/components/panel/PanelPage':{default:box('main')},'@/components/panel/useGoBack':{useGoBack:()=>()=>moves.push('goBack')},
 }})
 page.set(jsx(page.load(srcFile('src/components/account/AccountPage')).default,{title:'Başlık',children:null,...props}))
 return {page,moves}
}
test('Geri moves once: a fixed address, the own handler or the shared way back',async()=>{
 for(const [props,expected] of [[{back:'/profilim'},['push /profilim']],[{},['goBack']],[{back:'/x',onBack(){}},[]]]){
  const {page,moves}=shell(props)
  await page.settle()
  page.press('Geri')
  assert.deepEqual(moves,expected)
 }
})
test('every account page: the app\'s bar title on the phone (18px, #4A4A4A, two lines at most), the PanelPage title from lg; no icon, no phone gap',async()=>{
 // mobileTitle changed the phone header before; the bar title takes two lines everywhere now, so it is accepted and ignored.
 for(const [props,size] of [[{},'text-2xl'],[{mobileTitle:true},'text-2xl'],[{mobileTitle:true,onBack(){}},'text-2xl']]){
  const {page}=shell(props)
  await page.settle()
  const h1=page.find(node=>node.type==='h1')[0].props.className.split(' ')
  assert.equal(h1.includes('lg:truncate'),true,'cut from lg only')
  assert.ok(h1.includes('max-lg:line-clamp-2')&&!h1.includes('max-lg:truncate'),'on the phone two lines, never a dotted cut')
  assert.ok(h1.includes(size))
  for(const name of ['max-lg:text-lg','max-lg:font-bold','max-lg:text-[#4A4A4A]'])assert.ok(h1.includes(name),name)
  assert.equal(page.find(node=>String(node.props.className).split(' ').includes('!mt-0')).length,0,'no phone gap class is needed: the title is the bar')
  assert.equal(page.find(node=>node.type==='i').length,0,'no icon beside the title')
  assert.equal(page.find(node=>node.props['data-panel-title']==='').length,1,'one bar row')
 }
})
test('the bar Geri moves once too: the round phone button takes the same go',async()=>{
 for(const [props,expected] of [[{back:'/profilim'},['push /profilim']],[{},['goBack']],[{back:'/x',onBack(){}},[]]]){
  const {page,moves}=shell(props)
  await page.settle()
  const bar=page.find(node=>node.type==='button'&&node.props['aria-label']==='Geri'&&!page.text(node))[0]
  bar.props.onClick();await page.settle()
  assert.deepEqual(moves,expected)
 }
})

test('gorsel 6: the list ground is green below lg and the card colour from lg; the title stays green, a thin line parts the rows',()=>{
 const read=file=>require('node:fs').readFileSync(srcFile(file),'utf8')
 const [,ground,title]=/export function ListSection[\s\S]*?<section [^>]*className="([^"]*)"[^>]*>\s*<h2 className="([^"]*)"/.exec(read('src/components/account/AccountPage.tsx'))
 const has=(classes,...names)=>{for(const name of names)assert.ok(classes.split(' ').includes(name),name)}
 has(ground,'border-emerald-500/30','bg-[rgba(220,252,231,0.95)]','dark:bg-emerald-500/10','lg:bg-white','lg:dark:bg-th-bg','lg:border-th-border/10')
 has(title,'!text-emerald-500','lg:!text-emerald-700','lg:dark:!text-emerald-400')
 const row=/ROW = '([^']*)'/.exec(read('src/app/profilim/degerlendirmeler/page.tsx'))[1],card=/<article key=\{q\.id\} className="([^"]*)"/.exec(read('src/components/shared/Questions.tsx'))[1]
 for(const classes of [row,card])has(classes,'border','border-emerald-500/15','bg-white','dark:bg-th-bg','lg:border-th-border/20')
 // The account panel colours in globals.css are for h2, h3, p, labels and links: none gives a section or an article a ground.
 const css=read('src/app/globals.css')
 assert.doesNotMatch(css,/\[data-account-panel\] (section|article)/)
})

// ---- The page ----
const catalog=[
 {id:12,name:'Yıkama',location:'Çorlu',rating:4.56,ratingCount:8,picture:'https://mock.invalid/a.png'},
 {id:20,name:'Sanayi',location:'',rating:0,ratingCount:0,picture:''},
]
const asked=(id,service,more={})=>({id,question:'Soru '+id,status:'pending',createdAt:new Date(2026,11,19,12,5).toISOString(),customer:{id:45,username:'mert'},service,...more})
const wash={id:12,name:'Yıkama',ProfilePicture:{url:'/uploads/a.png'}}, industrial={id:20,name:'Sanayi',ProfilePicture:null}
function open({owner=false,type='car_wash',list=[],answers={}}={}){
 const calls=[], later=[], state={list,answers,type}
 const service=owner?{id:12,name:'Parlak Oto',picture:'https://mock.invalid/p.png'}:null
 const api=async(path,method='GET',body)=>{
  calls.push(method==='GET'?path:{path,method,body})
  const answer=state.answers[path]
  if(answer instanceof Error)throw answer
  if(answer)return answer
  if(path==='/api/auth/profile')return {user:{name:'Ayşe Yılmaz',avatar:''}}
  if(path==='questions/wash-services')return {data:catalog.slice(0,1)}
  if(path==='questions/services')return {data:catalog}
  return method==='GET'?{data:state.list}:{}
 }
 const globals={window:{confirm:()=>true},document:{addEventListener(){},removeEventListener(){}},setTimeout:run=>later.push(run)}
 const page=createRenderer({globals,stubs:{
  'next/navigation':{useRouter:()=>({push(){}})},'@/components/panel/PanelPage':{default:box('main')},'@/components/panel/useGoBack':{useGoBack:()=>()=>{}},
  '@/components/ServiceMode':{useStoredServiceType:()=>state.type},
  '@/lib/mobil':{api,token:()=>'mock',mobileButton:'btn',useAccount:()=>({account:{id:7,service}})},
 }})
 globals.FormData=page.FormData
 page.set(jsx(page.load(srcFile('src/components/shared/Questions')).default,{}))
 const named=label=>page.find(node=>node.props['aria-label']===label)
 return Object.assign(page,{calls,later,state,named,
  has:text=>page.text().includes(text),
  async click(label){const [node]=named(label);assert.ok(node,label);node.props.onClick({});await page.settle()},
  async tap(label){page.press(label);await page.settle()},
  async fill(label,value){page.type(label,value);await page.settle()},
  async ask(){page.find(node=>node.type==='button'&&page.text(node)==='Soru Sor')[0].props.onClick({});await page.settle()},
  form:label=>page.find(node=>node.type==='form'&&page.text(node).includes(label))[0],
  cards:()=>page.find(node=>node.type==='article').map(node=>page.text(node)),
  stats:()=>page.find(node=>node.type==='dd').map(node=>page.text(node)),
  writes:()=>calls.filter(call=>typeof call==='object'),
 })
}
const http=(status,message)=>Object.assign(Error(message),{status})

test('nothing is requested before the stored type is read',async()=>{
 const page=open({type:null})
 await page.settle()
 assert.deepEqual(page.calls,['/api/auth/profile'])
 page.state.type='car_wash';page.touch()
 await page.settle()
 assert.deepEqual(page.calls.slice(1).sort(),['questions/my-questions','questions/wash-services'])
})
test('car wash lists only wash questions; any other type lists all of them, with the mobile subtitles',async()=>{
 for(const [type,path,count,subtitle] of [['car_wash','questions/wash-services',1,'Oto yıkama soru ve yanıtlarınız'],['industrial','questions/services',2,'Tüm soru ve yanıtlarınız'],['all','questions/services',2,'Tüm soru ve yanıtlarınız']]){
  const page=open({type,list:[asked(1,wash),asked(2,industrial)]})
  await page.settle()
  assert.deepEqual(page.calls.filter(call=>/services$/.test(call)),[path])
  assert.equal(page.cards().length,count)
  assert.equal(page.text(page.find(node=>node.type==='h1')[0]),'Soru ve Yanıtlarım')
  assert.ok(page.has(subtitle))
  assert.equal(page.stats()[0],String(count),'the figures follow the type')
 }
})
test('summary: the person or the business; search and status leave the figures alone, the X brings the list back',async()=>{
 const list=[asked(1,wash),asked(2,wash,{status:'answered',answer:'Evet'}),asked(3,wash)]
 const page=open({list})
 await page.settle()
 assert.ok(page.has('Ayşe Yılmaz')&&page.has('Sorularım ve Yanıtlarım'))
 assert.deepEqual(page.stats(),['3','1','2'])
 assert.equal(page.named('Aramayı temizle').length,0)
 await page.fill('Sorularda ara','soru 1')
 assert.equal(page.cards().length,1)
 await page.click('Aramayı temizle')
 assert.equal(page.cards().length,3)
 assert.equal(page.named('Aramayı temizle').length,0)
 await page.tap('Bekleyenler')
 assert.equal(page.cards().length,2)
 assert.deepEqual(page.stats(),['3','1','2'])
 assert.deepEqual(page.find(node=>'aria-pressed' in node.props).map(node=>page.text(node)),['Tümü','Yanıtlananlar','Bekleyenler'],'no figures in the labels')
 await page.fill('Sorularda ara','yok')
 assert.ok(page.has('Arama kriterlerine uygun soru bulunamadı'))
 const business=open({owner:true,list})
 await business.settle()
 assert.ok(business.has('Parlak Oto')&&business.has('Servisime Gelen Sorular'))
 assert.deepEqual(business.calls,['questions/service-questions'],'no profile and no catalog for the business')
})
test('card: completed photo address or placeholder, date without seconds, answer block',async()=>{
 const page=open({type:'all',list:[asked(1,wash,{status:'answered',answer:'Evet, açık',answeredAt:new Date(2026,11,20,9,0).toISOString()}),asked(2,industrial)]})
 await page.settle()
 const [first,second]=page.find(node=>node.type==='article')
 const inside=(card,test)=>page.find((node,parents)=>parents.includes(card)&&test(node))
 assert.equal(inside(first,node=>node.type==='img')[0].props.src,'https://api.tamirhanem.net/uploads/a.png')
 assert.equal(inside(second,node=>node.type==='img').length,0)
 assert.equal(inside(second,node=>'data-photo-placeholder' in node.props).length,1)
 assert.match(page.text(first),/^YıkamaYanıtlandıSoru 119\.12\.2026 12:05Yanıt20\.12\.2026 09:00Evet, açık$/)
 assert.doesNotMatch(page.text(second),/Yanıt/)
})
test('the business has no ask button; the customer has one for the phone and one for the header',async()=>{
 for(const [owner,count] of [[true,0],[false,2]]){
  const page=open({owner})
  await page.settle()
  assert.equal(page.find(node=>node.type==='button'&&page.text(node)==='Soru Sor').length,count)
 }
})
test('ask: missing parts warn without a request; picking keeps the text; success is announced and the list is read again',async()=>{
 const page=open({type:'all'})
 await page.settle()
 await page.ask()
 await page.fill('Sorunuz',' Açık mısınız? ')
 await page.submit(page.form('Gönder'));await page.settle()
 assert.ok(page.has('Eksik Bilgi')&&page.has('Lütfen bir servis seçin ve sorunuzu yazın.'))
 assert.deepEqual(page.writes(),[])
 await page.tap('Tamam')
 assert.ok(!page.has('Eksik Bilgi'))
 await page.tap('Bir servis seçin...')
 assert.ok(page.has('Servis Seç')&&page.has('2 servis')&&page.has('4,6(8)')&&page.has('0,0'))
 assert.equal(page.find((node,parents)=>'data-photo-placeholder' in node.props&&parents.some(p=>p.type==='button')).length,1,'a service without a photo')
 await page.fill('Servis ara','zzz')
 assert.ok(page.has('0 sonuç')&&page.has('"zzz" için sonuç bulunamadı'))
 await page.fill('Servis ara','çorlu')
 assert.ok(page.has('1 sonuç'))
 page.find(node=>node.type==='button'&&page.text(node).startsWith('Yıkama'))[0].props.onClick({})
 await page.settle()
 assert.ok(page.has('Servis Seçin:')&&page.has('YıkamaÇorlu'),'back on the first step with the service')
 assert.equal(page.input('Sorunuz').props.value,' Açık mısınız? ')
 await page.submit(page.form('Gönder'));await page.settle()
 assert.deepEqual(page.writes(),[{path:'questions/ask',method:'POST',body:{serviceId:12,question:'Açık mısınız?'}}])
 assert.ok(page.has('Soru Gönderildi'))
 await page.tap('Tamam')
 assert.ok(!page.has('Soru Gönderildi'))
 page.state.list=[asked(9,wash)]
 page.later.forEach(run=>run());await page.settle()
 assert.equal(page.cards().length,1)
})
test('ask: a failed request keeps the text and names the reason only when the server gave one',async()=>{
 for(const [error,message] of [[http(500,'Soru kaydedilemedi'),'Soru kaydedilemedi'],[TypeError('Failed to fetch'),'Soru gönderilirken bir hata oluştu. Lütfen tekrar deneyin.']]){
  const page=open({type:'all',answers:{'questions/ask':error}})
  await page.settle()
  await page.ask()
  await page.tap('Bir servis seçin...')
  page.find(node=>node.type==='button'&&page.text(node).startsWith('Sanayi'))[0].props.onClick({});await page.settle()
  await page.fill('Sorunuz','Metin')
  await page.submit(page.form('Gönder'));await page.settle()
  assert.ok(page.has('Gönderim Hatası')&&page.has(message)&&!page.has('Failed'))
  await page.tap('Tamam')
  assert.equal(page.input('Sorunuz').props.value,'Metin')
  assert.ok(page.has('Sanayi'))
 }
})
test('an empty catalog has its own text',async()=>{
 const page=open({answers:{'questions/wash-services':http(500,'x')}})
 await page.settle();await page.ask();await page.tap('Bir servis seçin...')
 assert.ok(page.has('0 servis')&&page.has('Henüz servis bulunamadı'))
})
test('answer: customer and date, counter, nothing sent while empty, then announced',async()=>{
 const page=open({owner:true,list:[asked(5,wash)]})
 await page.settle()
 await page.tap('Yanıtla')
 assert.ok(page.has('Soru Yanıtla')&&page.has('0/500')&&page.has('mert • 19.12.2026 12:05'))
 assert.equal(page.button('Yanıtı Gönder').props.disabled,true)
 await page.submit(page.form('Yanıtı Gönder'));await page.settle()
 assert.deepEqual(page.writes(),[])
 await page.tap('Tamam')
 await page.fill('Yanıtınız','abc')
 assert.ok(page.has('3/500'))
 await page.submit(page.form('Yanıtı Gönder'));await page.settle()
 assert.deepEqual(page.writes(),[{path:'questions/5/answer',method:'PUT',body:{answer:'abc'}}])
 assert.ok(page.has('Yanıt Gönderildi')&&page.has('Yanıtınız başarıyla gönderildi.'))
 assert.deepEqual(page.stats(),['1','1','0'])
})
test('first read fails: the error screen retries; a later failure keeps the list',async()=>{
 const page=open({list:[asked(1,wash)],answers:{'questions/my-questions':http(500,'Sunucu yanıt vermedi')}})
 await page.settle()
 assert.ok(page.has('Bir Hata Oluştu')&&page.has('Sunucu yanıt vermedi'))
 assert.equal(page.cards().length,0)
 page.state.answers={}
 await page.tap('Tekrar Dene')
 assert.ok(!page.has('Bir Hata Oluştu'))
 assert.equal(page.cards().length,1)
 page.state.answers={'questions/my-questions':http(500,'Kesildi')}
 await page.click('Yenile')
 assert.equal(page.cards().length,1)
 assert.ok(page.has('Kesildi')&&!page.has('Bir Hata Oluştu'))
})
test('business menu reports the question and blocks the customer; the customer has no menu',async()=>{
 const list=[asked(1,wash),asked(2,wash),asked(3,wash,{customer:{id:46,username:'can'}}),asked(4,wash,{customer:{username:'silinmis'}})]
 const menu='Soruyu bildir veya müşteriyi engelle'
 const customer=open({list});await customer.settle()
 assert.equal(customer.named(menu).length,0)
 const page=open({owner:true,list});await page.settle()
 assert.equal(page.named(menu).length,3,'no menu without a customer id')
 const form=page.find(node=>node.type==='form'&&page.text(node).includes('Neden seçin'))[2]
 await page.submit(form);await page.settle()
 assert.deepEqual([page.writes()[0].path,page.writes()[0].body.tur,page.writes()[0].body.icerikId],['icerik-bildirimleri','soru',3])
 page.find(node=>node.type==='button'&&page.text(node)==='Kullanıcıyı Engelle')[0].props.onClick()
 await page.settle()
 assert.deepEqual(page.writes()[1],{path:'kullanici-engelleri',method:'POST',body:{kullaniciId:45}})
 assert.deepEqual(page.cards().map(text=>/Soru \d/.exec(text)[0]),['Soru 3','Soru 4'],'every question of the customer is gone')
 assert.ok(page.has('Kullanıcı Engellendi'))
})
test('a review report still sends tur yorum',async()=>{
 const sent=[]
 const globals={window:{confirm:()=>true}}
 const page=createRenderer({globals,stubs:{'@/lib/mobil':{api:async(path,method,body)=>{sent.push([path,body.tur,body.icerikId]);return {}}}}})
 globals.FormData=page.FormData
 page.set(jsx(page.load(srcFile('src/components/ReportReview')).default,{id:12}))
 await page.settle()
 assert.ok(page.text().startsWith('Yorumu bildir'))
 await page.submit();await page.settle()
 assert.deepEqual(sent,[['icerik-bildirimleri','yorum',12]])
 assert.equal(page.text(),'Bildiriminiz alındı.')
})
