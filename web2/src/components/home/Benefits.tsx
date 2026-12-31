'use client'

import {
  User, Building2, ShieldCheck, BarChart3,
  FileText, PhoneCall, CreditCard, CalendarCheck,
  Receipt, Users,
} from '@/components/icons'
import type { LucideIcon } from '@/components/icons'
import Link from 'next/link'
import HomeSection from './HomeSection'
import { cn } from '@/lib/utils'

/** Header'daki giriş/kayıt modalını kayıt sekmesiyle açar. */
const openRegisterModal = () =>
  window.dispatchEvent(new CustomEvent('open-login-modal', { detail: { tab: 'register' } }))

/** Hizmet sağlayıcı başvuru sayfası (SSS ve Yardım sayfalarıyla aynı adres). */
const PROVIDER_APPLY_HREF = 'https://app.tamirhanem.com/register.html'

interface BenefitItem {
  icon: LucideIcon
  title: string
  desc: string
}

const OWNER_BENEFITS: BenefitItem[] = [
  { icon: CreditCard, title: 'Güvenli Ödeme Sistemi', desc: 'Paranız işlem tamamlanana kadar güvende' },
  { icon: BarChart3, title: 'Fiyat Karşılaştırma', desc: 'Birden fazla servisten teklif alın' },
  { icon: FileText, title: 'Dijital Bakım Karnesi', desc: 'Tüm servis geçmişiniz kayıt altında' },
  { icon: PhoneCall, title: '7/24 Yol Yardım', desc: 'Acil durumlarda anında destek' },
]

const SERVICE_BENEFITS: BenefitItem[] = [
  { icon: Users, title: 'Yeni Müşteriler', desc: 'Bölgenizdeki araç sahiplerine ulaşın' },
  { icon: CalendarCheck, title: 'Dijital Randevu Sistemi', desc: 'Online randevu yönetimi' },
  { icon: Receipt, title: 'Hızlı Tahsilat', desc: 'Güvenli ödeme altyapısı' },
  { icon: ShieldCheck, title: 'Ücretsiz Kayıt', desc: 'Başlangıç ücreti yok' },
]

function BenefitColumn({
  icon: HeaderIcon,
  title,
  benefits,
  ctaLabel,
  ctaHref,
  onCta,
  ctaVariant,
}: {
  icon: LucideIcon
  title: string
  benefits: BenefitItem[]
  ctaLabel: string
  ctaHref?: string
  onCta?: () => void
  ctaVariant: 'primary' | 'secondary'
}) {
  const ctaClass = cn(
    'block w-full text-center py-3.5 rounded-xl font-bold text-sm transition-all duration-300',
    ctaVariant === 'primary'
      ? 'bg-brand-500 text-mobile-text hover:underline'
      : 'bg-mobile-text text-white hover:underline'
  )
  return (
    <div className="flex h-full flex-col rounded-3xl border border-th-border/10 bg-white p-5 shadow-sm dark:bg-th-bg-alt sm:p-7">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <div className="grid size-12 place-items-center rounded-2xl bg-brand-500 text-mobile-text">
          <HeaderIcon className="size-6" />
        </div>
        <h3 className="font-display text-xl md:text-2xl font-bold text-th-fg">{title}</h3>
      </div>

      {/* Items */}
      <div className="flex-1 divide-y divide-th-border/10">
        {benefits.map((item) => {
          const Icon = item.icon
          return (
            <div key={item.title} className="flex items-start gap-3 py-3">
              <div className="w-8 h-8 flex items-center justify-center flex-shrink-0 mt-0.5">
                <Icon className="size-5 text-th-fg" />
              </div>
              <div>
                <p className="font-semibold text-th-fg">{item.title}</p>
                <p className="text-sm text-th-fg-sub">{item.desc}</p>
              </div>
            </div>
          )
        })}
      </div>

      {/* CTA */}
      <div className="mt-4">
        {onCta ? (
          <button type="button" onClick={onCta} className={ctaClass}>
            {ctaLabel}
          </button>
        ) : (
          <Link href={ctaHref ?? '/'} className={ctaClass} target={ctaHref?.startsWith('http') ? '_blank' : undefined} rel={ctaHref?.startsWith('http') ? 'noopener noreferrer' : undefined}>
            {ctaLabel}
          </Link>
        )}
      </div>
    </div>
  )
}

export default function Benefits() {
  return (
    <HomeSection title="TamirHanem’e katılın">
      <div className="grid gap-4 md:grid-cols-2 lg:gap-6">
        <BenefitColumn
          icon={User}
          title="Araç sahipleri"
          benefits={OWNER_BENEFITS}
          ctaLabel="Ücretsiz kayıt ol"
          onCta={openRegisterModal}
          ctaVariant="primary"
        />
        <BenefitColumn
          icon={Building2}
          title="Servis işletmeleri"
          benefits={SERVICE_BENEFITS}
          ctaLabel="İşletme başvurusu"
          ctaHref={PROVIDER_APPLY_HREF}
          ctaVariant="secondary"
        />
      </div>
    </HomeSection>
  )
}
