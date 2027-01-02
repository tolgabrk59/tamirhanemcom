'use client'

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import Link from 'next/link'
import { Nfc } from '@/components/icons'
import { IonAlertCircle, IonCalendar, IonCardOutline, IonCheckmark, IonClose, IonLockClosed, IonPhonePortraitOutline, IonRefresh, IonShieldCheckmark, IonTimeOutline, MciBankOutline } from '@/components/icons/mobil'
import { payMoney, summaryDate, type PaymentSummary } from '@/lib/paymentReturn'
import { portalRoot } from '@/lib/portalRoot'
import styles from './PaymentScreens.module.css'

/** The title takes the focus; the badge flies in from the place of the processing ring (middle of the screen). */
function useArrival(title: RefObject<HTMLHeadingElement | null>, badge?: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    title.current?.focus({ preventScroll: true })
    const node = badge?.current
    if (!node || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const box = node.getBoundingClientRect()
    const x = window.innerWidth / 2 - box.left - box.width / 2
    const y = window.innerHeight / 2 - box.top - box.height / 2
    const flight = node.animate([{ transform: `translate(${x}px, ${y}px) scale(1.2)` }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.3,.9,.25,1)' })
    return () => flight.cancel()
  }, [title, badge])
}

function Lines({ summary, className }: { summary?: PaymentSummary | null; className: string }) {
  return <>
    {summary?.services?.map((line, index) => <div key={index} className={className}><span>{line.label}</span><span>{payMoney(line.amount)}</span></div>)}
    {!!summary?.discountAmount && <div className={`${className} ${styles.discount}`}><span>{summary.discountLabel || 'İndirim'}</span><span>−{payMoney(summary.discountAmount)}</span></div>}
  </>
}

/** Left card of the payment screen; the card fields themselves belong to NomuPay. */
export function PaymentCard({ children }: { children: ReactNode }) {
  return (
    <section className={`${styles.theme} ${styles.card} ${styles.formCard}`} aria-labelledby="kart-odeme">
      <div className={styles.cardHead}>
        <span className={styles.cardIcon} aria-hidden><IonCardOutline size={22} /></span>
        <div>
          <h2 id="kart-odeme">Kart ile ödeme</h2>
          <small>Banka veya kredi kartı</small>
        </div>
        <div className={styles.provider}>
          <span><Image src="/odeme/nomupay.png" alt="NomuPay" width={1049} height={601} unoptimized /></span>
          <small>3D Secure · güvenli ödeme altyapısı</small>
        </div>
      </div>
      {children}
    </section>
  )
}

export function PaymentSummaryCard({ summary, amount }: { summary?: PaymentSummary | null; amount: number | null }) {
  const date = summaryDate(summary)
  const note = [Number(summary?.businessRating) > 0 && '★ ' + Number(summary?.businessRating).toFixed(1).replace('.', ','), summary?.businessNote].filter(Boolean).join(' · ')
  return (
    <aside className={`${styles.theme} ${styles.card} ${styles.summary}`} aria-label="Sipariş özeti">
      {summary?.business && (
        <div className={styles.business}>
          {summary.businessImage && <Image src={summary.businessImage} alt="" width={64} height={64} unoptimized />}
          <div><b>{summary.business}</b>{note && <small>{note}</small>}</div>
        </div>
      )}
      {(date || summary?.vehicle) && (
        <div className={styles.facts}>
          {date && <div><span>Tarih</span><b>{date}</b></div>}
          {summary?.vehicle && <div><span>Araç</span><b>{summary.vehicle}</b></div>}
        </div>
      )}
      <Lines summary={summary} className={styles.line} />
      <div className={styles.total}><span>Ödenecek tutar</span><b>{payMoney(amount)}</b></div>
      <p className={styles.secure}><IonShieldCheckmark aria-hidden size={18} /><span><b>Güvenli Ödeme</b> 3D Secure ile korunur</span></p>
    </aside>
  )
}

const STEPS = ['Kart doğrulanıyor', 'Banka onayı bekleniyor', 'Randevunuz oluşturuluyor']

/** step: 0 while the server still says pending, 2 once it has consumed the payment. In a portal: above both bars. */
export function PaymentProcessingOverlay({ step }: { step: 0 | 2 }) {
  const panel = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    panel.current?.focus()
    // Nothing here can be activated, so Tab stays on the window.
    const hold = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      event.preventDefault()
      panel.current?.focus()
    }
    document.addEventListener('keydown', hold)
    return () => document.removeEventListener('keydown', hold)
  }, [])
  return createPortal(
    <div className={`${styles.theme} ${styles.overlay}`}>
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="odeme-isleniyor" className={styles.window}>
        <div className={styles.ring} aria-hidden><span><IonLockClosed size={34} /></span></div>
        <div role="status" aria-live="polite">
          <h2 id="odeme-isleniyor">Ödemeniz işleniyor</h2>
          <p>Lütfen bu sayfayı kapatmayın.</p>
        </div>
        <ol className={styles.steps}>
          {STEPS.map((text, index) => (
            <li key={text} className={index < step ? styles.stepDone : index === step ? styles.stepNow : ''} aria-current={index === step ? 'step' : undefined}>
              <i aria-hidden>{index < step && <IonCheckmark size={14} />}</i>{text}
            </li>
          ))}
        </ol>
      </div>
    </div>,
    portalRoot(),
  )
}

/** What the bank frame shows after the 303 return: no header, no bar, no booking steps. */
export function PaymentReturnCover() {
  return createPortal(
    <div className={`${styles.theme} ${styles.cover}`} role="status">
      <span className={styles.spinner} aria-hidden />
      <p>Ödemeniz doğrulanıyor…</p>
    </div>,
    portalRoot(),
  )
}

function Support() {
  return <Link className={styles.support} href="/profilim/destek">Sorun mu yaşıyorsunuz? Destek Alın</Link>
}

export function PaymentSuccessScreen({ amount, appointmentId, summary }: { amount: number | null; appointmentId: number | null; summary?: PaymentSummary | null }) {
  const title = useRef<HTMLHeadingElement | null>(null)
  const badge = useRef<HTMLDivElement | null>(null)
  const [now] = useState(() => new Date())
  useArrival(title, badge)
  const date = summaryDate(summary)
  return (
    <section className={`${styles.theme} ${styles.card} ${styles.success}`} aria-labelledby="odeme-sonuc">
      <div className={styles.approved}>
        <div ref={badge} className={`${styles.badge} ${styles.badgeOk}`} aria-hidden><IonCheckmark size={64} /></div>
        <span className={styles.pill}>ONAYLANDI</span>
        <h1 id="odeme-sonuc" ref={title} tabIndex={-1}>Ödemeniz onaylandı</h1>
        <div className={styles.paidAmount}>{payMoney(amount)}</div>
        {appointmentId && <p>Randevu No <strong>#{appointmentId}</strong></p>}
        <div className={styles.waiting}>
          <div className={styles.waitingHead}>
            {summary?.businessImage && <Image src={summary.businessImage} alt="" width={46} height={46} unoptimized />}
            <div>
              <b>Şimdi işletmenin onayı bekleniyor</b>
              <small>{summary?.business || 'İşletme'} onaylayınca size bildirim göndereceğiz.</small>
            </div>
          </div>
          <ol className={styles.path}>
            <li className={styles.pathDone}><i aria-hidden><IonCheckmark size={14} /></i>Ödeme alındı</li>
            <li className={styles.pathNow} aria-current="step"><i aria-hidden><u /></i>İşletme onayı</li>
            <li><i aria-hidden>3</i>Randevu kesinleşir</li>
          </ol>
        </div>
        <div className={styles.actions}>
          <Link className={styles.secondary} href="/oto-yikama">Ana Sayfa</Link>
          <Link className={styles.primary} href="/profilim/randevular"><IonCalendar size={20} aria-hidden />Randevuma Git</Link>
        </div>
        <div className={styles.links}><Link href="/profilim/odeme/gecmis">Ödeme Geçmişi</Link><Support /></div>
      </div>
      <div className={styles.printer}>
        <div className={styles.bankCard} aria-hidden>
          <div><b>BANKA KARTI</b><span className={styles.cardTick}><IonCheckmark size={18} /></span></div>
          <div><span className={styles.chip} /><Nfc size={22} /></div>
          <div className={styles.cardNumber}>•••• •••• •••• ••••</div>
          <small>ÖDEME ONAYLANDI</small>
        </div>
        <div className={styles.slot} aria-hidden />
        <div className={styles.paperBox}>
          <div className={styles.paper}>
            <b className={styles.paperTitle}>TAMİRHANEM</b>
            <small>{now.toLocaleDateString('tr-TR')} · {now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</small>
            <hr />
            {summary?.business && <div className={styles.paperLine}><span>{summary.business}</span></div>}
            <Lines summary={summary} className={styles.paperLine} />
            {summary && <hr />}
            <div className={`${styles.paperLine} ${styles.paperTotal}`}><span>TOPLAM</span><span>{payMoney(amount)}</span></div>
            <hr />
            {date && <div className={styles.paperLine}><span>Randevu</span><span>{date}</span></div>}
            {appointmentId && <div className={styles.paperLine}><span>Randevu No</span><span>#{appointmentId}</span></div>}
            <div className={styles.barcode} aria-hidden />
            <small>Teşekkür ederiz</small>
          </div>
        </div>
      </div>
    </section>
  )
}

/** message is the server's own text: only it knows whether the card was charged, so nothing is claimed here. */
export function PaymentFailureScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  const title = useRef<HTMLHeadingElement | null>(null)
  const badge = useRef<HTMLDivElement | null>(null)
  useArrival(title, badge)
  return (
    <section className={`${styles.theme} ${styles.card} ${styles.narrow}`} aria-labelledby="odeme-sonuc">
      <div ref={badge} className={`${styles.badge} ${styles.badgeBad}`} aria-hidden><IonClose size={64} /></div>
      <h1 id="odeme-sonuc" ref={title} tabIndex={-1}>Ödeme tamamlanamadı</h1>
      <p>Randevunuz henüz oluşturulmadı.</p>
      <div className={styles.reason}><IonAlertCircle aria-hidden size={20} /><span>{message}</span></div>
      <ul className={styles.tips}>
        <li><i aria-hidden><IonCardOutline size={17} /></i>Başka bir kartla deneyin</li>
        <li><i aria-hidden><IonPhonePortraitOutline size={17} /></i>SMS kodunu süresi dolmadan girin</li>
        <li><i aria-hidden><MciBankOutline size={17} /></i>Sorun sürerse bankanızı arayın</li>
      </ul>
      <div className={styles.actions}>
        <Link className={styles.secondary} href="/oto-yikama">Ana Sayfaya Dön</Link>
        <button type="button" className={styles.primary} onClick={onRetry}><IonRefresh size={20} aria-hidden />Tekrar Dene</button>
      </div>
      <div className={styles.links}><Link href="/profilim/randevular">Randevularıma Git</Link><Link href="/profilim/odeme/gecmis">Ödeme Geçmişi</Link><Support /></div>
    </section>
  )
}

/** Refund, review and unverified: neither green nor red, and no way to start another payment. */
export function NeutralPaymentScreen({ title, message, onCheck }: { title: string; message: string; onCheck: () => void }) {
  const heading = useRef<HTMLHeadingElement | null>(null)
  useArrival(heading)
  return (
    <section className={`${styles.theme} ${styles.card} ${styles.narrow}`} aria-labelledby="odeme-sonuc">
      <div className={`${styles.badge} ${styles.badgeNeutral}`} aria-hidden><IonTimeOutline size={64} /></div>
      <h1 id="odeme-sonuc" ref={heading} tabIndex={-1}>{title}</h1>
      <p>{message}</p>
      <div className={styles.actions}>
        <Link className={styles.secondary} href="/profilim/randevular">Randevularıma Git</Link>
        <button type="button" className={styles.primary} onClick={onCheck}>Durumu Tekrar Kontrol Et</button>
      </div>
      <div className={styles.links}><Link href="/profilim/odeme/gecmis">Ödeme Geçmişi</Link><Link href="/oto-yikama">Ana Sayfaya Dön</Link><Support /></div>
    </section>
  )
}
