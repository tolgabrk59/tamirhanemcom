'use client'

// Next 15: `ssr: false` ile next/dynamic yalnızca Client Component içinde kullanılabilir.
// Bu yüzden layout'taki istemci-tarafı bileşenler buradan yükleniyor.
import dynamic from 'next/dynamic'

export const Sidebar = dynamic(() => import('@/components/layout/Sidebar'), { ssr: false })
export const Header = dynamic(() => import('@/components/layout/Header'), { ssr: false })
export const IntroModal = dynamic(() => import('@/components/shared/IntroModal'), { ssr: false })
export const PermissionModal = dynamic(() => import('@/components/shared/PermissionModal'), { ssr: false })
export const CookieNotice = dynamic(() => import('@/components/shared/CookieNotice'), { ssr: false })
