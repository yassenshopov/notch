import { isMobileNotch } from "../lib/platform/runtime"
import { useCarDriveJourney } from "../hooks/useCarDriveJourney"
import { CarDriveJourneyCard } from "./mobile/CarDriveJourneyCard"

export function CarMobileDriveControls() {
  const {
    state,
    needsAccount,
    connectAdapter,
    startJourney,
    endJourney,
    dismissDone,
  } = useCarDriveJourney()

  if (!isMobileNotch()) return null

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