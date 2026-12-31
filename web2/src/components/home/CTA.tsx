import Link from 'next/link'
import { CalendarCheck, MapPin, Search } from '@/components/icons'

export default function CTA() {
  return (
    <section className="mx-auto max-w-[1680px] px-4 pb-12 pt-5 sm:px-8 lg:px-[4vw] lg:pb-16">
      <div className="relative isolate overflow-hidden rounded-3xl bg-brand-500 px-6 py-8 text-mobile-text sm:px-10 sm:py-12 lg:p-14">
        <svg viewBox="0 0 520 320" aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden h-full w-auto sm:block sm:opacity-40 lg:opacity-100" fill="none">
          <path id="home-road" d="M30 400C125 205 400 370 362 177S512 65 580 26" />
          <use href="#home-road" stroke="white" strokeWidth="82" strokeOpacity=".39" />
          <use href="#home-road" stroke="white" strokeWidth="4" strokeDasharray="20 15" />
        </svg>
        <MapPin className="absolute right-[11%] top-[14%] hidden size-24 -rotate-12 text-mobile-text lg:block" aria-hidden />
        <h2 className="max-w-lg text-balance font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Yakınınızdaki servisi bulun.</h2>
        <p className="mt-3 max-w-md text-pretty text-sm sm:text-base">Fiyatları ve yorumları karşılaştırın, size uygun saatte randevu alın.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/servis-ara" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-mobile-text px-5 text-sm font-bold text-white hover:underline">
            <Search className="size-5" aria-hidden /> Servis ara
          </Link>
          <Link href="/randevu" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-5 text-sm font-bold hover:underline">
            <CalendarCheck className="size-5" aria-hidden /> Randevu al
          </Link>
        </div>
      </div>
    </section>
  )
}
