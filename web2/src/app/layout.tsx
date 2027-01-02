import { PushSession } from '@/components/BrowserPush'
import SessionGates from '@/components/SessionGates'
import type { Metadata, Viewport } from 'next'
import { Inter, Plus_Jakarta_Sans } from 'next/font/google'
import './globals.css'
import { CookieNotice, IntroModal, PermissionModal } from '@/components/layout/ClientChrome'
import AuthHost from '@/components/layout/AuthHost'
import ThemeProvider from '@/components/providers/ThemeProvider'

// Türkçe karakter desteği için genişletilmiş subset
const inter = Inter({
  subsets: ['latin', 'latin-ext', 'cyrillic-ext', 'greek-ext', 'vietnamese'],
  variable: '--font-inter',
  display: 'swap',
  preload: true,
  fallback: ['Segoe UI', 'Roboto', 'Arial', 'sans-serif'],
})

// Başlık/vurgu yazı tipi: modern, sıcak geometrik sans (Türkçe için latin-ext şart)
const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin', 'latin-ext'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
  preload: true,
  fallback: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
})

export const metadata: Metadata = {
  manifest: '/manifest.webmanifest',
  icons: { icon: '/favicon.ico', apple: '/brand-logo.png' },
  title: {
    default: 'TamirHanem | Aracının Bakımı Senin Elinde',
    template: '%s | TamirHanem',
  },
  description:
    'Aracının bakım ve onarım ihtiyaçları için en yakın ve en güvenilir servisleri bul. Randevu al, araç bilgilerine eriş, OBD kodlarını incele.',
  keywords: [
    'oto servis',
    'araç bakım',
    'tamirci',
    'oto tamir',
    'randevu',
    'OBD kodu',
    'araç onarım',
  ],
  openGraph: {
    type: 'website',
    locale: 'tr_TR',
    url: 'https://tamirhanem.com',
    siteName: 'TamirHanem',
    title: 'TamirHanem | Aracının Bakımı Senin Elinde',
    description: 'En yakın ve en güvenilir oto servisleri bul.',
    images: [{ url: 'https://tamirhanem.com/brand-og.jpg', width: 1024, height: 1024, alt: 'TamirHanem' }],
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#FAFAFA',
}

const themeInitScript = `
  try {
    var t = localStorage.getItem('tamirhanem-theme');
    if (t === 'dark') {
      document.documentElement.classList.remove('light');
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    }
  } catch(e) {}
  try {
    if (location.pathname === '/' && JSON.parse(localStorage.getItem('th_user') || '{}').jwt) {
      document.documentElement.style.visibility = 'hidden';
      location.replace('/hizmet-sec');
    }
  } catch(e) {}
`

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html
      lang="tr"
      className={`light ${inter.variable} ${jakarta.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen bg-th-bg font-body text-th-fg antialiased">
        <ThemeProvider>
          <div className="noise-overlay" aria-hidden="true" />
          <AuthHost />
          <CookieNotice />
          <IntroModal />
          <PermissionModal />
          <PushSession />
          <SessionGates>{children}</SessionGates>
        </ThemeProvider>
      </body>
    </html>
  )
}
