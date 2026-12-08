import {
  getSetting,
  fetchCurrentWeatherData,
  type MeasurementUnit,
} from '@screenly/edge-apps'

export const MISSING_API_KEY_ERROR =
  'OpenWeatherMap API key is required. Please configure it in the app settings.'

/** Temperatures are in Celsius; convertCelsius turns them into the display unit */
export interface CurrentWeatherData {
  temperature: number
  weatherId: number
  description: string
  tempHigh: number
  tempLow: number
}

/** One 3-hour forecast entry; the temperature is in Celsius */
export interface ForecastItem {
  timestamp: number
  temperature: number
  weatherId: number
  description: string
}

export async function getCurrentWeather(
  lat: number,
  lng: number,
): Promise<CurrentWeatherData | null> {
  // The timezone only picks the library's day/night icon, which we don't use
  const raw = await fetchCurrentWeatherData(lat, lng, 'UTC', 'metric')
  if (!raw) return null

  return {
    temperature: raw.temperature,
    weatherId: raw.weatherId,
    description: capitalizeFirstLetter(raw.description),
    tempHigh: raw.tempHigh,
    tempLow: raw.tempLow,
  }
}

// Get the next 7 entries from the 3-hour forecast
export async function getHourlyForecast(
  lat: number,
  lng: number,
): Promise<ForecastItem[]> {
  const apiKey = getSetting<string>('openweathermap_api_key')
  if (!apiKey) {
    throw new Error(
      'getHourlyForecast needs an OpenWeatherMap API key; check it before calling',
    )
  }

  try {
    const response = await fetch(
      `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lng}&units=metric&cnt=7&appid=${apiKey}`,
    )

    if (!response.ok) {
      console.warn(
        'Failed to get forecast data: OpenWeatherMap API responded with',
        response.status,
        response.statusText,
      )
      return []
    }

    const data = await response.json()

    if (data.cod !== '200' || !Array.isArray(data.list)) {
      return []
    }

    const forecastItems: ForecastItem[] = data.list.map(
      (item: {
        dt: number
        main: { temp: number }
        weather: { id: number; description: string }[]
      }) => ({
        timestamp: item.dt * 1000,
        temperature: item.main.temp,
        weatherId: item.weather?.[0]?.id ?? 800,
        description: item.weather?.[0]?.description || 'Weather',
      }),
    )

    return forecastItems
  } catch (error) {
    console.error('Failed to get forecast data:', error)
    return []
  }
}

function capitalizeFirstLetter(str: string): string {
  if (!str) return str
  return str.charAt(0).toUpperCase() + str.slice(1)
}

export function convertCelsius(celsius: number, unit: MeasurementUnit): number {
  if (unit === 'imperial') return Math.round((celsius * 9) / 5 + 32)
  return Math.round(celsius)
}
