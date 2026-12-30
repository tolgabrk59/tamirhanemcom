'use client'

import { useState } from 'react'
import Link from 'next/link'
import AnimatedSection from '@/components/shared/AnimatedSection'
import { cn } from '@/lib/utils'
import {
  HelpCircle,
  ChevronDown,
  ArrowRight,
  MessageSquare,
} from '@/components/icons'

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
                Yardım Merkezi
              </span>
            </div>
            <h1 className="text-3xl md:text-4xl font-display font-extrabold mb-3">
              Sıkça Sorulan <span className="text-brand-500">Sorular</span>
            </h1>
            <p className="text-th-fg-sub text-lg max-w-2xl mx-auto">
              Üyelik, servisler, fiyatlar ve arıza kodları
            </p>
          </div>
        </AnimatedSection>
      </section>

      {/* Main Content */}
      <section className="section-container max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Category Filters */}
        <AnimatedSection delay={0.1}>
          <div className="flex flex-wrap gap-2 mb-8 justify-center">
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => {
                  setSelectedCategory(cat.id)
                  setOpenIndex(null)
                }}
                className={cn(
                  'px-4 py-2 rounded-xl text-sm font-medium transition-all',
                  selectedCategory === cat.id
                    ? 'bg-brand-500 text-th-bg'
                    : 'bg-th-overlay/[0.05] border border-th-border/[0.12] text-th-fg-sub hover:border-brand-500/30 hover:text-brand-500'
                )}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </AnimatedSection>

        {/* FAQ Accordion */}
        <div className="grid gap-3 lg:grid-cols-2 items-start">
          {filteredFAQs.map((faq, index) => (
            <AnimatedSection key={`${faq.category}-${index}`} delay={index * 0.05}>
              <div className="glass-card overflow-hidden">
                <button
                  onClick={() =>
                    setOpenIndex(openIndex === index ? null : index)
                  }
                  aria-expanded={openIndex === index}
                  className="w-full px-6 py-5 text-left flex items-center justify-between hover:bg-th-overlay/[0.03] transition-colors"
                >
                  <span className="font-semibold text-th-fg pr-4">
                    {faq.question}
                  </span>
                  <ChevronDown
                    className={cn(
                      'w-5 h-5 text-brand-500 transition-transform shrink-0',
                      openIndex === index && 'rotate-180'
                    )}
                  />
                </button>
                {openIndex === index && (
                  <div className="px-6 pb-5 text-th-fg-sub leading-relaxed text-sm border-t border-th-border/[0.08] pt-4">
                    {faq.answer}
                  </div>
                )}
              </div>
            </AnimatedSection>
          ))}
        </div>

        {/* Still Have Questions */}
        <AnimatedSection delay={0.3}>
          <div className="mt-12 glass-card p-8 md:p-12 text-center border-brand-500/20">
            <MessageSquare className="w-10 h-10 text-th-fg icon-accent mx-auto mb-4" />
            <h2 className="text-2xl font-display font-extrabold text-th-fg mb-4">
              Diğer Sorular
            </h2>
            <p className="text-th-fg-sub mb-6">
              Sorunuzu iletişim formundan gönderin.
            </p>
            <Link
              href="/iletisim"
              className="inline-flex items-center gap-2 bg-brand-500 text-th-bg px-6 py-3 rounded-xl font-bold hover:bg-brand-600 transition-colors"
            >
              İletişime Geç
              <ArrowRight className="w-5 h-5" />
            </Link>
          </div>
        </AnimatedSection>
      </section>
    </div>
  )
}
