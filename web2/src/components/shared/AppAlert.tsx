'use client'
import { useEffect, useRef } from 'react'

export type AlertButton = { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }
export type AlertState = { title: string; message: string; buttons?: AlertButton[] } | null

/** Minimal counterpart of the mobile appAlert: title, message and up to a few buttons. */
export function AppAlert({ alert, onClose }: { alert: AlertState; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!alert) return
    box.current?.focus()
    const cancellable = !alert.buttons?.length || alert.buttons.some((b) => b.style === 'cancel')
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && cancellable) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [alert, onClose])
  if (!alert) return null
  const buttons = alert.buttons?.length ? alert.buttons : [{ text: 'Tamam' } as AlertButton]
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
      <div
        ref={box}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="app-alert-title"
        aria-describedby="app-alert-message"
        className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl border border-th-border/30 bg-th-bg p-5 space-y-3 outline-none"
      >
        <h2 id="app-alert-title" className="text-lg font-bold">{alert.title}</h2>
        <p id="app-alert-message" className="text-sm whitespace-pre-line">{alert.message}</p>
        <div className="flex flex-wrap justify-end gap-2 pt-2">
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
