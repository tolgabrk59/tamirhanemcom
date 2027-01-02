import Link from 'next/link'
import {
  ArrowRight, ChevronRight, ClipboardList, CircleDot, ShieldCheck, Lightbulb,
} from '@/components/icons'
import type { LucideIcon } from '@/components/icons'
import HomeSection from './HomeSection'

interface GuideCard {
  href: string
  icon: LucideIcon
  title: string
  description: string
}

const GUIDE_CARDS: GuideCard[] = [
  {
    href: '#yaygin-problemler',
    icon: ClipboardList,
    title: 'Yaygın arızalar',
    description: 'Markaya göre sık görülen arızalar',
  },
  {
    href: '/lastikler',
    icon: CircleDot,
    title: 'Lastikler',
    description: 'Lastik seçimi ve bakım rehberi',
  },
  {
    href: '/guvenilirlik',
    icon: ShieldCheck,
    title: 'Güvenilirlik',
    description: 'Araç modellerinin güvenilirlik puanları',
  },
  {
    href: '/belirtiler',
    icon: Lightbulb,
    title: 'Belirti rehberi',
    description: 'Ses, koku ve titreşimlerin olası nedenleri',
  },
]

export default function VehicleGuide() {
  return (
    <HomeSection title="Araç rehberi">
      <div className="grid gap-4 md:grid-cols-2 md:gap-8 lg:gap-14">
        <Link href="/bakim-takvimi" className="group relative isolate flex min-h-56 flex-col justify-end overflow-hidden rounded-2xl bg-brand-500 p-6 text-mobile-text sm:p-8">
          <svg aria-hidden viewBox="0 0 320 220" className="absolute right-1 top-0 w-36 sm:w-60 md:w-48 xl:w-64" fill="none" stroke="currentColor">
            <path d="M24 184a136 136 0 1 1 272 0" strokeWidth="3" />
            <path d="M36 184a124 124 0 0 1 248 0" stroke="white" strokeWidth="9" />
            {Array.from({ length: 41 }, (_, i) => (
              <path key={i} d={i % 5 === 0 ? 'M160 70v20' : 'M160 70v8'} strokeWidth={i % 5 === 0 ? 4 : 2} transform={`rotate(${i * 4.5 - 90} 160 184)`} />
            ))}
            <path d="M151 177 230 115 167 192Z" fill="currentColor" />
            <circle cx="160" cy="184" r="12" fill="white" strokeWidth="5" />
          </svg>
          <div className="relative mt-20 w-fit pr-4 pt-3 md:mt-28 xl:mt-32">
            <h3 className="font-display text-2xl font-extrabold tracking-tight lg:text-3xl">Bakım takvimi</h3>
            <p className="mt-2 max-w-[31ch] text-sm leading-relaxed">Hangi kilometrede neleri kontrol ettirmelisiniz?</p>
            <span className="mt-5 inline-flex items-center gap-2 text-sm font-bold group-hover:underline">Bakım aralıklarını incele <ArrowRight className="size-4" aria-hidden /></span>
          </div>
        </Link>
        <div className="grid divide-y divide-th-border/10">
          {GUIDE_CARDS.map(({ href, title, description, icon: Icon }) => (
            <Link key={href} href={href} className="group flex items-center gap-4 py-3.5 focus-visible:outline-offset-4">
              <Icon className="size-6 shrink-0 text-th-fg icon-accent" aria-hidden />
              <div className="min-w-0 flex-1">
                <h3 className="font-display font-bold decoration-brand-500 decoration-2 underline-offset-4 group-hover:underline lg:text-lg">{title}</h3>
                <p className="mt-0.5 text-sm text-th-fg-sub">{description}</p>
              </div>
              <ChevronRight className="size-5 shrink-0" aria-hidden />
            </Link>
          ))}
        </div>
      </div>
    </HomeSection>
  )
}
