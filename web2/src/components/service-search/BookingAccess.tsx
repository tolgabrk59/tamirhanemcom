'use client'

import Link from 'next/link'
import { createContext, useContext, useRef } from 'react'
import { login, token, useAccount } from '@/lib/mobil'

const Booking = createContext<{blocked:boolean; checking:boolean; allow:()=>boolean} | null>(null)

export function useBookingAccess() {
  const access = useContext(Booking)
  if (!access) throw new Error('BookingAccess missing')
  return access
}

export function BookingAccess({children}: {children: React.ReactNode}) {
  const {account, checking, error, retryAccount} = useAccount()
  const dialog = useRef<HTMLDialogElement>(null)
  const blocked = checking || !!error || !!account?.service
  function allow() {
    if (!blocked && (account || !token())) return true
    dialog.current?.showModal()
    return false
  }
  return <Booking.Provider value={{blocked, checking, allow}}>
    {children}
    <dialog ref={dialog} aria-labelledby="booking-access" className="m-auto max-w-[min(90vw,26rem)] rounded-2xl bg-th-bg p-6 text-th-fg backdrop:bg-black/60">
      <h2 id="booking-access" className="text-lg font-bold">Randevu Oluşturulamıyor</h2>
      <p className="my-4">{account?.service
        ? 'Servis hesabı ile başka bir servisten randevu alamazsınız. Lütfen kişisel hesabınız ile giriş yapın.'
        : error || (checking ? 'Hesabınız kontrol ediliyor.' : 'Lütfen randevu seçiminizi tekrarlayın.')}</p>
      <div className="flex justify-end gap-3">
        <button onClick={()=>dialog.current?.close()}>İptal</button>
        {account?.service && <button className="btn-gold rounded-xl px-4 py-2" onClick={()=>{
          dialog.current?.close()
          localStorage.removeItem('th_user')
          window.dispatchEvent(new Event('th-auth'))
          login()
        }}>Hesap Değiştir</button>}
        {error && <button onClick={()=>{dialog.current?.close(); retryAccount()}}>Tekrar dene</button>}
      </div>
    </dialog>
  </Booking.Provider>
}

export function BookingLink({href,className,children}: {href:string;className:string;children:React.ReactNode}) {
  const {blocked,allow} = useBookingAccess()
  return blocked ? <button type="button" className={className} onClick={allow}>{children}</button>
    : <Link href={href} className={className} onClick={event=>{if (!allow()) event.preventDefault()}}>{children}</Link>
}
