'use client'
import { useEffect, useState } from 'react'
// Mobile components/servisPaneli/ServisPaneli.tsx:642-652 has one bell, in the panel title. On the web the title bell
// (PanelHero.tsx) is drawn only on the panel itself; while it is on the page the phone header and the rail hide theirs
// (PanelHeader.tsx, PanelRail.tsx). A panel that is still loading, in setup or in error has no title bell yet and keeps
// theirs. A store, not a context: it changes under the page without a provider above it (SessionGates.tsx:23-29).
let drawn = false
const readers = new Set<() => void>()
export function titleBellDrawn(next: boolean) {
  if (next === drawn) return
  drawn = next
  for (const run of [...readers]) run()
}
export const titleBellIsDrawn = () => drawn
const subscribe = (run: () => void) => { readers.add(run); return () => { readers.delete(run) } }
/** True while the title bell of the panel is on the page. */
export function useTitleBell(): boolean {
  const [value, set] = useState(drawn)
  useEffect(() => {
    const stop = subscribe(() => set(drawn))
    set(drawn)
    return stop
  }, [])
  return value
}
