'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import {
  Search,
  Cog,
  Disc,
  Gauge,
  Zap,
  Thermometer,
  Settings,
  Wind,
  Fuel,
  CheckCircle,
  DollarSign,
  Info,
  Mail,
  MapPin,
} from '@/components/icons'
import AnimatedSection from '@/components/shared/AnimatedSection'
import { cn } from '@/lib/utils'
import Link from 'next/link'
import ResponsiveRow from '@/components/shared/ResponsiveRow'
import { includesTr } from '@/lib/tr-text'

const categories = [
  {
    name: 'Motor Parçaları',
    icon: Cog,
    parts: ['Yağ Filtresi', 'Hava Filtresi', 'Buji', 'Triger Kayışı', 'V Kayışı', 'Motor Yağı'],
    href: '/arac/ansiklopedi/motor-sistemi',
  },
  {
    name: 'Fren Sistemi',
    icon: Disc,
    parts: ['Balata', 'Disk', 'Kampana', 'Fren Hidroliği', 'ABS Sensörü'],
    href: '/arac/ansiklopedi/fren-sistemi',
  },
  {
    name: 'Süspansiyon',
    icon: Gauge,
    parts: ['Amortisör', 'Helezon Yay', 'Rotil', 'Rot Kolu', 'Viraj Denge Çubuğu'],
    href: '/arac/ansiklopedi/suspansiyon-sistemi',
  },
  {
    name: 'Elektrik & Aydınlatma',
    icon: Zap,
    parts: ['Akü', 'Alternatör', 'Marş Motoru', 'Far Ampulü', 'Stop Lambası'],
    href: '/arac/ansiklopedi/elektrik-sistemi',
  },
  {
    name: 'Soğutma Sistemi',
    icon: Thermometer,
    parts: ['Radyatör', 'Termostat', 'Su Pompası', 'Antifriz', 'Fan Kayışı'],
    href: '/arac/ansiklopedi/sogutma-sistemi',
  },
  {
    name: 'Şanzıman & Debriyaj',
    icon: Settings,
    parts: ['Debriyaj Seti', 'Şanzıman Yağı', 'Kardan Mili', 'Diferansiyel'],
    href: '/arac/ansiklopedi/iletim-sistemi',
  },
  {
    name: 'Egzoz Sistemi',
    icon: Wind,
    parts: ['Katalitik Konvertör', 'Egzoz Susturucusu', 'Lambda Sensörü', 'Egzoz Borusu'],
    href: '/arac/ansiklopedi/egzoz-sistemi',
  },
  {
    name: 'Yakıt Sistemi',
    icon: Fuel,
    parts: ['Yakıt Pompası', 'Yakıt Filtresi', 'Enjektör', 'Yakıt Deposu'],
    href: '/arac/ansiklopedi/yakit-sistemi',
  },
]

const popularParts = [
  { name: 'Yağ Filtresi', avgCost: '50-150 TL', lifespan: '10.000 km', difficulty: 'Kolay' as const },
  { name: 'Fren Balatası', avgCost: '200-600 TL', lifespan: '40.000 km', difficulty: 'Orta' as const },
  { name: 'Akü', avgCost: '800-2.000 TL', lifespan: '3-5 yıl', difficulty: 'Kolay' as const },
  { name: 'Triger Kayışı', avgCost: '500-1.500 TL', lifespan: '60.000 km', difficulty: 'Zor' as const },
  { name: 'Amortisör', avgCost: '400-1.200 TL', lifespan: '80.000 km', difficulty: 'Orta' as const },
  { name: 'Buji', avgCost: '50-200 TL', lifespan: '30.000 km', difficulty: 'Kolay' as const },
]

const stats = [
  { value: '500+', label: 'Parça Bilgisi', sub: 'Detaylı açıklamalar' },
  { value: '50+', label: 'Marka Kapsamı', sub: 'Tüm popüler markalar' },
  { value: 'Güncel', label: 'Fiyat Bilgileri', sub: '2026 piyasa fiyatları' },
]

export default function YedekParcaPage() {
  const [searchQuery, setSearchQuery] = useState('')

  const filteredCategories = categories.filter(
    (c) => includesTr(c.name, searchQuery) || c.parts.some((part) => includesTr(part, searchQuery))
  )

  return (
    <div className="min-h-screen pt-24 pb-16">
      {/* Background glow */}
      <div className="glow-dot w-96 h-96 top-0 left-1/2 -translate-x-1/2 opacity-20" />

      {/* Page Header */}
      <section className="section-container mb-12">
        <AnimatedSection>
          <div className="text-center">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-brand-500/10 border border-brand-500/20 mb-6">
              <Cog className="w-4 h-4 text-brand-500" />
              <span className="text-sm font-semibold text-brand-500">Kapsamlı Parça Bilgisi</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-display font-extrabold mb-4">
              Yedek Parça <span className="text-gold">Kütüphanesi</span>
            </h1>
            <p className="text-th-fg-sub text-lg max-w-2xl mx-auto mb-8">
              Aracınızdaki her parçayı tanıyın. Ömrü, maliyeti ve değişim zamanı hakkında bilgi edinin.
            </p>

            {/* Search */}
            <div className="max-w-2xl mx-auto">
              <form className="relative" role="search" onSubmit={event => {
                event.preventDefault()
                document.getElementById('parca-sonuclari')?.focus()
              }}>
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-th-fg-sub" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Hangi parçayı arıyorsunuz? (Örn: Balata, Akü, Filtre)"
                  aria-label="Parça ara"
                  className="input-dark pl-12 pr-24 text-base py-4"
                />
                <button type="submit" className="absolute right-2 top-1/2 -translate-y-1/2 btn-gold px-5 py-2.5 text-xs">
                  <Search className="w-4 h-4" />
                  Ara
                </button>
              </form>
            </div>
          </div>
        </AnimatedSection>
      </section>

      {/* Categories Grid */}
      <section id="parca-sonuclari" tabIndex={-1} aria-label="Parça arama sonuçları" className="section-container mb-16 scroll-mt-20">
        <AnimatedSection delay={0.1}>
          <h2 className="text-2xl font-display font-bold text-th-fg mb-8 text-center">
            Kategoriye Göre <span className="text-gold">Keşfet</span>
          </h2>
        </AnimatedSection>
        {filteredCategories.length === 0 ? (
          <div className="glass-card p-10 text-center">
            <p className="text-th-fg font-semibold mb-1">Sonuç bulunamadı</p>
            <p className="text-th-fg-sub text-sm">&quot;{searchQuery}&quot; için eşleşen bir parça veya kategori yok.</p>
          </div>
        ) : (
          <>
            {/* Mobilde yatay kaydırma, geniş ekranda grid */}
            <ResponsiveRow gridClassName="md:grid-cols-2 lg:grid-cols-4" mobileItemClassName="w-[78%]" gapClassName="gap-4 md:gap-6">
              {filteredCategories.map((category, index) => (
            <AnimatedSection key={category.name} delay={0.12 + index * 0.05} className="h-full">
              <Link href={category.href} className="block h-full">
                <motion.div
                  className="glass-card p-6 h-full group cursor-pointer"
                  whileHover={{ y: -4 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="w-14 h-14 rounded-2xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center mb-4 group-hover:bg-brand-500/20 transition-colors">
                    <category.icon className="w-7 h-7 text-brand-500" />
                  </div>
                  <h3 className="text-lg font-display font-bold text-th-fg mb-3 group-hover:text-brand-500 transition-colors">
                    {category.name}
                  </h3>
                  <ul className="space-y-2">
                    {category.parts.slice(0, 4).map((part) => (
                      <li key={part} className="text-xs text-th-fg-sub flex items-center gap-2">
                        <span className="w-1.5 h-1.5 bg-brand-500 rounded-full shrink-0" />
                        {part}
                      </li>
                    ))}
                    {category.parts.length > 4 && (
                      <li className="text-xs text-brand-500 font-medium">
                        +{category.parts.length - 4} tane daha
                      </li>
                    )}
                  </ul>
                </motion.div>
              </Link>
            </AnimatedSection>
              ))}
            </ResponsiveRow>
          </>
        )}
      </section>

      {/* Popular Parts */}
      <section className="section-container mb-16">
        <AnimatedSection delay={0.1}>
          <div className="text-center mb-10">
            <h2 className="text-2xl font-display font-bold text-th-fg mb-3">
              En Çok Aranan <span className="text-gold">Parçalar</span>
            </h2>
            <p className="text-th-fg-sub text-sm">
              Araç sahiplerinin en sık değiştirdiği parçalar ve ortalama maliyetleri
            </p>
          </div>
        </AnimatedSection>

        <ResponsiveRow gridClassName="md:grid-cols-2 lg:grid-cols-3" mobileItemClassName="w-[78%]" gapClassName="gap-4 md:gap-6">
          {popularParts.map((part, index) => (
            <AnimatedSection key={part.name} delay={0.15 + index * 0.05} className="h-full">
              <motion.div
                className="glass-card p-6 group h-full"
                whileHover={{ y: -4 }}
                transition={{ duration: 0.2 }}
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="w-12 h-12 rounded-xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center group-hover:bg-brand-500/20 transition-colors">
                    <Cog className="w-6 h-6 text-brand-500" />
                  </div>
                  <span
                    className={cn(
                      'text-xs px-3 py-1 rounded-full font-semibold',
                      part.difficulty === 'Kolay'
                        ? 'bg-green-500/15 text-green-400 border border-green-500/20'
                        : part.difficulty === 'Orta'
                          ? 'bg-yellow-500/15 text-yellow-400 border border-yellow-500/20'
                          : 'bg-red-500/15 text-red-400 border border-red-500/20'
                    )}
                  >
                    {part.difficulty}
                  </span>
                </div>
                <h3 className="text-lg font-display font-bold text-th-fg mb-4 group-hover:text-brand-500 transition-colors">
                  {part.name}
                </h3>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-th-fg-sub">Ortalama Maliyet</span>
                    <span className="text-base font-display font-bold text-gold">{part.avgCost}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-th-fg-sub">Ortalama Ömür</span>
                    <span className="text-sm font-semibold text-th-fg">{part.lifespan}</span>
                  </div>
                </div>
              </motion.div>
            </AnimatedSection>
          ))}
        </ResponsiveRow>
      </section>

      {/* Stats */}
      <section className="section-container mb-16">
        <AnimatedSection delay={0.1}>
          <div className="glass-card p-5 md:p-12">
            <div className="grid grid-cols-3 gap-3 md:gap-8 text-center">
              {stats.map((stat, index) => (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.1 }}
                  className="group"
                >
                  <div className="text-2xl sm:text-4xl md:text-5xl font-display font-extrabold text-gold mb-2 group-hover:scale-110 transition-transform">
                    {stat.value}
                  </div>
                  <p className="text-th-fg font-semibold text-sm md:text-lg">{stat.label}</p>
                  <p className="text-th-fg-muted text-xs md:text-sm mt-1">{stat.sub}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </AnimatedSection>
      </section>

      {/* Features */}
      <section className="section-container mb-16">
        <AnimatedSection delay={0.1}>
          <div className="text-center mb-10">
            <h2 className="text-2xl font-display font-bold text-th-fg mb-3">
              Neden TamirHanem <span className="text-gold">Yedek Parça Kütüphanesi?</span>
            </h2>
            <p className="text-th-fg-sub text-sm">
              Aracınız için doğru parçayı bulmak artık çok daha kolay
            </p>
          </div>
        </AnimatedSection>

        <ResponsiveRow gridClassName="md:grid-cols-3" mobileItemClassName="w-[80%]" gapClassName="gap-4 md:gap-6">
          {[
            {
              icon: CheckCircle,
              title: 'Doğrulanmış Bilgiler',
              description: 'Tüm parça bilgileri uzman mekanikler tarafından doğrulanmıştır',
            },
            {
              icon: DollarSign,
              title: 'Güncel Fiyatlar',
              description: 'Piyasa fiyatları düzenli olarak güncellenir',
            },
            {
              icon: Info,
              title: 'Detaylı Açıklamalar',
              description: 'Her parçanın işlevi ve değişim zamanı hakkında bilgi',
            },
          ].map((feature, index) => (
            <AnimatedSection key={feature.title} delay={0.15 + index * 0.1} className="h-full">
              <motion.div
                className="glass-card p-6 h-full"
                whileHover={{ y: -4 }}
                transition={{ duration: 0.2 }}
              >
                <div className="w-12 h-12 rounded-xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center mb-4">
                  <feature.icon className="w-6 h-6 text-brand-500" />
                </div>
                <h3 className="text-lg font-display font-bold text-th-fg mb-2">{feature.title}</h3>
                <p className="text-sm text-th-fg-sub">{feature.description}</p>
              </motion.div>
            </AnimatedSection>
          ))}
        </ResponsiveRow>
      </section>

      {/* CTA */}
      <section className="section-container">
        <AnimatedSection delay={0.2}>
          <div className="glass-card p-8 md:p-12 text-center">
            <h2 className="text-2xl md:text-3xl font-display font-extrabold text-th-fg mb-4">
              Aradığınız Parçayı <span className="text-gold">Bulamadınız mı?</span>
            </h2>
            <p className="text-th-fg-sub text-base mb-8 max-w-xl mx-auto">
              Uzman ekibimize sorun, size yardımcı olalım. 7/24 destek hattımız hizmetinizde.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link href="/iletisim" className="btn-gold px-8 py-3 text-sm inline-flex items-center gap-2">
                <Mail className="w-4 h-4" />
                Bize Ulaşın
              </Link>
              <Link
                href="/servis-ara"
                className="px-8 py-3 rounded-xl border border-th-border/20 bg-th-overlay/[0.05] text-th-fg hover:bg-th-overlay/[0.08] transition-all text-sm font-semibold inline-flex items-center gap-2"
              >
                <MapPin className="w-4 h-4" />
                Servis Bul
              </Link>
            </div>
          </div>
        </AnimatedSection>
      </section>
    </div>
  )
}
