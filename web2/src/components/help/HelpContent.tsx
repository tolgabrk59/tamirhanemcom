'use client'

import { useState } from 'react'
import Link from 'next/link'
import AccountPage from '@/components/account/AccountPage'
import AnimatedSection from '@/components/shared/AnimatedSection'
import { includesTr } from '@/lib/tr-text'
import { HELP_FAQ, HELP_QUESTION_COUNT } from '@/lib/helpFaq'
import {
  HelpCircle,
  Wrench,
  Settings,
  BookOpen,
  Lock,
  ChevronRight,
  MessageSquare,
  MapPin,
  Info,
  ArrowRight,
  type LucideIcon,
} from '@/components/icons'
import {
  IonCalendarOutline, IonChatbubblesOutline, IonChevronDown, IonHelpCircle, IonHelpCircleOutline, IonMailOutline, IonPersonOutline, IonSearch,
  IonWalletOutline, MciCarWash,
} from '@/components/icons/mobil'

const quickActions = [
  { label: 'SSS', href: '/sss', icon: HelpCircle },
  { label: 'İletişim', href: '/iletisim', icon: MessageSquare },
  { label: 'Servis Bul', href: '/servis-ara', icon: MapPin },
  { label: 'Hakkımızda', href: '/kurumsal', icon: Info },
  { label: 'OBD Kodu Sorgulama', href: '/obd', icon: Wrench },
  { label: 'Araç Analizi', href: '/arac', icon: Settings },
  { label: 'Blog Yazıları', href: '/blog', icon: BookOpen },
  { label: 'Gizlilik Politikası', href: '/gizlilik', icon: Lock },
]
const STATS = [[HELP_QUESTION_COUNT, 'Soru'], [HELP_FAQ.length, 'Kategori'], ['Yazılı', 'Destek']]
const HEADING = 'Oto Yıkama Yardım Merkezi'
const INTRO = 'Randevu, ödeme, hizmetler ve daha fazlası hakkında sıkça sorulan sorular'
// Mobile HelpCenter.tsx FAQ_DATA icons.
const CATEGORY_ICONS: Record<string, LucideIcon> = { randevu: IonCalendarOutline, odeme: IonWalletOutline, hizmet: MciCarWash, hesap: IonPersonOutline, genel: IonHelpCircleOutline }
// Phone: the app's pale box per category with the icon in its colour. From lg one colour and no box, as before.
const CATEGORY_TINTS: Record<string, string> = {
  randevu: 'max-lg:bg-[#EFF6FF] max-lg:text-[#3B82F6] dark:max-lg:bg-blue-500/15',
  odeme: 'max-lg:bg-[#ECFDF5] max-lg:text-[#10B981] dark:max-lg:bg-emerald-500/15',
  hizmet: 'max-lg:bg-[#FFF7ED] max-lg:text-[#F59E0B] dark:max-lg:bg-amber-500/15',
  hesap: 'max-lg:bg-[#F5F3FF] max-lg:text-[#8B5CF6] dark:max-lg:bg-violet-500/15',
  genel: 'max-lg:bg-[#FDF2F8] max-lg:text-[#EC4899] dark:max-lg:bg-pink-500/15',
}
const MORE = 'Aradığınızı bulamadınız mı?'
const MORE_TEXT = 'Bize Ulaşın sayfasından destek ekibimize mesaj gönderebilirsiniz.'

/** The help centre of the public site (/yardim) and, with `panel`, of the panel (/profilim/yardim, mobile HelpCenter). */
export default function HelpContent({ panel = false }: { panel?: boolean }) {
  const [query, setQuery] = useState('')
  if (panel) return (
    <AccountPage title="Yardım Merkezi" subtitle="Oto yıkama rehberi ve SSS">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr] lg:items-start xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="rounded-2xl bg-gradient-to-br from-[#FFC507] to-[#FFD32E] p-5 text-center text-[#4A4A4A] shadow-[0_8px_24px_rgba(255,197,7,0.2)] lg:text-mobile-ink lg:col-start-2 lg:row-start-1">
          <span aria-hidden className="mx-auto mb-3 grid size-14 place-items-center rounded-full bg-white/30 lg:hidden"><MciCarWash className="size-8" /></span>
          <span className="block text-lg font-bold lg:font-extrabold">{HEADING}</span>
          <span className="mt-1.5 block px-2 text-[13px] leading-[19px] lg:mt-1 lg:px-0 lg:text-sm">{INTRO}</span>
          <Stats className="mt-4 grid grid-cols-3 divide-x divide-white/40 text-[11px] font-medium max-lg:rounded-xl max-lg:bg-white/30 max-lg:px-4 max-lg:py-2.5 lg:divide-black/10 lg:text-sm lg:font-normal" />
        </section>
        <div className="space-y-4 lg:col-start-1 lg:row-start-1 lg:row-span-2">
          <SearchBox query={query} onChange={setQuery} panel />
          <h2 className="flex items-center gap-2.5">
            <span aria-hidden className="grid size-9 place-items-center rounded-full bg-[#FFC507]/15 text-[#FFC507] lg:hidden"><IonHelpCircle className="size-5" /></span>
            Sıkça Sorulan Sorular
          </h2>
          <Questions query={query} icons />
        </div>
        <section className="space-y-3 rounded-2xl border border-[#FFC507]/15 bg-white p-6 text-center lg:border-mobile-line lg:p-5 dark:border-th-border/30 dark:bg-th-bg lg:col-start-2 lg:row-start-2">
          <span aria-hidden className="mx-auto grid size-[52px] place-items-center rounded-full bg-[#FFC507]/15 text-[#FFC507] lg:hidden"><IonChatbubblesOutline className="size-7" /></span>
          <h2 className="max-lg:!text-base">{MORE}</h2>
          <p className="max-lg:!text-[13px] max-lg:!leading-[19px] max-lg:!text-th-fg-sub">{MORE_TEXT}</p>
          <Link href="/profilim/destek" className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-mobile-brand px-4 py-2 font-semibold text-mobile-ink max-lg:min-h-12 max-lg:bg-gradient-to-br max-lg:from-[#FFC507] max-lg:to-[#FFD32E] max-lg:text-[15px]">
            <IonMailOutline aria-hidden className="size-[18px]" />
            Bize Ulaşın
          </Link>
          <Link href="/iletisim" className="inline-flex min-h-11 items-center text-sm font-semibold text-th-fg underline decoration-[#FFC507] underline-offset-4">İletişim bilgileri</Link>
        </section>
      </div>
    </AccountPage>
  )

  return (
    <div className="min-h-screen pt-24 pb-16">
      <div className="glow-dot w-96 h-96 top-0 left-1/2 -translate-x-1/2 opacity-20" />

      {/* Hero */}
      <section className="section-container mb-12">
        <AnimatedSection>
          <div className="text-center">
            <div className="inline-flex items-center gap-2 bg-brand-500/10 border border-brand-500/20 px-4 py-2 rounded-full mb-6">
              <HelpCircle className="w-4 h-4 text-th-fg icon-accent" />
              <span className="text-sm font-semibold text-brand-500">
                Oto yıkama rehberi ve SSS
              </span>
            </div>
            <h1 className="text-3xl md:text-4xl font-display font-extrabold mb-3">
              Yardım <span className="text-brand-500">Merkezi</span>
            </h1>
            <p className="text-th-fg text-xl font-bold mb-1">{HEADING}</p>
            <p className="text-th-fg-sub text-lg max-w-2xl mx-auto mb-6">{INTRO}</p>
            <Stats className="flex justify-center gap-8 mb-8 text-sm" />
            <div className="max-w-xl mx-auto">
              <SearchBox query={query} onChange={setQuery} />
            </div>
          </div>
        </AnimatedSection>
      </section>

      {/* Questions */}
      <section className="section-container mb-16">
        <h2 className="text-xl font-display font-extrabold text-th-fg mb-6">Sıkça Sorulan Sorular</h2>
        <div className="max-w-3xl mx-auto">
          <Questions query={query} />
        </div>
      </section>

      {/* Contact CTA */}
      <section className="section-container mb-16">
        <AnimatedSection>
          <div className="glass-card p-8 md:p-12 text-center border-brand-500/20">
            <h2 className="text-2xl font-display font-extrabold text-th-fg mb-4">{MORE}</h2>
            <p className="text-th-fg-sub mb-6">{MORE_TEXT}</p>
            <Link
              href="/profilim/destek"
              className="inline-flex items-center gap-2 bg-brand-500 text-th-bg px-8 py-3 rounded-xl font-bold hover:bg-brand-600 transition-colors"
            >
              Bize Ulaşın
              <ArrowRight className="w-5 h-5" />
            </Link>
          </div>
        </AnimatedSection>
      </section>

      {/* Quick Actions */}
      <section className="section-container mb-16">
        <AnimatedSection>
          <h2 className="text-xl font-display font-extrabold text-th-fg text-center mb-8">
            Hızlı Erişim
          </h2>
        </AnimatedSection>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-3xl mx-auto">
          {quickActions.map((action, idx) => {
            const Icon = action.icon
            return (
              <AnimatedSection key={action.href} delay={idx * 0.1}>
                <Link
                  href={action.href}
                  className="glass-card p-5 flex flex-col items-center text-center hover:-translate-y-1 hover:shadow-glow-sm transition-all duration-300"
                >
                  <Icon className="w-8 h-8 mb-3 text-th-fg icon-accent" />
                  <span className="font-medium text-th-fg-sub text-sm">
                    {action.label}
                  </span>
                </Link>
              </AnimatedSection>
            )
          })}
        </div>
      </section>
    </div>
  )
}

function Stats({ className }: { className: string }) {
  return (
    <div className={className}>
      {STATS.map(([value, label]) => <div key={label}><div className="text-xl font-extrabold">{value}</div><div className="opacity-80">{label}</div></div>)}
    </div>
  )
}

function SearchBox({ query, onChange, panel = false }: { query: string; onChange: (value: string) => void; panel?: boolean }) {
  return (
    <div className="relative">
      <input
        type="text"
        placeholder="Ne aramak istiyorsunuz?"
        aria-label="Yardım konularında ara"
        value={query}
        onChange={(e) => onChange(e.target.value)}
        className={'w-full px-6 py-4 pr-12 rounded-xl bg-th-overlay/[0.05] border border-th-border/[0.12] text-th-fg placeholder:text-th-fg-muted focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500/40 transition-all text-lg' + (panel ? ' max-lg:px-4 max-lg:py-3 max-lg:text-sm' : '')}
      />
      <IonSearch aria-hidden className="w-5 h-5 text-th-fg-muted absolute right-4 top-1/2 -translate-y-1/2" />
    </div>
  )
}

/** icons: the category icon of the mobile list; the public page keeps its own look. */
function Questions({ query, icons = false }: { query: string; icons?: boolean }) {
  // Mobile HelpCenter.tsx FaqCategoryComponent: every category opens and closes on its own and keeps its own open question.
  const [openCategories, setOpenCategories] = useState<string[]>([])
  const [openQuestions, setOpenQuestions] = useState<Record<string, string | null>>({})
  const searching = query.trim().length > 0
  const visible = HELP_FAQ.map((c) => ({
    ...c,
    items: includesTr(c.title, query) ? c.items : c.items.filter((i) => includesTr(i.q, query) || includesTr(i.a, query)),
  })).filter((c) => c.items.length > 0)
  if (!visible.length) return (
    <p className="text-center text-th-fg-sub mt-6">
      Aramanızla eşleşen konu bulunamadı. Sorunuzu bize iletebilirsiniz.
    </p>
  )
  return (
    <div className={icons ? 'space-y-3 lg:space-y-4' : 'space-y-4'}>
      {visible.map((category) => {
        const open = searching || openCategories.includes(category.id)
        const Icon = CATEGORY_ICONS[category.id]
        return (
          <div key={category.id} className={'glass-card p-2' + (icons ? ' max-lg:overflow-hidden max-lg:rounded-[14px] max-lg:p-0' : '')}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpenCategories((ids) => (ids.includes(category.id) ? ids.filter((id) => id !== category.id) : [...ids, category.id]))}
              className={'flex w-full items-center gap-3 p-4 text-left' + (icons ? ' max-lg:gap-2.5 max-lg:px-3.5 max-lg:py-3.5' : '')}
            >
              {icons && Icon && (
                <span aria-hidden className={'grid size-10 shrink-0 place-items-center text-th-fg max-lg:rounded-xl ' + (CATEGORY_TINTS[category.id] ?? '')}>
                  <Icon className="size-[22px] lg:size-7" />
                </span>
              )}
              {/* Phone: 14px and tight, so the longest title ("Hizmetler ve Fiyatlandırma") keeps one line at 390 as in the app. */}
              <span className={'flex-1 text-lg font-display font-bold text-th-fg' + (icons ? ' max-lg:text-sm max-lg:font-semibold max-lg:tracking-tight' : '')}>{category.title}</span>
              <span className="rounded-full bg-brand-500/10 px-2.5 py-0.5 text-xs font-bold text-brand-500">{category.items.length}</span>
              {icons ? <IonChevronDown aria-hidden className={`w-5 h-5 text-th-fg-muted transition-transform ${open ? 'rotate-180' : ''}`} />
                : <ChevronRight className={`w-5 h-5 text-th-fg-muted transition-transform ${open ? 'rotate-90' : ''}`} />}
            </button>
            {open && (
              <ul className={'px-2 pb-2' + (icons ? ' max-lg:p-0' : '')}>
                {category.items.map((item) => {
                  const shown = openQuestions[category.id] === item.q
                  return (
                    <li key={item.q} className="border-t border-th-border/[0.08]">
                      <button
                        type="button"
                        aria-expanded={shown}
                        onClick={() => setOpenQuestions((all) => ({ ...all, [category.id]: shown ? null : item.q }))}
                        className={'flex w-full items-center justify-between gap-3 p-3 text-left text-sm font-semibold text-th-fg hover:text-brand-500' + (icons ? ' max-lg:px-4 max-lg:py-3.5 max-lg:font-medium max-lg:hover:text-th-fg' : '')}
                      >
                        {item.q}
                        {icons ? <IonChevronDown aria-hidden className={`size-[18px] flex-shrink-0 text-th-fg-muted transition-transform ${shown ? 'rotate-180' : ''}`} />
                          : <ChevronRight className={`w-4 h-4 flex-shrink-0 text-th-fg-muted transition-transform ${shown ? 'rotate-90' : ''}`} />}
                      </button>
                      {shown && <p className={'px-3 pb-4 text-sm text-th-fg-sub whitespace-pre-line' + (icons ? ' max-lg:px-4 max-lg:pb-3.5 max-lg:!text-[13px] max-lg:!leading-5 max-lg:!text-th-fg-sub' : '')}>{item.a}</p>}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )
      })}
    </div>
  )
}
