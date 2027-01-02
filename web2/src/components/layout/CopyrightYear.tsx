'use client'

import { useEffect, useState } from 'react'

/** The year of a copyright line: hydrates against the year in the static document, then follows the device clock. */
export default function CopyrightYear({ initialYear }: { initialYear: number }) {
  const [year, setYear] = useState(initialYear)
  useEffect(() => { setYear(new Date().getFullYear()) }, [])
  return <>{year}</>
}
