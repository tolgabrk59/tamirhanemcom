'use client'

import { useState } from 'react'
import Link from 'next/link'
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
  Search,
  MessageSquare,
  MapPin,
  Info,
  ArrowRight,
} from 'lucide-react'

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

export default function YardimPage() {
  const [query, setQuery] = useState('')
  const [openCategory, setOpenCategory] = useState<string | null>(null)
  const [openQuestion, setOpenQuestion] = useState<string | null>(null)
  const searching = query.trim().length > 0
  const visibleCategories = HELP_FAQ.map((c) => ({
    ...c,
    items: includesTr(c.title, query) ? c.items : c.items.filter((i) => includesTr(i.q, query) || includesTr(i.a, query)),
  })).filter((c) => c.items.length > 0)

  return (
    <div className="min-h-screen pt-24 pb-16">
      <div className="glow-dot w-96 h-96 top-0 left-1/2 -translate-x-1/2 opacity-20" />

      {/* Hero */}
      <section className="section-container mb-12">
        <AnimatedSection>
          <div className="text-center">
            <div className="inline-flex items-center gap-2 bg-brand-500/10 border border-brand-500/20 px-4 py-2 rounded-full mb-6">
              <HelpCircle className="w-4 h-4 text-brand-500" />
              <span className="text-sm font-semibold text-brand-500">
                Oto yıkama rehberi ve SSS
              </span>
            </div>
            <h1 className="text-3xl md:text-4xl font-display font-extrabold mb-3">
              Yardım <span className="text-brand-500">Merkezi</span>
            </h1>
            <p className="text-th-fg text-xl font-bold mb-1">Oto Yıkama Yardım Merkezi</p>
            <p className="text-th-fg-sub text-lg max-w-2xl mx-auto mb-6">
              Randevu, ödeme, hizmetler ve daha fazlası hakkında sıkça sorulan sorular
            </p>
            <div className="flex justify-center gap-8 mb-8 text-sm">
              <div><div className="text-xl font-extrabold text-th-fg">{HELP_QUESTION_COUNT}</div><div className="text-th-fg-sub">Soru</div></div>
              <div><div className="text-xl font-extrabold text-th-fg">{HELP_FAQ.length}</div><div className="text-th-fg-sub">Kategori</div></div>
              <div><div className="text-xl font-extrabold text-th-fg">Yazılı</div><div className="text-th-fg-sub">Destek</div></div>
            </div>

            {/* Search Box */}
            <div className="max-w-xl mx-auto">
              <div className="relative">
                <input
                  type="text"
                  placeholder="Ne aramak istiyorsunuz?"
                  aria-label="Yardım konularında ara"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="w-full px-6 py-4 pr-12 rounded-xl bg-th-overlay/[0.05] border border-th-border/[0.12] text-th-fg placeholder:text-th-fg-muted focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500/40 transition-all text-lg"
                />
                <Search className="w-5 h-5 text-th-fg-muted absolute right-4 top-1/2 -translate-y-1/2" />
              </div>
            </div>
          </div>
        </AnimatedSection>
      </section>

      {/* Questions */}
      <section className="section-container mb-16">
        <h2 className="text-xl font-display font-extrabold text-th-fg mb-6">Sıkça Sorulan Sorular</h2>
        <div className="space-y-4 max-w-3xl mx-auto">
          {visibleCategories.map((category) => {
            const open = searching || openCategory === category.id
            return (
              <div key={category.id} className="glass-card p-2">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenCategory(open ? null : category.id)}
                  className="flex w-full items-center gap-3 p-4 text-left"
                >
                  <span className="flex-1 text-lg font-display font-bold text-th-fg">{category.title}</span>
                  <span className="rounded-full bg-brand-500/10 px-2.5 py-0.5 text-xs font-bold text-brand-500">{category.items.length}</span>
                  <ChevronRight className={`w-5 h-5 text-th-fg-muted transition-transform ${open ? 'rotate-90' : ''}`} />
                </button>
                {open && (
                  <ul className="px-2 pb-2">
                    {category.items.map((item) => {
                      const shown = openQuestion === item.q
                      return (
                        <li key={item.q} className="border-t border-th-border/[0.08]">
                          <button
                            type="button"
                            aria-expanded={shown}
                            onClick={() => setOpenQuestion(shown ? null : item.q)}
                            className="flex w-full items-center justify-between gap-3 p-3 text-left text-sm font-semibold text-th-fg hover:text-brand-500"
                          >
                            {item.q}
                            <ChevronRight className={`w-4 h-4 flex-shrink-0 text-th-fg-muted transition-transform ${shown ? 'rotate-90' : ''}`} />
                          </button>
                          {shown && <p className="px-3 pb-4 text-sm text-th-fg-sub whitespace-pre-line">{item.a}</p>}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )
          })}
        </div>
        {visibleCategories.length === 0 && (
          <p className="text-center text-th-fg-sub mt-6">
            Aramanızla eşleşen konu bulunamadı. Sorunuzu bize iletebilirsiniz.
          </p>
        )}
      </section>

      {/* Contact CTA */}
      <section className="section-container mb-16">
        <AnimatedSection>
          <div className="glass-card p-8 md:p-12 text-center border-brand-500/20">
            <h2 className="text-2xl font-display font-extrabold text-th-fg mb-4">
              Aradığınızı bulamadınız mı?
            </h2>
            <p className="text-th-fg-sub mb-6">
              Bize Ulaşın sayfasından destek ekibimize mesaj gönderebilirsiniz.
            </p>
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
                  <Icon className="w-8 h-8 text-brand-500 mb-3" />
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
