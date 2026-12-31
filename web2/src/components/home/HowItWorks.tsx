import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight } from '@/components/icons'

const steps = [
  { title: 'Servisinizi seçin', text: 'Yakındaki işletmelerin fiyatlarına ve müşteri yorumlarına bakın.' },
  { title: 'Günü ve saati belirleyin', text: 'Size uyan saati seçin. İşletme randevunuzu onayladığında bildirim alın.' },
  { title: 'Aracınızı teslim alın', text: 'İşlemden sonra deneyiminizi paylaşarak diğer sürücülere yol gösterin.' },
]

export default function HowItWorks() {
  return (
    <section className="mx-auto grid max-w-[1680px] items-center gap-6 px-4 py-8 sm:px-8 md:grid-cols-2 md:gap-10 lg:gap-[6vw] lg:px-[4vw] lg:py-14">
      <div className="grid h-52 grid-cols-[1.55fr_1fr] gap-2 sm:h-72 md:h-full md:min-h-96 lg:gap-3" aria-hidden>
        <div className="relative overflow-hidden rounded-l-2xl">
          <Image src="/discount-backgrounds/2.webp" alt="" fill unoptimized className="object-cover" />
        </div>
        <div className="relative overflow-hidden rounded-r-2xl">
          <Image src="/discount-backgrounds/4.webp" alt="" fill unoptimized className="object-cover" />
        </div>
      </div>
      <div>
        <h2 className="font-display text-3xl font-extrabold tracking-tight lg:text-4xl">Nasıl çalışır?</h2>
        <ol className="my-3 divide-y divide-th-border/10 lg:my-5">
          {steps.map(({ title, text }, i) => (
            <li key={title} className="flex gap-4 py-4 lg:gap-6">
              <span className="font-display text-xl font-bold tabular-nums text-th-fg-sub underline decoration-brand-500 decoration-[3px] underline-offset-4" aria-hidden>0{i + 1}</span>
              <div>
                <h3 className="font-display font-bold sm:text-lg">{title}</h3>
                <p className="mt-1 max-w-md text-pretty text-sm leading-relaxed text-th-fg-sub">{text}</p>
              </div>
            </li>
          ))}
        </ol>
        <Link href="/servis-ara" className="inline-flex min-h-11 items-center gap-3 rounded-full bg-brand-500 px-5 text-sm font-bold text-mobile-text hover:underline">
          Servisleri karşılaştır <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </section>
  )
}
