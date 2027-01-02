'use client'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { IonClose, MciClockOutline, type LucideIcon } from '@/components/icons/mobil'
import { LegalLink } from '@/components/shared/LegalReader'
import { field, mobileButton } from '@/lib/mobil'
import { parseContact } from '@/lib/serviceNotify'
import { cn } from '@/lib/utils'

type Invalid = 'iletisim' | 'onay' | null

export function ServiceNotifyDialog({ label, code, icon: Icon, returnFocusTo, close }: {
  label: string; code: string; icon: LucideIcon; returnFocusTo: HTMLElement | null; close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState('')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [invalid, setInvalid] = useState<Invalid>(null)
  const [message, setMessage] = useState('')
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    input.current?.focus()
    return () => {
      element.close()
      returnFocusTo?.focus()
    }
  }, [returnFocusTo])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const parsed = parseContact(value)
    if (!parsed.ok) { setInvalid('iletisim'); setMessage(parsed.error); return }
    if (!consent) { setInvalid('onay'); setMessage('Devam etmek için onay kutusunu işaretleyin.'); return }
    setBusy(true)
    try {
      const response = await fetch('/api/hizmet-haber', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hizmet: code, iletisim: value, onay: consent }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok || result?.success !== true) throw Object.assign(new Error(''), { status: response.status })
      setSent(true)
    } catch (error) {
      setInvalid(null)
      const status = error instanceof Error && 'status' in error ? error.status : undefined
      setMessage(status === 429
        ? 'Çok fazla istek gönderildi. Lütfen bekleyip tekrar deneyin.'
        : 'Kaydedilemedi. Lütfen daha sonra tekrar deneyin.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <dialog ref={dialog} aria-labelledby="notify-title" onCancel={close}
      onClick={event => { if (event.target === event.currentTarget) close() }}
      className="!m-auto w-[92vw] max-w-sm rounded-3xl bg-white text-th-fg shadow-2xl backdrop:bg-black/55 dark:bg-th-bg">
      <div className="relative space-y-4 p-6 max-lg:p-5">
        <button type="button" onClick={close} aria-label="Pencereyi kapat"
          className="absolute right-3 top-3 grid size-10 place-items-center rounded-full hover:bg-th-overlay/[0.06]">
          <IonClose size={20} aria-hidden />
        </button>
        <div className="flex items-center gap-3 pr-8">
          <span className="grid size-12 place-items-center rounded-xl bg-th-overlay/[0.06] text-th-fg-sub">
            <Icon size={24} aria-hidden />
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-th-border/[0.12] bg-th-overlay/[0.06] px-2 py-0.5 text-[11px] font-medium text-th-fg-sub">
            <MciClockOutline size={12} aria-hidden />Yakında
          </span>
        </div>
        <h2 id="notify-title" className="pr-8 font-display text-lg font-bold leading-snug">
          {label} hizmetimiz açıldığında size bilgi verelim
        </h2>
        {sent ? (
          <p role="status" className="text-sm text-th-fg-sub">Kaydınız alındı. {label} hizmeti açıldığında size haber vereceğiz.</p>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-3">
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold">E-posta veya telefon</span>
              <input ref={input} type="text" name="iletisim" value={value} maxLength={100}
                onChange={event => { setValue(event.target.value); setInvalid(null); setMessage('') }}
                aria-invalid={invalid === 'iletisim'} aria-describedby={message ? 'notify-message' : undefined}
                autoComplete="email" inputMode="email" placeholder="ornek@eposta.com · 05xx xxx xx xx"
                className={cn(field, 'min-h-12 text-th-fg', invalid === 'iletisim' && 'border-red-500')} />
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-xs text-th-fg-sub">
              <input type="checkbox" checked={consent} aria-invalid={invalid === 'onay'} aria-describedby={message ? 'notify-message' : undefined}
                onChange={event => { setConsent(event.target.checked); setInvalid(null); setMessage('') }}
                className="mt-0.5 size-4 shrink-0 accent-brand-500" />
              <span><LegalLink href="/etk" className="font-semibold text-th-fg underline">Kampanya ve bilgilendirme</LegalLink> mesajları (SMS, e-posta, bildirim) almayı kabul ediyorum.</span>
            </label>
            {message && <p id="notify-message" role="alert" className="text-sm text-red-600 dark:text-red-400">{message}</p>}
            <button type="submit" disabled={busy} className={cn(mobileButton, 'w-full disabled:!opacity-100')}>
              {busy ? 'Gönderiliyor…' : 'Açılınca Bana Haber Ver'}
            </button>
          </form>
        )}
        <button type="button" onClick={close}
          className="mx-auto block min-h-11 px-4 text-sm text-th-fg-sub hover:underline">Kapat</button>
      </div>
    </dialog>
  )
}
