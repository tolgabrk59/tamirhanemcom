'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { IonClose } from '@/components/icons/mobil'
import Image from 'next/image'
import StoryPreview, { type PreviewText } from './StoryPreview'

export type StoryStyle = { bg: string; overlay: string; font: string }

type Props = {
  open: boolean
  initial: StoryStyle
  text: PreviewText
  description: string
  rows: { original: number; discounted: number; name: string }[]
  title: string
  onApply: (style: StoryStyle) => void
  onClose: () => void
}

/** Mobile "Görsel Oluştur": the draft is applied only with Görseli Oluştur (E14-08). */
export default function StoryDesigner({ open, initial, text, description, rows, title, onApply, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState<StoryStyle>(initial)
  // Layout effect: close() gives the focus back while the element is still in the page.
  useLayoutEffect(() => {
    const node = dialog.current
    if (!node) return
    const opener = document.activeElement as HTMLElement | null
    node.showModal()
    return () => {
      node.close()
      queueMicrotask(() => { if (document.activeElement === document.body) opener?.focus({ preventScroll: true }) })
    }
  }, [])
  const option = (checked: boolean) => 'min-h-11 flex-1 rounded-xl border px-3 py-2 text-sm font-bold ' +
    (checked ? 'border-[#FBC300] bg-[#FFF5CC] text-mobile-ink' : 'border-th-border/40')
  return (
    <dialog ref={dialog} aria-labelledby="story-designer-title"
      className="!mx-0 !mb-0 !mt-auto max-h-[90dvh] w-full max-w-full overflow-hidden rounded-t-3xl bg-white p-0 text-th-fg shadow-xl backdrop:bg-black/50 dark:bg-th-bg md:!m-auto md:max-w-md md:rounded-2xl"
      onCancel={event => { event.preventDefault(); onClose() }}
      // The browser may close a dialog on a second Escape without asking.
      onClose={event => { if (!event.currentTarget.open) onClose() }}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}>
      <div className="flex max-h-[90dvh] flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-th-border/10 p-4">
          <div>
            <h2 id="story-designer-title" className="text-lg font-bold">Görsel Oluştur</h2>
            <p className="text-sm text-th-fg-sub">Story için otomatik tasarım</p>
          </div>
          <button type="button" aria-label="Kapat" onClick={onClose} className="-mr-1 grid size-11 place-items-center text-th-fg-sub">
            <IonClose aria-hidden className="size-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4">
          <StoryPreview text={text} description={description} rows={rows} title={title} bg={draft.bg} overlay={draft.overlay} font={draft.font} />
          <div>
            <span className="mb-1 block text-sm font-medium text-th-fg-sub">Arkaplan</span>
            <div className="grid grid-cols-5 gap-2">
              {Array.from({ length: 10 }, (_, i) => 'bg_' + (i + 1)).map((bg, i) => (
                <button type="button" key={bg} aria-label={'Arka plan ' + (i + 1)} aria-pressed={draft.bg === bg}
                  className={'overflow-hidden rounded border-2 ' + (draft.bg === bg ? 'border-[#FBC300]' : 'border-transparent')}
                  onClick={() => setDraft(v => ({ ...v, bg }))}>
                  <Image alt={'Arka plan ' + (i + 1)} width={90} height={160} src={'/discount-backgrounds/' + (i + 1) + '.webp'} className="aspect-[9/16] w-full object-cover" />
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" className={option(draft.overlay === '#5A5A5A')} aria-pressed={draft.overlay === '#5A5A5A'}
              onClick={() => setDraft(v => ({ ...v, overlay: '#5A5A5A' }))}>Overlay Koyu</button>
            <button type="button" className={option(draft.overlay === '#FFFFFF')} aria-pressed={draft.overlay === '#FFFFFF'}
              onClick={() => setDraft(v => ({ ...v, overlay: '#FFFFFF' }))}>Overlay Açık</button>
          </div>
          <div className="flex gap-2">
            <button type="button" className={option(draft.font === 'white')} aria-pressed={draft.font === 'white'}
              onClick={() => setDraft(v => ({ ...v, font: 'white' }))}>Yazı Açık</button>
            <button type="button" className={option(draft.font === 'dark')} aria-pressed={draft.font === 'dark'}
              onClick={() => setDraft(v => ({ ...v, font: 'dark' }))}>Yazı Koyu</button>
          </div>
        </div>
        <div className="border-t border-th-border/10 p-4">
          <button type="button" className="min-h-11 w-full rounded-xl bg-mobile-brand font-bold text-mobile-ink"
            onClick={() => onApply(draft)}>Görseli Oluştur</button>
        </div>
      </div>
    </dialog>
  )
}
