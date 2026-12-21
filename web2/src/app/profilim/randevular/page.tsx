'use client'
import { useAccount } from '@/lib/mobil'
import AppointmentList from './AppointmentList'

export default function Appointments() {
  const session = useAccount()
  return <AppointmentList session={session} />
}
