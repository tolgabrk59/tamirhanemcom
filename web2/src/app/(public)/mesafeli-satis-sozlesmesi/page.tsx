import { Metadata } from 'next'
import { FileSignature } from '@/components/icons'
import LegalDocument from '@/components/legal/LegalDocument'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Mesafeli Hizmet Sözleşmesi',
  description: 'Mesafeli hizmet sözleşmesi ve ön bilgilendirme formu.',
  alternates: { canonical: 'https://tamirhanem.com/mesafeli-satis-sozlesmesi' },
}

export default function Page() {
  return <LegalDocument slug="mesafeli-hizmet" icon={FileSignature} />
}
