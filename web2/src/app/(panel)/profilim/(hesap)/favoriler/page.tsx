'use client'

import { useAccount } from '@/lib/mobil'
import { FavoritePanel } from '../../favoriler/FavoritePanel'
import PanelPage from '@/components/panel/PanelPage'

export default function FavorilerPage() {
  const { account } = useAccount()
  if (!account) return null
  return <PanelPage variant="list" className="py-6">
    <FavoritePanel key={account.id} userId={account.id}/>
  </PanelPage>
}
