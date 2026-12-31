'use client'

import { useState } from 'react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { ChevronDown, ArrowRight, MessageSquare } from '@/components/icons'
import PublicPageHeader, { Mark } from '@/components/shared/PublicPageHeader'

interface FAQItem {
  question: string
  answer: string
  category: string
}

const faqItems: FAQItem[] = [
  {
    category: 'genel',
    question: 'TamirHanem nedir?',
    answer:
      'TamirHanem’de servis arayabilir, fiyatları karşılaştırabilir ve arıza kodlarını sorgulayabilirsiniz.',
  },
  {
    category: 'genel',
    question: "TamirHanem'i kullanmak ücretli mi?",
    answer:
      'Hayır. TamirHanem’i kullanmak ücretsizdir.',
  },
  {
    category: 'genel',
    question: 'Hangi şehirlerde hizmet veriyorsunuz?',
    answer:
      'Şu anda Tekirdağ’ın Çorlu ilçesinde hizmet veriyoruz.',
  },
  {
    category: 'servisler',
    question: 'Servislerin güvenilirliğini nasıl sağlıyorsunuz?',
    answer:
      'Servis profilinde müşteri yorumlarını ve puanları görebilirsiniz.',
  },
  {
    category: 'servisler',
    question: 'Servis olarak nasıl kayıt olabilirim?',
    answer:
      'app.tamirhanem.com/register.html adresinden başvurun. Başvurunuzu inceleyip size dönüş yapacağız.',
  },
  {
    category: 'servisler',
    question: 'Fiyatlar neden tahmini olarak gösteriliyor?',
    answer:
      'Fiyat araç modeline, parçaya ve servise göre değişir. Kesin fiyatı servisten alın.',
  },
  {
    category: 'obd',
    question: 'OBD kodu nedir?',
    answer:
      'OBD kodu, aracın elektronik sisteminin kaydettiği arıza kodudur.',
  },
  {
    category: 'obd',
    question: 'OBD kodumu nasıl öğrenebilirim?',
    answer:
      'OBD-II cihazıyla kodu okuyun. Açıklamasını görmek için kodu sitede arayın.',
  },
  {
    category: 'hesap',
    question: 'Üyelik zorunlu mu?',
    answer:
      'Hayır. Randevularınızı ve araç geçmişinizi görmek için giriş yapın.',
  },
  {
    category: 'hesap',
    question: 'Verilerim güvende mi?',
    answer:
      'Verilerin nasıl saklandığını ve kimlerle paylaşıldığını Gizlilik Politikası’nda okuyabilirsiniz.',
  },
]

const categories = [
  { id: 'all', name: 'Tümü' },
  { id: 'genel', name: 'Genel' },
  { id: 'servisler', name: 'Servisler' },
  { id: 'obd', name: 'OBD Kodları' },
  { id: 'hesap', name: 'Hesap & Güvenlik' },
]

export default function SSSPage() {
  const [openIndex, setOpenIndex] = useState<number | null>(0)
  const [selectedCategory, setSelectedCategory] = useState<string>('all')

  const filteredFAQs =
    selectedCategory === 'all'
      ? faqItems
      : faqItems.filter((f) => f.category === selectedCategory)

  const selectCategory = (id: string) => {
    setSelectedCategory(id)
    setOpenIndex(0)
  }

  return (
    <div className="pb-16">
      <section className="section-container mb-8 lg:mb-10">
        <PublicPageHeader
          eyebrow="Yardım Merkezi"
          title={<>Sıkça Sorulan <Mark>Sorular</Mark></>}
          description="Üyelik, servisler, fiyatlar ve arıza kodları"
        />
      </section>

      <section className="section-container">
        {/* Konu seçimi: alt çizgili sekmeler, sol hizalı */}
        <div role="group" aria-label="Konu" className="mb-8 flex gap-6 overflow-x-auto border-b border-th-border/10 sm:gap-8">
          {categories.map((cat) => {
            const active = selectedCategory === cat.id
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                onClick={() => selectCategory(cat.id)}
                className={cn(
                  '-mb-px min-h-11 whitespace-nowrap border-b-2 py-3 text-sm font-semibold transition-colors focus-visible:outline-offset-4 sm:text-base',
                  active ? 'border-brand-500 text-th-fg' : 'border-transparent text-th-fg-sub hover:text-th-fg'
                )}
              >
                {cat.name}
              </button>
            )
          })}
        </div>

        {/* Tek kolon soru listesi: kart yok, ince ayraç var */}
        <div className="max-w-3xl">
          {filteredFAQs.map((faq, index) => {
            const open = openIndex === index
            return (
              <div key={`${faq.category}-${index}`} className="border-b border-th-border/10">
                <button
                  type="button"
                  onClick={() => setOpenIndex(open ? null : index)}
                  aria-expanded={open}
                  className="flex w-full items-center justify-between gap-4 py-5 text-left focus-visible:outline-offset-4"
                >
                  <span className="text-base font-semibold text-th-fg sm:text-lg">{faq.question}</span>
                  <ChevronDown
                    className={cn('size-5 shrink-0 text-th-fg-sub motion-safe:transition-transform motion-safe:duration-200', open && 'rotate-180')}
                    aria-hidden
                  />
                </button>
                {open && (
                  <p className="pb-6 pr-8 text-sm leading-relaxed text-th-fg-sub sm:text-base">{faq.answer}</p>
                )}
              </div>
            )
          })}
        </div>

        <div className="glass-card mt-12 flex flex-col gap-6 p-8 sm:p-10 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand-500 text-mobile-text">
              <MessageSquare className="size-6" aria-hidden />
            </span>
            <div>
              <h2 className="font-display text-xl font-extrabold text-th-fg sm:text-2xl">Diğer Sorular</h2>
              <p className="mt-1 text-sm text-th-fg-sub sm:text-base">Sorununuzu iletişim formundan gönderin.</p>
            </div>
          </div>
          <Link href="/iletisim" className="btn-gold shrink-0 px-6 py-3 text-sm">
            İletişime Geç
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </section>
    </div>
  )
}
