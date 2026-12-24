import RequireAccount from '@/components/panel/RequireAccount'
import RequireBusiness from '@/components/panel/RequireBusiness'
import BusinessProvider from './BusinessProvider'

export default function BusinessLayout({ children }: { children: React.ReactNode }) {
  return <RequireAccount><RequireBusiness><BusinessProvider>{children}</BusinessProvider></RequireBusiness></RequireAccount>
}
