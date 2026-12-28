import { Metadata } from 'next'
import { ShieldCheck } from '@/components/icons'
import LegalDocument from '@/components/legal/LegalDocument'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'KVKK Aydınlatma Metni',
  description: 'TamirHanem KVKK aydınlatma metni.',
  alternates: { canonical: 'https://tamirhanem.com/kvkk' },
}

export default function Page() {
  return <LegalDocument slug="kvkk" icon={ShieldCheck} />
}
