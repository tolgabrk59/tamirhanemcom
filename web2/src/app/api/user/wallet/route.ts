import { NextRequest, NextResponse } from 'next/server'
import { getJwtFromRequest } from '@/lib/auth'

const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()

// GET /api/user/wallet?jwt=X
export async function GET(request: NextRequest) {
  try {
    const jwt = getJwtFromRequest(request)

    if (!jwt) {
      return NextResponse.json({ success: false, error: 'jwt gerekli' }, { status: 400 })
    }

    const walletRes = await fetch(`${STRAPI_API}/wallets/me`, {
      cache:'no-store', redirect:'error', headers: { Authorization: `Bearer ${jwt}` },
    })

    if (!walletRes.ok) {
      return NextResponse.json({ success: false, error: 'Cüzdan bilgisi alınamadı' }, { status: walletRes.status })
    }

    // Strapi v4: { data: { id, attributes: { balance, ... } } }
    const raw = await walletRes.json()
    const wallet=raw?.data?.attributes ?? raw?.data ?? raw
    const balance=Number(wallet?.balance)
    const held=Number(wallet?.held_balance ?? 0)
    if(wallet?.balance==null || wallet.balance==='' || !Number.isFinite(balance)||!Number.isFinite(held))throw Error()
    const next=wallet.credit_expiry?.next
    const expiry=Number(next?.amount)>0 && Number.isFinite(Date.parse(next.expires_at))
      ? {amount:Number(next.amount),expiresAt:next.expires_at} : null
    return NextResponse.json({success:true,data:{
      id:wallet.id??null,balance,held,currency:wallet.currency||'TRY',expiry,
      total:(Math.round(balance*100)+Math.round(held*100))/100
    }},{headers:{'Cache-Control':'private, no-store'}})
  } catch {
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 })
  }
}
