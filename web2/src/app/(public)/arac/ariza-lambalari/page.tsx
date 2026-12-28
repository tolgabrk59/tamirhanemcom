'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import {
  Search,
  Info,
  CircleAlert,
  Lightbulb,
  HelpCircle,
  Calendar,
} from '@/components/icons'
import AnimatedSection from '@/components/shared/AnimatedSection'
import HScroll from '@/components/shared/HScroll'
import { cn } from '@/lib/utils'
import { includesTr } from '@/lib/tr-text'

interface WarningLight {
  id: string
  name: string
  category: 'red' | 'yellow' | 'green' | 'blue'
  description: string
  action: string
}

const warningLights: WarningLight[] = [
  { id: 'engine-oil', name: 'Motor Yağı Basıncı', category: 'red', description: 'Motor yağı basıncının düşük olduğunu gösterir.', action: 'Aracı hemen durdurun ve yağ seviyesini kontrol edin.' },
  { id: 'brake-system', name: 'Fren Sistemi', category: 'red', description: 'Fren hidroliği düşük, fren balataları aşınmış veya fren sisteminde sorun var.', action: 'El freni kapalıysa ve lamba yanıyorsa hemen en yakın servise gidin.' },
  { id: 'engine-temp', name: 'Motor Sıcaklığı', category: 'red', description: 'Motor aşırı ısınıyor. Düşük antifriz seviyesi veya termostat arızası olabilir.', action: 'Aracı güvenli bir yere çekin ve motoru kapatın.' },
  { id: 'battery', name: 'Akü / Şarj Sistemi', category: 'red', description: 'Şarj sisteminde sorun var, akü düzgün şarj olmuyor.', action: 'Gereksiz elektrikli cihazları kapatın ve en yakın servise gidin.' },
  { id: 'airbag', name: 'Airbag / SRS', category: 'red', description: 'Hava yastığı sisteminde arıza tespit edildi.', action: 'Güvenliğiniz için en kısa sürede servise götürün.' },
  { id: 'power-steering', name: 'Direksiyon Sistemi', category: 'red', description: 'Hidrolik veya elektrikli direksiyon sisteminde arıza.', action: 'Dikkatli sürün ve en yakın servise gidin.' },
  { id: 'seatbelt', name: 'Emniyet Kemeri', category: 'red', description: 'Sürücü veya yolcuların emniyet kemeri takılı değil.', action: 'Tüm yolcuların emniyet kemerlerini taktığından emin olun.' },
  { id: 'coolant-level', name: 'Antifriz Seviyesi', category: 'red', description: 'Motor soğutma sıvısı seviyesi çok düşük.', action: 'Motoru durdurun, soğumasını bekleyin ve antifriz seviyesini kontrol edin.' },

  { id: 'check-engine', name: 'Motor Arıza (Check Engine)', category: 'yellow', description: 'Motor veya emisyon sisteminde sorun algılandı.', action: 'Yanıp sönüyorsa acil, sabit yanıyorsa yakın zamanda servise gidin.' },
  { id: 'tpms', name: 'Lastik Basıncı (TPMS)', category: 'yellow', description: 'Bir veya daha fazla lastik basıncı önerilen seviyenin altında.', action: 'Lastik basınçlarını kontrol edin ve önerilen seviyeye getirin.' },
  { id: 'abs', name: 'ABS (Kilitlenme Önleyici)', category: 'yellow', description: 'ABS sisteminde arıza var. Normal fren çalışır ama kilitlenme önleme devre dışı.', action: 'Dikkatli sürün, özellikle kaygan zeminlerde.' },
  { id: 'traction-control', name: 'Traction Control / ESP', category: 'yellow', description: 'Traksiyon veya stabilite kontrol sisteminde sorun.', action: 'Sabit yanıyorsa sistem devre dışı.' },
  { id: 'dpf', name: 'DPF (Dizel Partikül Filtresi)', category: 'yellow', description: 'Dizel araçlarda partikül filtresi kurum ile tıkanmış.', action: 'Yüksek devirde uzun yol yaparak filtrenin temizlenmesini sağlayın.' },
  { id: 'fuel-low', name: 'Düşük Yakıt', category: 'yellow', description: 'Yakıt deposu düşük seviyede.', action: 'En yakın benzin istasyonunda yakıt doldurun.' },
  { id: 'service', name: 'Servis Uyarısı', category: 'yellow', description: 'Planlı bakım zamanı geldi veya bakım gerekiyor.', action: 'Araç bakım planını kontrol edin ve gerekli bakımları yaptırın.' },
  { id: 'oil-change', name: 'Yağ Değişimi', category: 'yellow', description: 'Motor yağı değişim zamanı geldi.', action: 'Motor yağı ve yağ filtresi değişimi yaptırın.' },
  { id: 'bulb-failure', name: 'Ampul Arızası', category: 'yellow', description: 'Bir veya daha fazla dış aydınlatma lambası yanmıyor.', action: 'Tüm dış lambaları kontrol edin ve yanmayan ampulü değiştirin.' },

  { id: 'headlights', name: 'Kısa Farlar', category: 'green', description: 'Düşük farlar (kısa farlar) açık.', action: 'Bilgilendirme amaçlı - farlarınız açık.' },
  { id: 'cruise-control', name: 'Hız Sabitleyici', category: 'green', description: 'Cruise control sistemi aktif.', action: 'Fren veya debriyaja basarak sistemi devre dışı bırakabilirsiniz.' },
  { id: 'eco-mode', name: 'Eco Modu', category: 'green', description: 'Ekonomik sürüş modu aktif.', action: 'Normal sürüş için modu kapatabilirsiniz.' },
  { id: 'start-stop', name: 'Start/Stop Sistemi', category: 'green', description: 'Otomatik motor durdurma/çalıştırma sistemi aktif.', action: 'Trafik ışıklarında motor otomatik olarak duracak.' },

  { id: 'high-beam', name: 'Uzun Far', category: 'blue', description: 'Uzun farlar (yüksek huzme) aktif.', action: 'Karşı trafikte kapatmayı unutmayın.' },
]

const categoryInfo = {
  red: { name: 'Kırmızı - Acil', desc: 'Ciddi ve potansiyel olarak tehlikeli sorunlar.', dotColor: 'bg-red-500', textColor: 'text-red-600 dark:text-red-400', bgColor: 'bg-red-500/10', borderColor: 'border-red-500/20' },
  yellow: { name: 'Sarı - Dikkat', desc: 'Acil olmayan ama kontrol edilmesi gereken sorunlar.', dotColor: 'bg-amber-500', textColor: 'text-amber-700 dark:text-amber-400', bgColor: 'bg-amber-500/10', borderColor: 'border-amber-500/20' },
  green: { name: 'Yeşil - Bilgi', desc: 'Bir sistemin düzgün çalıştığını gösterir.', dotColor: 'bg-green-500', textColor: 'text-green-700 dark:text-green-400', bgColor: 'bg-green-500/10', borderColor: 'border-green-500/20' },
  blue: { name: 'Mavi - Bilgi', desc: 'Belirli bir özelliğin aktif olduğunu gösterir.', dotColor: 'bg-blue-500', textColor: 'text-blue-700 dark:text-blue-400', bgColor: 'bg-blue-500/10', borderColor: 'border-blue-500/20' },
}

const faqs = [
  { q: 'Arıza lambası yandığında ne yapmalıyım?', a: 'Öncelikle lambanın rengine bakın. Kırmızı ise aracı güvenli bir yerde durdurun. Sarı/turuncu ise dikkatli sürmeye devam edip en kısa sürede servise gidin.' },
  { q: 'Check Engine lambası yanıp sönüyorsa ne anlama gelir?', a: 'Yanıp sönen Check Engine lambası genellikle motor ateşlemesinde ciddi bir sorun olduğunu gösterir. Aracı sert kullanmayın ve en kısa sürede servise ulaşın.' },
  { q: 'Birden fazla lamba aynı anda yanarsa ne yapmalıyım?', a: 'Birden fazla uyarı lambası aynı anda yanıyorsa, bu genellikle elektrik sistemi veya akü ile ilgili bir soruna işaret eder.' },
]

export default function ArizaLambalariPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)

  const filteredLights = useMemo(() => {
    return warningLights.filter((light) => {
      // "ariza" yazan kullanıcı "Arıza" içeren sonuçları da görsün
      const matchesSearch = includesTr(light.name, searchQuery) || includesTr(light.description, searchQuery)
      const matchesCategory = !selectedCategory || light.category === selectedCategory
      return matchesSearch && matchesCategory
    })
  }, [searchQuery, selectedCategory])

  const groupedLights = useMemo(() => {
    const groups: Record<string, WarningLight[]> = { red: [], yellow: [], green: [], blue: [] }
    filteredLights.forEach((light) => {
      if (groups[light.category]) groups[light.category].push(light)
    })
    return groups
  }, [filteredLights])

  return (
    <div className="min-h-screen pt-24 pb-16">
      <div className="glow-dot w-96 h-96 top-0 left-1/2 -translate-x-1/2 opacity-20" />

      {/* Header */}
      <section className="section-container mb-8">
        <AnimatedSection>
          <div className="text-center">
            <div className="flex items-center justify-center gap-3 mb-4">
              <div className="w-8 h-px bg-brand-500/50" />
              <span className="text-brand-500 text-sm font-semibold tracking-widest uppercase">Arıza Lambaları</span>
              <div className="w-8 h-px bg-brand-500/50" />
            </div>
            <h1 className="text-4xl md:text-5xl font-display font-extrabold mb-4">
              Araç Arıza <span className="text-gold">Lambaları</span>
            </h1>
            <p className="text-th-fg-sub text-lg max-w-2xl mx-auto">
              Gösterge panelindeki uyarı lambalarının anlamlarını öğrenin.
            </p>
          </div>
        </AnimatedSection>
      </section>

      {/* Search */}
      <section className="section-container mb-8">
        <AnimatedSection delay={0.1}>
          <div className="glass-card p-4 max-w-2xl mx-auto">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-th-fg-sub" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Lamba adı veya açıklama ile ara..."
                className="input-dark pl-12 py-4 w-full"
              />
            </div>
          </div>
        </AnimatedSection>
      </section>

      {/* Category Filter */}
      <section className="section-container mb-8">
        <AnimatedSection delay={0.15}>
          <div className="flex flex-wrap gap-3 justify-center">
            <button
              onClick={() => setSelectedCategory(null)}
              className={cn(
                'px-5 py-2.5 rounded-xl text-sm font-medium transition-all',
                !selectedCategory ? 'bg-brand-500 text-th-fg-invert' : 'bg-th-overlay/[0.05] text-th-fg-sub hover:text-th-fg'
              )}
            >
              Tümü
            </button>
            {(Object.keys(categoryInfo) as Array<keyof typeof categoryInfo>).map((key) => (
              <button
                key={key}
                onClick={() => setSelectedCategory(key)}
                className={cn(
                  'px-5 py-2.5 rounded-xl text-sm font-medium transition-all flex items-center gap-2',
                  selectedCategory === key
                    ? 'bg-brand-500 text-th-fg-invert'
                    : 'bg-th-overlay/[0.05] text-th-fg-sub hover:text-th-fg'
                )}
              >
                <span className={cn('w-2.5 h-2.5 rounded-full', categoryInfo[key].dotColor)} />
                {categoryInfo[key].name.split(' - ')[0]}
              </button>
            ))}
          </div>
        </AnimatedSection>
      </section>

      {/* Color Guide */}
      <section className="section-container mb-10">
        <AnimatedSection delay={0.2}>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {(Object.entries(categoryInfo) as [keyof typeof categoryInfo, typeof categoryInfo[keyof typeof categoryInfo]][]).map(([key, info]) => (
              <div key={key} className={cn('glass-card p-5 text-center', info.borderColor)}>
                <div className={cn('w-10 h-10 rounded-full mx-auto mb-3', info.dotColor, 'opacity-80')} />
                <h3 className={cn('font-display font-bold text-sm mb-1', info.textColor)}>{info.name.split(' - ')[0]}</h3>
                <p className="text-xs text-th-fg-sub">{info.desc}</p>
              </div>
            ))}
          </div>
        </AnimatedSection>
      </section>

      {/* Warning Lights: her renk grubu yatay kaydırılan tek satır */}
      <section className="section-container mb-12">
        {filteredLights.length === 0 ? (
          <AnimatedSection>
            <div className="text-center py-16">
              <HelpCircle className="w-12 h-12 text-th-fg-muted mx-auto mb-4" />
              <h3 className="text-xl font-display font-bold text-th-fg mb-2">Sonuç Bulunamadı</h3>
              <p className="text-th-fg-sub">&ldquo;{searchQuery}&rdquo; için arıza lambası bulunamadı.</p>
            </div>
          </AnimatedSection>
        ) : (
          <div className="space-y-10">
            {(Object.entries(groupedLights) as [keyof typeof categoryInfo, WarningLight[]][]).map(([category, lights]) => {
              if (lights.length === 0) return null
              const info = categoryInfo[category]

              return (
                <AnimatedSection key={category} delay={0.25}>
                  <div className="flex items-center gap-3 mb-4">
                    <span className={cn('w-3 h-3 rounded-full', info.dotColor)} />
                    <h2 className={cn('text-xl font-display font-bold', info.textColor)}>{info.name}</h2>
                    <span className="badge-gold text-[10px]">{lights.length} lamba</span>
                  </div>

                  <HScroll label={`${info.name} uyarı lambaları`} itemClassName="w-[84%] sm:w-[46%] lg:w-[31.5%] xl:w-[24%]">
                    {lights.map((light) => (
                      <div
                        key={light.id}
                        className={cn('glass-card p-5 h-full hover:-translate-y-1 transition-all duration-300', info.borderColor)}
                      >
                        <div className="flex items-start gap-3">
                          <CircleAlert className={cn('w-8 h-8 shrink-0', info.textColor)} />
                          <div className="flex-1">
                            <h3 className="font-display font-bold text-th-fg mb-2">{light.name}</h3>
                            <p className="text-sm text-th-fg-sub mb-3">{light.description}</p>
                            <div className={cn('rounded-lg p-3', info.bgColor, info.borderColor, 'border')}>
                              <p className="text-sm flex items-start gap-2">
                                <Info className={cn('w-4 h-4 shrink-0 mt-0.5', info.textColor)} />
                                <span className="text-th-fg text-xs">{light.action}</span>
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </HScroll>
                </AnimatedSection>
              )
            })}
          </div>
        )}
      </section>

      {/* CTA */}
      <section className="section-container mb-12">
        <AnimatedSection delay={0.3}>
          <div className="glass-card p-8 text-center border-brand-500/20">
            <Lightbulb className="w-10 h-10 text-th-fg icon-accent mx-auto mb-4" />
            <h2 className="text-2xl font-display font-extrabold text-th-fg mb-3">Arıza Lambanız mı Yandı?</h2>
            <p className="text-th-fg-sub mb-6 max-w-lg mx-auto">
              Uyarı lambası yanan aracınız için hemen randevu alın.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link href="/randevu" className="btn-gold px-8 py-3 text-sm inline-flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                Randevu Al
              </Link>
              <Link href="/obd" className="px-8 py-3 rounded-xl border border-brand-500/20 bg-brand-500/5 text-brand-500 text-sm font-semibold hover:bg-brand-500/10 transition-all inline-flex items-center gap-2">
                <Search className="w-4 h-4" />
                OBD Kodlarını İncele
              </Link>
            </div>
          </div>
        </AnimatedSection>
      </section>

      {/* FAQ: geniş ekranda üç sütun */}
      <section className="section-container">
        <AnimatedSection delay={0.35}>
          <div className="flex items-center justify-center gap-3 mb-8">
            <div className="w-8 h-px bg-brand-500/50" />
            <span className="text-brand-500 text-sm font-semibold tracking-widest uppercase">Sıkça Sorulan Sorular</span>
            <div className="w-8 h-px bg-brand-500/50" />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {faqs.map((faq, idx) => (
              <div key={idx} className="glass-card p-6">
                <h3 className="font-display font-bold text-th-fg mb-2">{faq.q}</h3>
                <p className="text-sm text-th-fg-sub leading-relaxed">{faq.a}</p>
              </div>
            ))}
          </div>
        </AnimatedSection>
      </section>
    </div>
  )
}
