'use client'

import { Fragment, useCallback, useState, type ReactNode } from 'react'
import { AppAlert, type AlertState } from '@/components/shared/AppAlert'
import { login, mobileButton, panel, useAccount } from '@/lib/mobil'
import { LOGIN_REQUIRED, LOGOUT_CONFIRM } from '@/lib/profileMenu'
import { cn } from '@/lib/utils'
import PanelPage from './PanelPage'

const secondary = 'inline-flex justify-center items-center min-h-11 px-4 py-2 rounded-xl font-semibold border border-th-border/30 text-th-fg'
const card = cn(panel, 'mx-auto max-w-xl py-10 text-center')

/**
  Account pages of the panel (UX only: the API checks the token on every call).
  Order matters: `!account` alone also means "loading" or "failed". The children are keyed by the account,
  so nothing of the previous user survives an account change; switching the business keeps the page.
*/
export default function RequireAccount({ guest, children }: { guest?: ReactNode; children: ReactNode }) {
  const { account, checking, error, retryAccount } = useAccount()
  if (checking) return <AccountSkeleton />
  if (error) return <AccountError retry={retryAccount} />
  if (!account) return guest ?? <LoginRequired />
  return <Fragment key={account.id}>{children}</Fragment>
}

export function LoginRequired({ title = LOGIN_REQUIRED.title, message = 'Bu sayfayı görmek için giriş yapın.' }: { title?: string; message?: string }) {
  return (
    // From lg the card stands in the middle of the content area; in a flex column it needs its own width to stay max-w-xl.
    <PanelPage variant="list" className="space-y-3 lg:flex lg:flex-col lg:justify-center lg:min-h-[60dvh]">
      <section className={cn(card, 'lg:w-full')}>
        <h1 className="text-xl font-bold text-th-fg">{title}</h1>
        <p className="text-sm text-th-fg-sub">{message}</p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button type="button" className={mobileButton} onClick={login}>Giriş Yap</button>
          <button
            type="button"
            className={secondary}
            onClick={() => window.dispatchEvent(new CustomEvent('open-login-modal', { detail: { tab: 'register' } }))}
          >
            Kayıt Ol
          </button>
        </div>
      </section>
    </PanelPage>
  )
}

export function AccountSkeleton() {
  return (
    <PanelPage variant="list" className="space-y-3">
      <div role="status" className="space-y-3">
        <span className="sr-only">Hesap bilgileri yükleniyor…</span>
        {['h-8 w-1/2', 'h-24', 'h-24'].map((size, i) => (
          <div key={i} aria-hidden className={cn('animate-pulse rounded-2xl bg-th-overlay/10', size)} />
        ))}
      </div>
    </PanelPage>
  )
}

function AccountError({ retry }: { retry: () => void }) {
  const [alert, show] = useState<AlertState>(null)
  const close = useCallback(() => show(null), [])
  function logout() {
    localStorage.removeItem('th_user')
    window.dispatchEvent(new Event('th-auth'))
    window.dispatchEvent(new CustomEvent('th-logout'))
  }
  const askLogout = () =>
    show({
      title: LOGOUT_CONFIRM.title,
      message: LOGOUT_CONFIRM.message,
      buttons: [
        { text: LOGOUT_CONFIRM.cancel, style: 'cancel' },
        { text: LOGOUT_CONFIRM.confirm, style: 'destructive', onPress: logout },
      ],
    })
  return (
    <PanelPage variant="list" className="space-y-3">
      <section className={card}>
        <p role="alert" className="font-semibold text-th-fg">Hesap bilgileri alınamadı.</p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button type="button" className={mobileButton} onClick={retry}>Tekrar dene</button>
          <button type="button" className={secondary} onClick={askLogout}>Çıkış Yap</button>
        </div>
      </section>
      <AppAlert alert={alert} onClose={close} />
    </PanelPage>
  )
}
