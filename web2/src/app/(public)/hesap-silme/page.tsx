import { Metadata } from 'next'
import { Trash2 } from '@/components/icons'
import LegalDocument from '@/components/legal/LegalDocument'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Hesap ve Veri Silme Talebi',
  description: 'Hesap ve kişisel veri silme talebi.',
  alternates: { canonical: 'https://tamirhanem.com/hesap-silme' },
}

export default function Page() {
  return <LegalDocument slug="hesap-silme" icon={Trash2} />
}
