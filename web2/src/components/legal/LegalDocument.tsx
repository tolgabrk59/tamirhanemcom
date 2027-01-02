import { Children, isValidElement } from 'react'
import type { LucideIcon } from '@/components/icons'
import { ListTree } from '@/components/icons'
import { MciAlertCircle, MciArrowLeft } from '@/components/icons/mobil'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkBreaks from 'remark-breaks'
import { getActiveLegalDocument, resolveLegalPlaceholders, type LegalSlug } from '@/lib/legal'
import { foldTr } from '@/lib/tr-text'
import PanelBack from '@/components/panel/PanelBack'
import PanelPage from '@/components/panel/PanelPage'

interface LegalDocumentProps {
  slug: LegalSlug
  icon: LucideIcon
  /** Inside the panel shell: its page container and card instead of the public offset, glow and glass; the title stays the only h1. */
  panel?: boolean
}

interface TocItem {
  id: string
  text: string
}

function formatDate(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString('tr-TR', { year: 'numeric', month: 'long', day: 'numeric' })
}

function slugify(text: string): string {
  return foldTr(text).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'bolum'
}

function textOf(node: React.ReactNode): string {
  return Children.toArray(node)
    .map((c) => (typeof c === 'string' || typeof c === 'number' ? String(c) : isValidElement(c) ? textOf((c.props as { children?: React.ReactNode }).children) : ''))
    .join('')
}

const isUpper = (s: string) => {
  const letters = s.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü]/g, '')
  return letters.length >= 4 && letters === letters.toLocaleUpperCase('tr-TR')
}

/**
 * Strapi'deki belgeler iki biçimde geliyor: gerçek markdown başlıkları (#) veya
 * "1. KAPSAM VE AMAÇ" gibi numaralı BÜYÜK HARFLİ satırlar. İkincisini h2'ye çevirip
 * içindekiler tablosunu üretiyoruz; içerik metnine dokunmuyoruz.
 */
function structure(md: string): { content: string; toc: TocItem[] } {
  const out: string[] = []
  const toc: TocItem[] = []
  let firstH1Skipped = false
  for (const line of md.split(/\r?\n/)) {
    const t = line.trim()
    const heading = /^(#{1,3})\s+(.+?)\s*#*$/.exec(t)
    if (heading) {
      const level = heading[1].length
      const text = heading[2].replace(/[*_`]/g, '').trim()
      if (level === 1 && !firstH1Skipped) { firstH1Skipped = true; out.push(line); continue }
      if (level <= 2) toc.push({ id: slugify(text), text })
      out.push(line)
      continue
    }
    const numbered = /^(\d{1,2}(?:\.\d{1,2})?)\.?\s+(\S.{2,90})$/.exec(t)
    // parantez içi (örn. 'KVKK m.5-6') büyük harf testine dahil edilmez
    if (numbered && isUpper(numbered[2].replace(/\([^)]*\)/g, '')) && !/^\d{1,2}\.\d{1,2}\s/.test(t)) {
      toc.push({ id: slugify(t), text: t })
      out.push('', `## ${t}`, '')
      continue
    }
    out.push(line)
  }
  return { content: out.join('\n'), toc }
}

/** Strapi'deki aktif yasal belge sürümünü sayfa olarak gösterir (uzun belgelerde içindekiler tablosuyla). */
export default async function LegalDocument({ slug, icon: Icon, panel = false }: LegalDocumentProps) {
  const doc = await getActiveLegalDocument(slug)
  // Pages built before the placeholder fix can be revalidated; resolve again at render time.
  const { content, toc } = doc ? structure(resolveLegalPlaceholders(doc.content)) : { content: '', toc: [] as TocItem[] }
  const showToc = toc.length >= 4
  const card = panel ? 'rounded-2xl border border-mobile-line bg-white dark:border-th-border/30 dark:bg-th-bg' : 'glass-card'

  const Heading = (Tag: 'h2' | 'h3') =>
    function H({ children }: { children?: React.ReactNode }) {
      return <Tag id={slugify(textOf(children))}>{children}</Tag>
    }

  const body = (
    <>
        {doc ? (
          <>
            {/* Panel: from lg the title row of PanelPage (arrow, title, version line); below lg centred, 16px under the bar. */}
            <div className={panel ? 'text-center mt-4 mb-6 lg:mt-0 lg:flex lg:items-center lg:gap-3 lg:text-left' : 'mb-8 lg:mb-10'}>
              {panel && <PanelBack />}
              <div className={panel ? 'w-16 h-16 rounded-full bg-brand-500/10 border-2 border-brand-500 flex items-center justify-center mx-auto mb-5 lg:hidden' : 'grid size-12 place-items-center rounded-xl bg-brand-500 text-mobile-text mb-4'}>
                <Icon className={panel ? 'w-8 h-8 text-brand-500' : 'size-6'} />
              </div>
              <div className={panel ? 'lg:min-w-0 lg:flex-1' : undefined}>
                <h1 className={panel ? 'text-2xl font-display font-extrabold mb-2 lg:mb-0 lg:text-3xl lg:tracking-tight' : 'text-[2rem] sm:text-4xl lg:text-5xl font-display font-extrabold tracking-[-0.035em] leading-[1.18]'}>{doc.title}</h1>
                {panel ? (
                  // The panel copy reads like mobile LegalModal.tsx: "Sürüm v1.5 • Yürürlük 2026-12-10".
                  <p className="text-th-fg-muted text-sm lg:text-base lg:text-th-fg-sub">
                    Sürüm {doc.version}
                    {doc.effectiveDate && <> • Yürürlük {doc.effectiveDate}</>}
                  </p>
                ) : (
                <p className="mt-2 text-sm text-th-fg-sub">
                  Sürüm {doc.version.replace(/^v/i, '')}
                  {doc.effectiveDate && <> · Yürürlük: {formatDate(doc.effectiveDate)}</>}
                </p>
                )}
              </div>
            </div>

            <div className={showToc ? 'lg:grid lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-8 lg:items-start' : panel ? 'mx-auto max-w-4xl lg:mx-0' : ''}>
              {showToc && (
                <>
                  {/* Mobil: açılır liste */}
                  <details className={`lg:hidden ${card} mb-4 p-4 group`}>
                    <summary className="flex items-center gap-2 cursor-pointer font-display font-bold text-sm text-th-fg list-none">
                      <ListTree className="w-4 h-4 text-brand-500" />
                      İçindekiler
                      <span className="ml-auto text-xs text-th-fg-muted">{toc.length} bölüm</span>
                    </summary>
                    <ol className="mt-3 space-y-1.5 text-sm max-h-72 overflow-auto pr-1">
                      {toc.map((it) => (
                        <li key={it.id}>
                          <a href={`#${it.id}`} className="block py-1 text-th-fg-sub hover:text-brand-500 transition-colors">{it.text}</a>
                        </li>
                      ))}
                    </ol>
                  </details>

                  {/* Masaüstü: yapışkan yan menü */}
                  <nav aria-label="İçindekiler" className={`hidden lg:block ${card} p-4 sticky ${panel ? 'top-6' : 'top-24'} max-h-[calc(100vh-8rem)] overflow-auto`}>
                    <p className="flex items-center gap-2 font-display font-bold text-sm text-th-fg mb-3">
                      <ListTree className="w-4 h-4 text-brand-500" />
                      İçindekiler
                    </p>
                    <ol className="space-y-1 text-[13px]">
                      {toc.map((it) => (
                        <li key={it.id}>
                          <a href={`#${it.id}`} className="block py-1 text-th-fg-sub hover:text-brand-500 transition-colors leading-snug">{it.text}</a>
                        </li>
                      ))}
                    </ol>
                  </nav>
                </>
              )}

              <article className={`${card} ${panel ? 'p-4' : 'p-6'} md:p-10 text-sm leading-relaxed text-th-fg-sub legal-md min-w-0`}>
                <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]} components={{ h2: Heading('h2'), h3: Heading('h3'), ...(panel && { h1: Heading('h2') }) }}>
                  {content}
                </ReactMarkdown>
              </article>
            </div>
          </>
        ) : (
          <div className={`${card} p-8 text-center`}>
            <MciAlertCircle className="w-8 h-8 text-red-400 mx-auto mb-3" />
            <p className="text-th-fg">Bu belge şu anda yüklenemedi.</p>
            <p className="text-th-fg-muted text-sm mt-1">
              Lütfen biraz sonra tekrar deneyin veya info@tamirhanem.com adresine yazın.
            </p>
          </div>
        )}
    </>
  )
  if (panel) return <PanelPage variant="list" back={!doc}>{body}</PanelPage>
  return (
    <div className="pt-8 pb-16 sm:pt-10 lg:pt-14">
      <section className={`section-container px-4 sm:px-6 lg:px-8 ${showToc ? 'max-w-6xl' : 'max-w-4xl'}`}>
        {body}
      </section>
    </div>
  )
}
