import { Metadata } from 'next'
import { FileText } from 'lucide-react'
import LegalDocument from '@/components/legal/LegalDocument'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Ön Bilgilendirme Formu',
  description: 'Mesafeli hizmet sözleşmesi kapsamında ön bilgilendirme formu.',
  alternates: { canonical: 'https://tamirhanem.com/on-bilgilendirme-formu' },
}

export default function Page() {
  return <LegalDocument slug="on-bilgilendirme" icon={FileText} />
}
