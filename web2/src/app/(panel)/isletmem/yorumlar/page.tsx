'use client'

import { MciMapMarker, MciStore } from '@/components/icons/mobil'
import { panel } from '@/lib/mobil'
import { cn } from '@/lib/utils'
import BusinessRecords from '../BusinessRecords'
import { BusinessPage, useBusiness, useRouteData } from '../BusinessProvider'
import { logoUrl } from '../PanelHero'

export default function Reviews() {
  const { session, s, service } = useBusiness()
  useRouteData()
  const photo = logoUrl(service)
  // Mobile: without the business record only this card is missing.
  const card = service && (
    <section aria-label="Servis" className={cn(panel, 'flex items-center gap-4 space-y-0 lg:p-5')}>
      <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full border-[3px] border-[#FBC300] bg-mobile-icon text-mobile-text">
        {photo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={photo} alt="" className="size-full object-cover" />
          : <MciStore aria-hidden size={28} />}
      </span>
      <div className="min-w-0">
        <strong className="block break-words text-lg max-lg:text-xl max-lg:leading-7">{service.name || 'Servis Adı'}</strong>
        <span className="flex items-start gap-1 text-sm lg:text-base text-th-fg-sub"><MciMapMarker aria-hidden size={16} className="mt-0.5 shrink-0" />{service.location || 'Konum Belirtilmemiş'}</span>
      </div>
    </section>
  )
  return (
    <BusinessPage variant="list" title="Servis Değerlendirme" subtitle="Hizmet puanlaması">
      <BusinessRecords kind="reviews" id={s.id} accountId={session.account?.id} card={card} />
    </BusinessPage>
  )
}
