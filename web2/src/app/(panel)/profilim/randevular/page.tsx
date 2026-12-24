'use client'
import { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import RequireAccount, { LoginRequired } from '@/components/panel/RequireAccount'
import { useAccount } from '@/lib/mobil'
import AppointmentList from './AppointmentList'

export default function Appointments() {
  const router = useRouter()
  // Old address of the history. The server never sees the hash; outside the guard, so guests move too.
  useEffect(() => {
    const move = () => {
      if (window.location.hash === '#gecmis') router.replace('/profilim/randevular/gecmis' + window.location.search)
    }
    move()
    window.addEventListener('hashchange', move)
    return () => window.removeEventListener('hashchange', move)
  }, [router])
  // ?appointmentId= is read inside a Suspense boundary (a notification target; the static page stays static).
  return (
    <Suspense fallback={null}>
      <RequireAccount guest={<LoginRequired
        title="Randevularınız Burada Görünür"
        message="Oto yıkama randevularınızı görüntülemek ve yönetmek için giriş yapın."
      />}>
        <Session />
      </RequireAccount>
    </Suspense>
  )
}

function Session() {
  const session = useAccount()
  const target = useSearchParams()
  return session.account ? <AppointmentList session={session} target={target} /> : null
}
