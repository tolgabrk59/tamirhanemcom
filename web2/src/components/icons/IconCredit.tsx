import { cn } from '@/lib/utils'

/** CC BY 4.0 asks for the source, the license and a note that the icons were changed. The full texts of the other two: mobil/LICENSE.txt. */
export default function IconCredit({ className }: { className?: string }) {
  return (
    <p className={cn('text-th-fg-sub', className)}>
      Simgeler: Solar Icons, 480 Design (
      <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="license noopener noreferrer" className="underline underline-offset-2 hover:text-th-fg">CC BY 4.0</a>
      ), uyarlandı (renk ve biçim değişti); Material Design Icons, Pictogrammers (
      <a href="https://www.apache.org/licenses/LICENSE-2.0" target="_blank" rel="license noopener noreferrer" className="underline underline-offset-2 hover:text-th-fg">Apache 2.0</a>
      ); Ionicons, Ionic (
      <a href="https://github.com/ionic-team/ionicons/blob/main/LICENSE" target="_blank" rel="license noopener noreferrer" className="underline underline-offset-2 hover:text-th-fg">MIT</a>
      )
    </p>
  )
}