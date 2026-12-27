import { permanentRedirect } from 'next/navigation'

// Like mobile, the delivery terms are a section of the distance service contract: a permanent (308) redirect to it.
export default function Page() {
  permanentRedirect('/mesafeli-satis-sozlesmesi')
}
