import { permanentRedirect } from 'next/navigation'

// Like mobile, the preliminary information form is a section of the distance service contract: a permanent (308) redirect to it.
export default function Page() {
  permanentRedirect('/mesafeli-satis-sozlesmesi')
}
