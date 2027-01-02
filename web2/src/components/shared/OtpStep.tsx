'use client'

import { useEffect, useState } from 'react'
import { IonAlertCircle, IonCheckmarkCircle, IonTimeOutline, MciShieldCheck } from '@/components/icons/mobil'
import { otpClock } from '@/lib/authRules'
import { cn } from '@/lib/utils'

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
      <MciShieldCheck aria-hidden size={48} className="mx-auto text-[#FBC300] lg:hidden" />
      <p className="text-sm font-semibold text-th-fg max-lg:!mt-2 max-lg:text-center max-lg:text-xl max-lg:font-extrabold">Telefon Doğrulama</p>
      <p className="text-sm text-th-fg-sub max-lg:!mt-2 max-lg:text-center">
        {sending || !sent ? 'Doğrulama kodu gönderiliyor...' : (
          <><strong className="text-th-fg">{phone}</strong> numarasına gönderilen 6 haneli kodu girin.</>
        )}
      </p>
      <div className="relative max-lg:!mt-5 max-lg:h-14">
      {/* The boxes are drawing only: the field lies over them, its own text clear. */}
      <div aria-hidden className="grid h-14 grid-cols-6 gap-2 lg:hidden">
        {[0, 1, 2, 3, 4, 5].map(i => (
          <span key={i} className={cn('flex items-center justify-center rounded-[14px] border-[1.5px] text-2xl font-bold text-th-fg',
            error ? 'border-red-500 bg-red-50 dark:bg-red-500/10'
              : sent && !sending && code.length === i ? 'border-2 border-[#FBC300] bg-white dark:bg-th-overlay/5'
                : code.length > i ? 'border-[#FFD666] bg-[#FFFBEB] dark:bg-brand-500/10'
                  : 'border-gray-200 bg-gray-50 dark:border-th-border/15 dark:bg-th-overlay/5')}>{code[i]}</span>
        ))}
      </div>
      <input
        type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
        disabled={sending || !sent} autoFocus aria-label="Doğrulama kodu"
        onChange={e => onCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
        onKeyDown={e => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          if (!confirmOff) onConfirm()
        }}
        className="w-full px-4 py-3 bg-th-overlay/5 border border-th-border/15 rounded-xl text-center text-xl tracking-[0.5em] text-th-fg focus:outline-none focus:border-brand-500/40 transition-all max-lg:absolute max-lg:inset-0 max-lg:border-0 max-lg:bg-transparent max-lg:p-0 max-lg:text-transparent max-lg:caret-transparent max-lg:focus-visible:ring-2 max-lg:focus-visible:ring-[#FBC300]/60 max-lg:focus-visible:ring-offset-2"
      />
      </div>
      {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400 max-lg:flex max-lg:items-center max-lg:gap-1.5 max-lg:rounded-[10px] max-lg:bg-red-50 max-lg:px-3 max-lg:py-2 max-lg:text-[13px] max-lg:text-red-700 dark:max-lg:bg-red-500/10"><IonAlertCircle aria-hidden size={15} className="shrink-0 lg:hidden" />{error}</p>}
      <p role="timer" className={'text-center text-sm max-lg:mx-auto max-lg:flex max-lg:w-fit max-lg:items-center max-lg:gap-1.5 max-lg:rounded-full max-lg:px-3 max-lg:py-1.5 max-lg:text-[13px] max-lg:font-bold ' + (clock.expired ? 'text-red-600 dark:text-red-400 max-lg:bg-red-50 dark:max-lg:bg-red-500/10' : 'text-th-fg-sub max-lg:bg-[#FFF8E1] max-lg:text-[#5A5A5A]')}>
        <IonTimeOutline aria-hidden size={14} className="lg:hidden" />
        {clock.expired ? 'Süre doldu' : clock.text}
      </p>
      <button type="button" onClick={onConfirm} disabled={confirmOff}
        className="w-full btn-gold py-2.5 text-sm rounded-xl disabled:opacity-60 disabled:cursor-not-allowed max-lg:h-[54px] max-lg:gap-2 max-lg:!text-[#5A5A5A] max-lg:rounded-2xl max-lg:text-base max-lg:font-extrabold">
        {!verifying && <IonCheckmarkCircle aria-hidden size={20} className="lg:hidden" />}
        {verifying ? 'Doğrulanıyor...' : confirmLabel}
      </button>
      <button type="button" onClick={onResend} disabled={resendOff}
        className="w-full text-xs text-amber-800 hover:text-amber-900 dark:text-brand-500 dark:hover:text-brand-400 disabled:text-th-fg-muted transition-colors max-lg:min-h-11 max-lg:text-sm max-lg:font-semibold">
        {sending ? 'Gönderiliyor...' : clock.canResend ? 'Kodu tekrar gönder' : `Tekrar gönder (${clock.text})`}
      </button>
    </div>
  )
}
