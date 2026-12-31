import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Ana sayfa başlığındaki fırça vurgusu: metin gri kalır, altına marka sarısı kısa bir fırça çizilir. */
export function Mark({ children }: { children: ReactNode }) {
  return (
    <span className="relative inline-block">
      {children}
      <svg viewBox="0 0 220 18" aria-hidden="true" className="absolute -bottom-[0.15em] left-0 w-full fill-brand-500">
        <path d="M2 14Q75 -5 178 3Q211 6 219 12Q160 7 83 13L15 18L23 13Z" />
      </svg>
    </span>
  )
}

/** Editoryal vurgu: ana sayfadaki kullanıcı yorumlarıyla aynı Georgia italik. */
export function Quote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn('text-pretty text-xl italic leading-relaxed sm:text-2xl sm:leading-relaxed', className)} style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}>
      {children}
    </p>
  )
}

interface PublicPageHeaderProps {
  eyebrow?: ReactNode
  title: ReactNode
  description?: ReactNode
  /** Sağdaki sütun: arama, seçici ya da kısa bilgi. */
  aside?: ReactNode
  className?: string
  /** Başlığın altındaki ek satırlar: arama kutusu, sayaç satırı vb. */
  children?: ReactNode
}

/**
  Giriş öncesi sayfaların ortak başlığı. Ana sayfayla aynı çizgi: sol hizalı başlık, sarı yalnızca
  kısa çizgide ve fırça vurgusunda; rozet, parıltı ve ortalanmış başlık yok.
 */
export default function PublicPageHeader({ eyebrow, title, description, aside, className, children }: PublicPageHeaderProps) {
  return (
    <header className={cn('pt-8 sm:pt-10 lg:pt-14', className)}>
      <div className={aside ? 'grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-end lg:gap-12' : undefined}>
        <div>
          {eyebrow && (
            <p className="mb-3 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.14em] text-th-fg-sub">
              <span className="h-px w-8 shrink-0 bg-brand-500" aria-hidden />
              {eyebrow}
            </p>
          )}
          <h1 className="pb-[0.12em] font-display text-[2rem] font-extrabold leading-[1.18] tracking-[-0.035em] text-th-fg [word-spacing:0.03em] sm:text-4xl lg:text-5xl">
            {title}
          </h1>
          {description && (
            <p className="mt-3 max-w-[52ch] text-balance text-sm font-medium leading-relaxed text-th-fg-sub sm:mt-4 sm:text-base lg:text-[clamp(1rem,1.28vw,1.3rem)]">
              {description}
            </p>
          )}
        </div>
        {aside && <div className="min-w-0">{aside}</div>}
      </div>
      {children && <div className="mt-6 lg:mt-8">{children}</div>}
    </header>
  )
}
