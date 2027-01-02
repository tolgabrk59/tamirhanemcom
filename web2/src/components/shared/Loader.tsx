type LoaderProps = {
  size?: 'large' | 'small'
  label: string
  className?: string
  /** false when an ancestor already carries role="status", so the label is announced once. */
  status?: boolean
}

// Mobile reference: ActivityIndicator — size="large" while a page or list loads, size="small" in a button or row.
export function Loader({ size = 'large', label, className, status = true }: LoaderProps) {
  return (
    <span role={status ? 'status' : undefined} className={className}>
      <span aria-hidden="true" className={'inline-block animate-spin rounded-full border-[3px] border-brand-500 border-t-transparent align-middle ' + (size === 'small' ? 'size-[18px]' : 'size-8')} />
      <span className="sr-only">{label}</span>
    </span>
  )
}
