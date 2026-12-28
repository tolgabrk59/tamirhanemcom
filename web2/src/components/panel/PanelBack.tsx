'use client'

import { ArrowLeft, ChevronLeft } from '@/components/icons'
import { cn } from '@/lib/utils'
import { useGoBack } from '@/components/panel/useGoBack'

/**
  "Geri" of a page that draws its own title row: from lg the 44px arrow of the PanelPage header, beside the title. Below lg
  the panel bar owns Geri and nothing is drawn, except with `phone` (a sub-view with its own way back): the text link.
*/
export default function PanelBack({ onClick, phone }: { onClick?: () => void; phone?: boolean }) {
  const goBack = useGoBack()
  return (
    <button
      type="button"
      onClick={onClick ?? goBack}
      className={cn('items-center lg:size-11 lg:shrink-0 lg:justify-center lg:text-th-fg', phone ? 'flex gap-2 text-th-fg-muted hover:text-th-fg text-sm font-semibold transition-colors duration-200 group' : 'hidden lg:flex')}
    >
      {phone && <ArrowLeft aria-hidden className="w-4 h-4 group-hover:-translate-x-1 transition-transform duration-200 lg:hidden" />}
      <ChevronLeft aria-hidden className="hidden size-5 lg:block" />
      <span className="lg:sr-only">Geri</span>
    </button>
  )
}
