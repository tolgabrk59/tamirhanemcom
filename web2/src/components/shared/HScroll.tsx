'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from '@/components/icons'
import { cn } from '@/lib/utils'

interface HScrollProps {
  children: React.ReactNode
  /** Kartların kaplayacağı genişlik sınıfı (her çocuğa uygulanır). Örn. 'w-[82%] sm:w-[46%] lg:w-[31%]' */
  itemClassName?: string
  className?: string
  /** Erişilebilirlik etiketi (örn. "Kırmızı uyarı lambaları") */
  label?: string
}

/**
 * Uzun listeleri alt alta dizmek yerine yatay kaydırılan tek satırda gösterir.
 * - Dokunmatikte parmakla kaydırma + snap
 * - Masaüstünde sağ/sol oklar, uçlarda otomatik gizlenir
 * - Çocuklar `itemClassName` ile aynı genişlikte sarılır, mevcut kart kodu değişmez
 */
export default function HScroll({ children, itemClassName = 'w-[82%] sm:w-[46%] lg:w-[31%]', className, label }: HScrollProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [canPrev, setCanPrev] = useState(false)
  const [canNext, setCanNext] = useState(false)

  const update = useCallback(() => {
    const el = ref.current
    if (!el) return
    setCanPrev(el.scrollLeft > 4)
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }, [])

  useEffect(() => {
    update()
    const el = ref.current
    if (!el) return
    el.addEventListener('scroll', update, { passive: true })
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => { el.removeEventListener('scroll', update); ro.disconnect() }
  }, [update, children])

  const scrollBy = (dir: 1 | -1) => {
    const el = ref.current
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' })
  }

  const items = Array.isArray(children) ? children : [children]

  return (
    <div className={cn('relative', className)}>
      <div
        ref={ref}
        role="region"
        aria-label={label}
        tabIndex={0}
        className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-3 -mx-4 px-4 sm:mx-0 sm:px-0 scroll-smooth [scrollbar-width:thin] focus:outline-none"
      >
        {items.map((child, i) => (
          <div key={i} className={cn('shrink-0 snap-start', itemClassName)}>
            {child}
          </div>
        ))}
      </div>

      {canPrev && (
        <button
          type="button"
          onClick={() => scrollBy(-1)}
          aria-label="Önceki"
          className="hidden md:flex absolute -left-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 items-center justify-center rounded-full bg-th-bg/90 border border-th-border/15 text-th-fg shadow-card hover:border-brand-500/40 transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
      )}
      {canNext && (
        <button
          type="button"
          onClick={() => scrollBy(1)}
          aria-label="Sonraki"
          className="hidden md:flex absolute -right-3 top-1/2 -translate-y-1/2 z-10 w-10 h-10 items-center justify-center rounded-full bg-th-bg/90 border border-th-border/15 text-th-fg shadow-card hover:border-brand-500/40 transition-colors"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      )}
    </div>
  )
}
