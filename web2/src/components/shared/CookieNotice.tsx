'use client'
import { useEffect, useState } from 'react'

// The first-visit cookie notice. The site's own code writes no cookie (session and preferences stay in the
// browser's local storage), so this is a notice with one acknowledgement; the clause is article 9 of the
// Privacy Policy, reached at /cerez-politikasi.
export const cookieNoticeKey = 'th-cookie-notice'

export default function CookieNotice() {
  const [show, setShow] = useState(false)
  useEffect(() => {
    let answered = false
    try { answered = localStorage.getItem(cookieNoticeKey) === 'v1' } catch {}
    if (!answered) setShow(true)
  }, [])
  if (!show) return null
  function accept() {
    try { localStorage.setItem(cookieNoticeKey, 'v1') } catch {}
    setShow(false)
  }
  return (
    <div role="region" aria-label="Çerez kullanımı" data-cookie-notice
      className="fixed inset-x-3 bottom-[calc(65px+env(safe-area-inset-bottom)+12px)] z-40 rounded-2xl border border-th-border/10 bg-white p-4 text-th-fg shadow-[0_8px_24px_rgba(90,90,90,0.14)] dark:bg-th-bg-alt lg:inset-x-auto lg:bottom-[4.5rem] lg:left-1/2 lg:w-[36rem] lg:-translate-x-1/2 lg:p-5 max-lg:[body:has(#assistant-quick)_&]:hidden">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-6">
        <p className="text-[13px] leading-relaxed lg:text-sm">
          <strong className="font-display font-bold">Çerez kullanımı. </strong>
          Deneyiminizi iyileştirmek için çerezler ve benzeri yerel depolama teknolojileri kullanıyoruz. Oturumunuz ve tercihleriniz kendi tarayıcınızda saklanır; reklam amaçlı çerez kullanmıyoruz.{' '}
          <a href="/cerez-politikasi" className="font-semibold underline underline-offset-2 hover:text-th-fg">Çerez Politikası</a>
        </p>
        <button type="button" onClick={accept}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-brand-500 px-6 text-sm font-bold text-mobile-ink transition hover:brightness-95 active:scale-[0.98]">
          Kabul Et
        </button>
      </div>
    </div>
  )
}
