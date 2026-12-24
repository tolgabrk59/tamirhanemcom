'use client'

import Image from 'next/image'
import { formatMoney } from '@/lib/homeRules'
import { storyBackground } from '@/lib/campaignStories'

export type PreviewText = ReturnType<typeof import('@/lib/campaignStories').storyText>

type Props = {
  /** storyText() with the draft's own values. */
  text: PreviewText
  /** The owner's own description, under the title. */
  description: string
  rows: { original: number; discounted: number; name: string }[]
  /** The campaign title, upper case; empty shows the mobile placeholder. */
  title: string
  bg: string | null
  /** Saved as #5A5A5A (dark) or #FFFFFF; like on mobile the dark one is drawn black. */
  overlay: string
  font: string
}

/** The mobile story (E14-12). One column, so long texts push each other instead of overlapping. */
export default function StoryPreview({ text, description, rows, title, bg, overlay, font }: Props) {
  const white = font === 'white'
  const titleColor = white ? '#fbc300' : '#5A5A5A'
  const textColor = white ? 'rgba(255,255,255,0.92)' : '#727272'
  const shadow = white ? '0 1px 4px rgba(0,0,0,.9)' : '0 1px 3px rgba(255,255,255,.95)'
  const tint = overlay === '#FFFFFF' ? overlay : '#000000'
  const cover = `linear-gradient(180deg, ${tint}cc, ${tint}00 25%, ${tint}00 75%, ${tint}cc), linear-gradient(90deg, ${tint}b3, ${tint}00 40%)`
  const total = rows.reduce((n, r) => n + r.original, 0)
  const discounted = rows.reduce((n, r) => n + r.discounted, 0)
  return (
    <div className="relative mx-auto aspect-[9/16] w-full max-w-[240px] overflow-hidden rounded-xl bg-[#3A3F47]">
      {bg && storyBackground(bg) && <Image alt="" fill sizes="240px" unoptimized src={storyBackground(bg)!} className="object-cover" />}
      <div className="absolute inset-0" style={{ background: cover }} />
      <div aria-hidden className="absolute inset-y-4 left-2.5 w-1 rounded bg-[#FFC507]" />
      <div className="absolute inset-0 flex flex-col gap-2 py-3 pl-6 pr-3">
        <span className="-mr-3 shrink-0 self-end rounded-l-xl border-2 border-r-0 border-white bg-green-700 px-2.5 py-1 text-xs font-extrabold text-white">İNDİRİM {text.discount}</span>
        <div className="flex min-h-0 flex-1 flex-col justify-center gap-1.5 overflow-hidden">
          <span className="self-start rounded bg-[#FFC507] px-1.5 py-0.5 text-[10px] font-extrabold leading-[14px] text-[#1a1a1a]">{text.badge}</span>
          <div className={'line-clamp-3 shrink-0 break-words font-display font-extrabold ' + (title.length > 20 ? 'text-lg leading-[22px]' : 'text-2xl leading-7')} style={{ color: titleColor, textShadow: shadow }}>{title || 'İndirim Başlığı'}</div>
          {/* Not <p>: the owner panel's own size for p would win. */}
          {description && <div className="line-clamp-3 shrink-0 break-words text-xs font-semibold leading-4" style={{ color: textColor, textShadow: shadow }}>{description}</div>}
          <div className="line-clamp-4 shrink-0 text-[11px] leading-[14px]" style={{ color: textColor, textShadow: shadow }}>{text.description}</div>
        </div>
        {rows.length > 0 && (
          <div className="shrink-0 space-y-1.5">
            <div className="flex flex-wrap gap-1">
              {rows.slice(0, 3).map(r => (
                <span key={r.name} className="rounded-full bg-[#FFC507] px-2 py-0.5 text-[10px] font-bold text-[#1a1a1a]">{r.name}</span>
              ))}
              {rows.length > 3 && <span className="rounded-full bg-black/85 px-2 py-0.5 text-[10px] font-semibold text-white">+{rows.length - 3}</span>}
            </div>
            <div className="rounded-xl border border-[#FFC507] bg-black/85 px-2.5 py-1.5 text-white">
              <span className="block text-[9px] font-extrabold tracking-widest text-[#FFC507]">{text.priceLabel}</span>
              <span className="flex flex-wrap items-baseline gap-x-1.5 text-[10px]">
                <s className="whitespace-nowrap">{formatMoney(total)}</s>
                <strong className="whitespace-nowrap text-sm">{formatMoney(discounted)}</strong>
                <span className="text-[9px]">KDV Dahil</span>
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
