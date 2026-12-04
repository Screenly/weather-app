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
