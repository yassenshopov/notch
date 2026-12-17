import { CarDataProvider } from "./context/CarDataContext"
import { DEFAULT_CAR_ID } from "./lib/car-mock"
import { MobileApp } from "./components/MobileApp"
import { TimerEngineProvider } from "./hooks/useTimerEngine"

export default function AppMobile() {
  return (
    <TimerEngineProvider>
      <CarDataProvider carId={DEFAULT_CAR_ID}>
        <main className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden">
          <MobileApp />
        </main>
      </CarDataProvider>
    </TimerEngineProvider>
  )
}