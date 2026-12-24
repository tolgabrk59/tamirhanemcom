'use client'

import { useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { cleanReferralCode, REFERRAL_MIN, REFERRAL_STORAGE_KEY } from '@/lib/authRules'
import { token } from '@/lib/mobil'

/** Referral link: keeps the code, lands on the home page and opens the sign-up form with it. */
export default function ReferralLink() {
  const params = useParams<{ code: string }>()
  const router = useRouter()
  const raw = typeof params?.code === 'string' ? params.code : ''

  useEffect(() => {
    if (token()) { router.replace('/hizmet-sec'); return }
    let code = ''
    try { code = cleanReferralCode(decodeURIComponent(raw)) } catch {}
    router.replace('/')
    if (code.length < REFERRAL_MIN) return
    try { localStorage.setItem(REFERRAL_STORAGE_KEY, code) } catch {}
    // The header that owns the modal loads lazily: ask until the modal is on screen (about 12 s at most).
    // Not cancelled on unmount by design, this page is left right away.
    let tries = 0
    const open = () => {
      if (document.querySelector('[data-modal-card]') || ++tries > 40) return
      window.dispatchEvent(new CustomEvent('open-login-modal', { detail: { tab: 'register' } }))
      setTimeout(open, 300)
    }
    setTimeout(open, 100)
  }, [raw, router])

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 p-6">
      <div className="w-8 h-8 rounded-full border-2 border-brand-500 border-t-transparent animate-spin" aria-hidden />
      <p className="text-th-fg-sub">Davet kontrol ediliyor...</p>
    </div>
  )
}
