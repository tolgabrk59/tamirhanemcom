'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import Image from 'next/image'
import { motion } from 'framer-motion'
import { Mail, Phone, MapPin, ExternalLink, Globe, MessageCircle, Rss, Send } from 'lucide-react'
import { cn } from '@/lib/utils'


interface FooterLink {
  label: string
  href: string
  external?: boolean
}

const HIZMETLER_LINKS: FooterLink[] = [
  { label: 'Servis Ara', href: '/servis-ara' },
  { label: 'Randevu Al', href: '/randevu' },
  { label: 'Araç Bilgi', href: '/arac' },
  { label: 'OBD Kodları', href: '/obd' },
  { label: 'Kronik Sorunlar', href: '/kronik-sorunlar' },
]

const KAYNAKLAR_LINKS: FooterLink[] = [
  { label: 'Blog', href: '/blog' },
  { label: 'SSS', href: '/sss' },
  { label: 'Yardım', href: '/yardim' },
  { label: 'API Docs', href: '/api-docs', external: true },
]

const LEGAL_LINKS: FooterLink[] = [
  { label: 'Mesafeli Satış Sözleşmesi', href: '/mesafeli-satis-sozlesmesi' },
  { label: 'Ön Bilgilendirme Formu', href: '/on-bilgilendirme-formu' },
  { label: 'İptal ve İade Koşulları', href: '/iptal-iade' },
  { label: 'Teslimat Koşulları', href: '/teslimat-kosullari' },
  { label: 'Gizlilik Politikası', href: '/gizlilik' },
  { label: 'KVKK Aydınlatma Metni', href: '/kvkk' },
  { label: 'Çerez Politikası', href: '/cerez-politikasi' },
  { label: 'Kullanım Şartları', href: '/kullanim-sartlari' },
  { label: 'İletişim', href: '/iletisim' },
]

interface SocialItem {
  label: string
  href: string
  icon: React.ReactNode
}

const SOCIAL_ITEMS: SocialItem[] = [
  {
    label: 'Twitter',
    href: 'https://twitter.com/tamirhanem',
    icon: <MessageCircle className="w-4 h-4" />,
  },
  {
    label: 'Instagram',
    href: 'https://instagram.com/tamirhanem',
    icon: <Rss className="w-4 h-4" />,
  },
  {
    label: 'Telegram',
    href: 'https://t.me/tamirhanem',
    icon: <Send className="w-4 h-4" />,
  },
  {
    label: 'Web',
    href: 'https://tamirhanem.com',
    icon: <Globe className="w-4 h-4" />,
  },
]

function FooterLinkItem({ link }: { link: FooterLink }) {
  const isExternal = link.external || link.href.startsWith('http')
  const Component = isExternal ? 'a' : Link

  const props = isExternal
    ? { href: link.href, target: '_blank', rel: 'noopener noreferrer' }
    : { href: link.href }

  return (
    <li>
      <Component
        {...props}
        className="group flex items-center gap-1.5 text-sm text-slate-500 hover:text-brand-500 transition-colors duration-300"
      >
        <span className="hover-underline">{link.label}</span>
        {isExternal && (
          <ExternalLink className="w-3 h-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300" />
        )}
      </Component>
    </li>
  )
}

function FooterColumn({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <div>
      <h3 className="font-display text-sm font-semibold text-th-fg tracking-wide uppercase mb-5">
        {title}
      </h3>
      {children}
    </div>
  )
}

export default function Footer({ initialYear }: { initialYear: number }) {
  // Hydrate against the year embedded in the static document, then update on the device.
  const [currentYear, setYear] = useState(initialYear)
  useEffect(() => { setYear(new Date().getFullYear()) }, [])

  return (
    <footer className="relative bg-th-bg">
      {/* Top Divider */}
      <div className="section-divider" />

      {/* Main Footer Content */}
      <div className="section-container py-16 lg:py-20">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-12 lg:gap-8">
          {/* Brand Column */}
          <div className="sm:col-span-2 lg:col-span-1">
            <Link href="/" className="inline-block mb-4">
              <motion.span
                className="text-gold font-display text-xl font-extrabold tracking-tight"
                whileHover={{ scale: 1.02 }}
                transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              >
                TamirHanem
              </motion.span>
            </Link>
            <p className="text-sm text-slate-500 leading-relaxed mb-6 max-w-xs">
              Aracının bakım ve onarım ihtiyaçları için en yakın ve en güvenilir servisleri bul.
              Randevu al, araç bilgilerine eriş.
            </p>

            {/* Social Icons */}
            <div className="flex items-center gap-2">
              {SOCIAL_ITEMS.map((social) => (
                <motion.a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.label}
                  whileHover={{ scale: 1.1, y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  className={cn(
                    'flex items-center justify-center w-9 h-9 rounded-lg',
                    'bg-th-overlay/[0.04] border border-th-border/[0.06]',
                    'text-slate-500 hover:text-brand-500 hover:border-brand-500/30 hover:bg-brand-500/10',
                    'transition-colors duration-300'
                  )}
                >
                  {social.icon}
                </motion.a>
              ))}
            </div>
          </div>

          {/* Hizmetler Column */}
          <FooterColumn title="Hizmetler">
            <ul className="space-y-3">
              {HIZMETLER_LINKS.map((link) => (
                <FooterLinkItem key={link.href} link={link} />
              ))}
            </ul>
          </FooterColumn>

          {/* Kaynaklar Column */}
          <FooterColumn title="Kaynaklar">
            <ul className="space-y-3">
              {KAYNAKLAR_LINKS.map((link) => (
                <FooterLinkItem key={link.href} link={link} />
              ))}
            </ul>
          </FooterColumn>

          {/* Iletisim Column */}
          <FooterColumn title="İletişim">
            <ul className="space-y-4">
              <li>
                <a
                  href="mailto:info@tamirhanem.com"
                  className="group flex items-start gap-3 text-sm text-slate-500 hover:text-brand-500 transition-colors duration-300"
                >
                  <Mail className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>info@tamirhanem.com</span>
                </a>
              </li>
              <li>
                <a
                  href="tel:+905446207275"
                  className="group flex items-start gap-3 text-sm text-slate-500 hover:text-brand-500 transition-colors duration-300"
                >
                  <Phone className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>0544 620 72 75</span>
                </a>
              </li>
              <li>
                <div className="flex items-start gap-3 text-sm text-slate-500">
                  <MapPin className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>Esentepe Mh. Sancak Cad. Real Tower Plaza K:2 D:14 Çorlu / Tekirdağ</span>
                </div>
              </li>
            </ul>

          </FooterColumn>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="border-t border-th-border/[0.06]">
        <div className="section-container py-5">
          <div className="flex flex-col items-center gap-4">
            <Image
              src="/logolar-v2.png"
              alt="İş Ortakları ve Ödeme Yöntemleri"
              width={500}
              height={40}
              className="h-8 w-full max-w-[500px] object-contain brightness-0 invert opacity-30 hover:opacity-50 transition-opacity duration-300"
            />

            {/* Yasal menü — küçük punto */}
            <nav aria-label="Yasal" className="w-full">
              <ul className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
                <li aria-hidden className="text-[11px] font-semibold tracking-wide text-slate-500">
                  Yasal:
                </li>
                {LEGAL_LINKS.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-[11px] text-slate-600 hover:text-th-fg-sub transition-colors duration-300"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            <p className="text-xs text-slate-600">
              &copy; {currentYear} TamirHanem. Tüm hakları saklıdır.
            </p>
          </div>
        </div>
      </div>

      {/* Şirket künyesi */}
      <div className="border-t border-th-border/[0.04]">
        <div className="section-container py-4">
          <div className="text-center space-y-1">
            <p className="text-[11px] text-slate-600">
              Next AI Teknoloji Yazılım San. ve Tic. Ltd. Şti.
            </p>
            <p className="text-[10px] text-slate-700 leading-relaxed">
              MERSİS: 0631206750700001 · Ticaret Sicil No: 25753 · Vergi Dairesi: Çorlu · Vergi No: 6312067507
            </p>
            <p className="text-[10px] text-slate-700">
              &copy; {currentYear} Next AI Teknoloji
            </p>
          </div>
        </div>
      </div>
    </footer>
  )
}
