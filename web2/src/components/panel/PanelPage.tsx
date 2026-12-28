'use client'

import { MciArrowLeft } from '@/components/icons/mobil'
import { cn } from '@/lib/utils'
import { useGoBack } from './useGoBack'
import { PHONE_ACTIONS, PHONE_BACK, PHONE_BAR, PHONE_BLEED, PHONE_H1, PHONE_SUB, PHONE_TITLE, PHONE_TITLE_BLOCK, phonePullTop } from './phoneBar'

export type PanelVariant = 'list' | 'grid' | 'form' | 'split'

type Props = {
  /** list/grid/split: the content area, the whole room right of the rail from lg; form: a readable column. */
  variant?: PanelVariant
  /** Side column (summary, help); stacked under the content below lg (tablet is one flow, §4.7). */
  aside?: React.ReactNode
  /** Grid for the direct children: 1 column, 2 from md, 3 from xl. */
  columns?: 1 | 2 | 3
  title?: string
  /** Lets a long title take a second line instead of being cut (narrow phone with an action beside it). */
  wrapTitle?: boolean
  subtitle?: string
  icon?: React.ReactNode
  back?: boolean
  onBack?: () => void
  actions?: React.ReactNode
  className?: string
  children: React.ReactNode
}

const WIDTH: Record<PanelVariant, string> = {
  list: 'lg:max-w-none',
  grid: 'lg:max-w-none',
  split: 'lg:max-w-none',
  // A form stays readable; with an aside the page width is used by the two columns.
  form: 'max-w-3xl',
}
/**
  From lg the readable column (max-w-3xl = 48rem) stands in the middle of the whole window, not of the room right of the
  80px rail: its left margin is the centring margin less half the rail (2.5rem), and never less than 0, so on a window too
  narrow for that the box starts at the rail's edge instead of sliding under it. The right margin stays auto (mx-auto).
  100% is the width of main. A box without a top width fills the room: no margin rule (mx-auto has nothing to centre).
  Written out in full: Tailwind only makes the classes it can read.
*/
const LEFT: Record<string, string> = {
  'max-w-3xl': 'lg:ml-[max(0px,calc((100%_-_48rem)_/_2_-_2.5rem))]',
}
// Grid items keep their own height (items-start): a short slider or card does not stretch over its row.
const COLUMNS = { 1: '', 2: 'md:grid md:grid-cols-2 md:items-start md:gap-4', 3: 'md:grid md:grid-cols-2 xl:grid-cols-3 md:items-start md:gap-4' }
// A page's own sections (`.section-container`: mx-auto max-w-7xl px-4 sm:px-6 lg:px-8, the public pages' wrapper) would
// centre themselves at 1280px inside the wide box and pad a second time. From lg, inside a box without a top width
// (the readable column keeps its sections as they are), they take the box's width and its padding. Written out in full:
// Tailwind only makes the classes it can read.
const WIDE_SECTIONS = 'lg:[&_.section-container]:max-w-none lg:[&_.section-container]:px-0'
const isPad = (token: string) => /^(md:)?(p|px|py|pt|pb)-/.test(token)
const isTop = (token: string) => /^(md:)?(p|py|pt)-/.test(token)
const isBottom = (token: string) => /^(md:)?(p|py|pb)-/.test(token)
/** Opt-in of a page: on the phone its content meets the titled bar with no gap (a cover photo that starts at the bar). */
const FLUSH = 'bar-flush'


/**
  Vertical padding of the page box. Defaults: 16px top and bottom on the phone, 24px from md. A given
  class overrides only its own side (pt-4 keeps the default bottom, pb-0 the default top), and a
  phone-side class is repeated for md so the md default does not win over it (pt-0 stays 0 on md).
*/
export function paddingClasses(tokens: string[]): string {
  const pad = tokens.filter(isPad)
  const top = pad.filter(isTop)
  const bottom = pad.filter(isBottom)
  const repeat = (list: string[]) => list.filter(token => !token.startsWith('md:')).map(token => 'md:' + token)
  return [...new Set([
    ...(top.length ? [...top, ...(top.some(token => token.startsWith('md:')) ? [] : repeat(top))] : ['pt-4 md:pt-6']),
    ...(bottom.length ? bottom : ['pb-4 md:pb-6']),
  ])].join(' ')
}

/**
  Page container of the panel (DESIGN-SYSTEM.md §4.7). It adds no outer offset: PanelShell owns the top
  bar, the rail and the bottom bar. Phone: one column, px-4; 768–1023: two columns where asked; from lg a list, grid
  or split page fills the room right of the rail (no top width; 32px at the edges from xl), so a wide screen shows more
  cards side by side instead of empty margins. A form keeps its readable column (max-w-3xl), centred in the whole
  window where there is room (LEFT above). A margin, not a transform: a transformed box slid under the rail on a
  narrow window and was the containing block of every fixed child (windows, the bubble).
*/
export default function PanelPage({
  variant = 'list', aside, columns = 1, title, wrapTitle, subtitle, icon, back, onBack, actions, className, children,
}: Props) {
  const header = title || actions || back
  const goBack = useGoBack()
  // Padding stays on the outer box; everything else (space-y-*, ...) belongs to the children's direct
  // parent. Without an aside or a column grid the children are rendered directly, so page classes reach
  // the blocks as they did before the shell.
  const tokens = (className ?? '').split(/\s+/).filter(Boolean)
  const padding = paddingClasses(tokens)
  const rest = tokens.filter(token => !isPad(token) && token !== FLUSH)
  const direct = !aside && columns === 1
  // With space-y on the box the header's own margin would double the gap to the first block.
  const spaced = direct && rest.some(token => token.startsWith('space-y-'))
  const width = aside ? 'lg:max-w-none' : WIDTH[variant]
  // A titled row is the bar on the phone (PHONE_BAR); title-less pages keep the old row, and the bar as it was.
  const titled = !!title
  // The titled row is the bar on the phone: it undoes the box's top padding there and bleeds to the screen edges.
  const phoneBar = titled && cn(PHONE_BAR, PHONE_BLEED, phonePullTop(tokens))
  return (
    <div data-panel-page className={cn('mx-auto w-full px-4 md:px-6 xl:px-8', LEFT[width], padding, width, width === 'lg:max-w-none' && WIDE_SECTIONS, direct && rest)}>
      {header && (
        <div data-panel-title={titled ? '' : undefined} className={cn('flex items-center gap-3', phoneBar, !spaced && 'mb-4', titled && tokens.includes(FLUSH) && 'max-lg:mb-0')}>
          {titled && (
            <button type="button" onClick={onBack ?? goBack} aria-label="Geri" className={PHONE_BACK}>
              <MciArrowLeft size={24} />
            </button>
          )}
          {back && (
            <button type="button" onClick={onBack ?? goBack} aria-label="Geri" className={cn('w-11 h-11 shrink-0 items-center justify-center text-th-fg', !titled && onBack ? 'flex' : 'hidden lg:flex')}>
              <MciArrowLeft size={24} aria-hidden />
            </button>
          )}
          {icon && <div className={cn('w-9 h-9 shrink-0 items-center justify-center', titled ? 'hidden lg:flex' : 'flex')}>{icon}</div>}
          {title && (
            <div className={cn('min-w-0 flex-1', titled && PHONE_TITLE_BLOCK)}>
              <h1 className={cn('font-display text-2xl lg:text-3xl font-extrabold tracking-tight text-th-fg', titled && cn(PHONE_H1, PHONE_TITLE), !wrapTitle && 'lg:truncate')}>{title}</h1>
              {subtitle && <p className={cn('text-sm lg:text-base text-th-fg-sub', titled && cn(PHONE_SUB, PHONE_TITLE))}>{subtitle}</p>}
            </div>
          )}
          {actions && <div data-panel-actions={titled ? '' : undefined} className={cn('flex items-center gap-2 ml-auto', titled && PHONE_ACTIONS)}>{actions}</div>}
        </div>
      )}
      {direct ? children : aside ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <div className={cn('min-w-0', rest)}>{children}</div>
          <aside className="lg:sticky lg:top-6 self-start min-w-0">{aside}</aside>
        </div>
      ) : (
        <div className={cn('min-w-0', COLUMNS[columns], rest, rest.some(token => token.startsWith('space-y-')) && 'md:space-y-0')}>{children}</div>
      )}
    </div>
  )
}
