import { Metadata } from 'next'
import { Mail } from '@/components/icons'
import LegalDocument from '@/components/legal/LegalDocument'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Ticari Elektronik İleti Onayı',
  description: 'TamirHanem ticari elektronik ileti (ETK) onay metni.',
  alternates: { canonical: 'https://tamirhanem.com/etk' },
}

export default function Page() {
  return <LegalDocument slug="etk" icon={Mail} />
}
