import type { ReactNode } from 'react'

interface HomeSectionProps {
  id?: string
  title: string
  description?: string
  action?: ReactNode
  children: ReactNode
}

export default function HomeSection({ id, title, description, action, children }: HomeSectionProps) {
  return (
    <section id={id} aria-label={title} className="scroll-mt-16 py-8 sm:py-11 lg:py-14">
      <div className="mx-auto max-w-[1680px] px-4 sm:px-8 lg:px-[4vw]">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-x-5 gap-y-2 sm:mb-7">
          <div>
            <h2 className="text-balance font-display text-[1.65rem] font-extrabold leading-tight tracking-[-0.035em] text-th-fg sm:text-3xl lg:text-4xl">
              {title}
            </h2>
            {description && <p className="mt-2 max-w-2xl text-pretty text-sm leading-relaxed text-th-fg-sub sm:text-base">{description}</p>}
          </div>
          {action}
        </div>
        {children}
      </div>
    </section>
  )
}
