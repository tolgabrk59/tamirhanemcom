'use client'

import { useEffect, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useAccount } from '@/lib/mobil'
import PanelPage from './PanelPage'
import { AccountSkeleton } from './RequireAccount'

/**
  Owner pages; used inside RequireAccount, which owns the guest and error screens. Only a loaded account
  without a business is sent away: never while checking or after a failure. The notice itself is shown by
  /profilim (?erisim=yok), because the redirect unmounts this component.
*/
export default function RequireBusiness({ children }: { children: ReactNode }) {
  const router = useRouter()
  const { account, checking, error } = useAccount()
  const denied = !checking && !error && !!account && !account.service
  useEffect(() => {
    if (denied) router.replace('/profilim?erisim=yok')
  }, [denied, router])
  if (denied) return <PanelPage variant="list"><p role="status">Erişim yok</p></PanelPage>
  if (!account) return <AccountSkeleton />
  return children
}
