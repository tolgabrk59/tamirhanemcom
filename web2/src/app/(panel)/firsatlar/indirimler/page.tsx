'use client'
import { useMemo, useState } from 'react'
import { RotateCw } from '@/components/icons'
import { useAccount, panel, mobileButton as btn } from '@/lib/mobil'
import { useWashRewards } from '@/lib/useWashRewards'
import { campaignContext } from '@/lib/discovery'
import PanelPage from '@/components/panel/PanelPage'
import { Loader } from '@/components/shared/Loader'
import AllDiscounts from '../AllDiscounts'

/** Mobile AllDiscounts screen: open to guests, never gated by the wash flag (D1). */
export default function WashDiscounts() {
  const { account, checking, error, retryAccount } = useAccount()
  if (checking) return <Loader label="İndirimler yükleniyor…" className="flex justify-center p-4" />
  if (error) return <div className={panel} role="alert">{error} <button className={btn} onClick={retryAccount}>Tekrar dene</button></div>
  const customerId = account && !account.service ? account.id : undefined
  return <Discounts key={account?.service ? 'business-'+account.id : account?.id ?? 'guest'} customerId={customerId} signedIn={!!account} />
}

function Discounts({ customerId, signedIn }: { customerId?: number; signedIn: boolean }) {
  const rewards = useWashRewards(customerId, 'platform-loyalty/my-status')
  const ctx = useMemo(() => rewards?.services ? campaignContext(rewards.services) : null, [rewards])
  const [revision, reload] = useState(0)
  const refresh = () => reload(n => n + 1)
  return (
    <PanelPage variant="list" back title="İndirimli Yıkamalar" subtitle="Kampanyalı oto yıkamalar" actions={
      <button type="button" aria-label="Yenile" title="Yenile" onClick={refresh}
        className="grid size-11 place-items-center rounded-xl border border-th-border/40">
        <RotateCw size={18} aria-hidden/>
      </button>
    }>
      <AllDiscounts signedIn={signedIn} ctx={ctx} revision={revision} retry={refresh}/>
    </PanelPage>
  )
}
