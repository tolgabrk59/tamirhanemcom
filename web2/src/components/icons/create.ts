import { createElement, forwardRef } from 'react'
import type { ForwardRefExoticComponent, ReactNode, RefAttributes, SVGProps } from 'react'

// The same names, props, classes and defaults as lucide-react 0.400, so pages only change the import path.
export interface LucideProps extends RefAttributes<SVGSVGElement>, Partial<Omit<SVGProps<SVGSVGElement>, 'ref'>> {
  size?: string | number
  absoluteStrokeWidth?: boolean
}
export type LucideIcon = ForwardRefExoticComponent<Omit<LucideProps, 'ref'> & RefAttributes<SVGSVGElement>>

/** Path data; [data, 1] when the path needs the even-odd fill rule. */
type Shape = string | [string, 1]

const kebab = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()

function create(name: string, line: boolean, draw: (color: string) => ReactNode, transform?: string): LucideIcon {
  const Icon = forwardRef<SVGSVGElement, Omit<LucideProps, 'ref'>>(
    ({ color = 'currentColor', size = 24, strokeWidth = 2, absoluteStrokeWidth, className, children, ...rest }, ref) =>
      createElement('svg', {
        ref,
        xmlns: 'http://www.w3.org/2000/svg',
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        ...(line && {
          stroke: color,
          strokeWidth: absoluteStrokeWidth ? Number(strokeWidth) * 24 / Number(size) : strokeWidth,
          strokeLinecap: 'round' as const,
          strokeLinejoin: 'round' as const,
        }),
        className: ['lucide', 'lucide-' + kebab(name), className].filter(Boolean).join(' '),
        ...rest,
      }, transform ? createElement('g', { transform }, draw(color)) : draw(color), children),
  )
  Icon.displayName = name
  return Icon
}

const paths = (shapes: Shape[], key: string, props: { fill: string; opacity?: string }) => shapes.map((shape, i) => {
  const [d, evenodd] = typeof shape === 'string' ? [shape] : shape
  return createElement('path', { key: key + i, d, ...props, ...(evenodd && { fillRule: 'evenodd' as const, clipRule: 'evenodd' as const }) })
})

/** One-color outline. It takes stroke and fill from the svg, so fill-current (also from a parent selector) fills it. */
export const lineIcon = (name: string, shapes: string[], transform?: string) =>
  create(name, true, () => shapes.map((d, i) => createElement('path', { key: i, d })), transform)

/** Solid icon: the accent layer lies under the main one. --icon-accent and --icon-accent-opacity recolor only the accent. */
export const solidIcon = (name: string, main: Shape[], accent: Shape[] = []) =>
  create(name, false, color => [
    ...paths(accent, 'a', { fill: `var(--icon-accent, ${color})`, opacity: 'var(--icon-accent-opacity, .5)' }),
    ...paths(main, 'm', { fill: color }),
  ])
