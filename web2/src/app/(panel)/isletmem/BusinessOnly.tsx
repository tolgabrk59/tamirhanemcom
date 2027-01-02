'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import PanelPage from '@/components/panel/PanelPage'

/**
  Mobile app/(user)/_layout.tsx:44-55: a business screen opened without a business account — a guest included, its
  isServiceOwner is false — gets "Erişim yok / Bu sayfa yalnız işletme hesapları içindir." and lands on the profile
  tab. Shown by RequireAccount in place of the sign-in card (a guest is not asked to sign in here, but sent away
  like a customer, RequireBusiness). The notice is the one /profilim draws from ?erisim=yok, so it stays visible
  after this page is left.
*/
export default function BusinessOnly() {
  const router = useRouter()
  useEffect(() => {
    router.replace('/profilim?erisim=yok')
  }, [router])
  return (
    <PanelPage variant="list">
      <p role="status">Erişim yok</p>
    </PanelPage>
  )
}
