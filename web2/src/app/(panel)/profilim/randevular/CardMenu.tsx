'use client'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { MoreHorizontal, RefreshCw } from '@/components/icons'

type Props = { items: { text: string; onPick: () => void }[]; disabled: boolean; pending?: boolean }

/** "⋯" (Diğer işlemler): the secondary actions of a finished visit, from lg only (below it they are buttons of the card, as on the phone).
 *  Same keys as the period menu of the panel (PanelHero.tsx). It opens upwards: the history card clips what leaves it. */
export default function CardMenu({ items, disabled, pending = false }: Props) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const entries = () => [...(box.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
  useEffect(() => {
    if (!open) return
    entries()[0]?.focus()
    const outside = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  function close() {
    setOpen(false)
    button.current?.focus()
  }
  function onKeyDown(event: KeyboardEvent) {
    if (!open) return
    // The detail window under the menu must not take the same Escape.
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return }
    // From the button the browser moves on to its neighbour.
    if (event.key === 'Tab') { close(); return }
    const list = entries(), at = list.findIndex(item => item === document.activeElement)
    const next = { ArrowDown: at + 1, ArrowUp: at < 0 ? -1 : at - 1, Home: 0, End: list.length - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    list.at(next % list.length)?.focus()
  }
  if (!items.length) return null
  const Icon = pending ? RefreshCw : MoreHorizontal
  return (
    <div ref={box} onKeyDown={onKeyDown} className="relative ml-auto shrink-0">
      <button ref={button} type="button" aria-label="Diğer işlemler" title="Diğer işlemler" aria-haspopup="menu" aria-expanded={open}
        aria-busy={pending} disabled={disabled} onClick={() => setOpen(value => !value)}
        className="inline-flex size-11 !p-0 items-center justify-center rounded-xl border border-th-border/40 text-th-fg hover:bg-th-fg/5 disabled:opacity-50">
        <Icon aria-hidden className={'size-5' + (pending ? ' animate-spin' : '')} />
      </button>
      {open && (
        <div role="menu" aria-label="Diğer işlemler" className="absolute bottom-full right-0 z-20 mb-1 w-52 rounded-2xl border border-mobile-line bg-white p-1.5 text-left shadow-xl dark:border-th-border/40 dark:bg-th-bg">
          {items.map(item => (
            // The focus is back on "⋯" before the action starts: its confirmation and result windows return it there.
            <button key={item.text} type="button" role="menuitem" tabIndex={-1} disabled={disabled} onClick={() => { close(); item.onPick() }}
              className="flex min-h-11 w-full items-center rounded-xl px-3 text-sm font-semibold text-th-fg hover:bg-brand-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-50">
              {item.text}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}