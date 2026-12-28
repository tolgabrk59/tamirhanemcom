import { Metadata } from 'next'
import { ShieldCheck } from '@/components/icons'
import LegalDocument from '@/components/legal/LegalDocument'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Açık Rıza Metni',
  description: 'TamirHanem açık rıza metni.',
  alternates: { canonical: 'https://tamirhanem.com/acik-riza' },
}

export default function Page() {
  return <LegalDocument slug="acik-riza" icon={ShieldCheck} />
}
