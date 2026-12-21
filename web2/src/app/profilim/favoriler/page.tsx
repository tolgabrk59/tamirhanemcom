'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { token, useAccount } from '@/lib/mobil'
import { FavoritePanel } from './FavoritePanel'

export default function FavorilerPage() {
  const router = useRouter()
  const {account, error, retryAccount} = useAccount()
  useEffect(() => {
    if (!token()) router.replace('/')
  }, [account, router])
  if (error) return <p role="alert" className="p-6">Hesap bilgileri alınamadı. <button className="underline" onClick={retryAccount}>Tekrar dene</button></p>
  if (!account) return <p role="status" className="p-6">Favoriler yükleniyor...</p>
  return <div className="min-h-screen bg-th-bg py-6 pb-24">
    <FavoritePanel key={account.id} userId={account.id}/>
  </div>
}
