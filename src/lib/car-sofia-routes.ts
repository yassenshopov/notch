import type { CarTrip } from "./car-mock"

export type CarRouteGeometry = {
  tripId: string
  from: [number, number]
  to: [number, number]
  /** [lat, lng] */
  path: [number, number][]
}

/** Mock routes in Sofia — keyed to `CAR_MOCK_SNAPSHOT.tripHistory` ids */
export const CAR_SOFIA_ROUTES: CarRouteGeometry[] = [
  {
    tripId: "trip-1",
    from: [42.6758, 23.3189],
    to: [42.6978, 23.3075],
    path: [
      [42.6758, 23.3189],
      [42.6795, 23.312],
      [42.6862, 23.308],
      [42.6925, 23.306],
      [42.6978, 23.3075],
    ],
  },
  {
    tripId: "trip-2",
    from: [42.6758, 23.3189],
    to: [42.6952, 23.4062],
    path: [
      [42.6758, 23.3189],
      [42.682, 23.335],
      [42.69, 23.355],
      [42.694, 23.385],
      [42.6952, 23.4062],
    ],
  },
  {
    tripId: "trip-3",
    from: [42.6758, 23.3189],
    to: [42.6038, 23.4562],
    path: [
      [42.6758, 23.3189],
      [42.668, 23.342],
      [42.652, 23.368],
      [42.63, 23.4],
      [42.6038, 23.4562],
    ],
  },
]

export const CAR_SOFIA_HOME: [number, number] = [42.6758, 23.3189]

export const CAR_SOFIA_MAP_CENTER: [number, number] = [42.672, 23.34]

/** Prefer full GPS polyline over any OBD-dead-reckoned `route.path`. */
export function tripMapPath(trip: CarTrip): [number, number][] {
  if (trip.gpsPath && trip.gpsPath.length >= 2) return trip.gpsPath
  if (trip.route?.path && trip.route.path.length >= 2) return trip.route.path
  return []
}

export function routesForTrips(trips: CarTrip[]): CarRouteGeometry[] {
  const routes: CarRouteGeometry[] = []
  for (const trip of trips) {
    const path = tripMapPath(trip)
    if (path.length >= 2) {
      routes.push({
        tripId: trip.id,
        from: path[0],
        to: path[path.length - 1],
        path,
      })
      continue
    }
    const mock = CAR_SOFIA_ROUTES.find((r) => r.tripId === trip.id)
    if (mock) routes.push(mock)
  }
  return routes
}