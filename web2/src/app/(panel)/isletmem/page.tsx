'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useEffect } from 'react'
import PanelHome from './PanelHome'
import { Loader } from '@/components/shared/Loader'

/** Old section addresses: the hash of the former settings section and its page today. */
const SECTIONS: Record<string, string> = {
  bilgiler: 'servis-bilgileri',
  fiyatlar: 'fiyatlar',
  imkanlar: 'imkanlar',
  saatler: 'calisma-saatleri',
  kapali: 'kapali-saatler',
  personel: 'personel',
  indirimler: 'indirimler',
  yorumlar: 'yorumlar',
}

function newAddress(query: string, hash: string) {
  const params = new URLSearchParams(query)
  const section = params.get('bolum')
  params.delete('bolum')
  const rest = params.toString()
  const key = hash.slice(1)
  const page = section === 'kazanc' ? '/isletmem/kazanc'
    : section !== 'ayarlar' ? '/isletmem'
    : Object.hasOwn(SECTIONS, key) ? '/isletmem/' + SECTIONS[key] : '/profilim'
  return page + (rest && '?' + rest)
}

export default function Business() {
  return <Suspense fallback={<Loader label="Yükleniyor…" className="flex justify-center p-4" />}><Address /></Suspense>
}

/** An old address is replaced before the panel mounts, so its requests never start and Geri does not return to it. */
function Address() {
  const router = useRouter()
  const params = useSearchParams()
  const old = params.has('bolum')
  const query = params.toString()
  useEffect(() => {
    if (old) router.replace(newAddress(query, window.location.hash))
  }, [old, query, router])
  return old ? <Loader label="Yükleniyor…" className="flex justify-center p-4" /> : <PanelHome />
}
