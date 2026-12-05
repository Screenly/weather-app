/** Why weather could not be loaded, used to pick a readable status message */
export type WeatherErrorKind =
  'missing-key' | 'invalid-key' | 'rate-limited' | 'offline' | 'service'

export class WeatherError extends Error {
  constructor(
    public readonly kind: WeatherErrorKind,
    message: string = kind,
  ) {
    super(message)
    this.name = 'WeatherError'
  }
}

/**
 * Which failure to report when both services fail:
 * - MET Norway unreachable: no connection at all
 * - OpenWeatherMap unreachable but MET Norway answered: the internet works,
 *   so report MET Norway's service problem
 * - otherwise the OpenWeatherMap problem (e.g. API key), which the user can fix
 */
export function pickReportedError(
  owmError: unknown,
  metError: unknown,
): unknown {
  const isOffline = (e: unknown) =>
    e instanceof WeatherError && e.kind === 'offline'
  if (isOffline(metError)) return metError
  if (isOffline(owmError)) return metError
  return owmError
}
