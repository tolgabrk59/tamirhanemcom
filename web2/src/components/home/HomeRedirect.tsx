'use client'

import { useLayoutEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { token } from '@/lib/mobil'

/**
 * Oturum açıkken uygulama içi "/" geçişlerini ve geri/ileri önbelleğinden dönüşü panele yollar.
 * İlk yüklemeyi kök layout'un head betiği karşılar. Oturum olaylarını bilerek dinlemez:
 * kayıt sonrası karşılama adımı atlanmasın, yönlendirme giriş penceresinde kalsın.
 */
export default function HomeRedirect() {
  const router = useRouter()
  const [leaving, setLeaving] = useState(false)

  useLayoutEffect(() => {
    function go() {
      if (document.documentElement.style.visibility === 'hidden' || !token()) return
      setLeaving(true)
      router.replace('/hizmet-sec')
    }
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) go()
    }
    go()
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [router])

  return leaving ? <div className="fixed inset-0 z-[70] bg-th-bg" /> : null
}
