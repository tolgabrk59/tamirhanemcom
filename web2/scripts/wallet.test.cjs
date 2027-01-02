const { appPath } = require('./_paths.cjs')
const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const {srcPath}=require('./_paths.cjs')
const {createRenderer}=require('./_render.cjs')
function route(name,fetch,token='mock'){
  const source=require('fs').readFileSync(appPath('api/user/'+name+'/route.ts'),'utf8')
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  const out={}
  new Function('exports','require','fetch',code)(out,k=>k==='@/lib/auth'?{getJwtFromRequest:()=>token}:require(k),fetch)
  return query=>out.GET({url:'https://example.org/'+(query||'')})
}
test('available and held balances remain distinct, decimal total and expiry',async()=>{
  for(const nested of [true,false]){
    const data={balance:'0.1',held_balance:'0.2',credit_expiry:{next:{amount:0.1,expires_at:'2027-01-01'}}}
    const res=await route('wallet',async()=>Response.json({data:nested?{attributes:data}:data}))()
    assert.equal(res.headers.get('cache-control'),'private, no-store')
    const wallet=(await res.json()).data
    assert.equal(wallet.balance,0.1)
    assert.equal(wallet.held,0.2)
    assert.equal(wallet.total,0.3)
    assert.equal(wallet.expiry.amount,0.1)
  }
})
test('missing wallet must not appear as zero',async()=>{
  const res=await route('wallet',async()=>Response.json({data:null}))()
  assert.equal(res.ok,false)
})
test('positive debit, held deposit and guarantee refund in v4 and flat responses',async()=>{
  const get=route('transactions',async(url,options)=>{
    assert.equal(options.cache,'no-store')
    assert.equal(options.headers.Authorization,'Bearer mock')
    assert.ok(url.includes('pagination[page]=2&pagination[pageSize]=50'))
    return Response.json({data:[
      {id:1,attributes:{direction:'DEBIT',type:'DEPOSIT_PAYMENT',amount:50,status:'HELD',appointment:{data:{id:13}}}},
      {id:2,type:'REFUND',amount:45,status:'SETTLED',notes:JSON.stringify({isGuaranteeRefund:true,private:'secret'})},
      {id:3,type:'CAR_WASH_PAYMENT',amount:20,status:'PENDING'},
      {id:4,type:'CREDIT_EXPIRY',amount:30,status:'SETTLED'}
    ],meta:{pagination:{pageCount:3}}})
  })
  const result=await (await get('?page=2&pageSize=50')).json()
  assert.deepEqual(result.data.map(t=>t.type),['cikis','giris','cikis','cikis'])
  assert.deepEqual(result.data.map(t=>t.status),['HELD','SETTLED','PENDING','SETTLED'])
  assert.equal(result.data[0].appointmentId,13)
  assert.equal(result.data[1].guarantee,true)
  assert.ok(!JSON.stringify(result).includes('secret'))
  assert.equal(result.hasMore,true)
})
test('reject invalid pages, missing authentication and oversized limits',async()=>{
  const get=route('transactions',()=>{throw Error()})
  for(const query of ['?page=0','?pageSize=101','?page=2%26abc','?pageSize=-1'])assert.equal((await get(query)).status,400)
  for(const name of ['wallet','transactions'])assert.equal((await route(name,()=>{throw Error()},null)()).status,400)
})
test('only approved transaction display fields reach the browser',async()=>{
 const get=route('transactions',async()=>Response.json({data:[
  {id:1,amount:1,type:'REFUND',appointment:{data:{id:15,attributes:{note:'#15 - private → Test Oto (İptal)'}}},notes:JSON.stringify({reason:'Kısmi iade',appointmentId:'16',private:'secret'})},
  {id:2,amount:5,notes:{appointmentId:'12&x=1',reason:' Manuel private'},note:'private'},
  {id:3,amount:2,appointment:{id:19,storeName:'S'},notes:'private'},
 ]}))
 const body=await (await get()).json()
 assert.equal(body.data[0].storeName,'Test Oto')
 assert.equal(body.data[0].appointmentId,15)
 assert.equal(body.data[0].historyId,16)
 assert.equal(body.data[0].reason,'Kısmi iade')
 assert.equal(body.data[1].historyId,null)
 assert.equal(body.data[2].storeName,'S')
 assert.doesNotMatch(JSON.stringify(body),/secret|private/)
})

// ── P15-B: the real WalletView with a fake api ──
const WALLET={balance:1000,held:234.56,total:1234.56,currency:'TRY',expiry:null}
const tx=(id,extra)=>({id,kind:'CAR_WASH_PAYMENT',amount:30,type:'cikis',description:'',status:'SETTLED',createdAt:'2026-12-19T10:00:00Z',appointmentId:null,historyId:null,provider:'CARD',guarantee:false,reason:'',storeName:'',...extra})
const PAIR=[tx(1,{appointmentId:77,historyId:77,storeName:'Oto'}),tx(2,{kind:'DEPOSIT_PAYMENT',status:'HELD',amount:50})]
const view=async({historyOnly=false,mode='enabled',role='customer',...answers}={})=>{
  const calls=[],listeners={}
  const server={
    'app-config':()=>({features:{paymentMode:mode}}),
    '/api/user/wallet':()=>({data:WALLET}),
    '/api/user/transactions':()=>({data:PAIR,hasMore:true}),
    '/api/user/telafi':()=>({data:null}),
    ...answers,
  }
  const target={addEventListener:(name,run)=>{listeners[name]=run},removeEventListener(){}}
  let backs=0
  const page=createRenderer({
    stubs:{
      'next/link':{default:'a'},
      // The wallet's icons are the mobile set (Ion*/Mci*); the real module compiles 500+ icon files, which is what hung this file.
      '@/components/icons':new Proxy({},{get:(_,name)=>'svg-'+String(name)}),
      '@/components/icons/mobil':new Proxy({},{get:(_,name)=>'svg-'+String(name)}),
      '@/lib/mobil':{token:()=>'jwt',panel:'panel',mobileButton:'mobile',useRole:()=>({role}),api:async url=>{calls.push(url);return server[url.split('?')[0]]()}},
      '@/lib/utils':{cn:(...list)=>list.filter(Boolean).join(' ')},
      // The real PanelPage draws the title as h1 and the subtitle under it; the wallet hands both to it.
      '@/components/panel/PanelPage':{default:({title,subtitle,actions,children})=>page.react.createElement('header',null,title&&page.react.createElement('h1',null,title),subtitle&&page.react.createElement('p',null,subtitle),actions,children)},
      '@/components/panel/useGoBack':{useGoBack:()=>()=>{backs++}},
    },
    globals:{window:target,document:{...target,hidden:false}},
  })
  page.set(page.react.createElement(page.load(srcPath('src/app/profilim/cuzdanim/WalletView.tsx')).default,{historyOnly}))
  await page.settle()
  return {
    page,calls,server,listeners,backs:()=>backs,text:()=>page.text(),
    rows:()=>page.find(node=>node.type==='article'),
    links:()=>page.find(node=>node.type==='a').map(node=>node.props.href),
    has:(node,name)=>page.find((item,parents)=>item.type==='svg-'+name&&parents.includes(node)).length>0,
  }
}
const failure=()=>{throw new Error('500')}
const pending=()=>new Promise(()=>{})

test('P16-1: only enabled opens the wallet; every other mode (mobile usePaymentMode) is the closed screen, a failed read stays an error',async()=>{
  for(const answer of [mode=>({features:{paymentMode:mode}}),()=>({}),()=>null]){
    for(const mode of ['lead_gen','disabled',true,0,'',undefined,null]){
      const w=await view({mode,'app-config':answer})
      assert.match(w.text(),/Online ödeme kapalı/,'mode '+String(mode))
      assert.doesNotMatch(w.text(),/Bir Hata Oluştu|İşlem Geçmişi/,'mode '+String(mode))
      assert.deepEqual(w.calls,['app-config'])
    }
  }
})

test('E46-01, E46-02, E27-01: no links, totals, filters or paging; one request with the mobile page size',async()=>{
  for(const historyOnly of [false,true]){
    const w=await view({historyOnly})
    for(const word of ['Tümü','Bekleyen','Yüklenen','Ödeme yöntemleri','Ödeme geçmişi','Cüzdanım','Giriş ','Çıkış ','Daha fazla göster'])assert.ok(!w.text().includes(word),word)
    assert.equal(w.rows().length,2)
  assert.deepEqual(w.links().filter(href=>/^\/profilim\/(odeme|cuzdanim)/.test(href)),[])
    assert.deepEqual(w.calls.filter(url=>url.includes('transactions')),['/api/user/transactions?page=1&pageSize='+(historyOnly?100:50)])
  }
  const history=await view({historyOnly:true})
  assert.match(history.text(),/^Ödeme GeçmişiTüm ödeme işlemlerinizToplam İşlem2ödeme işlemi bulunduİşlem Geçmişi/)
  assert.ok(!history.calls.includes('/api/user/wallet'))
})

test('E46-04 money: the lira sign follows the amount everywhere',async()=>{
  const w=await view()
  assert.match(w.text(),/1\.234,56 ₺/)
  assert.match(w.page.text(w.rows()[0]),/-30,00 ₺/)
  assert.doesNotMatch(w.text(),/₺\d/)
  const euro=await view({'/api/user/wallet':()=>({data:{...WALLET,currency:'EUR'}})})
  assert.match(euro.text(),/€1\.234,56/)
  assert.match(euro.page.text(euro.rows()[0]),/-30,00 ₺/,'a transaction is always in lira')
})

test('E46-05 a held row says Blokeli under the amount too, only in the wallet',async()=>{
  const count=(w,row,word)=>w.page.text(w.rows()[row]).split(word).length-1
  const wallet=await view()
  assert.deepEqual([count(wallet,1,'Blokeli'),count(wallet,0,'Blokeli')],[2,0])
  const history=await view({historyOnly:true})
  assert.deepEqual([count(history,1,'BLOKELİ'),count(history,1,'Blokeli')],[1,0])
})

test('E46-06, E27-02: loading and error take the page until something was read; a later error keeps the data',async()=>{
  for(const historyOnly of [false,true]){
    const main=historyOnly?'/api/user/transactions':'/api/user/wallet'
    const waiting=await view({historyOnly,[main]:pending})
    assert.deepEqual(waiting.page.find(node=>node.props.role==='status').map(node=>waiting.page.text(node)),[historyOnly?'Ödeme geçmişi yükleniyor...':'Cüzdan yükleniyor...'])
    assert.doesNotMatch(waiting.text(),/İşlem Geçmişi|Toplam İşlem|Henüz/)
    const w=await view({historyOnly,[main]:failure})
    assert.match(w.page.text(w.page.find(node=>node.props.role==='alert')[0]),/Bir Hata Oluştu.*Tekrar Dene/)
    assert.doesNotMatch(w.text(),/İşlem Geçmişi|Toplam İşlem/)
    w.server[main]=()=>({data:historyOnly?PAIR:WALLET})
    w.page.press('Tekrar Dene')
    await w.page.settle()
    assert.equal(w.page.find(node=>node.props.role==='alert').length,0)
    assert.match(w.text(),historyOnly?/Toplam İşlem2/:/1\.234,56 ₺/)
    w.server['/api/user/transactions']=failure
    w.page.find(node=>node.props['aria-label']==='Yenile')[0].props.onClick()
    await w.page.settle()
    assert.equal(w.rows().length,2,'the rows stay')
    assert.match(w.page.text(w.page.find(node=>node.props.role==='alert')[0]),/Bazı bilgiler yüklenemedi/)
    assert.doesNotMatch(w.text(),/Bir Hata Oluştu/)
    w.server['/api/user/transactions']=pending
    w.server['/api/user/wallet']=pending
    w.page.find(node=>node.props['aria-label']==='Yenile')[0].props.onClick()
    await w.page.settle()
    assert.equal(w.page.find(node=>node.props.role==='status').length,0,'a refresh only turns the top icon')
    w.listeners['th-auth']()
    await w.page.settle()
    assert.equal(w.rows().length,0,'another session starts from loading')
    assert.equal(w.page.find(node=>node.props.role==='status').length,1)
  }
  const partial=await view({'/api/user/transactions':failure})
  assert.match(partial.text(),/1\.234,56 ₺/)
  assert.doesNotMatch(partial.text(),/Henüz İşlem Yok/,'an unread list is not an empty one')
  const empty=await view({historyOnly:true,'/api/user/transactions':()=>({data:[]})})
  assert.match(empty.text(),/Toplam İşlem0.*Henüz Ödeme Yok/)
  const config=await view({'app-config':failure})
  assert.match(config.text(),/Bir Hata Oluştu/)
  assert.doesNotMatch(config.text(),/Online ödeme kapalı/,'a failed read is not shown as closed')
})

test('E46-07 closed payments: own title, two ways out, nothing is read, no promised date',async()=>{
  for(const [historyOnly,title] of [[false,'TamirHanem Cüzdan'],[true,'Geçmiş Ödemelerim']]){
    const w=await view({historyOnly,mode:'lead_gen'})
    assert.equal(w.page.text(w.page.find(node=>node.type==='h1')[0]),title)
    assert.match(w.text(),/Online ödeme kapalı/)
    assert.doesNotMatch(w.text(),/İşlem Geçmişi|Kullanılabilir|Yarın|PSP/)
    assert.deepEqual(w.calls,['app-config'])
    assert.deepEqual(w.links(),['/oto-yikama'])
    assert.equal(w.page.find(node=>node.props['aria-label']==='Yenile').length,0)
    w.page.press('Geri Dön')
    assert.equal(w.backs(),1)
  }
  assert.deepEqual((await view({mode:'lead_gen',role:'owner'})).links(),['/isletmem'])
  const unknown=await view({'app-config':pending})
  assert.match(unknown.text(),/Cüzdan yükleniyor/)
  assert.doesNotMatch(unknown.text(),/kapalı/)
})

test('E46-09 wallet row: no appointment link, no raw description; the compensation card leads to its appointment',async()=>{
  const w=await view({
    '/api/user/transactions':()=>({data:[PAIR[0],tx(3,{description:'ham açıklama'})]}),
    '/api/user/telafi':()=>({data:{id:9,service:'Uzun Servis',all:false,deadline:Date.now()+3600000,credit:350,amount:0}}),
  })
  assert.deepEqual(w.links(),['/profilim/randevular?appointmentId=9'])
  assert.match(w.page.text(w.rows()[0]),/#77 nolu Oto oto yıkama ödemesi/)
  assert.doesNotMatch(w.text(),/ham açıklama|Randevu #/)
  const card=w.page.find(node=>node.type==='a')[0]
  assert.match(w.page.text(card),/Telafi Randevu Kredisi.*Uzun Servis.*Son kullanma: .*350,00 ₺/)
  for(const icon of ['MciTicketPercentOutline','IonTimeOutline','IonChevronForward'])assert.ok(w.has(card,icon),icon)
  w.page.set(null) // leaving the page stops the deadline timer; otherwise this process would not end
  await w.page.settle()
})

test('E27-03 history row: appointment badge, note, capital status, icon colour by kind',async()=>{
  const w=await view({historyOnly:true,'/api/user/transactions':()=>({data:[
    tx(1,{kind:'DEPOSIT_PAYMENT',historyId:16,appointmentId:15,reason:'Kapora notu'}),
    tx(2,{reason:'Manuel düzeltme',description:'ham'}),
    tx(3,{kind:'COMPLETION_BONUS',type:'giris',reason:'Bonus'}),
    tx(4,{kind:'STOPAJ_DEDUCTION'}),
    tx(5,{kind:'DEPOSIT_PAYMENT',provider:'WALLET'}),
  ]})})
  const [card,manual,bonus,cut,wallet]=w.rows()
  assert.match(w.page.text(card),/Kart Ödemesi.*Randevu #16Kapora notu-30,00 ₺TAMAMLANDI/)
  assert.deepEqual(w.links(),['/profilim/randevular?appointmentId=16'])
  assert.doesNotMatch(w.page.text(manual),/Manuel|ham/)
  assert.equal(w.page.text(bonus).split('Bonus').length-1,2,'title and sub-line; the note is not repeated')
  assert.deepEqual([w.has(card,'IonCard'),w.has(manual,'IonCash'),w.has(bonus,'IonGift'),w.has(cut,'IonCash'),w.has(wallet,'IonWallet')],[true,true,true,true,true])
  const amount=row=>w.page.find((node,parents)=>node.type==='strong'&&/₺/.test(w.page.text(node))&&parents.includes(row))[0].props.className
  assert.match(amount(card),/amber/)
  assert.match(amount(wallet),/blue/)
  assert.match(amount(cut),/red/)
  assert.match(amount(bonus),/emerald/)
})
