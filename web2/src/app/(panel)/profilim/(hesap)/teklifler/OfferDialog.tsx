'use client'

import { useEffect, useRef } from 'react'
import { X } from '@/components/icons'

type Props = {
  title: string
  message?: string
  confirmLabel: string
  cancelLabel?: string
  destructive?: boolean
  busy?: boolean
  disabled?: boolean
  children?: React.ReactNode
  onConfirm: () => void
  onClose: () => void
}

export default function OfferDialog({ title, message, confirmLabel, cancelLabel = 'İptal',
  destructive = false, busy = false, disabled, children, onConfirm, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current
    if (!node) return
    node.showModal()
    return () => node.close()
  }, [])
  return <dialog ref={dialog} aria-label={title}
    className="fixed inset-0 m-auto max-h-[90dvh] w-[92vw] max-w-sm rounded-3xl bg-th-bg p-0 text-th-fg backdrop:bg-black/50"
    onCancel={e => { e.preventDefault(); if (!busy) onClose() }}
    onClick={e => { if (!busy && e.target === e.currentTarget) onClose() }}>
    <form className="space-y-4 break-words p-5" onSubmit={e => { e.preventDefault(); if (!busy && !disabled) onConfirm() }}>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">{title}</h2>
        <button type="button" aria-label="Kapat" disabled={busy} onClick={onClose}
          className="grid size-8 place-items-center rounded-full bg-th-overlay/5 text-th-fg-muted">
          <X className="size-4" />
        </button>
      </div>
      {message && <p className="text-sm">{message}</p>}
      {children}
      <div className={cancelLabel ? 'grid grid-cols-2 gap-2' : 'grid'}>
        {cancelLabel && <button type="button" disabled={busy} onClick={onClose}>{cancelLabel}</button>}
        <button type="submit" disabled={busy || disabled}
          className={'min-h-11 rounded-xl font-bold disabled:opacity-50 ' +
            (destructive ? 'bg-red-500 text-white' : 'bg-mobile-brand text-mobile-ink')}>
          {confirmLabel}
        </button>
      </div>
    </form>
  </dialog>
}
