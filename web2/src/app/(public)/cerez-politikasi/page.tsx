import { permanentRedirect } from 'next/navigation'

// Like mobile, the cookie policy is a section of the Privacy Policy: the address is a permanent (308) redirect to it.
export default function Page() {
  permanentRedirect('/gizlilik')
}
