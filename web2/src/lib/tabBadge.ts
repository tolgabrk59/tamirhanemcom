'use client'

// The tab shows the unread notifications: a red count on the favicon and "(n) " before the page title.
// The count comes from notification-badge (the same the bell draws); nothing is fetched here.
// Every open tab gets the push message from the service worker, so all of them update on their own.
// The base title is the page's own; only the prefix is added and removed, so the router's titles stay intact.
const SIZE = 32
const RED = '#E53935'
let iconLink: HTMLLinkElement | null = null
let original: string | undefined
let shown = -1
const strip = (title: string) => title.replace(/^\(\d+\) /, '')

function link(): HTMLLinkElement | null {
  if (iconLink?.isConnected) return iconLink
  // The app's own icon, not the apple-touch one.
  iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]') ?? null
  return iconLink
}
function draw(count: number) {
  const url = link()?.href
  if (url && !url.startsWith('data:')) original = url
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const context = canvas.getContext('2d')
  if (!context) return ''
  if (original) {
    const image = new Image()
    image.src = original!
    try { context.drawImage(image, 0, 0, SIZE, SIZE) } catch { /* A broken icon leaves the badge on an empty square. */ }
  }
  const label = count > 9 ? '9+' : String(count)
  const width = label.length > 1 ? 20 : 16
  context.fillStyle = RED
  context.beginPath()
  context.roundRect(SIZE - width - 1, 1, width, 15, 7.5)
  context.fill()
  context.fillStyle = '#fff'
  context.font = 'bold 11px system-ui, sans-serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(label, SIZE - width / 2 - 1, 8.5)
  return canvas.toDataURL('image/png')
}

/** Sets the tab to the unread count (0 restores the icon and the title). */
export function setTabBadge(count: number) {
  const value = Math.max(0, Math.min(99, Math.floor(count)))
  if (value === shown) return
  shown = value
  const node = link()
  if (value > 0) {
    const href = draw(value)
    if (node && href) node.href = href
  } else if (node && original) node.href = original
  reapply()
}

// The router rewrites document.title on navigation; the prefix is put back, and a title written by another
// page is kept as the base so it is not doubled.
export function reapply() {
  const base = strip(document.title)
  if (shown > 0) {
    if (document.title !== `(${shown}) ${base}`) document.title = `(${shown}) ${base}`
  } else if (document.title !== base) document.title = base
}
function onHeadChange() {
  // A hidden tab skips the work; it catches up when it comes back (visibilitychange below).
  if (document.hidden) return
  reapply()
}
let watching = false
export function watchTabTitle() {
  if (watching || typeof MutationObserver === 'undefined') return
  watching = true
  new MutationObserver(onHeadChange).observe(document.head, { childList: true, subtree: true, characterData: true })
  document.addEventListener('visibilitychange', onHeadChange)
}
export function clearTabBadge() {
  // On the notifications page, or back on the tab, or after a push was opened: the icon and the title return to
  // normal. The next publish (a new push or the 60 s read) draws the count again.
  const node = link()
  if (node && original) node.href = original
  shown = 0
  reapply()
}
