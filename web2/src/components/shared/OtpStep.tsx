'use client'

import { useEffect, useState } from 'react'
import { otpClock } from '@/lib/authRules'

interface OtpStepProps {
  phone: string
  code: string
  onCode: (code: string) => void
  error: string | null
  /** Time the last code was sent; null while the first one is on its way. */
  sentAt: number | null
  sending: boolean
  verifying: boolean
  onResend: () => void
  onConfirm: () => void
  confirmLabel?: string
}

/** Phone verification step with the texts and timers of the mobile DogrulamaKoduModal. */
export default function OtpStep({
  phone, code, onCode, error, sentAt, sending, verifying, onResend, onConfirm, confirmLabel = 'Doğrula',
}: OtpStepProps) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const sent = sentAt !== null
  const clock = otpClock(sentAt, Math.max(now, sentAt ?? 0))
  const confirmOff = verifying || sending || !sent || code.length !== 6
  const resendOff = !clock.canResend || verifying || sending

  return (
    <div className="space-y-4">
      <p className="text-sm font-semibold text-th-fg">Telefon Doğrulama</p>
      <p className="text-sm text-th-fg-sub">
        {sending || !sent ? 'Doğrulama kodu gönderiliyor...' : (
          <><strong className="text-th-fg">{phone}</strong> numarasına gönderilen 6 haneli kodu girin.</>
        )}
      </p>
      <input
        type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
        disabled={sending || !sent} autoFocus aria-label="Doğrulama kodu"
        onChange={e => onCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
        onKeyDown={e => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          if (!confirmOff) onConfirm()
        }}
        className="w-full px-4 py-3 bg-th-overlay/5 border border-th-border/15 rounded-xl text-center text-xl tracking-[0.5em] text-th-fg focus:outline-none focus:border-brand-500/40 transition-all"
      />
      {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
      <p role="timer" className={'text-center text-sm ' + (clock.expired ? 'text-red-400' : 'text-th-fg-sub')}>
        {clock.expired ? 'Süre doldu' : clock.text}
      </p>
      <button type="button" onClick={onConfirm} disabled={confirmOff}
        className="w-full btn-gold py-2.5 text-sm rounded-xl disabled:opacity-60 disabled:cursor-not-allowed">
        {verifying ? 'Doğrulanıyor...' : confirmLabel}
      </button>
      <button type="button" onClick={onResend} disabled={resendOff}
        className="w-full text-xs text-brand-500 hover:text-brand-400 disabled:text-th-fg-muted transition-colors">
        {sending ? 'Gönderiliyor...' : clock.canResend ? 'Kodu tekrar gönder' : `Tekrar gönder (${clock.text})`}
      </button>
    </div>
  )
}
