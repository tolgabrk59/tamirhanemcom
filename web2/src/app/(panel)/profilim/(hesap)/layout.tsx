import RequireAccount from '@/components/panel/RequireAccount'

// Account pages of the profile. Open to guests, outside this group: /profilim, destek, randevular.
export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return <RequireAccount>{children}</RequireAccount>
}
