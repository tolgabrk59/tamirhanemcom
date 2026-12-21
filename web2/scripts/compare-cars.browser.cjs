// Run with inbox.browser.cjs --compare-cars. Intercept every API, including result saves.
const assert=require('node:assert/strict')
const fs=require('node:fs')
module.exports=async function compare(browser,origin,width){
  const out='output/playwright/compare-cars'
  fs.mkdirSync(out,{recursive:true})
  const page=await browser.newPage({viewport:{width,height:width===390?844:910},serviceWorkers:'block'})
  page.setDefaultTimeout(8000)
  const saved=[],errors=[],research=[]
  const row={brand1:'Ford',model1:'Focus Plus',year1:'2022',brand2:'Fiat',model2:'Egea',year2:'2021'}
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    localStorage.setItem('tamirhanem-intro-seen','1')
    const fetchOriginal=window.fetch.bind(window)
    window.delayed={}
    window.fetch=async(input,init)=>{
      const response=await fetchOriginal(input,init)
      const url=new URL(response.url,location.href)
      const key=url.pathname==='/api/models'&&url.searchParams.get('brand')==='Eski'?'brand':
        url.pathname==='/api/packages'&&url.searchParams.get('model')==='Fiesta'?'package':
        url.pathname==='/api/ai/validate-vehicle'&&JSON.parse(init.body).year==='2020'?'year':null
      if(key){
        const body=await response.text()
        await new Promise(resolve=>{window.delayed[key]=resolve})
        return new Response(body)
      }
      return response
    }
  })
  await page.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url()),p=u.pathname
    if(u.origin!==origin||(p==='/_next/image'&&!/^\/(?!\/)/.test(u.searchParams.get('url'))))return r.abort()
    if(!p.startsWith('/api/'))return r.continue()
    const json=data=>r.fulfill({json:data})
    if(p==='/api/comparisons'){
      if(req.method()==='POST'){saved.push(req.postDataJSON());return json({success:true})}
      return json({data:[{...row,id:5}]})
    }
    if(p==='/api/brands')return json({data:['Eski','Fiat','Ford'].map(brand=>({brand}))})
    if(p==='/api/models')return json({data:({Eski:['EskiModel'],Ford:['Fiesta','Focus'],Fiat:['Egea']})[u.searchParams.get('brand')].map(model=>({model}))})
    if(p==='/api/packages')return json({data:[{id:1,full_model:u.searchParams.get('model')+' Plus'}]})
    if(p==='/api/ai/validate-vehicle')return json({valid:req.postDataJSON().year!=='2020'})
    if(p==='/api/ai/research'){
      const data=req.postDataJSON()
      research.push(data)
      return json({summary:'Test '+data.model,specs:{engine:'1.4'}})
    }
    if(req.method()!=='GET')errors.push(p)
    return json({data:[]})
  })
  const wait=key=>page.waitForFunction(k=>!!window.delayed[k],key)
  const release=async key=>{await page.evaluate(k=>window.delayed[k](),key);await page.waitForTimeout(220)}
  try{
    await page.goto(origin+'/karsilastirma')
    const list=page.locator('main a[href*="/karsilastirma/sonuc?"]').first()
    await list.waitFor()
    assert.equal(new URL(await list.getAttribute('href'),origin).searchParams.get('model1'),row.model1)
    const search=page.getByPlaceholder('Marka veya model ara...')
    await search.fill('Volvo')
    await list.waitFor({state:'hidden'})
    await search.fill('Ford')
    await list.waitFor()
    await page.getByRole('link',{name:'Yeni Karşılaştırma',exact:true}).first().click()
    await page.waitForURL('**/karsilastirma/olustur')
    const fields=page.locator('main .glass-card select')
    const choose=(i,value)=>fields.nth(i).selectOption(value)
    await choose(0,'Eski')
    await wait('brand')
    await choose(0,'Ford')
    await fields.nth(1).locator('option[value=Focus]').waitFor({state:'attached'})
    await release('brand')
    assert.equal(await fields.nth(1).locator('option[value=EskiModel]').count(),0,'stale brand')
    await choose(1,'Fiesta')
    await wait('package')
    await choose(1,'Focus')
    await choose(2,'Focus Plus')
    await release('package')
    assert.equal(await fields.nth(2).inputValue(),'Focus Plus')
    await choose(4,'Fiat')
    await choose(5,'Egea')
    await choose(7,'2021')
    await choose(3,'2020')
    await wait('year')
    await choose(3,'2022')
    await list.waitFor()
    await release('year')
    assert.equal(await list.count(),1)
    await list.click()
    await page.getByText('Test Focus Plus',{exact:true}).first().waitFor()
    await page.getByText('Test Egea',{exact:true}).first().waitFor()
    assert.deepEqual(saved,[row])
    assert.equal(research.length,2)
    await page.evaluate(()=>document.fonts.ready)
    await page.waitForTimeout(1100)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.screenshot({path:out+'/result-'+width+'.png'})
    await page.goto(origin+'/karsilastirma/sonuc?brand1=Ford')
    await page.getByText(/Eksik araç bilgisi/).waitFor()
    assert.equal(research.length,2)
    assert.equal(saved.length,1)
    assert.deepEqual(errors,[])
    console.log(width,'PASS filter, late brand/package/year, two research requests and one intercepted save, incomplete URL')
  }finally{await page.close()}
}
