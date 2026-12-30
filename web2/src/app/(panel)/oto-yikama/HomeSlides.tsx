'use client'
/* eslint-disable @next/next/no-img-element */
// The campaign pictures of the wash home (mobile CarWashHome: the carousel under the weather card). The rows are the
// ones /api/home?kind=slides returns. One per phone screen, up to three across on desktop.
// A picture without a link of its own opens Fırsatlar, as a tap on it does in the app.
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'

export type HomeSlide = { id: number; title: string; image: string; url: string }

const PERIOD = 5000
const OFFERS = '/firsatlar'
// The room of every page: the proportions of the tallest picture in the records (800x419). The API gives no sizes, so
// this is the one place to change when the pictures do; with it nothing below the pictures moves while they load.
const RATIO = '800 / 419'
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
function show(box: HTMLElement | null, page: number, columns: number) {
  box?.scrollTo({ left: page * box.clientWidth / columns, behavior: still() ? 'auto' : 'smooth' })
}

export default function HomeSlides({ slides, fallback }: { slides: unknown; fallback?: React.ReactNode }) {
  const all = useMemo(() => slideList(slides), [slides])
  const [broken, fail] = useState<number[]>([])
  const shown = useMemo(() => all.filter(slide => !broken.includes(slide.id)), [all, broken])
  const count = shown.length
  const scroller = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const [hovered, hover] = useState(false)
  const [focused, focus] = useState(false)
  const [desktop, setDesktop] = useState<boolean | null>(null)
  useEffect(() => {
    const media = window.matchMedia?.('(min-width: 1024px)')
    const resize = () => setDesktop(!!media?.matches)
    resize()
    media?.addEventListener?.('change', resize)
    return () => media?.removeEventListener?.('change', resize)
  }, [])
  const columns = desktop ? Math.min(count, 3) : 1
  const positions = count - columns + 1
  const current = Math.min(index, Math.max(positions - 1, 0))

  // As in the app the movement never ends: it starts again after every change of page (a swipe, a dot, the timer).
  // A pointer on the pictures and the keyboard focus inside hold it while they last (WCAG 2.2.2: a way to pause); a
  // visitor who asked for less motion and a hidden tab hold it too.
  const [tick, again] = useState(0)
  const paused = hovered || focused
  useEffect(() => {
    if (desktop === null || paused || positions < 2 || still()) return
    const timer = setTimeout(() => {
      if (document.hidden) again(n => n + 1)
      else show(scroller.current, (current + 1) % positions, columns)
    }, PERIOD)
    return () => clearTimeout(timer)
  }, [paused, desktop, positions, columns, current, tick])

  if (!count) return desktop ? fallback ?? null : null
  // The link around it carries the name, so the picture itself is decorative. The whole picture is shown, in the
  // middle of its page (the app does not crop it). All are read at once: a page never arrives empty.
  const picture = (slide: HomeSlide) => (
    <img src={slide.image} alt="" loading="eager" decoding="async" draggable={false}
      onError={() => fail(old => (old.includes(slide.id) ? old : [...old, slide.id]))} className="block h-full w-full object-contain" />
  )
  return (
    <section aria-label="Kampanyalar" aria-roledescription="carousel" className="section-container mb-6"
      onMouseEnter={() => hover(true)} onMouseLeave={() => hover(false)}
      // Only the focus of the keyboard: a tap or a click on a dot leaves the focus there and must not hold the pictures.
      onFocus={event => { if (event.target.matches?.(':focus-visible') !== false) focus(true) }} onBlur={() => focus(false)}>
      <div className="mx-auto w-full max-w-2xl lg:max-w-none">
        <div ref={scroller} data-slides className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={event => {
            const box = event.currentTarget
            if (box.clientWidth) setIndex(Math.round(box.scrollLeft * columns / box.clientWidth))
          }}>
          {shown.map((slide, i) => {
            const name = slide.title || 'Kampanya ' + (i + 1)
            const frame = 'block w-full overflow-hidden rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber-500'
            return (
              <div key={slide.id} role="group" aria-roledescription="slide" aria-label={i + 1 + ' / ' + count} className={'w-full shrink-0 snap-center lg:snap-start' + (count > 2 ? ' lg:w-1/3 lg:px-1.5' : count === 2 ? ' lg:w-1/2 lg:px-1.5' : '')}>
                {OUTSIDE.test(slide.url) ? <a href={slide.url} target="_blank" rel="noopener noreferrer" aria-label={name + ' (yeni sekmede açılır)'} className={frame} style={{ aspectRatio: RATIO }}>{picture(slide)}</a>
                  : <Link href={slide.url || OFFERS} aria-label={name} className={frame} style={{ aspectRatio: RATIO }}>{picture(slide)}</Link>}
              </div>
            )
          })}
        </div>
        {positions > 1 && (
          <div className="mt-1 flex items-center justify-center">
            {shown.slice(0, positions).map((slide, i) => (
              <button key={slide.id} type="button" aria-label={i + 1 + '. kampanya'} aria-current={current === i ? 'true' : undefined} onClick={() => { again(n => n + 1); show(scroller.current, i, columns) }}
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
