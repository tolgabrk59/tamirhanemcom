'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { LucideIcon } from '@/components/icons'
import {
  IonBusinessOutline, IonCarOutline, IonChevronForward, IonDocumentTextOutline, IonHandRightOutline, IonInformationCircle, IonLockClosedOutline,
  IonMailOutline, IonReturnUpBackOutline, IonShieldCheckmarkOutline, IonShieldOutline,
} from '@/components/icons/mobil'
import AccountPage from '@/components/account/AccountPage'
import IconCredit from '@/components/icons/IconCredit'
import { panel } from '@/lib/mobil'
import { LEGAL_DOCUMENTS, LEGAL_HREF, legalMeta, type LegalMeta } from '@/lib/profileMenu'
import { cn } from '@/lib/utils'

const ICONS: Record<string, LucideIcon> = {
  'kullanici-sozlesmesi': IonDocumentTextOutline, kvkk: IonShieldCheckmarkOutline, 'gizlilik-politikasi': IonLockClosedOutline, 'acik-riza': IonHandRightOutline,
  'mesafeli-hizmet': IonCarOutline, 'iptal-iade': IonReturnUpBackOutline, etk: IonMailOutline,
}
const CONTACT: [LucideIcon, string][] = [
  [IonMailOutline, 'Destek: destek@next-ai.com.tr'],
  [IonShieldOutline, 'KVKK Başvuru: kvkk@next-ai.com.tr'],
  [IonBusinessOutline, 'Next AI Teknoloji Yazılım San. ve Tic. Ltd. Şti. — MERSİS: 0631206750700001'],
]

/** Mobile LegalPolicies; open to guests. Phone: info, list, contact. From lg the two cards stand beside the list. */
export default function LegalPolicies() {
  const [meta, setMeta] = useState<Record<string, LegalMeta>>({})
  // Until the API answers, and when it fails, each row shows the bundled version and date, as on mobile.
  useEffect(() => {
    let active = true
    fetch('/api/legal/versions')
      .then(r => r.json())
      .then(j => { if (active && j?.success) setMeta(j.data || {}) })
      .catch(() => {})
    return () => { active = false }
  }, [])
  return (
    <AccountPage title="Yasal Dokümanlar" subtitle="Sözleşme ve politika metinleri">
      <div className="grid gap-4 lg:gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr] lg:items-start xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className={cn(panel, 'flex gap-3 space-y-0 max-lg:rounded-[14px] max-lg:border-[#FBC300]/25 max-lg:bg-[#FBC300]/[0.12] max-lg:p-3.5 max-lg:shadow-none lg:col-start-2 lg:row-start-1')}>
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full max-lg:bg-white dark:max-lg:bg-th-bg lg:size-6"><IonInformationCircle className="size-[22px] text-[#FBC300] lg:size-6 lg:text-th-fg" /></span>
          <div className="min-w-0 space-y-1">
            <h2 className="max-lg:!text-sm max-lg:tracking-tight">Yasal Dokümanlar Merkezi</h2>
            <p className="max-lg:!text-xs max-lg:!leading-[18px]">Aşağıda TamirHanem platformu için geçerli tüm sözleşme ve politika metinleri yer almaktadır. Sürüm ve yürürlük tarihleriyle birlikte her zaman güncel metne erişebilirsiniz.</p>
          </div>
        </section>
        <ul aria-label="Yasal dokümanlar" className={cn(panel, 'divide-y divide-th-border/10 space-y-0 p-0 overflow-hidden max-lg:rounded-[14px] max-lg:divide-[#E5E7EB] max-lg:border-[#E5E7EB] max-lg:shadow-none dark:max-lg:divide-th-border/20 dark:max-lg:border-th-border/30 lg:col-start-1 lg:row-start-1 lg:row-span-2')}>
          {LEGAL_DOCUMENTS.map(doc => {
            const Icon = ICONS[doc.slug] ?? IonDocumentTextOutline
            return (
              <li key={doc.slug}>
                <Link href={LEGAL_HREF + '/' + doc.slug} className="flex min-h-11 items-center gap-3 px-3.5 py-3.5 text-th-fg lg:px-4 transition-colors hover:bg-brand-500/[0.04]">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] max-lg:bg-[#FBC300]/[0.12]">
                    <Icon aria-hidden className="size-5 text-[#FBC300] lg:size-[26px] lg:text-th-fg" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{doc.title}</span>
                    {/* Same meta line as mobile LegalPolicies: "Sürüm v1.5 • 2026-12-10". */}
                    <span className="mt-0.5 block text-[11px] font-medium text-th-fg-sub lg:mt-0 lg:text-xs lg:font-normal lg:text-th-fg-muted">{legalMeta(doc, meta[doc.slug])}</span>
                  </span>
                  <IonChevronForward aria-hidden className="size-5 shrink-0 text-th-fg-muted lg:size-4" />
                </Link>
              </li>
            )
          })}
        </ul>
        <section className={cn(panel, 'max-lg:space-y-1.5 max-lg:rounded-[14px] max-lg:border-[#E5E7EB] max-lg:p-3.5 max-lg:shadow-none dark:max-lg:border-th-border/30 lg:col-start-2 lg:row-start-2')}>
          <h2 className="max-lg:!mb-2.5 max-lg:!text-[13px]">İletişim ve Hak Kullanımı</h2>
          {CONTACT.map(([Icon, text]) => (
            <p key={text} className="flex items-start gap-2 max-lg:!text-xs max-lg:font-medium">
              <Icon aria-hidden className="mt-px size-3.5 shrink-0 text-th-fg lg:mt-0.5 lg:size-4 lg:text-th-fg-sub" />
              <span className="min-w-0 break-words">{text}</span>
            </p>
          ))}
        </section>
      </div>
      {/* "!": the [data-account-panel] p rule of globals.css outranks a plain size class, so the credit was body-sized. */}
      <IconCredit className="!text-[11px] !leading-4 max-lg:text-center lg:!text-xs" />
    </AccountPage>
  )
}
