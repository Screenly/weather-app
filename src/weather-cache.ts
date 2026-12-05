import {
  readEdgeAppCache,
  writeEdgeAppCache,
  type MeasurementUnit,
} from '@screenly/edge-apps'
import type { CurrentWeatherData, ForecastItem } from './weather'

const NAMESPACE = 'weather-app'
const KEY = 'last-weather'
// Older data is too misleading to show as the current weather
export const MAX_SAVED_AGE_MS = 12 * 60 * 60 * 1000

/** Last weather that loaded successfully, kept for when the screen is offline */
export interface SavedWeather {
  savedAt: number
  latitude: number
  longitude: number
  cityName: string
  countryCode: string
  // Temperatures are stored already converted, so they only fit this unit
  unit: MeasurementUnit
  weather: CurrentWeatherData
  forecast: ForecastItem[]
}

export function saveWeather(entry: Omit<SavedWeather, 'savedAt'>): void {
  writeEdgeAppCache(NAMESPACE, KEY, { ...entry, savedAt: Date.now() })
}

/**
 * Saved weather for these coordinates and unit, or null if there is none or
 * it is too old. Forecast hours that have already passed are dropped.
 */
export function loadSavedWeather(
  latitude: number,
  longitude: number,
  unit: MeasurementUnit,
  now = Date.now(),
): SavedWeather | null {
  const saved = readEdgeAppCache<SavedWeather>(NAMESPACE, KEY)
  if (
    !saved ||
    typeof saved.savedAt !== 'number' ||
    !saved.weather ||
    !Array.isArray(saved.forecast) ||
    saved.latitude !== latitude ||
    saved.longitude !== longitude ||
    saved.unit !== unit ||
    now - saved.savedAt > MAX_SAVED_AGE_MS
  ) {
    return null
  }

  const forecast = saved.forecast.filter(
    (item) => item.timeLabel === 'NOW' || item.timestamp > now,
  )
  // "NOW" on its own is not a forecast
  return { ...saved, forecast: forecast.length > 1 ? forecast : [] }
}
