import RequireAccount from '@/components/panel/RequireAccount'
import RequireBusiness from '@/components/panel/RequireBusiness'
import BusinessProvider from './BusinessProvider'
import BusinessOnly from './BusinessOnly'

export default function BusinessLayout({ children }: { children: React.ReactNode }) {
  return <RequireAccount guest={<BusinessOnly />}><RequireBusiness><BusinessProvider>{children}</BusinessProvider></RequireBusiness></RequireAccount>
}
