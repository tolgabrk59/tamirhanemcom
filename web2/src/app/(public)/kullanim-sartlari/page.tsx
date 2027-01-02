import { Metadata } from 'next'
import { FileText } from '@/components/icons'
import LegalDocument from '@/components/legal/LegalDocument'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Kullanıcı Sözleşmesi',
  description: 'TamirHanem kullanıcı sözleşmesi.',
  alternates: { canonical: 'https://tamirhanem.com/kullanim-sartlari' },
}

export default function Page() {
  return <LegalDocument slug="kullanici-sozlesmesi" icon={FileText} />
}
