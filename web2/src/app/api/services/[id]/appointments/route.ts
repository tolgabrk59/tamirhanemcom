import { NextResponse } from 'next/server'

const base = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim().replace(/\/$/, '')
export const dynamic = 'force-dynamic'

export async function GET(_request: Request, props: {params: Promise<{id:string}>}) {
  const {id} = await props.params
  if (!/^[1-9]\d{0,14}$/.test(id)) return NextResponse.json({success:false},{status:400})
  try {
    // Only explicit closures block new bookings. Concurrent bookings can be approved by the owner.
    const response = await fetch(base + '/saat-kapatmalari/servis/' + id, {
      cache:'no-store', redirect:'error', signal:AbortSignal.timeout(8000),
    })
    if (!response.ok) throw Error()
    const {data} = await response.json()
    if (!Array.isArray(data)) throw Error()
    const blocks: Record<string, string[]> = {}
    for (const {tarih,baslangic,bitis} of data) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(tarih) || !/^\d{2}:\d{2}$/.test(baslangic) || !/^\d{2}:\d{2}$/.test(bitis)) throw Error()
      const ranges = blocks[tarih] ??= []
      const range = baslangic + '-' + bitis
      if (!ranges.includes(range)) ranges.push(range)
    }
    return NextResponse.json({success:true,data:blocks},{headers:{'Cache-Control':'no-store'}})
  } catch {
    return NextResponse.json({success:false,error:'Kapalı saatler alınamadı.'},{status:502})
  }
}
