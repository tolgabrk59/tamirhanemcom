import type { LucideIcon } from '@/components/icons'
import { Bot } from '@/components/icons'
// The public bar's search icon: the same filled Ionicons as the tab icons (TabIcons.tsx), which hold the app's seven only.
import { IonSearch } from '@/components/icons/mobil'
// The app's tab icons (TabIcons.tsx); the assistant keeps its image.
import { Home, LayoutGrid, CalendarDays, Tag, User, Wallet, Store } from '@/components/panel/TabIcons'

/** Single source of the five panel tabs (mobile app/(tabs)/_layout.tsx label and icon maps). */
export type PanelRole = 'guest' | 'customer' | 'owner'
// search, booking, quote: pages of the public site's bar (siteTabs) that are not panel tabs.
export type PanelTabId = 'home' | 'appointments' | 'assistant' | 'offers' | 'profile' | 'search' | 'booking' | 'quote'
export type PanelTab = { id: PanelTabId; title: string; url: string; Icon: LucideIcon; tour?: string }

// Customer Home tab: always the wash home (mobile Home.tsx redirects to CarWashHome unconditionally).
export function homeTarget(owner: boolean) {
  if (owner) return '/isletmem'
  return '/oto-yikama'
}

/** Where the brand of the panel leads: the role's own start page, the public site for a guest only. */
export function roleHome(role: PanelRole) {
  return role === 'owner' ? '/isletmem' : role === 'customer' ? '/hizmet-sec' : '/'
}

const CUSTOMER: PanelTab[] = [
  { id: 'home', title: 'Ana Sayfa', url: homeTarget(false), Icon: Home, tour: 'home' },
  { id: 'appointments', title: 'Randevular', url: '/profilim/randevular', Icon: CalendarDays, tour: 'appointments' },
  { id: 'assistant', title: 'TamirAsistan', url: '/asistan', Icon: Bot, tour: 'assistant' },
  { id: 'offers', title: 'Fırsatlar', url: '/firsatlar', Icon: Tag, tour: 'campaigns' },
  { id: 'profile', title: 'Profil', url: '/profilim', Icon: User, tour: 'profile' },
]
// İşletmem is the owner menu on /profilim (mobile ProfileTab); its pages are /isletmem/<section>.
const OWNER: PanelTab[] = [
  { id: 'home', title: 'Panel', url: homeTarget(true), Icon: LayoutGrid },
  { id: 'appointments', title: 'Randevular', url: '/profilim/randevular', Icon: CalendarDays },
  { id: 'assistant', title: 'TamirAsistan', url: '/asistan', Icon: Bot },
  { id: 'offers', title: 'Kazanç', url: '/isletmem/kazanc', Icon: Wallet },
  { id: 'profile', title: 'İşletmem', url: '/profilim', Icon: Store },
]

/** Guests see the customer tabs; each page shows its own guest state. */
export function panelTabs(role: PanelRole): PanelTab[] {
  return role === 'owner' ? OWNER : CUSTOMER
}

/**
  The public site's phone bar (MobileTabs.tsx, tone 'site'): the homepage's menu — Sidebar.tsx navLinks and its AI
  Asistan menu — in five items, the assistant in the centre. The rest of that menu (Hizmetlerimiz, Şarj İstasyonları,
  Destek, Araç Bilgi Bankası…) stays in the site's drawer.
 */
export function siteTabs(home: string): PanelTab[] {
  return [
    { id: 'home', title: 'Ana Sayfa', url: home, Icon: Home },
    { id: 'search', title: 'Servis Ara', url: '/servis-ara', Icon: IonSearch },
    { id: 'assistant', title: 'Asistan', url: '/ai/ariza-tespit', Icon: Bot },
    { id: 'booking', title: 'Randevu Al', url: '/randevu', Icon: CalendarDays },
    { id: 'quote', title: 'Teklif Al', url: '/teklif-al', Icon: Tag },
  ]
}

/** Current public tab by path: the page itself or one under it. */
export function isSiteTabSelected(tabs: PanelTab[], index: number, path: string): boolean {
  const url = tabs[index].url
  return path === url || path.startsWith(url + '/')
}

/** Which tab is current, by path: randevular keeps its sub pages; a campaign stays under Fırsatlar; profile = every other /profilim/* and, for an owner, /isletmem/* except kazanc. */
export function isTabSelected(tabs: PanelTab[], index: number, path: string): boolean {
  const tab = tabs[index]
  if (tabs === OWNER && path.startsWith('/isletmem/') && path !== '/isletmem/kazanc') return tab.id === 'profile'
  if (tab.id === 'appointments' && path.startsWith('/profilim/randevular/')) return true
  if (tabs === CUSTOMER && tab.id === 'offers' && path.startsWith('/firsatlar/')) return true
  return path === tab.url || (tab.id === 'profile' && path.startsWith('/profilim/') && !path.startsWith('/profilim/randevular'))
}

/** Label of the current tab, or null when no tab matches (a sub page). */
export function currentTabTitle(tabs: PanelTab[], path: string): string | null {
  const index = tabs.findIndex((_, i) => isTabSelected(tabs, i, path))
  return index < 0 ? null : tabs[index].title
}

/** Whether a path is a root page of the navigation (brand in the header) rather than a sub page (back button). */
export function isTabRoot(path: string): boolean {
  const clean = (path.split('?')[0].replace(/\/+$/, '') || '/')
  if ([...CUSTOMER, ...OWNER].some(tab => tab.url.split('?')[0] === clean)) return true
  return clean === '/hizmet-sec'
}

/** The pages that draw the phone tab bar at every role: the tab roots and Yol Yardım (the app's bar belongs to its (tabs) group only). /hizmet-sec is a root for the header, not for the bar. */
export const TAB_BAR_PATHS = ['/oto-yikama', '/profilim/randevular', '/asistan', '/firsatlar', '/profilim', '/isletmem', '/yol-yardim']

/** The owner's fourth tab (Kazanç): mobile app/(tabs)/Campaigns.tsx:570 shows Ödeme Takibi there, under the same bar. A bar page of the business account only: a customer or a guest at this address is sent away by the page and gets no bar. */
export const OWNER_TAB_BAR_PATH = '/isletmem/kazanc'

/** Whether the phone tab bar is drawn at this address: a tab root (TAB_BAR_PATHS), whatever the role; for the owner also OWNER_TAB_BAR_PATH. Other sub pages have no bar, no strip and no badge request. Query string and trailing slash ignored. */
export function isTabBarPath(path: string, owner = false): boolean {
  const clean = (path.split('?')[0].replace(/\/+$/, '') || '/')
  return TAB_BAR_PATHS.includes(clean) || (owner && clean === OWNER_TAB_BAR_PATH)
}

/** Where "Geri" goes when there is no history: the section's own root, otherwise the role's home. */
export function parentPath(path: string, owner: boolean): string {
  const clean = path.split('?')[0].replace(/\/+$/, '') || '/'
  // Business pages are opened from the menu on /profilim; a campaign from the discount list.
  if (clean.startsWith('/isletmem/indirimler/')) return '/isletmem/indirimler'
  if (clean.startsWith('/isletmem/') && !isTabRoot(clean)) return '/profilim'
  const sections: [string, string][] = [
    ['/isletmem/kazanc', '/isletmem/kazanc'],
    ['/profilim/randevular', '/profilim/randevular'],
    ['/profilim', '/profilim'],
    ['/isletmem', '/isletmem'],
    ['/firsatlar', '/firsatlar'],
    ['/servis-ara', '/servis-ara'],
  ]
  const exact = sections.find(([prefix]) => clean === prefix)
  // The section root itself (not a tab root): the role home; a tab root keeps itself.
  if (exact) return isTabRoot(clean) ? clean : homeTarget(owner)
  const section = sections.find(([prefix]) => clean.startsWith(prefix + '/'))
  return section ? section[1] : homeTarget(owner)
}
