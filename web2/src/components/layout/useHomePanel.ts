'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

// Shared by the two full-screen panels opened from the home page.
export function useHomePanel(close: () => void) {
  const router = useRouter()
  const ref = useRef<HTMLDialogElement>(null)
  const [leaving, leave] = useState(false)
  const target = useRef('')
  const closing = useRef(false)

  function dismiss(url = '') {
    if (closing.current) return
    closing.current = true
    target.current = url
    if (history.state?.thHomePanel) history.back()
    else leave(true)
  }
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    const previous = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    const originalUrl = location.href
    if (!history.state?.thHomePanel) history.pushState({thHomePanel:true}, '', originalUrl)
    function back() { closing.current = true; leave(true) }
    window.addEventListener('popstate', back)
    return () => {
      window.removeEventListener('popstate', back)
      document.documentElement.style.overflow = previous
      dialog.close()
      if (history.state?.thHomePanel && location.href === originalUrl) history.back()
    }
  }, [])
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => {
      close()
      // The target is a page of its own: it goes on for whoever is signed in now (another tab may have changed
      // that meanwhile); the page decides what a guest may see.
      if (target.current) router.push(target.current)
    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 210)
    return () => clearTimeout(timer)
  }, [leaving, close, router])
  return {ref, leaving, dismiss}
}
