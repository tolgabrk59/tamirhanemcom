import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Yol Yardım | Tamirhanem',
  description:
    'Yol yardım açıldığında bildirim alın.',
  keywords: [
    'yol yardım',
    'oto yol yardım',
    'çekici',
  ],
  openGraph: {
    title: 'Yol Yardım | Tamirhanem',
    description:
      'Yol yardım açıldığında bildirim alın.',
    type: 'website',
    locale: 'tr_TR',
    siteName: 'Tamirhanem',
    url: 'https://tamirhanem.net/yol-yardim',
  },
}

export default function YolYardimLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
