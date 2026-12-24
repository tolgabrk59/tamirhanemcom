'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Building2, Car, ChevronRight, FileText, Hand, Info, Lock, Mail, Scale, Shield, ShieldCheck, Undo2, type LucideIcon } from 'lucide-react'
import AccountPage from '@/components/account/AccountPage'
import { panel } from '@/lib/mobil'
import { LEGAL_DOCUMENTS, LEGAL_HREF } from '@/lib/profileMenu'
import { cn } from '@/lib/utils'

const ICONS: Record<string, LucideIcon> = {
  'kullanici-sozlesmesi': FileText, kvkk: ShieldCheck, 'gizlilik-politikasi': Lock, 'acik-riza': Hand,
  'mesafeli-hizmet': Car, 'iptal-iade': Undo2, etk: Mail,
}
const CONTACT: [LucideIcon, string][] = [
  [Mail, 'Destek: destek@next-ai.com.tr'],
  [Shield, 'KVKK Başvuru: kvkk@next-ai.com.tr'],
  [Building2, 'Next AI Teknoloji Yazılım San. ve Tic. Ltd. Şti. — MERSİS: 0631206750700001'],
]

/** Mobile LegalPolicies; open to guests. Phone: info, list, contact. From lg the two cards stand beside the list. */
export default function LegalPolicies() {
  const [meta, setMeta] = useState<Record<string, { version: string; effectiveDate: string }>>({})
  // Without the versions the rows stay; only their version line is missing.
  useEffect(() => {
    let active = true
    fetch('/api/legal/versions')
      .then(r => r.json())
      .then(j => { if (active && j?.success) setMeta(j.data || {}) })
      .catch(() => {})
    return () => { active = false }
  }, [])
  return (
    <AccountPage title="Yasal Dokümanlar" subtitle="Sözleşme ve politika metinleri" icon={Scale}>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr] lg:items-start xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className={cn(panel, 'flex gap-3 space-y-0 lg:col-start-2 lg:row-start-1')}>
          <Info aria-hidden className="size-6 shrink-0 text-brand-500" />
          <div className="min-w-0 space-y-1">
            <h2>Yasal Dokümanlar Merkezi</h2>
            <p>Aşağıda TamirHanem platformu için geçerli tüm sözleşme ve politika metinleri yer almaktadır. Sürüm ve yürürlük tarihleriyle birlikte her zaman güncel metne erişebilirsiniz.</p>
          </div>
        </section>
        <ul aria-label="Yasal dokümanlar" className={cn(panel, 'divide-y divide-th-border/10 space-y-0 p-0 overflow-hidden lg:col-start-1 lg:row-start-1 lg:row-span-2')}>
          {LEGAL_DOCUMENTS.map(doc => {
            const Icon = ICONS[doc.slug] ?? FileText
            return (
              <li key={doc.slug}>
                <Link href={LEGAL_HREF + '/' + doc.slug} className="flex min-h-11 items-center gap-3 px-4 py-3.5 text-th-fg transition-colors hover:bg-brand-500/[0.04]">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-mobile-icon dark:bg-brand-500/15">
                    <Icon aria-hidden className="size-5 text-brand-950 dark:text-gold" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{doc.title}</span>
                    {/* Same meta line as mobile LegalPolicies: "Sürüm v1.5 • 2026-12-10". */}
                    {meta[doc.slug] && (
                      <span className="block text-xs text-th-fg-muted">Sürüm {meta[doc.slug].version} • {meta[doc.slug].effectiveDate}</span>
                    )}
                  </span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-th-fg-muted" />
                </Link>
              </li>
            )
          })}
        </ul>
        <section className={cn(panel, 'lg:col-start-2 lg:row-start-2')}>
          <h2>İletişim ve Hak Kullanımı</h2>
          {CONTACT.map(([Icon, text]) => (
            <p key={text} className="flex items-start gap-2">
              <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-th-fg-sub" />
              <span className="min-w-0 break-words">{text}</span>
            </p>
          ))}
        </section>
      </div>
    </AccountPage>
  )
}
