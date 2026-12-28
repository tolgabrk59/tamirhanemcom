/**
  Phone look of a titled header row, the app's GlobalHeader (below lg), shared by PanelPage and AccountPage. The row
  stays in the flow, at the top of the page box, and sticks to the top: it is the first thing on the page (PanelShell
  leaves no room above it; the row undoes the box's own top padding with phonePullTop and bleeds to the screen edges
  with negative side margins).
  A grid, symmetric like the app's header: 44px for Geri, the title column, 44px for the one button PanelHeader keeps
  above the row at the right (z 45: the bell of a signed-in user, the login of a guest; its theme button stays on the
  tab roots only). So the title is centred on the screen, with 240px at 360 and 270px at 390. The title takes two
  lines (20px) instead of being cut, its subtitle two; the page's actions get a second row, centred. So the bar is 88px
  at least and grows with its content: nothing has to know its height. From lg the row is the in-flow one. One node
  and one h1 for both widths: the server renders the same markup at every width.
  Sticky needs no scroll container of its own (overflow-x-clip on a box does not make one), and a transform on the box
  (a fade-in) holds a sticky child in place, unlike a fixed one. A titled page box has to be the first thing on its page.
*/
// gap-y-0: the row's own gap-3 (12px, for the flex row from lg) must not open a gap under an empty actions row.
export const PHONE_BAR = 'max-lg:sticky max-lg:top-0 max-lg:z-40 max-lg:grid max-lg:grid-cols-[44px_minmax(0,1fr)_44px] max-lg:grid-rows-[minmax(88px,auto)_auto] max-lg:gap-x-2 max-lg:gap-y-0 max-lg:px-2 max-lg:bg-gradient-to-b max-lg:from-[#FFD32E] max-lg:to-[#FFC507] max-lg:shadow-lg'
/** The row bleeds to the screen edges: the page box's own side padding (px-4, px-6 from md), given back below lg. */
export const PHONE_BLEED = 'max-lg:-mx-4 md:max-lg:-mx-6'
/** Round 44px Geri of the titled bar (the app: rgba(255,255,255,.25) on yellow). From lg the row draws its own arrow. */
export const PHONE_BACK = 'lg:hidden max-lg:col-start-1 max-lg:row-start-1 max-lg:self-center max-lg:flex shrink-0 items-center justify-center w-11 h-11 rounded-full border border-white/30 bg-white/25 text-[#5A5A5A]'
/** Title column of the grid: centred, two lines at most; py-2 keeps 8px of the yellow above and below it when the title
 *  and its subtitle take two lines each (88px): the row grows past 88px with them instead of filling edge to edge. */
export const PHONE_TITLE_BLOCK = 'max-lg:col-start-2 max-lg:row-start-1 max-lg:self-center max-lg:py-2 max-lg:text-center'
export const PHONE_H1 = 'max-lg:text-xl max-lg:leading-6 max-lg:font-bold max-lg:tracking-[-0.5px] max-lg:line-clamp-2'
export const PHONE_SUB = 'max-lg:line-clamp-2 max-lg:mt-0.5 max-lg:text-[13px] max-lg:font-medium max-lg:leading-[18px]'
/** Title and subtitle on the yellow ground: #5A5A5A is 4.35:1 on #FFC507, #4A4A4A 5.59:1. */
export const PHONE_TITLE = 'max-lg:text-[#4A4A4A]'
/** The actions' row: under the title, over the whole width, centred. */
export const PHONE_ACTIONS = 'max-lg:col-start-1 max-lg:col-span-3 max-lg:row-start-2 max-lg:mt-2 max-lg:ml-0 max-lg:flex-wrap max-lg:justify-center'

const isTop = (token: string) => /^(md:)?(p|py|pt)-/.test(token)

/**
  The top padding of the page box (read like paddingClasses: a phone-side class is repeated for md when the page names
  no md one; its defaults when the page names none) as the negative margin that brings the row up to the top edge of
  the box: pt-4 md:pt-6 → max-lg:-mt-4 md:max-lg:-mt-6. Below lg only (from lg the row is the in-flow one and keeps
  the box padding), so every class here carries max-lg: — a bare -mt-4 lifted the desktop title row 16px.
  A table, not a joined string: Tailwind only makes the classes it can read in the source, written out in full.
*/
const PULL: Record<string, string> = {
  'pt-0': 'max-lg:-mt-0', 'md:pt-0': 'md:max-lg:-mt-0', 'p-0': 'max-lg:-mt-0', 'md:p-0': 'md:max-lg:-mt-0', 'py-0': 'max-lg:-mt-0', 'md:py-0': 'md:max-lg:-mt-0',
  'pt-1': 'max-lg:-mt-1', 'md:pt-1': 'md:max-lg:-mt-1', 'p-1': 'max-lg:-mt-1', 'md:p-1': 'md:max-lg:-mt-1', 'py-1': 'max-lg:-mt-1', 'md:py-1': 'md:max-lg:-mt-1',
  'pt-2': 'max-lg:-mt-2', 'md:pt-2': 'md:max-lg:-mt-2', 'p-2': 'max-lg:-mt-2', 'md:p-2': 'md:max-lg:-mt-2', 'py-2': 'max-lg:-mt-2', 'md:py-2': 'md:max-lg:-mt-2',
  'pt-3': 'max-lg:-mt-3', 'md:pt-3': 'md:max-lg:-mt-3', 'p-3': 'max-lg:-mt-3', 'md:p-3': 'md:max-lg:-mt-3', 'py-3': 'max-lg:-mt-3', 'md:py-3': 'md:max-lg:-mt-3',
  'pt-4': 'max-lg:-mt-4', 'md:pt-4': 'md:max-lg:-mt-4', 'p-4': 'max-lg:-mt-4', 'md:p-4': 'md:max-lg:-mt-4', 'py-4': 'max-lg:-mt-4', 'md:py-4': 'md:max-lg:-mt-4',
  'pt-5': 'max-lg:-mt-5', 'md:pt-5': 'md:max-lg:-mt-5', 'p-5': 'max-lg:-mt-5', 'md:p-5': 'md:max-lg:-mt-5', 'py-5': 'max-lg:-mt-5', 'md:py-5': 'md:max-lg:-mt-5',
  'pt-6': 'max-lg:-mt-6', 'md:pt-6': 'md:max-lg:-mt-6', 'p-6': 'max-lg:-mt-6', 'md:p-6': 'md:max-lg:-mt-6', 'py-6': 'max-lg:-mt-6', 'md:py-6': 'md:max-lg:-mt-6',
  'pt-8': 'max-lg:-mt-8', 'md:pt-8': 'md:max-lg:-mt-8', 'p-8': 'max-lg:-mt-8', 'md:p-8': 'md:max-lg:-mt-8', 'py-8': 'max-lg:-mt-8', 'md:py-8': 'md:max-lg:-mt-8',
  'pt-10': 'max-lg:-mt-10', 'md:pt-10': 'md:max-lg:-mt-10', 'p-10': 'max-lg:-mt-10', 'md:p-10': 'md:max-lg:-mt-10', 'py-10': 'max-lg:-mt-10', 'md:py-10': 'md:max-lg:-mt-10',
  'pt-12': 'max-lg:-mt-12', 'md:pt-12': 'md:max-lg:-mt-12', 'p-12': 'max-lg:-mt-12', 'md:p-12': 'md:max-lg:-mt-12', 'py-12': 'max-lg:-mt-12', 'md:py-12': 'md:max-lg:-mt-12',
}
export function phonePullTop(tokens: string[]): string {
  const named = tokens.filter(isTop)
  const given = named.length ? [...named, ...(named.some(token => token.startsWith('md:')) ? [] : named.map(token => 'md:' + token))] : ['pt-4', 'md:pt-6']
  // An unknown value falls back to the defaults: never a class that is not written out above.
  return given.map(token => PULL[token] ?? '').filter(Boolean).join(' ') || PULL['pt-4'] + ' ' + PULL['md:pt-6']
}
