// Local-only integration probe. The controllers run against an in-memory query stub.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const vm=require('node:vm')
const {createHash}=require('node:crypto')
module.exports=async function probe(browser,origin,state){
  assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/)
  assert.match(process.env.STRAPI_API_URL,/^http:\/\/127\.0\.0\.1:\d+\/api$/)
  const clients=await Promise.all([390,1366].map(async width=>{
    const ctx=await browser.newContext({viewport:{width,height:900}})
    const page=await ctx.newPage()
    await page.route('**/*',r=>{
      const url=new URL(r.request().url())
      if(url.origin!==origin)return r.abort()
      if(url.pathname==='/probe')return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Test</title>'})
      return url.pathname==='/api/mobil'?r.continue():r.abort()
    })
    await page.goto(origin+'/probe')
    return page
  }))
  try{
    for(const route of ['hizmet-bekleme','bolge-bekleme']){
      const file=path.join(process.env.WAITLIST_REFERENCE || 'Z:/my-strapi-v4-backend/src/api',route,'controllers',route+'.js')
      const source=fs.readFileSync(file,'utf8')
      const rows=[]
      let posts=0
      const user={id:71,blocked:false}
      const db={
        async findOne({where}){
          const found=rows.find(r=>r.kullanici===where.kullanici.id && r.hizmet_turu===where.hizmet_turu)
          await new Promise(resolve=>setTimeout(resolve,400))
          return found
        },
        async count(){return rows.length},
        async create({data}){rows.push({...data,id:rows.length+1})},
        async update({where,data}){Object.assign(rows.find(r=>r.id===where.id),data)}
      }
      const sandbox={module:{exports:{}},process:{env:{}},strapi:{
        db:{query:name=>name==='plugin::users-permissions.user'?{findOne:async()=>user}:db},
        plugin:()=>({service:()=>({getToken:async()=>user})})
      }}
      vm.runInNewContext(source,sandbox,{filename:route+'.js'})
      const tokens=['Bearer test.session.one','Bearer test.session.two']
      const seen=new Set()
      state.search=async(req,p,id,reply)=>{
        if(p==='/api/remote-configs')return reply({data:[{feature_flags:{service_types:{}}}]})
        if(p==='/api/bolge-bekleme/durum')return reply({goster:true})
        if(!tokens.includes(req.headers.authorization))return reply({},401)
        seen.add(req.headers.authorization)
        if(p==='/api/users/me')return reply(user)
        if(p!=='/api/'+route||req.method!=='POST')return reply({},404)
        posts++
        let raw=''
        for await(const chunk of req)raw+=chunk
        const ctx={state:{user},request:{body:JSON.parse(raw),headers:req.headers,ip:'127.0.0.1'}}
        await sandbox.module.exports.katil(ctx)
        reply(ctx.body,ctx.status)
      }
      const payload=route==='hizmet-bekleme'?{hizmetTuru:'roadside'}:{il:'İzmir',ilce:'Konak'}
      const results=await Promise.all(clients.map((page,i)=>page.evaluate(async({route,payload,auth})=>{
        const res=await fetch('/api/mobil?path='+route,{method:'POST',headers:{Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify(payload)})
        return [res.status,(await res.json()).ok]
      },{route,payload,auth:tokens[i]})))
      console.log(route,createHash('sha256').update(source).digest('hex'),JSON.stringify({sessions:seen.size,posts,rows:rows.length,results}))
      assert.deepEqual(results,[[201,true],[201,true]])
      assert.equal(seen.size,2)
      if(!process.argv.includes('--observe')){
        assert.equal(posts,1)
        assert.equal(rows.length,1)
        assert.equal(rows[0].kullanici,71)
      }
    }
  }finally{await Promise.all(clients.map(p=>p.context().close()))}
}
