'use client'
// Sponsor banners of the wash home (mobile UltraModernSlider): one slide at a time on a phone, side by side from md.
import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'

const sponsors = [
  { src: '/sponsors/albaraka.jpg', name: 'Albaraka Türk' },
  { src: '/sponsors/filtrebakim.jpg', name: 'Filtre Bakım' },
  { src: '/sponsors/maxima.jpg', name: 'Maxima' },
]
const INTERVAL = 5000

export default function SponsorBanner() {
  const row = useRef<HTMLDivElement>(null)
  const touching = useRef(false)
  const [index, setIndex] = useState(0)
  const [stopped, stop] = useState(false)
  useEffect(() => {
    if (stopped) return
    const still = matchMedia('(prefers-reduced-motion: reduce), (min-width: 768px)')
    const timer = setInterval(() => {
      const node = row.current
      if (!node || still.matches || document.hidden) return
      const next = (Math.round(node.scrollLeft / node.clientWidth) + 1) % sponsors.length
      node.scrollTo({ left: next * node.clientWidth, behavior: 'smooth' })
    }, INTERVAL)
    return () => clearInterval(timer)
  }, [stopped])
  return (
    <section aria-label="Sponsorlar" className="section-container mb-6">
      <div
        ref={row}
        className="flex overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:grid md:grid-cols-3 md:gap-4 md:overflow-visible"
        onTouchStart={() => { touching.current = true }}
        onTouchEnd={() => { touching.current = false }}
        onTouchCancel={() => { touching.current = false }}
        onWheel={(e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) stop(true) }}
        onFocus={() => stop(true)}
        onScroll={(e) => {
          const node = e.currentTarget
          setIndex(Math.round(node.scrollLeft / node.clientWidth))
          if (touching.current) stop(true)
        }}
      >
        {sponsors.map((sponsor) => (
          <Link key={sponsor.src} href="/firsatlar" className="relative block w-full shrink-0 snap-center aspect-[1.8] overflow-hidden rounded-2xl bg-[#F4F4F5]">
            <Image src={sponsor.src} alt={sponsor.name} fill sizes="(min-width: 768px) 33vw, 100vw" className="object-contain" />
          </Link>
        ))}
      </div>
      <div aria-hidden className="mt-2 flex justify-center gap-1.5 md:hidden">
        {sponsors.map((sponsor, i) => (
          <span key={sponsor.src} className={'h-1.5 rounded-full ' + (i === index ? 'w-[18px] bg-[#FFC507]' : 'w-1.5 bg-th-fg/20')} />
        ))}
      </div>
    </section>
  )
}
