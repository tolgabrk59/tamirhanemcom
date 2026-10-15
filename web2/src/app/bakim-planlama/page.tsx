'use client'

import { useState } from 'react'
import Link from 'next/link'
import AnimatedSection from '@/components/shared/AnimatedSection'
import ResponsiveRow from '@/components/shared/ResponsiveRow'
import { cn } from '@/lib/utils'
import {
  Calendar,
  Clock,
  DollarSign,
  CheckCircle,
  ChevronRight,
  AlertTriangle,
  Shield,
  TrendingUp,
  Wrench,
  Car,
  Snowflake,
  Sun,
  Leaf,
  CloudRain,
  Search,
  Bell,
  FileText,
} from 'lucide-react'

interface MaintenanceItem {
  km: string
  months: number
  services: string[]
  cost: string
  priority: 'high' | 'medium'
}

interface SeasonalItem {
  season: string
  icon: React.ElementType
  tasks: string[]
}

const maintenanceSchedule: MaintenanceItem[] = [
  {
    km: '5,000',
    months: 6,
    services: ['Motor yağı değişimi', 'Yağ filtresi değişimi', 'Genel kontrol'],
    cost: '600-1,200',
    priority: 'high',
  },
  {
    km: '10,000',
    months: 12,
    services: ['Motor yağı + filtre', 'Hava filtresi', 'Kabin filtresi', 'Fren kontrolü'],
    cost: '800-1,500',
    priority: 'high',
  },
  {
    km: '20,000',
    months: 24,
    services: ['Motor yağı + filtre', 'Tüm filtreler', 'Buji kontrolü', 'Fren balata kontrolü'],
    cost: '1,200-2,000',
    priority: 'high',
  },
  {
    km: '30,000',
    months: 36,
    services: ['Uzun bakım paketi', 'Şanzıman yağı', 'Fren hidroliği', 'Diferansiyel yağı'],
    cost: '2,000-3,500',
    priority: 'medium',
  },
  {
    km: '45,000',
    months: 48,
    services: ['Motor yağı + filtre', 'Triger kayışı kontrolü', 'Fren hidroliği kontrolü', 'Genel kontrol'],
    cost: '1,800-3,000',
    priority: 'medium',
  },
  {
    km: '60,000',
    months: 60,
    services: ['Triger kayışı', 'Su pompası', 'Tüm sıvılar', 'Kapsamlı kontrol'],
    cost: '3,500-6,000',
    priority: 'high',
  },
]

// Tablodaki son kalemden sonraki bakimlar icin periyot (km)
const BEYOND_SCHEDULE_INTERVAL = 10000

const parseKmValue = (value: string): number => parseInt(value.replace(/\D/g, ''))

const seasonalMaintenance: SeasonalItem[] = [
  {
    season: 'İlkbahar',
    icon: Leaf,
    tasks: ['Klima kontrolü', 'Polen filtresi', 'Yağmur suyu kanalları', 'Lastik kontrolü'],
  },
  {
    season: 'Yaz',
    icon: Sun,
    tasks: ['Klima gazı', 'Motor soğutma', 'Akü kontrolü', 'Yaz lastikleri'],
  },
  {
    season: 'Sonbahar',
    icon: CloudRain,
    tasks: ['Silecek kontrolü', 'Sis farları', 'Fren kontrolü', 'Antifriz seviyesi'],
  },
  {
    season: 'Kış',
    icon: Snowflake,
    tasks: ['Kış lastikleri', 'Akü kapasitesi', 'Isıtma sistemi', 'Antifriz yenileme'],
  },
]

const benefits = [
  {
    icon: DollarSign,
    title: 'Maliyet Tasarrufu',
    description: 'Küçük sorunları erken tespit ederek büyük tamirleri önleyin',
  },
  {
    icon: Shield,
    title: 'Güvenlik',
    description: 'Fren, süspansiyon ve diğer kritik sistemleri güvende tutun',
  },
  {
    icon: TrendingUp,
    title: 'Değer Korunumu',
    description: 'Bakımlı araçlar daha yüksek ikinci el değerine sahiptir',
  },
]

export default function BakimPlanlamaPage() {
  const [currentKm, setCurrentKm] = useState('')
  const [yearlyKm, setYearlyKm] = useState('')
  const [lastServiceDate, setLastServiceDate] = useState('')
  const [showPlan, setShowPlan] = useState(false)
  const [email, setEmail] = useState('')

  const handleCreatePlan = () => {
    if (currentKm) {
      setShowPlan(true)
    }
  }

  // TODO: yillik km ve son bakim tarihi hesaba katilmiyor, bakim sikligi tahmini zaman bazli da olmali
  const getNextMaintenance = (): MaintenanceItem | null => {
    if (!currentKm) return null
    const km = parseInt(currentKm.replace(/\D/g, ''))
    if (Number.isNaN(km)) return null

    // Tabloda mevcut km'den KESIN buyuk ilk kalem (esit olan tamamlanmis sayilir)
    const listed = maintenanceSchedule.find((item) => parseKmValue(item.km) > km)
    if (listed) return listed

    // Tablonun son araligi asildi: bir sonraki ust periyot katina yuvarla
    // (km tam katta ise bir sonraki kata gecer)
    const nextKm =
      (Math.floor(km / BEYOND_SCHEDULE_INTERVAL) + 1) * BEYOND_SCHEDULE_INTERVAL
    const templateKm = nextKm % 60000 === 0 ? 60000 : nextKm % 30000 === 0 ? 30000 : 10000
    const template =
      maintenanceSchedule.find((item) => parseKmValue(item.km) === templateKm) ||
      maintenanceSchedule[maintenanceSchedule.length - 1]
    return {
      ...template,
      km: nextKm.toLocaleString('en-US'),
      months: template.months
    }
  }

  const nextMaintenance = getNextMaintenance()

  return (
    <div className="min-h-screen pt-24 pb-16">
      {/* Background glow */}
      <div className="glow-dot w-96 h-96 top-0 left-1/2 -translate-x-1/2 opacity-20" />

      {/* Page Header */}
      <section className="section-container mb-12">
        <AnimatedSection>
          <div className="text-center">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-brand-500/10 border border-brand-500/20 text-brand-500 text-sm font-medium mb-4">
              <Calendar className="w-4 h-4" />
              Bakım Rehberi
            </div>
            <h1 className="text-4xl md:text-5xl font-display font-extrabold mb-4">
              Bakım <span className="text-gold">Planlama</span>
            </h1>
            <p className="text-th-fg-sub text-lg max-w-3xl mx-auto">
              Aracınızın ömrünü uzatın. Kilometre ve yıl bazlı periyodik bakım
              planınızı oluşturun ve yaklaşan bakımları takip edin.
            </p>
          </div>
        </AnimatedSection>
      </section>

      {/* Vehicle Input Section */}
      <section className="section-container mb-12">
        <AnimatedSection delay={0.1}>
          <div className="glass-card p-6 md:p-8">
            <h2 className="text-xl font-display font-bold text-th-fg mb-6 flex items-center gap-2">
              <Car className="w-5 h-5 text-brand-500" />
              Aracınızın Bakım Planı
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              <div>
                <label htmlFor="currentKm" className="block text-sm text-th-fg mb-2 font-medium">
                  Mevcut Kilometre *
                </label>
                <input
                  type="number"
                  id="currentKm"
                  value={currentKm}
                  onChange={(e) => setCurrentKm(e.target.value)}
                  placeholder="Örn: 45000"
                  className="input-dark"
                />
              </div>

              <div>
                <label htmlFor="yearlyKm" className="block text-sm text-th-fg mb-2 font-medium">
                  Yıllık Ortalama KM
                </label>
                <input
                  type="number"
                  id="yearlyKm"
                  value={yearlyKm}
                  onChange={(e) => setYearlyKm(e.target.value)}
                  placeholder="Örn: 15000"
                  className="input-dark"
                />
              </div>

              <div>
                <label htmlFor="lastServiceDate" className="block text-sm text-th-fg mb-2 font-medium">
                  Son Bakım Tarihi
                </label>
                <input
                  type="date"
                  id="lastServiceDate"
                  value={lastServiceDate}
                  onChange={(e) => setLastServiceDate(e.target.value)}
                  className="input-dark cursor-pointer"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={handleCreatePlan}
                  disabled={!currentKm}
                  className="btn-gold w-full py-3 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <FileText className="w-4 h-4" />
                  Plan Oluştur
                </button>
              </div>
            </div>

            {/* Next Maintenance Hint */}
            {showPlan && nextMaintenance && (
              <div className="p-4 rounded-xl bg-brand-500/5 border border-brand-500/15">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-brand-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm text-th-fg font-medium">
                      Sonraki bakım: {nextMaintenance.km} KM veya{' '}
                      {nextMaintenance.months} ay
                    </p>
                    <p className="text-xs text-th-fg-sub mt-1">
                      Tahmini maliyet: {nextMaintenance.cost} TL
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </AnimatedSection>
      </section>

      {/* Maintenance Schedule */}
      <section className="section-container mb-12">
        <AnimatedSection delay={0.15}>
          <div className="text-center mb-8">
            <h2 className="text-2xl md:text-3xl font-display font-extrabold text-th-fg mb-3">
              Standart Bakım <span className="text-gold">Takvimi</span>
            </h2>
          </div>
        </AnimatedSection>

        <ResponsiveRow className="scroll-pl-4 md:scroll-pl-0" gridClassName="md:grid-cols-2" mobileItemClassName="w-[86%]">
          {maintenanceSchedule.map((item, idx) => {
            const itemKm = parseInt(item.km.replace(/\D/g, ''))
            const currentKmNum = currentKm
              ? parseInt(currentKm.replace(/\D/g, ''))
              : 0
            const isPast = showPlan && currentKmNum >= itemKm
            // Tamamlandi ve Siradaki asla cakismaz: gecmis kalem 'Siradaki' olamaz
            const isNext =
              showPlan &&
              !isPast &&
              !!nextMaintenance &&
              itemKm === parseKmValue(nextMaintenance.km)

            return (
              <AnimatedSection key={idx} delay={0.2 + idx * 0.05}>
                <div
                  className={cn(
                    'glass-card p-6 h-full transition-all duration-300',
                    isNext && 'border-brand-500/30 shadow-glow-sm',
                    isPast && 'opacity-60'
                  )}
                >
                  <div className="flex flex-col justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-3 mb-3">
                        <span
                          className={cn(
                            'px-4 py-2 rounded-xl font-display font-bold text-sm border',
                            item.priority === 'high'
                              ? 'bg-red-500/10 text-red-400 border-red-500/20'
                              : 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20'
                          )}
                        >
                          {item.km} KM
                        </span>
                        <span className="text-th-fg-sub text-sm flex items-center gap-1">
                          <Clock className="w-4 h-4" />
                          veya {item.months} ay
                        </span>
                        {isNext && (
                          <span className="text-xs px-2.5 py-1 rounded-full bg-brand-500/10 border border-brand-500/20 text-brand-500 font-semibold">
                            Sıradaki Bakım
                          </span>
                        )}
                        {isPast && (
                          <span className="text-xs px-2.5 py-1 rounded-full bg-green-500/10 border border-green-500/20 text-green-400 font-semibold">
                            Tamamlandı
                          </span>
                        )}
                      </div>

                      <div className="grid sm:grid-cols-2 gap-4">
                        <div>
                          <h3 className="text-sm font-display font-bold text-th-fg mb-2">
                            Yapılacak İşlemler:
                          </h3>
                          <ul className="space-y-1.5">
                            {item.services.map((service, sidx) => (
                              <li
                                key={sidx}
                                className="flex items-start gap-2 text-sm text-th-fg-sub"
                              >
                                <CheckCircle className="w-4 h-4 text-green-400 mt-0.5 flex-shrink-0" />
                                {service}
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div>
                          <h3 className="text-sm font-display font-bold text-th-fg mb-2">
                            Tahmini Maliyet:
                          </h3>
                          <p className="text-2xl font-display font-bold text-gold">
                            {item.cost} TL
                          </p>
                          <p className="text-xs text-th-fg-muted mt-1">
                            * Araç modeline göre değişebilir
                          </p>
                        </div>
                      </div>
                    </div>

                    <div>
                      <Link
                        href="/randevu"
                        className="btn-gold px-6 py-3 text-sm whitespace-nowrap"
                      >
                        Randevu Al
                        <ChevronRight className="w-4 h-4" />
                      </Link>
                    </div>
                  </div>
                </div>
              </AnimatedSection>
            )
          })}
        </ResponsiveRow>
      </section>

      {/* Seasonal Maintenance */}
      <section className="section-container mb-12">
        <AnimatedSection delay={0.1}>
          <div className="text-center mb-8">
            <h2 className="text-2xl md:text-3xl font-display font-extrabold text-th-fg mb-3">
              Mevsimsel Bakım <span className="text-gold">Kontrolleri</span>
            </h2>
          </div>
        </AnimatedSection>

        <ResponsiveRow className="scroll-pl-4 md:scroll-pl-0" gridClassName="md:grid-cols-2 lg:grid-cols-4" mobileItemClassName="w-[78%]" gapClassName="gap-4 md:gap-6">
          {seasonalMaintenance.map((season, idx) => (
            <AnimatedSection key={season.season} delay={0.15 + idx * 0.08}>
              <div className="glass-card p-6 text-center h-full hover:-translate-y-1 hover:shadow-glow-sm transition-all duration-300">
                <div className="w-14 h-14 rounded-2xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center mx-auto mb-4">
                  <season.icon className="w-7 h-7 text-brand-500" />
                </div>
                <h3 className="text-lg font-display font-bold text-th-fg mb-4">
                  {season.season}
                </h3>
                <ul className="space-y-2 text-left">
                  {season.tasks.map((task, tidx) => (
                    <li
                      key={tidx}
                      className="flex items-start gap-2 text-sm text-th-fg-sub"
                    >
                      <CheckCircle className="w-4 h-4 text-green-400 mt-0.5 flex-shrink-0" />
                      {task}
                    </li>
                  ))}
                </ul>
              </div>
            </AnimatedSection>
          ))}
        </ResponsiveRow>
      </section>

      {/* Benefits */}
      <section className="section-container mb-12">
        <AnimatedSection delay={0.1}>
          <div className="text-center mb-8">
            <h2 className="text-2xl md:text-3xl font-display font-extrabold text-th-fg mb-3">
              Düzenli Bakımın <span className="text-gold">Faydaları</span>
            </h2>
          </div>
        </AnimatedSection>

        <ResponsiveRow className="scroll-pl-4 md:scroll-pl-0" gridClassName="md:grid-cols-3" mobileItemClassName="w-[78%]" gapClassName="gap-4 md:gap-6">
          {benefits.map((benefit, idx) => (
            <AnimatedSection key={benefit.title} delay={0.15 + idx * 0.08}>
              <div className="glass-card p-6 text-center h-full hover:-translate-y-1 hover:shadow-glow-sm transition-all duration-300">
                <div className="w-14 h-14 rounded-2xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center mx-auto mb-4">
                  <benefit.icon className="w-7 h-7 text-brand-500" />
                </div>
                <h3 className="text-lg font-display font-bold text-th-fg mb-2">
                  {benefit.title}
                </h3>
                <p className="text-sm text-th-fg-sub">{benefit.description}</p>
              </div>
            </AnimatedSection>
          ))}
        </ResponsiveRow>
      </section>

      {/* Reminder CTA */}
      <section className="section-container mb-12">
        <AnimatedSection delay={0.2}>
          <div className="glass-card p-8 md:p-12 text-center">
            <Bell className="w-10 h-10 text-brand-500 mx-auto mb-4" />
            <h3 className="text-2xl font-display font-extrabold text-th-fg mb-4">
              Bakım Hatırlatıcısı
            </h3>
            <p className="text-th-fg-sub mb-6 max-w-lg mx-auto">
              Kilometre ve tarih bazlı hatırlatıcılarla bakımlarınızı asla kaçırmayın.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center max-w-md mx-auto">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-label="E-posta adresiniz"
                placeholder="E-posta adresiniz"
                className="input-dark flex-1"
              />
              <button type="button" disabled title="Yakında aktif olacak" className="btn-gold px-8 py-3 text-sm whitespace-nowrap opacity-50 cursor-not-allowed">
                Kayıt Ol
              </button>
            </div>
          </div>
        </AnimatedSection>
      </section>

      {/* Final CTA */}
      <section className="section-container">
        <AnimatedSection delay={0.25}>
          <div className="glass-card p-8 text-center">
            <h3 className="text-2xl font-display font-extrabold text-th-fg mb-4">
              Bakım zamanı geldi mi?
            </h3>
            <p className="text-th-fg-sub mb-6 max-w-lg mx-auto">
              En yakın servisi bulun ve bakım için randevu alın.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/servis-ara"
                className="btn-gold px-8 py-3 text-sm inline-flex items-center justify-center gap-2"
              >
                <Search className="w-5 h-5" />
                Servisleri İncele
              </Link>
              <Link
                href="/randevu"
                className="px-8 py-3 rounded-xl border border-brand-500/20 text-brand-500 font-semibold text-sm hover:bg-brand-500/10 transition-all inline-flex items-center justify-center gap-2"
              >
                <Calendar className="w-5 h-5" />
                Randevu Al
              </Link>
            </div>
          </div>
        </AnimatedSection>
      </section>
    </div>
  )
}
