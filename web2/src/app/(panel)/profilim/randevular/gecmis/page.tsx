'use client'
import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import RequireAccount from '@/components/panel/RequireAccount'
import { useAccount } from '@/lib/mobil'
import AppointmentList from '../AppointmentList'

/** Mobile PastAppointments: one page for both roles; the list scopes itself to the account or the business. */
export default function PastAppointments() {
  return (
    <Suspense fallback={null}>
      <RequireAccount>
        <Session />
      </RequireAccount>
    </Suspense>
  )
}

function Session() {
  const session = useAccount()
  const target = useSearchParams()
  return session.account ? <AppointmentList session={session} view="history" target={target} /> : null
}
