'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowRight, CheckCircle2, HelpCircle, AlertCircle,
} from '@/components/icons'
import HomeSection from './HomeSection'
import { cn } from '@/lib/utils'

const INFO_ITEMS = [
  {
    icon: CheckCircle2,
    title: 'OBD-II Nedir?',
    desc: "Araçtaki arızaları standart kodlarla kaydeden teşhis sistemidir.",
  },
  {
    icon: HelpCircle,
    title: 'Kodlar Nasıl Okunur?',
    desc: 'OBD tarayıcı cihazı veya oto servislerdeki teşhis cihazları ile okunur.',
  },
  {
    icon: AlertCircle,
    title: 'Ne Zaman Servise Gitmeliyim?',
    desc: 'Motor arıza ışığı yanıp sönüyorsa güvenli bir yerde durup destek alın. Sabit yanıyorsa gecikmeden kontrol ettirin.',
  },
]

const OBD_EXAMPLES = [
  { code: 'P0300', desc: 'Rastgele Ateşleme Hatası', severity: 'Yüksek', color: 'amber' },
  { code: 'P0420', desc: 'Katalitik Konvertör Verimliliği', severity: 'Orta', color: 'yellow' },
  { code: 'P0171', desc: 'Sistem Çok Fakir (Bank 1)', severity: 'Yüksek', color: 'amber' },
  { code: 'P0455', desc: 'EVAP Büyük Kaçak', severity: 'Düşük', color: 'green' },
]

const severityColors: Record<string, string> = {
  amber: 'bg-orange-500/10 text-orange-800 dark:text-orange-300',
  yellow: 'bg-brand-500/20 text-th-fg',
  green: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
}

export default function ObdInfo() {
  const router = useRouter()
  return (
    <HomeSection title="OBD-II arıza kodları">
      <div className="grid items-start gap-6 lg:grid-cols-2 lg:gap-14">
        <div>
          <form className="mb-7" onSubmit={event => {
            event.preventDefault()
            const code = String(new FormData(event.currentTarget).get('code')).toLowerCase()
            if (/^[pbcu][0-3][0-9a-f]{3}$/.test(code)) router.push('/obd/' + code)
          }}>
            <label htmlFor="home-obd" className="mb-2 block font-semibold">Cihazınızda hangi kod görünüyor?</label>
            <div className="flex max-w-md gap-2">
              <input id="home-obd" name="code" required autoComplete="off" spellCheck={false}
                pattern="[PpBbCcUu][0-3][0-9A-Fa-f]{3}" placeholder="P0300" title="P0300 gibi beş karakterli bir arıza kodu girin"
                className="min-h-12 min-w-0 flex-1 rounded-xl border border-th-border/25 bg-th-bg-alt px-4 font-mono text-lg uppercase tracking-widest focus-visible:outline-offset-2" />
              <button type="submit" className="min-h-12 rounded-xl bg-brand-500 px-5 text-sm font-bold text-mobile-text hover:underline">Kodu ara</button>
            </div>
          </form>
          <div className="space-y-5">
            {INFO_ITEMS.map(({ title, desc, icon: Icon }) => (
              <div key={title} className="flex items-start gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-500/15">
                  <Icon className="size-6 text-th-fg" aria-hidden />
                </span>
                <div>
                  <h3 className="mb-1 font-display font-bold text-th-fg">{title}</h3>
                  <p className="text-sm leading-relaxed text-th-fg-sub">{desc}</p>
                </div>
              </div>
            ))}
          </div>
          <Link href="/obd" className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-bold hover:underline">
            Tüm kodları incele <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <div className="rounded-2xl bg-th-bg p-5 sm:p-7">
          <h3 className="mb-2 font-display text-lg font-bold text-th-fg">Örnek arıza kodları</h3>
          <div className="divide-y divide-th-border/10">
            {OBD_EXAMPLES.map(item => (
              <Link key={item.code} href={`/obd/${item.code.toLowerCase()}`} className="group flex items-center gap-3 py-4 last:pb-0">
                <span className="rounded-lg bg-th-overlay/5 px-2 py-1 font-mono text-sm font-bold text-th-fg group-hover:bg-brand-500 group-hover:text-mobile-text">{item.code}</span>
                <span className="flex-1 text-sm text-th-fg-sub group-hover:underline">{item.desc}</span>
                <span className={cn('rounded-lg px-2 py-1 text-xs font-semibold', severityColors[item.color])}>{item.severity}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </HomeSection>
  )
}
