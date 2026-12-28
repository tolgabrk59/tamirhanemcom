'use client'
import { useEffect, useRef } from 'react'
import { IonCheckmarkCircle, IonCloseCircle, IonInformationCircle, IonWarning } from '@/components/icons/mobil'
import { cn } from '@/lib/utils'

export type AlertButton = { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }
/** tone: a coloured icon above the title, like the mobile result window. */
export type AlertState = { title: string; message: string; buttons?: AlertButton[]; tone?: 'success' | 'warning' | 'error' | 'info' } | null

const TONES = {
  success: { Icon: IonCheckmarkCircle, color: 'text-emerald-700 dark:text-emerald-400', button: 'max-lg:bg-emerald-700 max-lg:text-white' },
  warning: { Icon: IonWarning, color: 'text-amber-700 dark:text-amber-400', button: 'max-lg:bg-amber-700 max-lg:text-white' },
  error: { Icon: IonCloseCircle, color: 'text-red-700 dark:text-red-400', button: 'max-lg:bg-red-600 max-lg:text-white' },
  info: { Icon: IonInformationCircle, color: 'text-sky-800 dark:text-sky-300 max-lg:text-amber-500 dark:max-lg:text-brand-500', button: '' },
}

/** Every button but the last one and a destructive one is grey in the app. */
const SOFT = 'max-lg:border-0 max-lg:bg-slate-100 max-lg:text-slate-600 dark:max-lg:bg-th-overlay/10 dark:max-lg:text-th-fg-sub'

const cancellable = (alert: NonNullable<AlertState>) => !alert.buttons?.length || alert.buttons.some((b) => b.style === 'cancel')

/** Minimal counterpart of the mobile appAlert: title, message and up to a few buttons. */
export function AppAlert({ alert, onClose }: { alert: AlertState; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const opener = useRef<Element | null>(null)
  const open = !!alert
  // The key listener reads the latest props: a parent that draws again (a list read, a clock) hands over a new alert
  // object and a new onClose each time, and neither the listener nor the focus may start over for that.
  const latest = useRef({ alert, onClose })
  useEffect(() => {
    latest.current = { alert, onClose }
  })
  // Declared before the focus effect: the opener is read while it still has the focus.
  useEffect(() => {
    if (!open) return
    const active = document.activeElement
    // An opener that was disabled while the last alert closed could not take the focus: it stays the target of the next one.
    if (active !== document.body && !box.current?.contains(active)) opener.current = active
    return () => {
      const now = document.activeElement
      // Focus that a button's action already moved elsewhere stays there.
      if (now && now !== document.body) return
      if (opener.current?.isConnected) (opener.current as HTMLElement).focus({ preventScroll: true })
      if (document.activeElement === opener.current) opener.current = null
    }
  }, [open])
  // What the reader sees. The box takes the focus when the window opens or this changes; "Tamam" keeps it otherwise.
  const text = alert ? [alert.title, alert.message, ...(alert.buttons ?? []).map((b) => b.text)].join('\u0000') : ''
  useEffect(() => {
    if (open) box.current?.focus()
  }, [open, text])
  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      const { alert: shown, onClose } = latest.current
      if (!shown) return
      if (e.key === 'Escape') {
        // The window is modal: a native dialog under it (the appointment detail) must not take the same key as its cancel.
        e.preventDefault()
        if (cancellable(shown)) onClose()
        return
      }
      if (e.key !== 'Tab' || !box.current) return
      const buttons = [...box.current.querySelectorAll('button')], active = document.activeElement
      const inside = buttons.findIndex((button) => button === active)
      if (e.shiftKey ? inside > 0 : inside >= 0 && inside < buttons.length - 1) return
      e.preventDefault()
      buttons.at(e.shiftKey ? -1 : 0)?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  if (!alert) return null
  const buttons = alert.buttons?.length ? alert.buttons : [{ text: 'Tamam' } as AlertButton]
  const tone = alert.tone && TONES[alert.tone]
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 max-lg:bg-slate-900/55 max-lg:p-6">
      <div
        ref={box}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="app-alert-title"
        aria-describedby="app-alert-message"
        className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl border border-th-border/30 bg-th-bg p-5 space-y-3 outline-none [overflow-wrap:anywhere] max-lg:max-w-[360px] max-lg:rounded-3xl max-lg:border-0 max-lg:p-4 max-lg:pt-[18px] max-lg:shadow-2xl"
      >
        {tone && (
          <div data-tone={alert.tone} className={cn('mx-auto grid size-16 place-items-center', tone.color)}>
            <tone.Icon aria-hidden className="size-12" />
          </div>
        )}
        <h2 id="app-alert-title" className={cn('text-lg font-bold max-lg:text-center max-lg:text-base max-lg:font-extrabold', tone && 'text-center')}>{alert.title}</h2>
        <p id="app-alert-message" className={cn('text-sm whitespace-pre-line max-lg:px-1 max-lg:text-center max-lg:text-[13px] max-lg:font-medium max-lg:leading-[19px] max-lg:text-gray-600 dark:max-lg:text-th-fg-sub', tone && 'text-center')}>{alert.message}</p>
        <div className={cn('flex flex-wrap gap-2 pt-2 max-lg:flex-nowrap max-lg:pt-1', buttons.length > 2 && 'max-lg:flex-col', tone ? 'justify-center' : 'justify-end')}>
          {buttons.map((b, i) => (
            <button
              key={b.text}
              type="button"
              className={
                'min-h-11 px-4 py-2 rounded-xl font-semibold max-lg:w-full max-lg:text-[13px] max-lg:font-bold ' +
                (b.style === 'destructive'
                  ? 'bg-red-600 text-white'
                  : b.style === 'cancel'
                    ? 'border border-th-border/40 ' + SOFT
                    : 'bg-[#FFC507] text-[#353535] ' + (i < buttons.length - 1 ? SOFT : tone ? tone.button : ''))
              }
              onClick={() => {
                onClose()
                b.onPress?.()
              }}
            >
              {b.text}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
