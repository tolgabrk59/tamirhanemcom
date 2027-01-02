'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { IonClose } from '@/components/icons/mobil'
import styles from './BottomSheet.module.css'

const action = 'min-h-11 flex-1 rounded-xl px-4 py-2 font-semibold disabled:opacity-50'

type Props = {
  title: string
  /** Escape, the backdrop, Kapat and İptal. The caller drops its draft and stops rendering the sheet. */
  onClose: () => void
  /** A save is running: nothing closes the sheet and Kaydet waits. */
  busy?: boolean
  /** Shown inside the sheet. */
  error?: string
  /** Adds the İptal/Kaydet row; without it the sheet has no form and the content brings its own buttons. */
  onSubmit?: () => void
  submitLabel?: string
  children: ReactNode
}

/**
  Mobile bottom sheet: at the bottom of the phone, centred from md. Rendered only while it is open, outside any other form.
  An AppAlert stays under an open native <dialog>: close the sheet first, and show errors with `error` while it is open.
*/
export default function BottomSheet({ title, onClose, busy = false, error, onSubmit, submitLabel = 'Kaydet', children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const pressedOutside = useRef(false)
  // Closes after the leave transition; reduced motion or an old browser closes in the same commit as before.
  const closing = useRef(false)
  // Layout effect: close() gives the focus back while the element is still in the page.
  useLayoutEffect(() => {
    const node = dialog.current
    if (!node) return
    const opener = document.activeElement as HTMLElement | null
    node.showModal()
    node.querySelector<HTMLElement>('input:enabled:not([type="hidden"], [type="file"]), select:enabled, textarea:enabled')?.focus()
    return () => {
      node.close()
      // An opener that is enabled again in this same commit could not take the focus from close().
      queueMicrotask(() => { if (document.activeElement === document.body) opener?.focus({ preventScroll: true }) })
    }
  }, [])
  const close = () => {
    // A second Escape, click or Kapat while the leave animation runs must not start another one.
    if (busy || closing.current) return
    const node = dialog.current
    // The reduced-motion CSS leaves no animation to end: close in this commit, as before.
    if (!node || !node.classList || typeof window === 'undefined' || typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { onClose(); return }
    closing.current = true
    node.classList.add(styles.sheetLeaving)
    // close() runs the dialog's own onClose below, which gives the focus back and unmounts the sheet.
    // The entrance animation and ::backdrop also end with an animationend: only the sheet's own leave may close it.
    const done = (event: AnimationEvent) => {
      if (event.pseudoElement || !node.classList.contains(styles.sheetLeaving)) return
      window.clearTimeout(fallback)
      node.close()
    }
    const fallback = window.setTimeout(() => { window.clearTimeout(fallback); node.close() }, 250)
    node.addEventListener('animationend', done)
  }

  const content = (
    <>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 py-2">
        {children}
        {/* Not a <p>: the owner panel's own colour for p would win over the red. */}
        {error && <div role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{error}</div>}
      </div>
      {onSubmit && (
        <div className="flex gap-3 px-5 pt-3">
          <button type="button" disabled={busy} onClick={close} className={action + ' border border-th-border/40'}>İptal</button>
          <button type="submit" disabled={busy} className={action + ' bg-mobile-brand text-mobile-ink'}>{busy ? 'Kaydediliyor…' : submitLabel}</button>
        </div>
      )}
    </>
  )
  const column = 'flex min-h-0 flex-1 flex-col'
  return (
    <dialog
      ref={dialog}
      aria-labelledby="bottom-sheet-title"
      className={styles.sheet + ' !mx-0 !mb-0 !mt-auto w-full max-w-full overflow-hidden rounded-t-3xl bg-white p-0 text-th-fg shadow-xl backdrop:bg-black/50 dark:bg-th-bg md:!m-auto md:max-w-lg md:rounded-2xl'}
      onCancel={event => { event.preventDefault(); close() }}
      onClose={event => {
        // The browser may close a dialog on a second Escape without asking.
        if (event.currentTarget.open) return
        if (busy) event.currentTarget.showModal()
        else onClose()
      }}
      onPointerDown={event => { pressedOutside.current = event.target === event.currentTarget }}
      onClick={event => { if (pressedOutside.current && event.target === event.currentTarget) close() }}
    >
      <div className="flex max-h-[85dvh] flex-col pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-th-border/30 md:hidden" />
        <div className="flex items-center justify-between gap-3 px-5 pt-3">
          <h2 id="bottom-sheet-title" className="min-w-0 text-lg font-bold">{title}</h2>
          <button type="button" aria-label="Kapat" disabled={busy} onClick={close} className="-mr-2 grid size-11 shrink-0 place-items-center text-th-fg-sub disabled:opacity-50">
            <IonClose aria-hidden className="size-6" />
          </button>
        </div>
        {onSubmit
          ? <form noValidate className={column} onSubmit={event => { event.preventDefault(); if (!busy) onSubmit() }}>{content}</form>
          : <div className={column}>{content}</div>}
      </div>
    </dialog>
  )
}
