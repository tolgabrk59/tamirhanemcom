'use client'

import { useEffect, useState } from 'react'
import LoginModal from '@/components/shared/LoginModal'

/**
  Kök layout'ta yaşayan tek giriş penceresi. `open-login-modal` olayı:
  detail { tab?: 'login' | 'register', email?: string, intro?: boolean }
  Header'ın (ve panel kabuğunun) olup olmamasına bakmaksızın her sayfada çalışır.
  Giriş sonrası oturum değişimi LoginModal'ın yayınladığı `th-auth` ile Header'a ulaşır.
  Kapanınca `login-modal-closed` yayınlanır: bekleyen niyet sahipleri (servis detay) yalnız
  oturum yoksa niyeti siler; başarılı girişte th_user zaten yazılmış olduğundan niyet yaşar.
*/
export default function AuthHost() {
  const [isOpen, setIsOpen] = useState(false)
  const [tab, setTab] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [introRegistration, setIntroRegistration] = useState(false)

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<{ tab?: 'login' | 'register'; email?: string; intro?: boolean }>).detail
      const wanted = detail?.tab
      setIntroRegistration(wanted === 'register' && detail?.intro === true)
      setTab(wanted === 'register' ? 'register' : 'login')
      setEmail(typeof detail?.email === 'string' ? detail.email : '')
      setIsOpen(true)
    }
    window.addEventListener('open-login-modal', onOpen)
    return () => window.removeEventListener('open-login-modal', onOpen)
  }, [])

  return (
    <LoginModal
      isOpen={isOpen}
      onClose={() => {
        setIsOpen(false)
        window.dispatchEvent(new Event('login-modal-closed'))
      }}
      onLogin={() => undefined}
      defaultTab={tab}
      introRegistration={introRegistration}
      defaultEmail={email}
    />
  )
}
