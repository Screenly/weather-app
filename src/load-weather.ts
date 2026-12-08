import {
  getSetting,
  readEdgeAppCache,
  reportError,
  writeEdgeAppCache,
  type MeasurementUnit,
} from '@screenly/edge-apps'
import {
  getCurrentWeather,
  getHourlyForecast,
  MISSING_API_KEY_ERROR,
  type CurrentWeatherData,
  type ForecastItem,
} from './weather'

/** Where the screen is, and how to show times and temperatures there */
export interface Place {
  latitude: number
  longitude: number
  timezone: string
  locale: string
  unit: MeasurementUnit
}

export interface WeatherSnapshot {
  weather: CurrentWeatherData
  forecast: ForecastItem[]
}

/**
 * Fetches the weather from OpenWeatherMap and saves it on the device. If the
 * fetch fails and Display Errors is off, reports the error and returns the
 * saved weather. Otherwise rethrows: uncaught, the error reaches Sentry, and the
 * panic overlay when Display Errors is on.
 */
export async function loadWeather(place: Place): Promise<WeatherSnapshot> {
  const savedWeatherKey = `${place.latitude},${place.longitude},${place.unit}`
  try {
    if (!getSetting<string>('openweathermap_api_key')) {
      throw new Error(MISSING_API_KEY_ERROR)
    }

    const [weather, laterForecast] = await Promise.all([
      getCurrentWeather(
        place.latitude,
        place.longitude,
        place.timezone,
        place.unit,
      ),
      getHourlyForecast(
        place.latitude,
        place.longitude,
        place.timezone,
        place.locale,
        place.unit,
      ),
    ])
    if (!weather) {
      throw new Error(
        `OpenWeatherMap returned no current weather for ${place.latitude},${place.longitude}`,
      )
    }

    const nowForecast: ForecastItem = {
      temperature: weather.temperature,
      iconSrc: weather.iconSrc,
      iconAlt: weather.iconAlt,
      timeLabel: 'NOW',
      timePeriod: undefined,
      timestamp: Date.now(),
      displayTemp: `${weather.temperature}°`,
    }
    const forecast = [nowForecast, ...laterForecast]
    const snapshot = { weather, forecast }
    writeEdgeAppCache('weather', savedWeatherKey, snapshot)
    return snapshot
  } catch (error) {
    if (getSetting<string>('display_errors') === 'true') throw error

    const savedSnapshot = readEdgeAppCache<WeatherSnapshot>(
      'weather',
      savedWeatherKey,
    )
    if (!savedSnapshot) throw error

    console.warn('Failed to fetch weather, showing saved weather:', error)
    reportError(error)
    return savedSnapshot
  }
}
