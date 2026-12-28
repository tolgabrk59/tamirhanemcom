'use client'
// Mobile reference: components/legal/LegalModal.tsx (a document in a window of its own: the title, "Sürüm • Yürürlük",
// the text, "Kapat"), ReConsentGate.tsx:99-108 (the version asked for is the one opened; a copy at hand of another
// version is not read in its place, the link is) and CompleteGoogleProfile.tsx:180-191 (the consent text opens in the
// screen, not in a tab). The web's text source is the document page itself: src/components/legal/LegalDocument.tsx
// draws the active Strapi version (src/lib/legal.ts) at /kullanim-sartlari, /kvkk, ...; the reader reads that page and
// shows its article, so no text or version is made up here. A page that cannot be read, or one of another version than
// the one asked for, keeps the link at hand (new tab). Reading is not consenting: nothing of a form is touched, and the
// window is drawn through a portal to the body, so a click inside it is not a click on the consent label it came from.
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ExternalLink, Loader2 } from '@/components/icons'
import { MciAlertCircle, MciClose } from '@/components/icons/mobil'

export type LegalPage = { title: string; version: string; meta: string; body: string }

const TITLE_ID = 'legal-reader-title'
const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
const plain = (text: string) =>
  text
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
/** "v1.5", "1.5" and "V1.5" are one version: the page prints it without the letter, the consent status with it. */
export const sameVersion = (asked: string, atHand: string) =>
  asked.trim().replace(/^v(?=\d)/i, '') === atHand.trim().replace(/^v(?=\d)/i, '')

/**
 * The page as LegalDocument.tsx draws it: one article (class legal-md, the text), one h1 (the title) and under it the
 * line "Sürüm X · Yürürlük: ...". The text nodes React separates with comments are joined first. null: no article.
 */
export function readLegalPage(html: string): LegalPage | null {
  const page = html.replace(/<!--[\s\S]*?-->/g, '')
  const article = /<article\b[^>]*\blegal-md\b[^>]*>([\s\S]*?)<\/article>/.exec(page)
  if (!article) return null
  const heading = /<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(page)
  const meta = plain(/Sürüm\s+([^<]+)/.exec(page.slice(heading ? heading.index + heading[0].length : 0))?.[1] ?? '')
  return { title: plain(heading?.[1] ?? ''), version: meta.split('·')[0].trim(), meta, body: article[1] }
}

type ReaderProps = { href: string; title: string; version?: string | null; onClose: () => void }

/** One legal document in the screen. Keys are answered here before the window under it gets them; closing gives the focus back. */
export default function LegalReader({ href, title, version, onClose }: ReaderProps) {
  const [page, setPage] = useState<LegalPage | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'other' | 'failed'>('loading')
  const box = useRef<HTMLDivElement>(null)
  // The latest close callback, read from an effect that runs once: a new function per parent render must not re-run it.
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    box.current?.focus({ preventScroll: true })
    // Capture phase: the sign-in window's own Escape (closes it) and Tab trap (pulls the focus into its card) are
    // listeners on the window's bubble phase and never see a key of this window.
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        close.current()
        return
      }
      if (event.key !== 'Tab') return
      event.stopPropagation()
      const stops = [...(box.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter(
        (el) => el.tabIndex >= 0 && el.getClientRects().length > 0,
      )
      const active = document.activeElement
      // The box itself (focused on opening) counts as outside: Tab goes to the first stop, Shift+Tab to the last, never
      // on to the page behind the window.
      if (!stops.length || !box.current?.contains(active) || active === box.current) {
        event.preventDefault()
        stops[event.shiftKey ? stops.length - 1 : 0]?.focus()
      } else if (event.shiftKey ? active === stops[0] : active === stops[stops.length - 1]) {
        event.preventDefault()
        ;(event.shiftKey ? stops[stops.length - 1] : stops[0]).focus()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  // The page is read once per document and version asked for; an answer that comes after the window is gone is dropped.
  useEffect(() => {
    let active = true
    setPage(null)
    setState('loading')
    fetch(href, { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw Error(String(response.status))
        return readLegalPage(await response.text())
      })
      .then((found) => {
        if (!active) return
        if (!found) {
          setState('failed')
          return
        }
        setPage(found)
        setState(version && !sameVersion(version, found.version) ? 'other' : 'ready')
      })
      .catch(() => {
        if (active) setState('failed')
      })
    return () => {
      active = false
    }
  }, [href, version])

  // The page link stays the way to the text whenever the window cannot show it (ReConsentGate.tsx:103, the browser).
  const openElsewhere = (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-brand-500 underline"
    >
      Yeni sekmede aç <ExternalLink className="h-3.5 w-3.5" />
    </a>
  )
  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={TITLE_ID}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-2xl bg-th-bg text-th-fg shadow-2xl outline-none sm:rounded-2xl"
      >
        <div className="flex items-start gap-3 border-b border-th-border/10 p-5">
          <div className="min-w-0 flex-1">
            <h2 id={TITLE_ID} className="text-lg font-bold">
              {page?.title || title}
            </h2>
            {state === 'ready' && page?.meta && <p className="mt-1 text-xs text-th-fg-muted">Sürüm {page.meta}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-th-fg-muted transition-colors hover:bg-th-overlay/8 hover:text-th-fg"
          >
            <MciClose className="h-5 w-5 lg:h-4 lg:w-4" />
          </button>
        </div>
        {state === 'loading' && (
          <p role="status" className="flex items-center gap-2 p-6 text-sm text-th-fg-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> Metin yükleniyor...
          </p>
        )}
        {state === 'ready' && page && (
          <article
            className="legal-md min-h-0 flex-1 overflow-y-auto p-5 text-sm leading-relaxed text-th-fg-sub"
            dangerouslySetInnerHTML={{ __html: page.body }}
          />
        )}
        {state === 'other' && (
          <p role="status" className="flex items-start gap-2 p-6 text-sm text-th-fg-sub">
            <MciAlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-800 dark:text-brand-500" />
            <span>
              Elinizdeki metin {page?.version} sürümünde; istenen sürüm {version}. Güncel metni bağlantıdan açın: {openElsewhere}
            </span>
          </p>
        )}
        {state === 'failed' && (
          <p role="status" className="flex items-start gap-2 p-6 text-sm text-th-fg-sub">
            <MciAlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-800 dark:text-brand-500" />
            <span>
              Metin yüklenemedi. Bağlantıdan açabilirsiniz: {openElsewhere}
            </span>
          </p>
        )}
      </div>
    </div>,
    document.body,
  )
}

type LinkProps = { href: string; title?: string; version?: string | null; className?: string; children: ReactNode }

/**
 * A legal document name in a consent sentence: a click opens the document in the screen (LegalReader). The link itself
 * stays a link to the page in a new tab, so the browser's own ways to it keep working (modified click, middle button,
 * context menu) and the text remains reachable should the window not open.
 */
export function LegalLink({ href, title, version, className, children }: LinkProps) {
  const [open, setOpen] = useState<{ href: string; version?: string | null } | null>(null)
  const openReader = (event: MouseEvent<HTMLAnchorElement>) => {
    if ((event.button ?? 0) !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    // The focus is on the link when the window opens, so it is what the window gives it back to.
    event.currentTarget.focus({ preventScroll: true })
    setOpen({ href, version })
  }
  return (
    <>
      <a href={href} target="_blank" rel="noopener noreferrer" className={className} onClick={openReader}>
        {children}
      </a>
      {open && (
        <LegalReader
          href={open.href}
          version={open.version}
          title={title ?? (typeof children === 'string' ? children : 'Yasal Metin')}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}
