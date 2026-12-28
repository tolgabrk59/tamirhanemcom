import { Loader } from '@/components/shared/Loader'

export default function Loading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <Loader label="Yükleniyor..." />
    </div>
  )
}
