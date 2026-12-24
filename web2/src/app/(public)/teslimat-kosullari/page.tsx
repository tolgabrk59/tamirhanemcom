import { Metadata } from 'next'
import { Truck } from 'lucide-react'
import LegalDocument from '@/components/legal/LegalDocument'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Teslimat Koşulları',
  description: 'Hizmet ve ürün teslimine ilişkin koşullar.',
  alternates: { canonical: 'https://tamirhanem.com/teslimat-kosullari' },
}

export default function Page() {
  return <LegalDocument slug="teslimat-kosullari" icon={Truck} />
}
