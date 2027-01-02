'use client'

import { usePathname } from 'next/navigation'
import RequireAccount from '@/components/panel/RequireAccount'

// Account pages of the profile. Open to guests, outside this group: /profilim, destek, randevular.
// /profilim/tercihler is open to guests too: the device permissions (notifications, location) belong to the browser.
export default function AccountLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  if (/\/tercihler\/?$/.test(pathname)) return <>{children}</>
  return <RequireAccount>{children}</RequireAccount>
}
