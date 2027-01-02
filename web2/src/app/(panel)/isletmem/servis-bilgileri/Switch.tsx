import type { ComponentProps } from 'react'

/** The mobile Switch: a checkbox with a 44px touch area. The important margin beats the owner panel's own label rule. */
export default function Switch(props: Omit<ComponentProps<'input'>, 'type' | 'role' | 'className'>) {
  return (
    <input
      {...props}
      type="checkbox"
      role="switch"
      className="relative !m-0 h-11 w-12 shrink-0 cursor-pointer appearance-none rounded-lg outline-offset-2 before:absolute before:inset-x-0 before:top-2 before:h-7 before:rounded-full before:bg-gray-500 before:transition-colors after:absolute after:left-1 after:top-3 after:size-5 after:rounded-full after:bg-white after:transition-transform checked:before:bg-mobile-brand checked:after:translate-x-5 checked:after:bg-mobile-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 disabled:cursor-default disabled:opacity-50 dark:focus-visible:outline-blue-300"
    />
  )
}
