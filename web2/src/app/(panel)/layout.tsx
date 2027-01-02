import { Poppins } from 'next/font/google'
import PanelShell from '@/components/panel/PanelShell'

// Mobile panel typeface (DESIGN-SYSTEM.md); loaded here so the public site keeps Inter/Jakarta.
const poppins = Poppins({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-poppins',
  display: 'swap',
})

// The panel keeps the data-panel scope (mobile palette, Poppins, portal root) and draws its own shell.
export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-panel className={`${poppins.variable} min-h-screen bg-th-bg text-th-fg antialiased`}>
      <PanelShell>{children}</PanelShell>
    </div>
  )
}
