import { Metadata } from 'next'
import { Cookie } from 'lucide-react'
import LegalDocument from '@/components/legal/LegalDocument'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Çerez Politikası',
  description: 'TamirHanem çerez (cookie) politikası.',
  alternates: { canonical: 'https://tamirhanem.com/cerez-politikasi' },
}

export default function Page() {
  return <LegalDocument slug="cerez-politikasi" icon={Cookie} />
}
