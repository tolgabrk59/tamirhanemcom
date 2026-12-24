import { redirect } from 'next/navigation'

// The payment methods page is gone; old links land on the payment history.
export default function PaymentMethods() {
  redirect('/profilim/odeme/gecmis')
}
