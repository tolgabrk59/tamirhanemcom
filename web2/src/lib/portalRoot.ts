/**
  Where a page-level window (portal) mounts: inside the panel scope when the page is a panel page, so it
  inherits the mobile palette and typeface; on the public site that is still document.body.
  Read on every call (not at module load): the panel layout may mount after this module.
*/
export function portalRoot(): HTMLElement {
  return document.querySelector<HTMLElement>('[data-panel]') ?? document.body
}
