const { appPath } = require('./_paths.cjs')
const test = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
function load(route, fetch) {
  const src = require('fs').readFileSync(appPath('api/'+route+'/route.ts'),'utf8')
  const code = ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  const out={}
  new Function('exports','require','fetch',code)(out,k=>k==='@/lib/auth'?{getJwtFromRequest:()=> 'mock'}:k==='@/lib/pastOffer'?pastOffers:k==='@/lib/vehicleRules'?vehicleRules:require(k),fetch)
  return out.GET
}
const pastOffers={}
new Function('exports',ts.transpileModule(require('fs').readFileSync('src/lib/pastOffer.ts','utf8'),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(pastOffers)
const vehicleRules={}
new Function('exports','require',ts.transpileModule(require('fs').readFileSync('src/lib/vehicleRules.ts','utf8'),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(vehicleRules,require)
test('mobile offer history only includes visible appointments belonging to the caller',async()=>{
  const row={id:1,user:{id:14},status:'Onaylandı',offerPrice:150,matchedDate:[{date:'2022-01-01',timeSlot:'8:00-9:00'}],
    category:{data:{id:5,attributes:{name:'Bakım'}}},vehicle:{data:{id:2,attributes:{Brand:'Ford',Model:'Focus',license_plate:'Test',km:0,yakit_turu:'Dizel',secret:'private'}}},
    service:{data:{id:12,attributes:{name:'Örnek',address:'Test',city:'İzmir',province:'İzmir',phone:'private'}}},
    attachments:{data:[{attributes:{name:'fren.jpg',url:'private'}}]},offerDate:'{"date":"2021-12-25"}',
    preferredDateTime:'2021-12-28T10:00:00Z', availableDates:Array(3).fill({date:'2021-12-28'}),
    pastnote:'Kayıt',PaymentHistory:'0',totalCost:200}
  const paths=[]
  const read=load('user/offers',async url=>{
    paths.push(new URL(url).pathname)
    return url.endsWith('/users/me')?Response.json({id:14}):Response.json({data:[row,
      {id:2,attributes:{...row,id:2,matchedDate:'2024-01-02T10:00:00Z',updatedAt:'2024-02-01'}},
      { ...row,id:3,hidden_by_user:true },{...row,id:4,archived_by_user:true},{...row,id:5,user:{id:15}},
      {...row,id:6,matchedDate:[{date:'2023-01-01',timeSlot:7}]},{...row,id:7,offerPrice:'NaN'}]})
  })
  const response=await read({nextUrl:new URL('https://web.invalid/?gecmis=1')})
  assert.equal(response.headers.get('Cache-Control'),'private, no-store')
  const {data}=await response.json()
  assert.deepEqual(paths.map(p=>p.split('/').pop()),['me','appointments'])
  assert.deepEqual(data.map(d=>d.id),[2,1])
  assert.equal(data[1].vehicleInfo,'Ford Focus')
  assert.equal(data[1].vehiclePlate,'Test')
  const d=data[1].details
  assert.equal(d.categoryId,5)
  assert.equal(d.vehicle.fuel,'Dizel')
  assert.equal(d.vehicle.mileage,'0')
  assert.equal(d.serviceAddress,'Test, İzmir')
  assert.equal(d.preferredAllDay,true)
  assert.equal(d.offered,'2021-12-25')
  assert.equal(d.payment,0)
  assert.equal(d.total,200)
  assert.deepEqual(d.attachments,['fren.jpg'])
  assert.ok(!JSON.stringify(data).includes('private'))
})
test('web request and mobile offer with the same ID remain distinct',async()=>{
  const read=load('user/offers',async url=>url.endsWith('/users/me') ? Response.json({id:14}) :
    Response.json([{id:7,user:14,status:'Onaylandı',matchedDate:'2021-01-02',offerPrice:99}]))
  const {data}=await (await read({})).json()
  assert.deepEqual(data.map(t=>[t.id,!!t.details]),[[7,false],[7,true]])
})
test('past offers take the service rating and picture from the appointment row',async()=>{
  const row={id:1,user:14,status:'Onaylandı',matchedDate:'2021-01-02',offerPrice:99}
  const read=load('user/offers',async url=>url.endsWith('/users/me') ? Response.json({id:14}) :
    Response.json([{...row,service:{id:12,rating:4.6,ProfilePicture:{url:'/uploads/a.jpg'}}},{...row,id:2,service:{id:13,rating:null}}]))
  const {data}=await (await read({nextUrl:new URL('https://web.invalid/?gecmis=1')})).json()
  assert.deepEqual(data.map(r=>[r.id,r.serviceRating,r.serviceImage.replace(/^https?:\/\/[^/]+/,'')]),[[1,4.6,'/uploads/a.jpg'],[2,null,'']])
})
test('service calendar reads only public closures, including partial hours',async()=>{
 const read=load('services/[id]/appointments',async(url,options)=>{
  assert.ok(url.endsWith('/saat-kapatmalari/servis/12'))
  assert.equal(options.headers,undefined)
  const block={tarih:'2026-12-21',baslangic:'10:15',bitis:'10:45',private:true}
  return Response.json({data:[block,block]})
 })
 assert.equal((await read({}, {params:{id:'0'}})).status,400)
 assert.deepEqual((await (await read({},{params:{id:'12'}})).json()).data,{'2026-12-21':['10:15-10:45']})
})
test('unknown calendar is never returned as fully available',async()=>{
 const read=load('services/[id]/appointments',async()=>Response.json({},{status:403}))
 assert.equal((await read({},{params:{id:'12'}})).status,502)
})
test('past offers use the matched end and customer identity when web collection is absent',async()=>{
 const row={id:1,user:{id:14},status:'Onaylandı',offerPrice:250,matchedDate:[{date:'2020-01-01',timeSlot:'10:00-11:00'}]}
 const read=load('user/offers',async(url,options)=>{
  assert.equal(options.headers.Authorization,'Bearer mock')
  if(url.endsWith('/users/me'))return Response.json({id:14})
  if(url.includes('/teklifler?'))return Response.json({},{status:404})
  return Response.json([row,{...row,id:2,user:{id:19}},{...row,id:3,offerPrice:0},{...row,id:4,status:'İptal'},{...row,id:5,matchedDate:null}])
 })
 const {data}=await (await read({})).json()
 assert.deepEqual(data.map(r=>[r.id,r.offerPrice]),[[1,250]])
})
test('recall request rejects missing year and translates the official date',async()=>{
 const read=load('geri-cagirmalar',async url=>{
  const target=new URL(url)
  assert.equal(target.hostname,'api.nhtsa.gov')
  assert.equal(target.searchParams.get('model'),'CIVIC')
  return Response.json({results:[{ReportReceivedDate:'29/06/2023',NHTSACampaignNumber:'23V458000'}]})
 })
 assert.equal((await read({url:'https://example.org/?marka=Honda'})).status,400)
 const body=await (await read({url:'https://example.org/?marka=HONDA&model=CIVIC&yil=2021'})).json()
 assert.equal(body.data[0].attributes.geri_cagirma_tarihi,'2023-06-29')
})
