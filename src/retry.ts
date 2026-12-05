import { WeatherError } from './weather-error'

const MINUTE = 60 * 1000

export const REFRESH_MS = 15 * MINUTE
// No connection: requests fail on the device, so retrying often costs nothing
export const OFFLINE_RETRY_MS = 1 * MINUTE
// Service errors and rate limits: back off so we don't burn the customer's
// OpenWeatherMap quota or get throttled by MET Norway
export const BACKOFF_MS = [2 * MINUTE, 4 * MINUTE, 8 * MINUTE]
// ±20% random spread so screens that failed together don't retry together
const JITTER = 0.2

/**
 * Delay before the next weather update.
 * @param error - why the last update failed, or null if it worked
 * @param failures - consecutive failed updates, including this one
 */
export function getNextUpdateDelay(
  error: unknown,
  failures: number,
  random: () => number = Math.random,
): number {
  if (error === null) return REFRESH_MS
  if (error instanceof WeatherError && error.kind === 'offline') {
    return OFFLINE_RETRY_MS
  }

  const base = BACKOFF_MS[failures - 1] ?? REFRESH_MS
  const spread = 1 + (random() * 2 - 1) * JITTER
  return Math.round(base * spread)
}
