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

export type WeatherToShow =
  | { kind: 'weather'; snapshot: WeatherSnapshot }
  | { kind: 'error'; error: unknown }
  | { kind: 'nothing' }

const SAVED_WEATHER_NAMESPACE = 'weather'

/**
 * Fetches the weather and saves it on the device. If the fetch fails, reports
 * the error to Sentry and returns the error when Display Errors is on;
 * otherwise returns the saved weather, or nothing when none is saved.
 */
export async function loadWeather(
  fetchSnapshot: () => Promise<WeatherSnapshot>,
  savedWeatherKey: string,
  displayErrors: boolean,
): Promise<WeatherToShow> {
  try {
    const snapshot = await fetchSnapshot()
    writeEdgeAppCache(SAVED_WEATHER_NAMESPACE, savedWeatherKey, snapshot)
    return { kind: 'weather', snapshot }
  } catch (error) {
    console.warn('Failed to fetch weather:', error)
    reportError(error)
    if (displayErrors) return { kind: 'error', error }

    const savedSnapshot = readEdgeAppCache<WeatherSnapshot>(
      SAVED_WEATHER_NAMESPACE,
      savedWeatherKey,
    )
    if (savedSnapshot) return { kind: 'weather', snapshot: savedSnapshot }
    return { kind: 'nothing' }
  }
}
