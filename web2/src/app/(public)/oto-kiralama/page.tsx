'use client'

import { useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import {
  Car,
  MapPin,
  Calendar,
  Shield,
  Clock,
  Search,
  ChevronRight,
  Star,
  Users,
  Fuel,
  Settings2,
  CheckCircle2,
} from '@/components/icons'
import AnimatedSection from '@/components/shared/AnimatedSection'
import { cn } from '@/lib/utils'

const vehicleCategories = [
  {
    title: 'Ekonomik',
    description: 'Bütçe dostu, yakıt tasarruflu araçlar',
    icon: Fuel,
    priceRange: '800 - 1.500 TL/gün',
    example: 'Fiat Egea, Renault Clio',
  },
  {
    title: 'Konfor',
    description: 'Geniş ve konforlu sedanlar',
    icon: Users,
    priceRange: '1.500 - 3.000 TL/gün',
    example: 'Toyota Corolla, VW Passat',
  },
  {
    title: 'SUV',
    description: 'Geniş aile araçları ve araziye uygun',
    icon: Car,
    priceRange: '2.500 - 5.000 TL/gün',
    example: 'Dacia Duster, Hyundai Tucson',
  },
  {
    title: 'Premium',
    description: 'Lüks ve prestijli araçlar',
    icon: Star,
    priceRange: '5.000 - 15.000 TL/gün',
    example: 'BMW 5, Mercedes E',
  },
]

const benefits = [
  {
    icon: Shield,
    title: 'Kasko',
    description: 'Kaskonun fiyata dahil olup olmadığını sorun.',
  },
  {
    icon: Clock,
    title: 'Yol Yardımı',
    description: 'Arıza durumunda arayacağınız numarayı alın.',
  },
  {
    icon: Settings2,
    title: 'Araç Kontrolü',
    description: 'Teslim alırken mevcut hasarları kayda geçirin.',
  },
  {
    icon: CheckCircle2,
    title: 'Rezervasyon',
    description: 'İptal koşullarını kontrol edin.',
  },
]

const steps = [
  { step: '01', title: 'Konum Seç', description: 'Aracı almak istediğiniz konumu belirleyin' },
  { step: '02', title: 'Tarih Belirle', description: 'Kiralama başlangıç ve bitiş tarihlerinizi seçin' },
  { step: '03', title: 'Araç Seç', description: 'Size uygun araç sınıfını ve modeli seçin' },
  { step: '04', title: 'Yola Çık', description: 'Ödemenizi yapın ve aracınızı teslim alın' },
]

const popularLocations = [
  'İstanbul', 'Ankara', 'İzmir', 'Antalya', 'Bursa', 'Trabzon', 'Muğla', 'Adana',
]

export default function OtoKiralamaPage() {
  const [selectedCity, setSelectedCity] = useState('')
  const [pickupDate, setPickupDate] = useState('')
  const [returnDate, setReturnDate] = useState('')

  return (
    <div className="min-h-screen pt-24 pb-16">
      {/* Background glow */}
      <div className="glow-dot w-96 h-96 top-0 left-1/2 -translate-x-1/2 opacity-20" />

      {/* Hero Section */}
      <section className="section-container mb-16">
        <AnimatedSection>
          <div className="text-center mb-12">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-brand-500/10 border border-brand-500/20 mb-6">
              <Car className="w-4 h-4 text-th-fg icon-accent" />
              <span className="text-sm font-semibold text-brand-500">Oto Kiralama</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-display font-extrabold mb-4">
              Araç Kiralama
            </h1>
            <p className="text-th-fg-sub text-lg max-w-2xl mx-auto">
              Aracı teslim alacağınız şehri ve tarihleri seçin.
            </p>
          </div>
        </AnimatedSection>

        {/* Search Card */}
        <AnimatedSection delay={0.1}>
          <div className="glass-card p-6 md:p-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs text-th-fg-sub mb-2 font-medium">Konum</label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-sub pointer-events-none" />
                  <select
                    value={selectedCity}
                    onChange={(e) => setSelectedCity(e.target.value)}
                    className="input-dark pl-9 appearance-none cursor-pointer"
                  >
                    <option value="">Şehir Seçin</option>
                    {popularLocations.map((city) => (
                      <option key={city} value={city}>{city}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-th-fg-sub mb-2 font-medium">Alış Tarihi</label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-sub pointer-events-none" />
                  <input
                    type="date"
                    value={pickupDate}
                    onChange={(e) => setPickupDate(e.target.value)}
                    className="input-dark pl-9"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-th-fg-sub mb-2 font-medium">İade Tarihi</label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-th-fg-sub pointer-events-none" />
                  <input
                    type="date"
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="input-dark pl-9"
                  />
                </div>
              </div>
              <div className="flex items-end">
                <Link
                  href={`/servis-ara?tip=car_rental${selectedCity ? `&konum=${encodeURIComponent(selectedCity)}` : ''}`}
                  className="btn-gold w-full py-3.5 text-sm flex items-center justify-center gap-2"
                >
                  <Search className="w-4 h-4" />
                  Araç Bul
                </Link>
              </div>
            </div>
          </div>
        </AnimatedSection>
      </section>

      {/* Vehicle Categories */}
      <section className="section-container mb-16">
        <AnimatedSection delay={0.15}>
          <div className="text-center mb-10">
            <h2 className="text-2xl md:text-3xl font-display font-extrabold text-th-fg mb-3">
              Araç <span className="text-gold">Sınıfları</span>
            </h2>
            <p className="text-th-fg-sub text-sm max-w-xl mx-auto">
              Araç sınıflarını karşılaştırın.
            </p>
          </div>
        </AnimatedSection>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {vehicleCategories.map((cat, index) => (
            <AnimatedSection key={cat.title} delay={0.2 + index * 0.08}>
              <motion.div
                className="glass-card p-6 h-full"
                whileHover={{ y: -4 }}
                transition={{ duration: 0.2 }}
              >
                <div className="w-12 h-12 flex items-center mb-4">
                  <cat.icon className="w-7 h-7 text-th-fg icon-accent" />
                </div>
                <h3 className="text-lg font-display font-bold text-th-fg mb-1">{cat.title}</h3>
                <p className="text-xs text-th-fg-sub mb-3">{cat.description}</p>
                <p className="text-xs text-th-fg-muted mb-2">{cat.example}</p>
                <span className="badge-gold text-[10px]">{cat.priceRange}</span>
              </motion.div>
            </AnimatedSection>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section className="section-container mb-16">
        <AnimatedSection>
          <div className="text-center mb-10">
            <h2 className="text-2xl md:text-3xl font-display font-extrabold text-th-fg mb-3">
              Nasıl <span className="text-gold">Çalışır</span>?
            </h2>
            <p className="text-th-fg-sub text-sm max-w-xl mx-auto">
              Teslim alacağınız yeri ve tarihleri belirleyin.
            </p>
          </div>
        </AnimatedSection>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {steps.map((item, index) => (
            <AnimatedSection key={item.step} delay={0.1 + index * 0.08}>
              <div className="glass-card p-6 h-full relative">
                <span className="text-4xl font-display font-extrabold text-brand-500/20 absolute top-4 right-4">
                  {item.step}
                </span>
                <h3 className="text-lg font-display font-bold text-th-fg mb-2">{item.title}</h3>
                <p className="text-sm text-th-fg-sub">{item.description}</p>
              </div>
            </AnimatedSection>
          ))}
        </div>
      </section>

      {/* Benefits */}
      <section className="section-container mb-16">
        <AnimatedSection>
          <div className="text-center mb-10">
            <h2 className="text-2xl md:text-3xl font-display font-extrabold text-th-fg mb-3">
              Kiralama Koşulları
            </h2>
            <p className="text-th-fg-sub text-sm max-w-xl mx-auto">
              Rezervasyondan önce firmaya sorun.
            </p>
          </div>
        </AnimatedSection>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {benefits.map((benefit, index) => (
            <AnimatedSection key={benefit.title} delay={0.1 + index * 0.08}>
              <motion.div
                className="glass-card p-6 flex items-start gap-4 h-full"
                whileHover={{ y: -2 }}
                transition={{ duration: 0.2 }}
              >
                <div className="w-12 h-12 flex items-center justify-center shrink-0">
                  <benefit.icon className="w-7 h-7 text-th-fg icon-accent" />
                </div>
                <div>
                  <h3 className="text-base font-display font-bold text-th-fg mb-1">{benefit.title}</h3>
                  <p className="text-sm text-th-fg-sub">{benefit.description}</p>
                </div>
              </motion.div>
            </AnimatedSection>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="section-container">
        <AnimatedSection delay={0.2}>
          <div className="glass-card p-8 md:p-12 text-center">
            <h3 className="text-2xl md:text-3xl font-display font-extrabold text-th-fg mb-4">
              Kiralama Noktaları
            </h3>
            <p className="text-th-fg-sub text-sm max-w-lg mx-auto mb-8">
              Araç ve fiyat bilgisi için firmayla görüşün.
            </p>
            <Link
              href="/servis-ara?tip=car_rental"
              className="btn-gold px-10 py-4 text-sm inline-flex items-center gap-2"
            >
              Kiralama Noktalarını Gör
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </AnimatedSection>
      </section>
    </div>
  )
}
