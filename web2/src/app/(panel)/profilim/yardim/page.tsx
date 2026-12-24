import type { Metadata } from 'next'
import HelpContent from '@/components/help/HelpContent'

// The public page of the same content stays the canonical one.
export const metadata: Metadata = {
  title: 'Yardım Merkezi',
  alternates: { canonical: 'https://tamirhanem.com/yardim' },
}

export default function PanelHelp() {
  return <HelpContent panel />
}
