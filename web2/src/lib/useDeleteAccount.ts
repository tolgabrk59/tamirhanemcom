'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { AlertState } from '@/components/shared/AppAlert'
import { setAiConsent } from '@/lib/aiConsent'
import { api, login, token } from '@/lib/mobil'

const DELETED_TEXT =
  'Kişisel verileriniz anonimleştirildi. Mali kayıtlar (VUK m.253, TTK m.82 gereği) 10 yıl saklanmaya devam edecektir. TamirHanem ailesine katıldığınız için teşekkür ederiz.'
const DELETED_PARTIAL_TEXT = 'Hesabınız kapatıldı. Bazı ek kayıtlarınızın silinmesi ekibimizce tamamlanacaktır.'

/** Account deletion shared by the privacy and the profile edit page. The page asks first and draws the alert. */
export function useDeleteAccount(userId: number | null, show: (alert: AlertState) => void) {
  const router = useRouter()
  const [deleting, setDeleting] = useState(false)
  // After the deletion th_user is gone at once, but the events wait for "Tamam": RequireAccount unmounts
  // the page on th-auth and the confirmation would never be seen. Leaving the page another way (browser
  // back) also ends the session.
  const mounted = useRef(false)
  const deleted = useRef(false)
  const endSession = useCallback(() => {
    if (!deleted.current) return
    deleted.current = false
    window.dispatchEvent(new Event('th-auth'))
    window.dispatchEvent(new CustomEvent('th-logout'))
  }, [])
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; endSession() }
  }, [endSession])

  function goHome() {
    endSession()
    router.replace('/profilim')
    login()
  }

  async function deleteAccount() {
    if (!token() || deleting) return
    setDeleting(true)
    try {
      const r = await api('users/delete-account', 'DELETE')
      const complete = r?.cleanupComplete !== false
      const serverMessage = typeof r?.message === 'string' ? r.message : ''
      setAiConsent(userId, false)
      localStorage.removeItem('th_user')
      deleted.current = true
      if (!mounted.current) return endSession()
      show({
        title: 'Hesabınız Silindi',
        message: complete ? DELETED_TEXT : serverMessage || DELETED_PARTIAL_TEXT,
        buttons: [{ text: 'Tamam', onPress: goHome }],
      })
    } catch (e) {
      show({
        title: 'Silme Başarısız',
        message: (e as Error).message || 'Silme işlemi tamamlanamadı. Lütfen destek@next-ai.com.tr üzerinden başvurun.',
      })
    } finally {
      setDeleting(false)
    }
  }

  return { deleting, deleteAccount }
}
