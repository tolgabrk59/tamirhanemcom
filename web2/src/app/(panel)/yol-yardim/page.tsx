'use client'
import PanelPage from '@/components/panel/PanelPage'
import { useState } from 'react'
import Link from 'next/link'
import { MciBellRingOutline, MciChevronRight, MciClockOutline, MciTowTruck } from '@/components/icons/mobil'
import { ServiceWaitlist } from '@/components/ServiceWaitlist'
import { useAccount } from '@/lib/mobil'

export default function YolYardimPage() {
  // The window asks a guest to sign in: it is not opened before the stored session is read.
  const { account, checking } = useAccount()
  const [waiting, show] = useState(false)

  return (
    <PanelPage title="Yol Yardım" back>
      <div className="glass-card mx-auto max-w-md px-6 py-7 text-center md:p-10">
        <div className="mx-auto mb-4 grid size-16 place-items-center rounded-[20px] bg-[#EF4444]/10 text-[#EF4444]">
          <MciTowTruck aria-hidden size={32} />
        </div>
        <p className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-[#FBC300]/10 px-3 py-1 text-xs font-bold tracking-wide text-th-fg">
          <MciClockOutline aria-hidden size={12} />
          Yakında Aktif
        </p>
        <p className="mx-auto mb-6 max-w-xs text-sm text-th-fg-sub">
          Yol yardım açıldığında bildirim alın.
        </p>
        <button
          type="button"
          aria-haspopup="dialog"
          disabled={checking}
          onClick={() => show(true)}
          className="btn-gold inline-flex w-full items-center justify-center gap-2 px-6 py-4 text-sm disabled:opacity-60"
        >
          <MciBellRingOutline aria-hidden className="w-4 h-4" />
          Açılınca Bana Haber Ver
        </button>
        <Link
          href="/hizmet-sec"
          className="mt-2 inline-flex min-h-11 items-center gap-1 px-4 text-sm font-semibold text-th-fg-sub hover:text-th-fg"
        >
          Kapat
          <MciChevronRight aria-hidden className="w-4 h-4" />
        </Link>
      </div>
      {waiting && <ServiceWaitlist mode="roadside" userId={account?.id} close={() => show(false)} />}
    </PanelPage>
  )
}
