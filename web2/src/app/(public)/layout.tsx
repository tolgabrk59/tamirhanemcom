import SiteChrome from '@/components/layout/SiteChrome'
import styles from './Public.module.css'

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.site}>
      <SiteChrome>{children}</SiteChrome>
    </div>
  )
}
