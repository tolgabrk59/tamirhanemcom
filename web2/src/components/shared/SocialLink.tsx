'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2 } from '@/components/icons'
import { IonAlertCircle, IonEyeOffOutline, IonEyeOutline, IonLockClosedOutline, IonLogIn } from '@/components/icons/mobil'
import { cn } from '@/lib/utils'

/** Id of the step's explanation in the window's header (LoginModal); the field is described by it. */
export const LINK_TEXT_ID = 'social-link-text'
const ERROR_ID = 'social-link-error'

/** Text per refusal code of /api/auth/social action:'link'; `name` is the provider's (Google, Facebook), `message` the server's own text. */
export const LINK_ERRORS: Record<string, ((name: string, message?: unknown) => string) | undefined> = {
  INVALID_REQUEST: () => 'Bilgiler doğrulanamadı. Şifrenizi kontrol edip tekrar deneyin.',
  WRONG_PASSWORD: () => 'Şifre hatalı.',
  TOO_MANY_ATTEMPTS: () => 'Çok fazla deneme yapıldı. Lütfen bekleyip tekrar deneyin.',
  PASSWORD_NOT_SET: () => 'Hesabınızda henüz bir şifre yok. “Şifremi unuttum” ile şifre belirleyip tekrar deneyin.',
  TOKEN_INVALID: name => `${name} oturumunuzun süresi doldu. Lütfen “${name} ile devam et” düğmesine yeniden basın.`,
  // One code for several cases (linked elsewhere, another provider identity on the account, a shared e-mail, a race): only the server knows which.
  ALREADY_LINKED: (name, message) => {
    const text = typeof message === 'string' ? message.trim() : ''
    return text && text.length <= 200 ? text : `Bu ${name} hesabı bağlanamadı. Lütfen şifrenizle giriş yapın.`
  },
  ACCOUNT_BLOCKED: () => 'Hesabınız engellenmiştir. Lütfen destek ekibiyle iletişime geçin.',
  ACCOUNT_NOT_FOUND: () => 'Bu e-postayla kayıtlı bir hesap bulunamadı.',
}
/** Codes after which this token has no use: the window returns to the sign-in form. */
export const LINK_BACK = ['TOKEN_INVALID', 'ALREADY_LINKED', 'ACCOUNT_BLOCKED', 'ACCOUNT_NOT_FOUND']
export const LINK_FAILED = 'Hesaplarınız bağlanamadı. Lütfen tekrar deneyin.'

/** The password of the existing account, asked once to link a Google/Facebook sign-in to it. Never stored: it goes with the step. */
export default function SocialLink({ busy, code, error, onSubmit, onForgot, onCancel }: {
  busy: boolean; code?: string; error?: string
  onSubmit: (password: string) => void; onForgot: () => void; onCancel: () => void
}) {
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [empty, setEmpty] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  // On opening, and again after a refusal (the pressed button was disabled while it sent and lost the focus).
  useEffect(() => { field.current?.focus(); field.current?.select() }, [error])

  const fieldError = empty ? 'Lütfen şifrenizi girin' : code === 'WRONG_PASSWORD' ? error : undefined
  const boxError = fieldError ? undefined : error
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    setEmpty(!password)
    if (password) onSubmit(password)
    else field.current?.focus()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="social-link-password" className="text-xs font-medium text-th-fg-sub max-lg:block max-lg:text-[13px] max-lg:font-semibold max-lg:text-th-fg">Şifre</label>
        <div className="relative">
          <IonLockClosedOutline className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-muted pointer-events-none max-lg:left-3.5 max-lg:size-5 max-lg:text-gray-500 dark:max-lg:text-th-fg-sub max-lg:[div:focus-within>&]:text-[#FFC107]" />
          <input
            ref={field}
            id="social-link-password"
            type={show ? 'text' : 'password'}
            value={password}
            onChange={e => { setPassword(e.target.value); setEmpty(false) }}
            readOnly={busy}
            placeholder="••••••••"
            autoComplete="current-password"
            aria-invalid={fieldError ? true : undefined}
            aria-describedby={fieldError ? ERROR_ID : LINK_TEXT_ID}
            className={cn('w-full pl-10 pr-12 py-2.5 bg-th-overlay/5 border rounded-xl text-sm text-th-fg placeholder:text-th-fg-muted focus:outline-none transition-all',
              fieldError ? 'border-red-500/60 focus:border-red-500/60' : 'border-th-border/15 focus:border-brand-500/40 max-lg:focus:border-[#FFC107]',
              'max-lg:h-12 max-lg:border-[1.5px] max-lg:bg-[#F9FAFB] max-lg:pl-11 max-lg:focus:bg-white dark:max-lg:bg-th-overlay/5 dark:max-lg:focus:bg-th-overlay/5')}
          />
          <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? 'Şifreyi gizle' : 'Şifreyi göster'}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-th-fg-muted hover:text-th-fg transition-colors">
            {show ? <IonEyeOffOutline className="w-4 h-4 max-lg:size-5" /> : <IonEyeOutline className="w-4 h-4 max-lg:size-5" />}
          </button>
        </div>
        {fieldError && <p id={ERROR_ID} role="alert" className="text-xs text-red-600 dark:text-red-400">{fieldError}</p>}
      </div>

      {boxError && (
        <div role="alert" className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 max-lg:rounded-[10px]">
          <IonAlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <span className="text-xs text-red-700 dark:text-red-400 max-lg:text-[13px] max-lg:font-medium">{boxError}</span>
        </div>
      )}

      {/* The yellow button of the sign-in form (LoginModal SUBMIT). */}
      <button type="submit" disabled={busy} className="auth-button auth-stripe bg-[#FFC507] text-[#353535]">
        {busy ? <><Loader2 className="auth-button-icon animate-spin" />Bağlanıyor...</> : <><IonLogIn className="auth-button-icon" />Bağla ve giriş yap</>}
      </button>
      {/* An account without a password can only go on through the reset: the link becomes a full button. */}
      <button type="button" onClick={onForgot}
        className={cn('flex min-h-11 w-full items-center justify-center text-sm font-medium transition-colors',
          code === 'PASSWORD_NOT_SET' ? 'rounded-xl border border-brand-500 bg-brand-500/15 text-th-fg hover:bg-brand-500/25' : 'text-amber-800 hover:text-amber-900 dark:text-brand-500 dark:hover:text-brand-400')}>
        Şifremi unuttum
      </button>
      <button type="button" onClick={onCancel} className="flex min-h-11 w-full items-center justify-center text-sm text-th-fg-sub hover:text-th-fg transition-colors">
        Vazgeç
      </button>
    </form>
  )
}
