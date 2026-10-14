import { Children } from 'react'
import { cn } from '@/lib/utils'

interface ResponsiveRowProps {
  children: React.ReactNode
  /** md ve üstünde uygulanacak grid sütunları. Örn. 'md:grid-cols-2 lg:grid-cols-3' */
  gridClassName?: string
  /** Mobilde her kartın genişliği (yatay kaydırma). Örn. 'w-[82%]' */
  mobileItemClassName?: string
  gapClassName?: string
  className?: string
  /** Ekran okuyucular için bölge adı (örn. "Popüler kategoriler") */
  label?: string
}

/**
 * Mobilde alt alta uzayan kart listesini yatay kaydırılan tek satıra çevirir,
 * md ve üstünde normal grid olarak gösterir. Hook kullanmaz (sunucu bileşenlerinde de çalışır).
 *
 * Kullanım:
 *   <ResponsiveRow gridClassName="md:grid-cols-2 lg:grid-cols-4">
 *     {items.map((i) => <Card key={i.id} {...i} />)}
 *   </ResponsiveRow>
 *
 * Masaüstünde de uzun giden listeler için `HScroll` kullanın.
 */
export default function ResponsiveRow({
  children,
  gridClassName = 'md:grid-cols-2 lg:grid-cols-3',
  mobileItemClassName = 'w-[82%]',
  gapClassName = 'gap-4',
  className,
  label,
}: ResponsiveRowProps) {
  return (
    <div
      {...(label ? { role: 'region', 'aria-label': label, tabIndex: 0 } : {})}
      className={cn(
        'flex min-w-0 max-w-full overflow-x-auto snap-x snap-mandatory scroll-pl-4 -mx-4 px-4 pb-3 [scrollbar-width:thin]',
        'md:mx-0 md:px-0 md:pb-0 md:scroll-pl-0 md:overflow-visible md:grid',
        gapClassName,
        gridClassName,
        className
      )}
    >
      {Children.map(children, (child) => (
        <div className={cn('shrink-0 snap-start', mobileItemClassName, 'md:w-auto md:shrink')}>{child}</div>
      ))}
    </div>
  )
}
