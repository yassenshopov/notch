import { MobileIntegrationNotice } from "../MobileIntegrationNotice"

type Props = {
  title: string
}

export function MobileStubPanel({ title }: Props) {
  return (
    <div className="notch-scroll flex h-full flex-col px-2 py-4">
      <p className="text-[15px] font-semibold tracking-tight">{title}</p>
      <MobileIntegrationNotice
        integration={title}
        className="mt-3 text-left"
        title="Not in mobile build"
      >
        This panel is omitted from the Android bundle to save space. Open Notch on desktop for the
        full experience.
      </MobileIntegrationNotice>
    </div>
  )
}