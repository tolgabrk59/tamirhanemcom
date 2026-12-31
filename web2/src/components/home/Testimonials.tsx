'use client'

import { useState } from 'react'
import { Star, ArrowRight } from '@/components/icons'
import { cn } from '@/lib/utils'

interface TestimonialItem {
  name: string
  city: string
  role: string
  rating: number
  quote: string
  initials: string
}

const testimonials: TestimonialItem[] = [
  {
    name: 'Ahmet Y.',
    city: 'İstanbul',
    role: 'BMW 320i Sahibi',
    rating: 5,
    quote:
      'TamirHanem sayesinde güvenilir bir servis buldum. Fiyat karşılaştırması yapabilmek çok büyük avantaj. Aracımın kronik sorunlarını da buradan öğrendim.',
    initials: 'AY',
  },
  {
    name: 'Elif K.',
    city: 'Ankara',
    role: 'VW Golf Sahibi',
    rating: 5,
    quote:
      'Randevu sistemi çok pratik. Daha önce servise gidince saatlerce beklerdim, şimdi randevumla gidiyorum ve hemen ilgileniyorlar.',
    initials: 'EK',
  },
  {
    name: 'Mehmet D.',
    city: 'İzmir',
    role: 'Ford Focus Sahibi',
    rating: 4,
    quote:
      'OBD kodu araştırma özelliği sayesinde sorunumu tespit ettim ve gereksiz masraftan kurtuldum. Harika bir platform.',
    initials: 'MD',
  },
  {
    name: 'Zeynep A.',
    city: 'Bursa',
    role: 'Toyota Corolla Sahibi',
    rating: 5,
    quote:
      'Kadın olarak servislerde genelde tedirgin olurdum. TamirHanem ile yorumları okuyup güvenilir yerleri seçtim, çok memnunum.',
    initials: 'ZA',
  },
]

function StarRating({ rating }: { rating: number }) {
  return (
    <div role="img" aria-label={`5 üzerinden ${rating} yıldız`} className="flex items-center gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          className={cn(
            'w-4 h-4',
            i < rating
              ? 'fill-brand-500 text-brand-500'
              : 'fill-transparent text-th-fg-muted/40'
          )}
        />
      ))}
    </div>
  )
}

export default function Testimonials() {
  const [current, setCurrent] = useState(0)
  const item = testimonials[current]

  return (
    <section aria-label="Araç sahiplerinin yorumları" className="mx-auto grid max-w-[1680px] gap-5 px-4 py-10 sm:px-8 md:grid-cols-[1fr_2fr] md:gap-12 lg:px-[4vw] lg:py-16">
      <div>
        <h2 className="max-w-[16ch] font-display text-2xl font-extrabold tracking-tight lg:text-3xl">Araç sahiplerinin yorumları</h2>
        <div className="mt-4 flex items-center gap-4">
          <button type="button" aria-label="Önceki yorum" className="grid size-11 place-items-center rounded-full border border-th-border/20 hover:border-brand-500"
            onClick={() => setCurrent(i => (i + testimonials.length - 1) % testimonials.length)}>
            <ArrowRight className="size-5 rotate-180" aria-hidden />
          </button>
          <span className="text-sm tabular-nums">{current + 1} / {testimonials.length}</span>
          <button type="button" aria-label="Sonraki yorum" className="grid size-11 place-items-center rounded-full border border-th-border/20 hover:border-brand-500"
            onClick={() => setCurrent(i => (i + 1) % testimonials.length)}>
            <ArrowRight className="size-5" aria-hidden />
          </button>
        </div>
      </div>
      <figure aria-live="polite" aria-atomic="true" className="max-w-3xl">
        <StarRating rating={item.rating} />
        <blockquote className="my-4 text-pretty text-xl italic leading-relaxed sm:text-2xl sm:leading-relaxed" style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
          “{item.quote}”
        </blockquote>
        <figcaption className="flex items-center gap-3 text-sm">
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-500/20 font-bold">{item.initials}</span>
          <span><strong>{item.name}</strong> · {item.role} · {item.city}</span>
        </figcaption>
      </figure>
    </section>
  )
}
