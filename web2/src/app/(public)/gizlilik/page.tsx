import { Metadata } from 'next'
import { Lock } from '@/components/icons'
import LegalDocument from '@/components/legal/LegalDocument'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Gizlilik Politikası',
  description: 'TamirHanem gizlilik politikası.',
  alternates: { canonical: 'https://tamirhanem.com/gizlilik' },
}

export default function Page() {
  return <LegalDocument slug="gizlilik-politikasi" icon={Lock} />
}
