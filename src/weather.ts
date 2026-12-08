import {
  getSetting,
  getWeatherIcon,
  fetchCurrentWeatherData,
  formatTime,
  type MeasurementUnit,
} from '@screenly/edge-apps'

export const MISSING_API_KEY_ERROR =
  'OpenWeatherMap API key is required. Please configure it in the app settings.'

/** Temperatures are in Celsius; convertCelsius turns them into the display unit */
export interface CurrentWeatherData {
  temperature: number
  weatherId: number
  description: string
  iconSrc: string
  iconAlt: string
  tempHigh: number
  tempLow: number
}

export interface ForecastItem {
  temperature: number
  iconSrc: string
  iconAlt: string
  timeLabel: string
  timePeriod?: string
  timestamp: number
}

// Get current weather data
export async function getCurrentWeather(
  lat: number,
  lng: number,
  tz: string,
): Promise<CurrentWeatherData | null> {
  const raw = await fetchCurrentWeatherData(lat, lng, tz, 'metric')
  if (!raw) return null

  return {
    temperature: raw.temperature,
    weatherId: raw.weatherId,
    description: capitalizeFirstLetter(raw.description),
    iconSrc: raw.iconSrc,
    iconAlt: raw.iconAlt,
    tempHigh: raw.tempHigh,
    tempLow: raw.tempLow,
  }
}

// Get the next 7 entries from the 3-hour forecast
export async function getHourlyForecast(
  lat: number,
  lng: number,
  tz: string,
  locale: string,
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
      }) => {
        const weatherId = item.weather?.[0]?.id ?? 800
        const description = item.weather?.[0]?.description || 'Weather'
        const iconSrc = getWeatherIcon(weatherId, item.dt, tz)

        const time = formatTime(new Date(item.dt * 1000), locale, tz)
        const timeLabel = `${time.hour}:${time.minute}`
        const timePeriod = time.dayPeriod

        return {
          temperature: item.main.temp,
          iconSrc,
          iconAlt: description,
          timeLabel,
          timePeriod,
          timestamp: item.dt * 1000,
        }
      },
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
