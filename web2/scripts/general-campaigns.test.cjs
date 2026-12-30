const { appPath, srcPath } = require('./_paths.cjs')
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const ts=require('typescript')
const {NextRequest}=require('next/server')
function compile(file) {
  const source=readFileSync(srcPath('src/'+file+'.ts'),'utf8')
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  return new Function('exports','require','fetch','process',js)
}
const rules={}
compile('lib/campaignRules')(rules,require)
const list=compile('app/api/campaigns/route'),detail=compile('app/api/campaigns/[id]/route')
const session='Bearer fixture-a'
async function get(path,body,auth=session,status=200) {
  const calls=[], api={}
  const fetch=async(url,options)=>{
    calls.push({url:new URL(url),options})
    return Response.json(body,{status})
  }
  const id=path.startsWith('/')?path.slice(1):null
  ;(id===null?list:detail)(api,k=>k==='@/lib/campaignRules'?rules:require(k),fetch,{env:{STRAPI_API_URL:'https://mock.invalid/api'}})
  const request=new NextRequest('https://app.invalid/api/campaigns'+path,{headers:auth?{Authorization:auth}:{}})
  const res=await api.GET(request,{params:Promise.resolve({id})})
  assert.equal(res.headers.get('cache-control'),'private, no-store')
  return {status:res.status,json:await res.json(),calls}
}
const date=n=>new Date(Date.now()+n*86400000).toISOString()
const service={id:9,name:'Deniz',categories:[{id:3142}],credits:100,user:{email:'private'}}
const row={id:3,title:'Kış',start_date:date(-1),end_date:date(1),service,service_type_filter:'all',is_active:true}
const v4={id:6,attributes:{title:'Kış fırsatı',end_date:date(3),service:{data:{id:9,attributes:service}},campaign_image:{data:{attributes:{formats:{medium:{url:'/m.jpg'}}}}}}}
const invalid=[{start_date:date(2)},{is_active:false},{publishedAt:null},{end_date:date(-1)},{start_date:'invalid'},{end_date:'invalid'}]
test('service dialog: a guest reads it too; the service id is validated before anything is read',async()=>{
  for(const [q,auth,status] of [['?serviceId=9','',200],['?serviceId=0',session,400],['?serviceId=1&tip=other',session,400],['?serviceId=9a',session,400]]){
    const r=await get(q,status===200?{data:[]}:{},auth)
    assert.equal(r.status,status)
    assert.equal(r.calls.length,status===200?1:0)
    if(status===200)assert.equal(r.calls[0].options.headers.Authorization,undefined,'a guest sends no token')
  }
})
test('service dialog scopes ignored upstream filters to the singular relation and dated active rows',async()=>{
  const rows=[row,v4,{...row,id:7,service:{id:4},services:[service]},{...row,id:8,end_date:null},
    ...invalid.map((attrs,i)=>({...row,id:10+i,...attrs}))]
  const r=await get('?serviceId=9',{data:rows})
  assert.deepEqual(r.json.data.map(c=>c.id),[3,6])
  assert.equal(r.calls[0].options.headers.Authorization,session)
  assert.equal(r.calls[0].url.pathname,'/api/campaigns')
  assert.equal(r.calls[0].url.searchParams.get('populate[service][populate]'),'ProfilePicture')
  assert.equal(r.json.data[1].campaign_image.url,'/m.jpg')
  assert.doesNotMatch(JSON.stringify(r.json),/credits|private/)
})
test('public list uses the requested mode and mobile 3142 fallback, without an application token',async()=>{
  const rows=[row,v4,{...row,id:4,service:null},{...row,id:5,service:null,service_type_filter:'car_wash'}]
  for(const mode of ['car_wash','industrial','car_rental','roadside','all']){
    const r=await get('?tip='+mode,{data:rows},'')
    assert.equal(r.calls[0].url.searchParams.get('filters[service_type_filter][$eq]'),mode==='all'?null:mode)
    assert.equal(r.calls[0].options.headers.Authorization,undefined)
    assert.deepEqual(r.json.data.map(c=>c.id),mode==='car_wash'?[3,6,5]:[3,6,4,5])
  }
})
test('empty, malformed and refused campaign responses stay distinct',async()=>{
  assert.equal((await get('?tip=all',{data:[]})).status,200)
  assert.equal((await get('?tip=all',{data:{}})).status,502)
  assert.equal((await get('?tip=all',{error:{},data:[]})).status,502)
  assert.equal((await get('?tip=all',{},session,503)).status,503)
})
test('direct links reject invalid ids, mismatched records, inactive, draft, upcoming and expired campaigns',async()=>{
  assert.equal((await get('/0',{})).calls.length,0)
  for(const attrs of invalid){
    const r=await get('/3',{data:{...row,...attrs}})
    assert.equal(r.status,404)
    assert.equal(r.json.data,undefined)
  }
  assert.equal((await get('/3',{data:v4})).status,502)
  const r=await get('/6',{data:v4})
  assert.equal(r.json.data.service.id,9)
  assert.equal(r.calls[0].url.searchParams.has('populate[services][populate][0]'),false)
  assert.equal(r.calls[0].options.redirect,'error')
})
test('active window includes its start and excludes the end',()=>{
  const c={start_date:date(-1),end_date:date(1)}
  assert.equal(rules.isActiveCampaign(c,Date.parse(c.start_date)),true)
  assert.equal(rules.isActiveCampaign(c,Date.parse(c.end_date)),false)
})

// D1(a) / P09-B: mobile Campaigns, AllDiscounts, campaign-detail and service-detail never read the wash flag,
// so the Web2 Fırsatlar surfaces behave as if wash were always open and have no pending state for it.
const read=file=>readFileSync(file,'utf8')
test('Fırsatlar surfaces carry no wash gate and no needsWashOpen',()=>{
  const page=read(appPath('firsatlar/page.tsx')),list=read(appPath('firsatlar/CampaignList.tsx')),all=read(appPath('firsatlar/AllDiscounts.tsx')),
    wash=read(appPath('firsatlar/indirimler/page.tsx')),
    detail=read(appPath('firsatlar/kampanya/[id]/page.tsx')),comp=read('src/components/service-search/ServiceCampaigns.tsx')
  for(const [name,source] of [['page',page],['CampaignList',list],['AllDiscounts',all],['indirimler',wash],['campaign detail',detail]]){
    assert.ok(!/washOpen/.test(source),name+': no wash flag')
    assert.ok(!/needsWashOpen/.test(source),name+': no wash gate rule')
  }
  assert.equal(rules.needsWashOpen,undefined,'the rule is gone from campaignRules')
  assert.equal(rules.isCarWashCampaign({...row,service:{id:9,categories:[3142]}}),true,'the mobile car_wash list rule stays')
  assert.match(wash,/useWashRewards\(customerId, /,'rewards follow the account only, on the wash discounts page')
  assert.doesNotMatch(page,/useWashRewards|giftCount|hediye|Müdavim/,'no gift, loyalty or rewards on Fırsatlar (mobile Campaigns has none)')
  assert.doesNotMatch(page,/service-discounts\/active|Genel indirimler/,'no general discount list (mobile has no consumer)')
  assert.match(read('src/app/api/mobil/route.ts'),/service-discounts\/active/,'the proxy still allows it: servis-ara reads it')
  assert.match(list,/sortCampaigns\(campaigns, chip\)/,'the feed lists what the API returns, like mobile')
  assert.ok(!/if \(!washOpen\) \{ setServices/.test(all),'the wash-services fetch is not gated')
  assert.ok(!/if \(!washOpen\) return null/.test(all),'no closed shell')
  assert.ok(!detail.includes('şu anda açık değil'),'no closed notice on the campaign detail')
  assert.match(detail,/if \(!campaign\) return/,'only the campaign itself holds the loading state')
  assert.match(comp,/useCampaigns\('\/api\/campaigns\?serviceId='\+id, jwt\)/,'the service dialog fetches for guests too, with the jwt when there is one')
  assert.match(comp,/export default function ServiceCampaigns\(\{id,name,jwt\}:\{id:number; name:string; jwt\?:string\}\)/,'the service dialog takes id, name and jwt only: no flag props (D1)')
  assert.ok(!/washOpen|flagsKnown/.test(comp),'no flag prop is left in the service dialog')
  assert.ok(!comp.includes('needsWashOpen'),'the service dialog filters nothing by wash')
})

test('madde 7: below lg the Fırsatlar chips take the sizes of the app and keep a 44px touch; the empty state is the centred one of the app',()=>{
  const list=readFileSync(appPath('firsatlar/CampaignList.tsx'),'utf8')
  // Campaigns.tsx filter chip: minHeight 38, radius 10, paddingHorizontal 12, icon 14, text 12.
  assert.match(list,/const chipBase = 'relative inline-flex shrink-0 items-center gap-\[5px\] lg:gap-1\.5 min-h-\[38px\] lg:min-h-12 px-3 rounded-\[10px\] lg:rounded-xl border-\[1\.5px\] text-xs lg:text-sm whitespace-nowrap before:absolute before:inset-x-0 before:-top-\[3px\] before:-bottom-\[3px\] before:content-\[""\] '/)
  const chip=Number(list.match(/min-h-\[(\d+)px\]/)[1]),pad=Number(list.match(/before:-top-\[(\d+)px\]/)[1])+Number(list.match(/before:-bottom-\[(\d+)px\]/)[1])
  assert.ok(chip+pad>=44,'the touch of a chip is at least 44px: '+(chip+pad))
  assert.match(list,/<Icon size=\{14\} aria-hidden className="lg:w-4 lg:h-4"\/>\{c\.label\}/,'icon 14 on the phone, 16 from lg')
  // EmptyState: circle 72 (#FFF8E1), title 17/700, subtitle 13 with 19 line height, no box.
  assert.match(list,/min-h-\[calc\(100dvh-12rem\)\] flex-col items-center justify-center px-10 py-8 text-center lg:min-h-0 lg:block lg:p-5 /,'centred in the tab, no box')
  assert.match(list,/size-\[72px\] place-items-center rounded-full bg-\[#FFF8E1\][^"]*lg:hidden/,'the pale yellow circle')
  // 2026-12-28 (p23): the app's tag-offoutline is one icon now (Mci), not a Solar tag with a drawn slash.
  assert.match(list,/<MciTagOffOutline size=\{32\}\/>/,'the tag with a slash over it')
  assert.match(list,/<strong className="block text-\[17px\] font-bold lg:text-base">\{empty\.title\}<\/strong>/,'the title')
  assert.match(list,/<p className="mt-1\.5 text-\[13px\] leading-\[19px\] text-th-fg-sub lg:mt-3 lg:text-base lg:leading-normal">\{empty\.subtitle\}<\/p>/,'the subtitle')
  // 2026-12-28 (p23): the card grid gap is 10px on the phone and 12px from lg; the end marker of the slice follows the source.
  assert.doesNotMatch(list.slice(list.indexOf(') : empty ? ('),list.search(/\) : \(\r?\n        <div className="grid gap-2\.5 lg:gap-3/)),/panel \+/,'the empty state draws no panel box')
  // From lg the box is the old panel: radius, line, white, 20px padding.
  assert.match(list,/lg:rounded-2xl lg:border lg:border-mobile-line lg:bg-white lg:shadow-\[0_8px_24px_rgba\(90,90,90,0\.06\)\] dark:lg:border-th-border\/30 dark:lg:bg-th-bg'/)
})
