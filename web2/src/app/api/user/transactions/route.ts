import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()

// GET /api/user/transactions?jwt=X&page=1&pageSize=20
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const jwt = getJwtFromRequest(request)
    const page = searchParams.get('page') || '1'
    const pageSize = searchParams.get('pageSize') || '20'

    if (!jwt) {
      return NextResponse.json({ success: false, error: 'jwt gerekli' }, { status: 400 })
    }

    if(!/^[1-9]\d{0,5}$/.test(page)||!/^(?:[1-9]\d?|100)$/.test(pageSize))
      return NextResponse.json({success:false,error:'Geçersiz sayfa.'},{status:400})
    const res=await fetch(STRAPI_API+'/transactions?pagination[page]='+page+'&pagination[pageSize]='+pageSize+'&sort=createdAt:desc',{
      headers:{Authorization:'Bearer '+jwt},cache:'no-store',redirect:'error'
    })
    if(!res.ok)return NextResponse.json({success:false,error:'İşlemler alınamadı.'},{status:res.status})
    const raw=await res.json()
    const rows=Array.isArray(raw)?raw:raw.data
    if(!Array.isArray(rows))throw Error()
    const data=rows.map(item=>{
      const a=item.attributes??item
      const kind=String(a.type||'').toUpperCase()
      const direction=String(a.direction||'').toUpperCase()
      const amount=Number(a.amount)
      if(a.amount==null||a.amount===''||!Number.isFinite(amount))throw Error()
      const credit=['CREDIT','GIRIS','DEPOSIT','REFUND','COMPLETION_BONUS','TOKEN_PURCHASE','GUVENCE_REFUND','REFERRAL_REWARD','PROMO_CREDIT']
      const debit=['DEBIT','CIKIS','DEPOSIT_PAYMENT','NO_SHOW_FORFEIT','FORFEIT','CAR_WASH_PAYMENT','STOPAJ_DEDUCTION','CREDIT_EXPIRY']
      const type=direction==='CREDIT'?'giris':direction==='DEBIT'?'cikis':
        credit.includes(kind)?'giris':debit.includes(kind)||amount<0?'cikis':'belirsiz'
      const relation = a.appointment?.data ?? a.appointment
      const appointment = relation?.attributes ?? relation
      const id = (value:unknown) => {
        if (typeof value !== 'number' && typeof value !== 'string') return null
        return /^[1-9]\d{0,14}$/.test(String(value)) ? Number(value) : null
      }
      const appointmentId = id(relation?.id)
      const name = appointment?.storeName || String(appointment?.note || '').match(/→\s*([^()\n]+?)\s*\(/)?.[1]
      const storeName = typeof name === 'string' ? name.trim().slice(0,120) : ''
      let guarantee=false, reason='', historyId=appointmentId
      try {
        const notes=typeof a.notes==='string'?JSON.parse(a.notes):a.notes
        historyId=id(notes?.appointmentId) ?? appointmentId
        if (typeof notes?.reason === 'string' && !/^manuel/i.test(notes.reason.trim())) {
          reason=notes.reason.trim().slice(0,500)
        }
        guarantee=kind==='REFUND' ? notes?.isGuaranteeRefund===true : /g[üu]vence/i.test(notes?.reason || '')
      } catch { /* Do not expose unstructured payment notes. */ }
      return {id:item.id,kind,type,amount:Math.abs(amount),guarantee,
        appointmentId, historyId, storeName, reason,
        provider:a.provider==='WALLET'?'WALLET':a.provider==='MANUAL'?'MANUAL':a.provider?'CARD':null,
        description:String(a.description||''),status:String(a.status||'').toUpperCase(),createdAt:String(a.createdAt||'')}
    })
    const meta=raw.meta?.pagination
    const hasMore=meta?.pageCount!=null?Number(page)<Number(meta.pageCount):data.length===Number(pageSize)
    return NextResponse.json({success:true,data,hasMore},{headers:{'Cache-Control':'private, no-store'}})
  } catch {
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 })
  }
}
