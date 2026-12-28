import { createElement, forwardRef } from 'react'
import type { SVGProps } from 'react'
import type { LucideIcon, LucideProps } from '../create'

/** Path data of a filled path, or a tag with its own attributes (Ionicons draws many icons with strokes). */
type Shape = string | [string, SVGProps<SVGElement>]

/** One-color icon with the props of the other icons. The drawing fixes its line widths, as the font of the mobile app does: strokeWidth has no effect. */
export function mobileIcon(name: string, box: number, shapes: Shape[]): LucideIcon {
  const Icon = forwardRef<SVGSVGElement, Omit<LucideProps, 'ref'>>(
    ({ color = 'currentColor', size = 24, strokeWidth: _width, absoluteStrokeWidth: _absolute, className, children, ...rest }, ref) =>
      createElement('svg', {
        ref,
        xmlns: 'http://www.w3.org/2000/svg',
        width: size,
        height: size,
        viewBox: `0 0 ${box} ${box}`,
        fill: 'none',
        className: ['lucide', className].filter(Boolean).join(' '),
        ...rest,
      }, shapes.map((shape, key) => {
        const [tag, props] = typeof shape === 'string' ? ['path', { d: shape }] as const : shape
        return createElement(tag, { key, ...props, fill: props.fill ?? color, ...(props.stroke && { stroke: color }) })
      }), children),
  )
  Icon.displayName = name
  return Icon
}
