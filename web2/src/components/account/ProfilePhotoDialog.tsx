'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { MciAccountCircle, MciCamera, MciClose, MciImage, MciShieldCheck, MciTrashCan } from '@/components/icons/mobil'
import { AppAlert, type AlertState } from '@/components/shared/AppAlert'
import { AVATAR_TYPES, avatarError } from '@/lib/profileRules'
import { cn } from '@/lib/utils'
import { Loader } from '@/components/shared/Loader'

const action = 'flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[10px] px-4 py-3 text-sm lg:gap-2 lg:rounded-xl font-bold transition hover:brightness-95'

type Props = {
  photo: string
  hint: string
  upload: (file: File, signal: AbortSignal) => Promise<void>
  /** Left out when there is nothing to remove. */
  remove?: (signal: AbortSignal) => Promise<void>
  onClose: (changed: boolean) => void
}

/** Mobile "Profil Fotoğrafı" window. The page decides where the photo is stored; the texts are the same for all. */
export default function ProfilePhotoDialog({ photo, hint, upload, remove, onClose }: Props) {
  const [busy, setBusy] = useState(false)
  const [alert, show] = useState<AlertState>(null)
  const closeAlert = useCallback(() => show(null), [])
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  async function run(work: (signal: AbortSignal) => Promise<void>, success: string, failure: string) {
    const { signal } = (request.current = new AbortController())
    setBusy(true)
    try {
      await work(signal)
      if (!signal.aborted) show({ title: 'Başarılı', message: success, buttons: [{ text: 'Tamam', onPress: () => onClose(true) }] })
    } catch (error) {
      if (!signal.aborted) show({ title: 'Hata', message: failure + ': ' + (error as Error).message })
    } finally {
      if (!signal.aborted) setBusy(false)
    }
  }

  function pick(input: HTMLInputElement) {
    const file = input.files?.[0]
    if (!file) return
    const invalid = avatarError(file)
    if (invalid) show({ title: 'Hata', message: invalid })
    else void run(signal => upload(file, signal), 'Profil fotoğrafınız güncellendi!', 'Profil fotoğrafı yüklenirken bir hata oluştu')
    input.value = ''
  }

  const askRemove = (work: NonNullable<Props['remove']>) => show({
    title: 'Profil Fotoğrafını Kaldır',
    message: 'Profil fotoğrafınızı kaldırmak istediğinizden emin misiniz?',
    buttons: [
      { text: 'İptal', style: 'cancel' },
      { text: 'Kaldır', style: 'destructive', onPress: () => void run(work, 'Profil fotoğrafınız kaldırıldı!', 'Profil fotoğrafı kaldırılırken bir hata oluştu') },
    ],
  })

  // One window at a time: the browser's top layer would keep the alert under an open <dialog>.
  if (alert) return <AppAlert alert={alert} onClose={closeAlert} />

  const file = (label: string, icon: ReactNode, colors: string, camera?: boolean) => (
    <label className={cn(action, colors, 'cursor-pointer focus-within:ring-2 focus-within:ring-th-fg', busy && 'pointer-events-none opacity-50')}>
      {icon}
      {label}
      <input
        type="file"
        className="sr-only"
        accept={AVATAR_TYPES.join(',')}
        capture={camera ? 'user' : undefined}
        disabled={busy}
        onChange={event => pick(event.target)}
      />
    </label>
  )
  return (
    <Window busy={busy} close={() => onClose(false)}>
      <div className="flex flex-col items-center gap-2.5 pb-5 pt-4 lg:gap-2 lg:py-4">
        <div className="flex size-20 items-center justify-center overflow-hidden rounded-full border-2 border-brand-500 bg-mobile-icon dark:bg-brand-500/15 lg:size-24 lg:border-brand-500/60">
          {busy ? <Loader label="Yükleniyor..." />
            : photo
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={photo} alt="Profil fotoğrafı" className="size-full object-cover" />
              : <MciAccountCircle aria-hidden className="size-12 text-th-fg" />}
        </div>
        <p className="text-center text-xs font-medium text-th-fg-sub lg:text-sm lg:font-normal">{hint}</p>
      </div>
      <div className="space-y-2 lg:space-y-2.5">
        {file('Galeriden Seç', <MciImage aria-hidden className="size-[18px]" />, 'bg-mobile-brand text-mobile-ink')}
        {file('Fotoğraf Çek', <MciCamera aria-hidden className="size-[18px]" />, 'bg-amber-400 text-mobile-ink', true)}
        {remove && (
          <button type="button" disabled={busy} onClick={() => askRemove(remove)} className={cn(action, 'bg-red-600 text-white disabled:opacity-50')}>
            <MciTrashCan aria-hidden className="size-[18px]" />
            Fotoğrafı Kaldır
          </button>
        )}
      </div>
      <p className="mt-3 flex items-center justify-center gap-1 text-[10px] italic text-th-fg-sub lg:mt-4 lg:gap-1.5 lg:text-xs lg:not-italic">
        <MciShieldCheck aria-hidden className="size-3 lg:size-3.5" />
        Fotoğraflarınız güvenli bir şekilde işlenir
      </p>
    </Window>
  )
}

function Window({ busy, close, children }: { busy: boolean; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  // Layout effect: close() gives the focus back while the element is still in the page.
  useLayoutEffect(() => {
    const node = dialog.current
    node?.showModal()
    return () => node?.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-labelledby="profile-photo-title"
      className="m-auto w-[calc(100%-2rem)] max-w-[320px] rounded-2xl bg-white p-0 text-th-fg shadow-xl backdrop:bg-black/60 dark:bg-th-bg lg:max-w-sm lg:backdrop:bg-black/50"
      onCancel={event => { event.preventDefault(); if (!busy) close() }}
      onClick={event => { if (event.target === event.currentTarget && !busy) close() }}
    >
      <div className="p-4 lg:p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 id="profile-photo-title" className="flex items-center gap-2 text-lg font-bold">
            <MciAccountCircle aria-hidden className="size-5 text-[#FBC300] lg:text-th-fg" />
            Profil Fotoğrafı
          </h2>
          <button type="button" aria-label="Kapat" disabled={busy} onClick={close} className="-mr-2 grid size-11 place-items-center text-th-fg-sub disabled:opacity-50">
            <span className="grid size-8 place-items-center rounded-full max-lg:bg-slate-500/10"><MciClose aria-hidden className="size-5" /></span>
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
