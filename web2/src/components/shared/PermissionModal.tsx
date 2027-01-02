'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { X } from '@/components/icons'
import { mobileButton, token } from '@/lib/mobil'
import { locationEnabled, locationShared, markPromptSeen, promptSeen } from '@/lib/devicePermissions'
import { isLegalPage } from '@/components/layout/legal'
import { PermissionRows } from '@/components/shared/PermissionRows'

/** The first-visit permission window. It waits for the intro (or its "seen" flag) so the two never share the screen,
  * asks each permission only through the visitor's button (a browser rule) and shows itself once: closing it
  * ("Daha sonra", ×, Esc, the backdrop) sets the flag. Later: Profilim → Tercihler. */
export default function PermissionModal() {
  const [open, setOpen] = useState(false)
  const [id, setId] = useState<number | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const pathname = usePathname()

  useEffect(() => {
    let active = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const seen = () => { try { return promptSeen() } catch { return true } }
    if (seen() || isLegalPage(pathname)) return
    function session() {
      let user: { id?: unknown } = {}
      try { user = JSON.parse(localStorage.getItem('th_user') || '{}') } catch { /* No session. */ }
      setId(token() && user?.id ? Number(user.id) : null)
    }
    // A permission already given on this device counts as seen: the window never comes back for it.
    async function alreadyGiven() {
      if (locationShared()) return true
      try {
        return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted' && locationEnabled()
      } catch { return false }
    }
    async function open() {
      timer = undefined
      if (!active || seen() || isLegalPage(location.pathname)) return
      // Never on top of the intro, the login window or another dialog: look again shortly.
      if (document.querySelector('[data-modal-card],dialog[open],[aria-modal="true"]')) { timer = setTimeout(open, 800); return }
      if (await alreadyGiven()) { if (active) markPromptSeen(); return }
      if (!active) return
      // The dialog mounts with this state; the effect below opens it once it is in the DOM.
      setOpen(true)
    }
    function schedule(ms: number) {
      clearTimeout(timer)
      timer = setTimeout(open, ms)
    }
    const finished = () => schedule(500)
    const login = () => clearTimeout(timer)
    const auth = () => { session(); schedule(1200) }
    // A permission given and saved closes the window for good.
    const granted = () => { markPromptSeen(); setOpen(false) }
    session()
    const introSeen = (() => { try { return !!localStorage.getItem('tamirhanem-intro-seen') } catch { return true } })()
    if (introSeen || token()) schedule(1200)
    // Without the intro flag the intro opens first and announces its end; this is only the way back if it never opened.
    else schedule(6000)
    window.addEventListener('th-intro-finished', finished)
    window.addEventListener('open-login-modal', login)
    window.addEventListener('th-auth', auth)
    window.addEventListener('th-permission-granted', granted)
    return () => {
      active = false
      clearTimeout(timer)
      window.removeEventListener('th-intro-finished', finished)
      window.removeEventListener('open-login-modal', login)
      window.removeEventListener('th-auth', auth)
      window.removeEventListener('th-permission-granted', granted)
    }
  }, [pathname])

  useEffect(() => {
    if (!open) return
    let tries = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let node: HTMLDialogElement | null = null
    let previous = ''
    function show() {
      node = dialog.current
      if (!node) { again(); return }
      try {
        previous = document.documentElement.style.overflow
        node.showModal()
        document.documentElement.style.overflow = 'hidden'
      } catch { again() }
    }
    // Not in the DOM yet, or the browser refused: a short wait, at most ten times, then give up for this visit.
    function again() {
      if (++tries > 10) { setOpen(false); return }
      timer = setTimeout(show, 300)
    }
    show()
    return () => {
      clearTimeout(timer)
      if (node?.open) node.close()
      document.documentElement.style.overflow = previous
    }
  }, [open])

  function close() {
    markPromptSeen()
    setOpen(false)
  }

  if (!open) return null
  return (
    <dialog ref={dialog} aria-label="Bildirim ve konum izinleri"
      className="m-auto w-[calc(100%-1.5rem)] max-w-md rounded-2xl bg-th-bg text-th-fg border border-th-border/20 shadow-2xl overflow-hidden max-lg:bg-white dark:max-lg:bg-th-bg backdrop:bg-black/70 backdrop:backdrop-blur-sm"
      onCancel={event => { event.preventDefault(); close() }}
      onClick={event => { if (event.target === event.currentTarget) close() }}>
      <div className="space-y-4 p-5 max-lg:p-5">
        <header className="flex items-center justify-between">
          <h2 className="font-bold text-lg max-lg:!text-[17px]">Bildirim ve konum</h2>
          <button type="button" aria-label="Kapat" onClick={close} className="flex min-h-11 items-center gap-1 px-2 text-sm text-th-fg-sub hover:text-th-fg max-lg:rounded-full max-lg:bg-[#5A5A5A]/5 max-lg:px-4 max-lg:font-medium dark:max-lg:bg-th-overlay/10">
            Kapat <X size={16}/>
          </button>
        </header>
        <p className="text-sm text-th-fg-sub">Tarayıcı izni yalnız sizin dokunmanızla sorar. İsterseniz sonra Profilim → Tercihler’den açıp kapatabilirsiniz.</p>
        <PermissionRows id={id} mode="intro" />
        <button type="button" className={mobileButton + ' w-full'} onClick={close}>Daha sonra</button>
      </div>
    </dialog>
  )
}
