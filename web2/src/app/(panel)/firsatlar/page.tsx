'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAccount, panel, mobileButton as btn } from '@/lib/mobil'
import { useStoredServiceType } from '@/components/ServiceMode'
import PanelPage from '@/components/panel/PanelPage'
import { Loader } from '@/components/shared/Loader'
import { GuestBanner } from '../oto-yikama/HomeCards'
import CampaignList from './CampaignList'

/** Mobile Fırsatlar tab (Campaigns.tsx): title, guest banner, chips and the campaign list. */
export default function Offers() {
  const router = useRouter()
  const { account, checking, error, retryAccount } = useAccount()
  const owner = !!account?.service
  // The wash discounts used to be a section of this page; old links and shared URLs still carry its hash.
  useEffect(() => {
    if (location.hash === '#tum-indirimler') router.replace('/firsatlar/indirimler')
  }, [router])
  // For a business account this tab is Kazanç (mobile CampaignsKapisi).
  useEffect(() => {
    if (owner) router.replace('/isletmem/kazanc')
  }, [owner, router])
  if (checking) return <Loader label="Fırsatlar yükleniyor…" className="flex justify-center p-4" />
  if (error) return <div className={panel} role="alert">{error} <button className={btn} onClick={retryAccount}>Tekrar dene</button></div>
  if (owner) return null
  return <CustomerOffers key={account?.id ?? 'guest'} accountId={account?.id ?? 0} guest={!account} />
}

function CustomerOffers({ accountId, guest }: { accountId: number; guest: boolean }) {
  // Mobile Campaigns.tsx follows the stored business type alone. The service flags gate only /hizmet-sec (D1).
  const type = useStoredServiceType(accountId)
  return (
    <PanelPage variant="list" className="space-y-4" title="Tamirhanem Fırsatları" subtitle="Kaçırılmayacak Kampanyalar">
      {guest && <GuestBanner className="mb-4"/>}
      <CampaignList type={type}/>
    </PanelPage>
  )
}
