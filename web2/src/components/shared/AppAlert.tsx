'use client'
import { useEffect, useRef } from 'react'
import { Check, Info, TriangleAlert, X } from '@/components/icons'
import { cn } from '@/lib/utils'

export type AlertButton = { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }
/** tone: a coloured icon above the title, like the mobile result window. */
export type AlertState = { title: string; message: string; buttons?: AlertButton[]; tone?: 'success' | 'warning' | 'error' | 'info' } | null

const TONES = {
  success: { Icon: Check, color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400' },
  warning: { Icon: TriangleAlert, color: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400' },
  error: { Icon: X, color: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400' },
  info: { Icon: Info, color: 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300' },
}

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
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
      <div
        ref={box}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="app-alert-title"
        aria-describedby="app-alert-message"
        className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl border border-th-border/30 bg-th-bg p-5 space-y-3 outline-none [overflow-wrap:anywhere]"
      >
        {tone && (
          <div data-tone={alert.tone} className={cn('mx-auto grid size-16 place-items-center rounded-full', tone.color)}>
            <tone.Icon aria-hidden className="size-8" />
          </div>
        )}
        <h2 id="app-alert-title" className={cn('text-lg font-bold', tone && 'text-center')}>{alert.title}</h2>
        <p id="app-alert-message" className={cn('text-sm whitespace-pre-line', tone && 'text-center')}>{alert.message}</p>
        <div className={cn('flex flex-wrap gap-2 pt-2', tone ? 'justify-center' : 'justify-end')}>
          {buttons.map((b) => (
            <button
              key={b.text}
              type="button"
              className={
                'min-h-11 px-4 py-2 rounded-xl font-semibold ' +
                (b.style === 'destructive'
                  ? 'bg-red-600 text-white'
                  : b.style === 'cancel'
                    ? 'border border-th-border/40'
                    : 'bg-[#FFC507] text-[#353535]')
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
