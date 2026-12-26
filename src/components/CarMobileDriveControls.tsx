import { isClerkConfigured } from "../lib/clerk-config"
import { isMobileNotch } from "../lib/platform/runtime"
import { useCarDriveJourney } from "../hooks/useCarDriveJourney"
import { CarDriveJourneyCard } from "./mobile/CarDriveJourneyCard"

function CarMobileDriveControlsLoaded() {
  const {
    state,
    needsAccount,
    connectAdapter,
    startJourney,
    endJourney,
    dismissDone,
  } = useCarDriveJourney()

  return (
    <CarDriveJourneyCard
      state={state}
      needsAccount={needsAccount}
      onStart={() => void startJourney()}
      onEnd={() => void endJourney()}
      onDismissDone={dismissDone}
      onConnectAdapter={() => void connectAdapter()}
    />
  )
}

export function CarMobileDriveControls() {
  if (!isMobileNotch() || !isClerkConfigured()) return null
  return <CarMobileDriveControlsLoaded />
}