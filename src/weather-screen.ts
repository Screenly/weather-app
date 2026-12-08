import {
  readEdgeAppCache,
  reportError,
  writeEdgeAppCache,
} from '@screenly/edge-apps'
import type { CurrentWeatherData, ForecastItem } from './weather'

export interface WeatherSnapshot {
  weather: CurrentWeatherData
  forecast: ForecastItem[]
}

export type WeatherScreen =
  | { kind: 'content'; snapshot: WeatherSnapshot }
  | { kind: 'error'; error: unknown }
  | { kind: 'abort' }

const CACHE_NAMESPACE = 'weather'

/**
 * Follows the Edge App data flow: fetch → cache → show content; on a failed
 * fetch, report it to Sentry, then show the error when Display Errors is on,
 * otherwise fall back to the cached snapshot, otherwise abort (show nothing).
 */
export async function resolveWeatherScreen(
  fetchSnapshot: () => Promise<WeatherSnapshot>,
  cacheKey: string,
  displayErrors: boolean,
): Promise<WeatherScreen> {
  try {
    const snapshot = await fetchSnapshot()
    writeEdgeAppCache(CACHE_NAMESPACE, cacheKey, snapshot)
    return { kind: 'content', snapshot }
  } catch (error) {
    console.warn('Failed to fetch weather:', error)
    reportError(error)
    if (displayErrors) return { kind: 'error', error }

    const cachedSnapshot = readEdgeAppCache<WeatherSnapshot>(
      CACHE_NAMESPACE,
      cacheKey,
    )
    if (cachedSnapshot) return { kind: 'content', snapshot: cachedSnapshot }
    return { kind: 'abort' }
  }
}
