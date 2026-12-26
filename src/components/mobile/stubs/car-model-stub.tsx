type Props = {
  className?: string
  label?: string
}

export function CarModelViewer({ className, label }: Props) {
  return (
    <div
      className={className}
      aria-label={label ?? "Vehicle"}
      role="img"
      style={{
        background:
          "radial-gradient(ellipse 80% 50% at 50% 60%, rgba(255,255,255,0.12), transparent), linear-gradient(180deg, rgba(255,255,255,0.06), rgba(0,0,0,0.2))",
      }}
    >
      <p className="flex h-full items-center justify-center text-[11px] font-medium uppercase tracking-wider text-white/35">
        Mazda 6
      </p>
    </div>
  )
}