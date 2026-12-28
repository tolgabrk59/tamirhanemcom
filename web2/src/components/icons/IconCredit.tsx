import { cn } from '@/lib/utils'

/** CC BY 4.0 asks for the source, the license and a note that the icons were changed. */
export default function IconCredit({ className }: { className?: string }) {
  return (
    <p className={cn('text-th-fg-sub', className)}>
      Simgeler: Solar Icons, 480 Design (
      <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="license noopener noreferrer" className="underline underline-offset-2 hover:text-th-fg">CC BY 4.0</a>
      ), uyarlandı (renk ve biçim değişti)
    </p>
  )
}