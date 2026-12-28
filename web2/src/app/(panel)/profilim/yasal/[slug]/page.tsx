import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import type { LucideIcon } from '@/components/icons'
import {
  IonCarOutline, IonDocumentTextOutline, IonHandRightOutline, IonLockClosedOutline, IonMailOutline, IonReturnUpBackOutline, IonShieldCheckmarkOutline,
} from '@/components/icons/mobil'
import LegalDocument from '@/components/legal/LegalDocument'
import type { LegalSlug } from '@/lib/legal'
import { LEGAL_DOCUMENTS } from '@/lib/profileMenu'

export const revalidate = 300
export const dynamicParams = false

type Props = { params: Promise<{ slug: string }> }

const ICONS: Record<string, LucideIcon> = {
  'kullanici-sozlesmesi': IonDocumentTextOutline, kvkk: IonShieldCheckmarkOutline, 'gizlilik-politikasi': IonLockClosedOutline, 'acik-riza': IonHandRightOutline,
  'mesafeli-hizmet': IonCarOutline, 'iptal-iade': IonReturnUpBackOutline, etk: IonMailOutline,
}

export function generateStaticParams() {
  return LEGAL_DOCUMENTS.map(({ slug }) => ({ slug }))
}

// The public page of the same text stays the canonical one.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const doc = LEGAL_DOCUMENTS.find(item => item.slug === slug)
  return doc ? { title: doc.title, alternates: { canonical: 'https://tamirhanem.com' + doc.href } } : {}
}

/** Panel copy of a legal text (mobile LegalModal), open to guests. */
export default async function PanelLegalDocument({ params }: Props) {
  const { slug } = await params
  if (!LEGAL_DOCUMENTS.some(item => item.slug === slug)) notFound()
  return <LegalDocument slug={slug as LegalSlug} icon={ICONS[slug] ?? IonDocumentTextOutline} panel />
}
