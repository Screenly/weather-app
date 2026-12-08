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

const SAVED_WEATHER_NAMESPACE = 'weather'

/**
 * Fetches the weather and saves it on the device. If the fetch fails and
 * Display Errors is off, reports the error and returns the saved weather.
 * Otherwise rethrows: uncaught, the error reaches Sentry, and the panic overlay
 * when Display Errors is on.
 */
export async function loadWeather(
  fetchSnapshot: () => Promise<WeatherSnapshot>,
  savedWeatherKey: string,
  displayErrors: boolean,
): Promise<WeatherSnapshot> {
  try {
    const snapshot = await fetchSnapshot()
    writeEdgeAppCache(SAVED_WEATHER_NAMESPACE, savedWeatherKey, snapshot)
    return snapshot
  } catch (error) {
    const savedSnapshot = displayErrors
      ? null
      : readEdgeAppCache<WeatherSnapshot>(
          SAVED_WEATHER_NAMESPACE,
          savedWeatherKey,
        )
    if (!savedSnapshot) throw error

    console.warn('Failed to fetch weather, showing saved weather:', error)
    reportError(error)
    return savedSnapshot
  }
}
