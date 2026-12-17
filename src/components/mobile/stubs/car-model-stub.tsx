type Props = {
  className?: string
  label?: string
}

export function CarModelViewer({ className, label }: Props) {
  return (
    <div
      className={className}
      aria-label={label}
      role="img"
    />
  )
}