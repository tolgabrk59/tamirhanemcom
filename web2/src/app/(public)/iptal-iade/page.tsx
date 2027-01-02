import { Metadata } from 'next'
import { RotateCcw } from '@/components/icons'
import LegalDocument from '@/components/legal/LegalDocument'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'İptal ve İade Politikası',
  description: 'TamirHanem iptal ve iade politikası.',
  alternates: { canonical: 'https://tamirhanem.com/iptal-iade' },
}

export default function Page() {
  return <LegalDocument slug="iptal-iade" icon={RotateCcw} />
}
