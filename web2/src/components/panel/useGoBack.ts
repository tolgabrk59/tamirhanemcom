'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useRole } from '@/lib/mobil'
import { isTabRoot, parentPath, roleHome } from '@/lib/panelTabs'

/**
  The one "Geri" of the panel: history.back when there is a history, otherwise the section root
  (or the role home) — a direct link has nothing to go back to. A tab root (the bar's Geri on /firsatlar) has no
  section root but itself: there the role home. It replaces the page: a pushed one would
  give the next Geri a history that leads back here.
*/
export function useGoBack(): () => void {
  const router = useRouter()
  const path = usePathname()
  const { role } = useRole()
  return () => {
    if (history.length > 1) router.back()
    else router.replace(isTabRoot(path) ? roleHome(role) : parentPath(path, role === 'owner'))
  }
}
