'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Search,
  Wrench,
  Disc,
  Lightbulb,
  Cog,
  Car,
  Snowflake,
  Wind,
  HelpCircle,
  ArrowRight,
  MessageCircle,
} from '@/components/icons'
import AnimatedSection from '@/components/shared/AnimatedSection'
import ResponsiveRow from '@/components/shared/ResponsiveRow'
import { includesTr } from '@/lib/tr-text'
import { cn } from '@/lib/utils'
import PublicPageHeader, { Mark } from '@/components/shared/PublicPageHeader'

const categories = [
  { id: 'motor', name: 'Motor Sorunları', icon: Wrench },
  { id: 'fren', name: 'Fren Sistemi', icon: Disc },
  { id: 'elektrik', name: 'Elektrik', icon: Lightbulb },
  { id: 'sanziman', name: 'Şanzıman', icon: Cog },
  { id: 'suspansiyon', name: 'Süspansiyon', icon: Car },
  { id: 'klima', name: 'Klima & Isıtma', icon: Snowflake },
  { id: 'egzoz', name: 'Egzoz Sistemi', icon: Wind },
  { id: 'diger', name: 'Diğer', icon: HelpCircle },
]

const commonSymptoms = [
  { symptom: 'Motor Check Lambası Yanıyor', category: 'motor', severity: 'high' as const, link: '/obd' },
  { symptom: 'Araç Sarsılıyor', category: 'motor', severity: 'medium' as const, link: '/arac' },
  { symptom: 'Fren Sesi Geliyor', category: 'fren', severity: 'high' as const, link: '/arac' },
  { symptom: 'Direksiyon Titriyor', category: 'suspansiyon', severity: 'medium' as const, link: '/arac' },
  { symptom: 'Klima Soğutmuyor', category: 'klima', severity: 'low' as const, link: '/arac' },
  { symptom: 'Vites Geçmiyor', category: 'sanziman', severity: 'high' as const, link: '/arac' },
  { symptom: 'Farlar Yanmıyor', category: 'elektrik', severity: 'medium' as const, link: '/arac' },
  { symptom: 'Egzozdan Duman Çıkıyor', category: 'egzoz', severity: 'high' as const, link: '/arac' },
  { symptom: 'Akü Şarj Olmuyor', category: 'elektrik', severity: 'high' as const, link: '/obd' },
  { symptom: 'Motor Sesi Artıyor', category: 'motor', severity: 'medium' as const, link: '/arac' },
  { symptom: 'Süspansiyon Gıcırdıyor', category: 'suspansiyon', severity: 'low' as const, link: '/arac' },
  { symptom: 'Şanzıman Sarsıntısı', category: 'sanziman', severity: 'medium' as const, link: '/arac' },
]

const severityConfig = {
  high: { label: 'Acil', bg: 'bg-red-500/15 text-red-400 border border-red-500/20' },
  medium: { label: 'Orta', bg: 'bg-yellow-500/15 text-yellow-400 border border-yellow-500/20' },
  low: { label: 'Düşük', bg: 'bg-green-500/15 text-green-400 border border-green-500/20' },
}

export default function BelirtilerPage() {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')

  const filteredSymptoms = searchQuery
    ? commonSymptoms.filter((s) => includesTr(s.symptom, searchQuery))
    : selectedCategory
      ? commonSymptoms.filter((s) => s.category === selectedCategory)
      : commonSymptoms

  return (
    <div className="pb-16">

      {/* Page Header */}
      <section className="section-container mb-12">
        <PublicPageHeader
          eyebrow="Belirti Rehberi"
          title={<>Araç Belirtileri <Mark>Rehberi</Mark></>}
          description="Aracınızda gözlemlediğiniz belirtileri seçin, olası arızaları ve çözüm önerilerini öğrenin.">
          <div className="max-w-xl">
            <div className="glass-card p-2">
              <div className="relative flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-th-fg-sub" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value)
                      if (e.target.value) setSelectedCategory(null)
                    }}
                    placeholder="Belirti ara... (motor sesi, titreme, duman)"
                    className="input-dark pl-12 text-base py-3.5"
                  />
                </div>
              </div>
            </div>
          </div>
        </PublicPageHeader>
      </section>

      {/* Categories */}
      <section className="section-container mb-12">
        <AnimatedSection delay={0.1}>
          <h2 className="text-2xl md:text-3xl font-display font-extrabold tracking-[-0.02em] text-th-fg mb-6">
            Kategoriye Göre Ara
          </h2>
          <ResponsiveRow className="scroll-pl-4 md:scroll-pl-0" gridClassName="md:grid-cols-4 lg:grid-cols-8" mobileItemClassName="w-[30%]" gapClassName="gap-3">
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => {
                  setSelectedCategory(selectedCategory === cat.id ? null : cat.id)
                  setSearchQuery('')
                }}
                className={cn(
                  'glass-card p-4 text-center transition-all duration-300 hover:-translate-y-0.5',
                  selectedCategory === cat.id && 'border-brand-500/40 shadow-glow-sm bg-brand-500/5'
                )}
              >
                <div className="grid shrink-0 place-items-center size-10 rounded-xl bg-brand-500 text-mobile-text mx-auto mb-2">
                  <cat.icon className="size-7" />
                </div>
                <div className="text-xs font-medium text-th-fg-sub">{cat.name}</div>
              </button>
            ))}
          </ResponsiveRow>
        </AnimatedSection>
      </section>

      {/* Symptoms List */}
      <section className="section-container mb-16">
        <AnimatedSection delay={0.15}>
          <h2 className="text-xl font-display font-bold text-th-fg mb-6">
            {searchQuery
              ? `"${searchQuery}" için sonuçlar`
              : selectedCategory
                ? categories.find((c) => c.id === selectedCategory)?.name + ' Belirtileri'
                : 'Yaygın Belirtiler'}
          </h2>

          {filteredSymptoms.length === 0 ? (
            <div className="glass-card p-12 text-center">
              <Search className="w-16 h-16 text-th-fg-muted mx-auto mb-4" />
              <p className="text-th-fg-sub text-sm">Bu kriterlere uygun belirti bulunamadı.</p>
            </div>
          ) : (
            <ResponsiveRow className="scroll-pl-4 md:scroll-pl-0" gridClassName="md:grid-cols-2 lg:grid-cols-3" mobileItemClassName="w-[78%]">
              {filteredSymptoms.map((symptom, idx) => {
                const cat = categories.find((c) => c.id === symptom.category)
                const sev = severityConfig[symptom.severity]
                return (
                  <Link
                    key={idx}
                    href={symptom.link}
                    className="glass-card p-5 h-full block hover:-translate-y-1 hover:shadow-glow-sm transition-all duration-300 group"
                  >
                    <div className="flex items-start justify-between mb-3">
                      {cat && (
                        <div className="grid shrink-0 place-items-center size-10 rounded-xl bg-brand-500 text-mobile-text">
                          <cat.icon className="size-7" />
                        </div>
                      )}
                      <span className={cn('px-3 py-1 rounded-full text-[10px] font-bold', sev.bg)}>
                        {sev.label}
                      </span>
                    </div>
                    <h3 className="text-base font-display font-bold text-th-fg mb-1 group-hover:text-brand-500 transition-colors">
                      {symptom.symptom}
                    </h3>
                    <p className="text-th-fg-muted text-xs mb-3">
                      {cat?.name}
                    </p>
                    <div className="flex items-center text-th-fg font-medium text-xs">
                      Detayları Gör
                      <ArrowRight className="w-3 h-3 ml-1 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </Link>
                )
              })}
            </ResponsiveRow>
          )}
        </AnimatedSection>
      </section>

      {/* CTA */}
      <section className="section-container">
        <AnimatedSection delay={0.2}>
          <div className="glass-card p-8 md:p-12 text-center">
            <MessageCircle className="w-10 h-10 text-th-fg icon-accent mx-auto mb-4" />
            <h3 className="text-2xl font-display font-extrabold text-th-fg mb-3">
              Belirtinizi Bulamadınız mı?
            </h3>
            <p className="text-th-fg-sub text-sm mb-6 max-w-lg mx-auto">
              AI destekli arıza tespit sistemimizi kullanarak aracınızın sorununu teşhis edin.
            </p>
            <Link href="/arac" className="btn-gold px-8 py-3 text-sm inline-flex">
              AI Arıza Tespiti
              <ArrowRight className="w-4 h-4 ml-2" />
            </Link>
          </div>
        </AnimatedSection>
      </section>
    </div>
  )
}
