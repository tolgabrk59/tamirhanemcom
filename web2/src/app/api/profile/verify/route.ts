import { NextRequest, NextResponse } from 'next/server'
import { getRedis } from '@/lib/cache/redis'
import { sendEmail } from '@/lib/mailer'
import { isMobilePhone, phoneDigits } from '@/lib/profileRules'

export const dynamic = 'force-dynamic'

const OTP_TTL = 300 // 5 dakika
const STRAPI_API = (process.env.STRAPI_API_URL || 'https://api.tamirhanem.net/api').trim()

type VerifyType = 'phone' | 'old_phone' | 'email'
const isVerifyType = (v: unknown): v is VerifyType => v === 'phone' || v === 'old_phone' || v === 'email'

async function currentUser(jwt: string, userId: number): Promise<{ id: number; phone?: string } | null> {
  const meRes = await fetch(`${STRAPI_API}/users/me`, {
    headers: { Authorization: `Bearer ${jwt}` },
    cache: 'no-store',
  })
  if (!meRes.ok) return null
  const me = await meRes.json()
  return me.id === userId ? me : null
}

// Telefon kodları Strapi'nin kendi OTP uçlarından geçer; doğrulama makbuzu profil güncellemesinde kanıt olur
async function strapiOtp(action: 'send' | 'verify', payload: { phone: string; code?: string }) {
  const res = await fetch(`${STRAPI_API}/otp/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    cache: 'no-store',
  })
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok && data?.success !== false, status: res.ok ? 400 : res.status, data }
}

// Redis yoksa in-memory fallback
const memStore = new Map<string, { otp: string; exp: number }>()

function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString()
}

function otpKey(type: 'email', userId: number, value: string): string {
  return `profile-otp:${type}:${userId}:${value.replace(/[^a-zA-Z0-9]/g, '')}`
}

function memSet(key: string, otp: string) {
  memStore.set(key, { otp, exp: Date.now() + OTP_TTL * 1000 })
}

function memGet(key: string): string | null {
  const entry = memStore.get(key)
  if (!entry) return null
  if (Date.now() > entry.exp) { memStore.delete(key); return null }
  return entry.otp
}

function memDel(key: string) {
  memStore.delete(key)
}

// POST /api/profile/verify  → OTP gönder
export async function POST(request: NextRequest) {
  try {
    const { jwt, userId, type, value } = await request.json()

    if (!jwt || !userId || !type || (!value && type !== 'old_phone')) {
      return NextResponse.json({ success: false, error: 'Eksik parametre' }, { status: 400 })
    }

    if (!isVerifyType(type)) {
      return NextResponse.json({ success: false, error: 'Geçersiz tip' }, { status: 400 })
    }

    // Kullanıcının JWT'si gerçekten kendisine ait mi kontrol et
    const me = await currentUser(jwt, userId)
    if (!me) return NextResponse.json({ success: false, error: 'Yetkisiz' }, { status: 401 })

    if (type !== 'email') {
      const phone = phoneDigits(type === 'old_phone' ? me.phone : value)
      if (!isMobilePhone(phone)) {
        return NextResponse.json({ success: false, error: 'Geçersiz telefon numarası' }, { status: 400 })
      }
      const sent = await strapiOtp('send', { phone })
      if (!sent.ok) {
        const fallback = type === 'old_phone' ? 'Kod gönderilemedi.' : 'Doğrulama kodu gönderilemedi.'
        return NextResponse.json({ success: false, error: sent.data?.message || fallback }, { status: sent.status })
      }
      return NextResponse.json({ success: true, message: 'SMS gönderildi' })
    }

    const otp = generateOTP()
    const redis = getRedis()
    const key = otpKey(type, userId, value)

    if (redis) {
      await redis.set(key, otp, { ex: OTP_TTL })
    } else {
      memSet(key, otp)
    }

    // email
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      return NextResponse.json({ success: false, error: 'Geçersiz e-posta adresi' }, { status: 400 })
    }

    const emailResult = await sendEmail(
      value,
      'TamirHanem — E-posta Doğrulama',
      `
        <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">
          <h2 style="color:#d4a017;margin-bottom:8px">TamirHanem</h2>
          <p style="color:#333;font-size:15px">E-posta adresinizi doğrulamak için aşağıdaki kodu kullanın:</p>
          <div style="background:#f5f5f5;border-radius:12px;padding:20px;text-align:center;margin:20px 0">
            <span style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#111">${otp}</span>
          </div>
          <p style="color:#888;font-size:13px">Bu kod 5 dakika süreyle geçerlidir.</p>
          <p style="color:#888;font-size:13px">Bu isteği siz yapmadıysanız e-postayı görmezden gelin.</p>
        </div>
      `
    )

    if (!emailResult.success) {
      // SMTP yapılandırılmamışsa kullanıcıya bildir
      return NextResponse.json(
        { success: false, error: 'E-posta gönderilemedi. Lütfen yönetici ile iletişime geçin.' },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true, message: 'E-posta gönderildi' })
  } catch {
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 })
  }
}

// PUT /api/profile/verify  → e-posta: OTP doğrula ve güncelle; telefon: Strapi'de doğrula, makbuzu döndür
export async function PUT(request: NextRequest) {
  try {
    const { jwt, userId, type, value, otp } = await request.json()

    if (!jwt || !userId || !type || (!value && type !== 'old_phone') || !otp) {
      return NextResponse.json({ success: false, error: 'Eksik parametre' }, { status: 400 })
    }

    if (!isVerifyType(type)) {
      return NextResponse.json({ success: false, error: 'Geçersiz tip' }, { status: 400 })
    }

    if (type !== 'email') {
      const me = await currentUser(jwt, userId)
      if (!me) return NextResponse.json({ success: false, error: 'Yetkisiz' }, { status: 401 })
      const phone = phoneDigits(type === 'old_phone' ? me.phone : value)
      if (!isMobilePhone(phone) || !/^\d{6}$/.test(String(otp))) {
        return NextResponse.json({ success: false, error: 'Lütfen 6 haneli kodu girin.' }, { status: 400 })
      }
      const verified = await strapiOtp('verify', { phone, code: String(otp) })
      const verificationToken = verified.data?.verification_token
      if (!verified.ok || typeof verificationToken !== 'string') {
        return NextResponse.json({ success: false, error: verified.data?.message || 'Kod doğrulanamadı.' }, { status: verified.status })
      }
      return NextResponse.json({ success: true, verificationToken })
    }

    const redis = getRedis()
    const key = otpKey(type, userId, value)

    let stored: string | null = null
    if (redis) {
      stored = await redis.get<string>(key)
    } else {
      stored = memGet(key)
    }

    if (!stored || String(stored) !== String(otp)) {
      return NextResponse.json({ success: false, error: 'Doğrulama kodu hatalı veya süresi dolmuş' }, { status: 400 })
    }

    // OTP doğruysa sil
    if (redis) await redis.del(key)
    else memDel(key)

    // Strapi'de güncelle
    const body = { email: value }

    const res = await fetch(`${STRAPI_API}/users/${userId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${jwt}`,
      },
      body: JSON.stringify(body),
    })

    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      return NextResponse.json(
        { success: false, error: err?.error?.message || 'Güncelleme başarısız' },
        { status: 400 }
      )
    }

    return NextResponse.json({ success: true, message: 'E-posta güncellendi' })
  } catch {
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 })
  }
}
