'use client'
/* eslint-disable @next/next/no-img-element */
// The campaign pictures of the wash home (mobile CarWashHome: the carousel under the weather card). The rows are the
// ones /api/home?kind=slides returns; with none, or with no usable picture, nothing is drawn and the page keeps its
// look. One picture a page, swiped or scrolled sideways, moving on by itself every 5 seconds, with a dot for each.
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'

export type HomeSlide = { id: number; title: string; image: string; url: string }

const PERIOD = 5000
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
// A page of this site or an https address; anything else (javascript:, //host, http:) is no link.
const INSIDE = /^\/(?![/\\])/
const OUTSIDE = /^https:\/\/[^\s/]/i

/** The rows that can be drawn: a positive id once, with a picture. The link is kept only when it is a safe one. */
export function slideList(rows: unknown): HomeSlide[] {
  if (!Array.isArray(rows)) return []
  const seen = new Set<number>()
  const out: HomeSlide[] = []
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const { id, title, image, url, link } = row as Record<string, unknown>
    const picture = text(image)
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0 || seen.has(id)) continue
    if (!INSIDE.test(picture) && !OUTSIDE.test(picture)) continue
    const target = text(url) || text(link)
    seen.add(id)
    out.push({ id, title: text(title), image: picture, url: INSIDE.test(target) || OUTSIDE.test(target) ? target : '' })
  }
  return out
}

const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
function show(box: HTMLElement | null, page: number) {
  box?.scrollTo({ left: page * box.clientWidth, behavior: still() ? 'auto' : 'smooth' })
}

export default function HomeSlides({ slides }: { slides: unknown }) {
  const all = useMemo(() => slideList(slides), [slides])
  const [broken, fail] = useState<number[]>([])
  const shown = useMemo(() => all.filter(slide => !broken.includes(slide.id)), [all, broken])
  const count = shown.length
  const scroller = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const [paused, pause] = useState(false)
  const current = Math.min(index, Math.max(count - 1, 0))

  // Starts again after every change of page. A visitor who asked for less motion, a hidden tab and a pointer on the
  // pictures hold it; a touch, the keyboard focus or a dot stops it for good, so everyone can end the movement
  // (WCAG 2.2.2) without a control the app does not have.
  const [stopped, stop] = useState(false)
  const [tick, again] = useState(0)
  useEffect(() => {
    if (paused || stopped || count < 2 || still()) return
    const timer = setTimeout(() => {
      if (document.hidden) again(n => n + 1)
      else show(scroller.current, (current + 1) % count)
    }, PERIOD)
    return () => clearTimeout(timer)
  }, [paused, stopped, count, current, tick])

  if (!count) return null
  const picture = (slide: HomeSlide, first: boolean, named: boolean) => (
    <img src={slide.image} alt={named ? '' : slide.title || 'Kampanya görseli'} loading={first ? 'eager' : 'lazy'} decoding="async" draggable={false}
      onError={() => fail(old => (old.includes(slide.id) ? old : [...old, slide.id]))} className="absolute inset-0 size-full object-cover" />
  )
  return (
    <section aria-label="Kampanyalar" aria-roledescription="carousel" className="section-container mb-6"
      onMouseEnter={() => pause(true)} onMouseLeave={() => pause(false)}
      onFocus={() => stop(true)} onTouchStart={() => stop(true)}>
      {/* The width is held from lg; the 7:4 box keeps its room while a picture loads, so nothing below it moves. */}
      <div className="mx-auto w-full max-w-2xl">
        <div ref={scroller} data-slides className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-2xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={event => {
            const box = event.currentTarget
            if (box.clientWidth) setIndex(Math.round(box.scrollLeft / box.clientWidth))
          }}>
          {shown.map((slide, i) => {
            const name = slide.title || 'Kampanya ' + (i + 1)
            const frame = 'relative block aspect-[7/4] w-full overflow-hidden bg-th-overlay/5 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber-500'
            return (
              <div key={slide.id} role="group" aria-roledescription="slide" aria-label={i + 1 + ' / ' + count} className="w-full shrink-0 snap-center">
                {INSIDE.test(slide.url) ? <Link href={slide.url} aria-label={name} className={frame}>{picture(slide, i === 0, true)}</Link>
                  : slide.url ? <a href={slide.url} target="_blank" rel="noopener noreferrer" aria-label={name + ' (yeni sekmede açılır)'} className={frame}>{picture(slide, i === 0, true)}</a>
                  : <div className={frame}>{picture(slide, i === 0, false)}</div>}
              </div>
            )
          })}
        </div>
        {count > 1 && (
          <div className="mt-1 flex items-center justify-center">
            {shown.map((slide, i) => (
              <button key={slide.id} type="button" aria-label={i + 1 + '. kampanya'} aria-current={current === i ? 'true' : undefined} onClick={() => { stop(true); show(scroller.current, i) }}
                className="grid h-6 min-w-6 place-items-center px-0.5">
                <span aria-hidden className={current === i ? 'h-1.5 w-4 rounded-full bg-[#FFC507]' : 'size-1.5 rounded-full bg-th-fg-muted/40'} />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
