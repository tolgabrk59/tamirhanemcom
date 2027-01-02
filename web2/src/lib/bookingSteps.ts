const titles = {
  'form-vehicle': 'Araç Seçimi',
  'form-services': 'Hizmetler',
  'form-provider': 'Servis Seçimi',
  'form-date': 'Tarih/Saat',
  'form-confirm': 'Onay',
} as const

export type FlowStep = keyof typeof titles

type Entry = {
  detail?: boolean
  campaign?: 'single' | 'multiple'
  locked?: boolean
  noShow?: boolean
}

export function bookingSteps(entry: Entry, ready: Partial<Record<FlowStep, boolean>>) {
  const compact = entry.locked || entry.detail || entry.campaign === 'single'
  const fixed = entry.noShow || entry.campaign === 'multiple'
  let reachable = true
  const steps = []
  for (const key of Object.keys(titles) as FlowStep[]) {
    const hidden = (key === 'form-services' && compact) || (key === 'form-provider' && (compact || fixed))
    if (!hidden) steps.push({ key, label: titles[key], number: steps.length + 1, reachable })
    reachable = reachable && !!ready[key]
  }
  return steps
}
