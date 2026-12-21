'use client'
import { Home, CalendarDays, Bot, Tag, User, LayoutGrid, Wallet, Store } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useState } from 'react'
import { api, useAccount } from '@/lib/mobil'
import { appointmentRefresh, useAppointmentEvents } from '@/lib/appointmentEvents'
import { appointmentBadge, type Appointment } from '@/lib/panelRules'

export default function MobileTabs() {
  return <Suspense fallback={null}><TabBar /></Suspense>
}

function TabBar() {
  const path = usePathname(),
    { account } = useAccount(),
    owner = !!account?.service
  useAppointmentEvents(account)
  const [count, badge] = useState(0)
  const section = useSearchParams().get('bolum')
  useEffect(() => {
    badge(0)
    if (!account) return
    let active = true
    let request = 0
    const refresh = async () => {
      if (document.hidden) return
      const id = ++request
      try {
        const r = await api('/api/user/appointments' + (account.service ? '?serviceId=' + account.service.id : ''))
        if (active && id === request) badge(appointmentBadge(r.data as Appointment[], account.service?.id, new Date()))
      } catch {
        // Keep the last confirmed count during a network interruption.
      }
    }
    refresh()
    const timer = setInterval(refresh, 60000)
    window.addEventListener(appointmentRefresh, refresh)
    window.addEventListener('th-inbox-push', refresh)
    window.addEventListener('th-booking', refresh)
    return () => {
      active = false
      clearInterval(timer)
      window.removeEventListener(appointmentRefresh, refresh)
      window.removeEventListener('th-inbox-push', refresh)
      window.removeEventListener('th-booking', refresh)
    }
  }, [account, path, owner])
  const items = [
    {
      title: owner ? 'Panel' : 'Ana Sayfa',
      url: owner ? '/isletmem' : '/oto-yikama',
      Icon: owner ? LayoutGrid : Home,
    },
    { title: 'Randevular', url: '/profilim/randevular', Icon: CalendarDays },
    { title: 'Asistan', url: '/asistan', Icon: Bot },
    {
      title: owner ? 'Kazanç' : 'Fırsatlar',
      url: owner ? '/isletmem?bolum=kazanc' : '/firsatlar',
      Icon: owner ? Wallet : Tag,
    },
    {
      title: owner ? 'İşletmem' : 'Profil',
      url: owner ? '/isletmem?bolum=ayarlar' : '/profilim',
      Icon: owner ? Store : User,
    },
  ]
  return (
    <nav
      aria-label="Uygulama"
      className={
        'fixed bottom-0 inset-x-0 lg:left-16 z-40 bg-th-bg border-t border-th-border/30 shadow-lg ' +
        (/^\/(oto-yikama|servis-ara|randevu|profilim|isletmem|firsatlar|asistan|ai\/sohbet)(\/|$)/.test(path)
          ? ''
          : 'lg:hidden')
      }
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="grid grid-cols-5 max-w-3xl mx-auto">
        {items.map(({ title, url, Icon }, i) => {
          const selected =
            (owner && path === '/isletmem'
              ? i === (section === 'kazanc' ? 3 : section === 'ayarlar' ? 4 : 0)
              : path === url) ||
            (i === 4 && path.startsWith('/profilim/') && !path.startsWith('/profilim/randevular'))
          return (
            <Link
              key={title}
              data-tour={owner ? undefined : ['home','appointments','assistant','campaigns','profile'][i]}
              href={url}
              aria-current={selected ? 'page' : undefined}
              onClick={(e) => {
                if (owner && (i === 0 || i === 3 || i === 4)) {
                  e.preventDefault()
                  location.assign(url)
                  return
                }
                // Like the mobile tab bar, guests are not stopped here; each page shows its own guest state.
              }}
              className="relative flex flex-col items-center justify-center h-16 gap-1 text-[11px] font-semibold"
            >
              <span
                className={
                  i === 2
                    ? 'bg-[#FFC507] text-[#353535] rounded-full p-2 -mt-3 shadow-md'
                    : selected
                      ? 'text-brand-500'
                      : ''
                }
              >
                <Icon size={i === 2 ? 25 : 21} />
              </span>
              {i === 1 && count > 0 && (
                <span className="absolute top-0 left-1/2 ml-2 rounded-full bg-red-600 px-1.5 text-white text-xs">
                  {count > 99 ? '99+' : count}
                </span>
              )}
              {title}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
