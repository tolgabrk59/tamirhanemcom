import { redirect } from 'next/navigation'

// The blocked users are a section of the privacy page, like mobile PrivacySettings.
export default function BlockedUsers() {
  redirect('/profilim/gizlilik')
}
