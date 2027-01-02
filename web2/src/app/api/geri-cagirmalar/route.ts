import {NextResponse} from 'next/server'

const fail = (status:number) => NextResponse.json({error:'Geri çağırma verisi alınamadı.'},{status})
const valid = (value:string) => value.length <= 100 && !!value.trim() && !/[\x00-\x1f]/.test(value)

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const year = params.get('yil') || ''
  const make = params.get('marka')?.trim()
  const model = params.get('model')?.trim()
  if (!/^\d{4}$/.test(year) || Number(year)<1949 || Number(year)>new Date().getFullYear()+1 ||
      (make !== undefined && !valid(make)) || (model !== undefined && (!make || !valid(model)))) return fail(400)
  const query = new URLSearchParams({modelYear:year})
  if (make) query.set('make',make)
  if (model) query.set('model',model)
  else query.set('issueType','r')
  const path = model ? 'recalls/recallsByVehicle' : make ? 'products/vehicle/models' : 'products/vehicle/makes'
  try {
    const response = await fetch('https://api.nhtsa.gov/'+path+'?'+query,{
      next:{revalidate:3600}, redirect:'error', signal:AbortSignal.timeout(12000),
    })
    if (!response.ok) return fail(502)
    const body = await response.json()
    if (!Array.isArray(body.results)) return fail(502)
    const rows: Record<string,unknown>[] = body.results
    if (!model) {
      const names = rows.map(row=>String(row[make?'model':'make'] || '')).filter(Boolean)
      return NextResponse.json({choices:Array.from(new Set(names)).sort()})
    }
    const data = rows.map((row,index)=>{
      const date = String(row.ReportReceivedDate || '').split('/')
      return {id:index+1,attributes:{
        kampanya_no:row.NHTSACampaignNumber,marka:row.Make,model:row.Model,yil:Number(row.ModelYear),
        uretici:row.Manufacturer,bilesen:row.Component,sikayet:row.Summary,sonuc:row.Consequence,cozum:row.Remedy,
        geri_cagirma_tarihi:date.length===3 ? date.reverse().join('-') : null,veri_kaynagi:'NHTSA',
      }}
    })
    return NextResponse.json({data})
  } catch { return fail(502) }
}
