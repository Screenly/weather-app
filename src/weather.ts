import {
  getSetting,
  getWeatherIcon,
  formatTime,
  isValidWeatherResponse,
  type MeasurementUnit,
} from '@screenly/edge-apps'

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

export interface CurrentWeatherData {
  temperature: number
  weatherId: number
  description: string
  iconSrc: string
  iconAlt: string
  tempHigh: number
  tempLow: number
  displayTemp: string
}

export interface ForecastItem {
  temperature: number
  iconSrc: string
  iconAlt: string
  timeLabel: string
  timePeriod?: string
  timestamp: number
  displayTemp: string
}

function getApiKey(): string {
  const apiKey = getSetting<string>('openweathermap_api_key')
  if (!apiKey) throw new WeatherError('missing-key')
  return apiKey
}

function errorForStatus(response: Response): WeatherError {
  const detail = `OpenWeatherMap responded with ${response.status} ${response.statusText}`
  if (response.status === 401) return new WeatherError('invalid-key', detail)
  if (response.status === 429) return new WeatherError('rate-limited', detail)
  return new WeatherError('service', detail)
}

/**
 * Get current weather data.
 * @throws {WeatherError} with the reason when weather could not be loaded
 */
export async function getCurrentWeather(
  lat: number,
  lng: number,
  tz: string,
  unit: MeasurementUnit,
): Promise<CurrentWeatherData> {
  const apiKey = getApiKey()

  let response: Response
  try {
    response = await fetch(
      `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lng}&units=${unit}&appid=${apiKey}`,
    )
  } catch (error) {
    // fetch only rejects when the request could not be made at all
    throw new WeatherError('offline', String(error))
  }

  if (!response.ok) throw errorForStatus(response)

  const data = await response.json().catch(() => null)
  const weatherId = data?.weather?.[0]?.id
  if (!data || !isValidWeatherResponse(data) || !weatherId) {
    throw new WeatherError('service', 'Unexpected OpenWeatherMap response')
  }

  const temperature = Math.round(data.main.temp)
  const tempHigh = Number.isFinite(data.main.temp_max)
    ? Math.round(data.main.temp_max)
    : temperature
  const tempLow = Number.isFinite(data.main.temp_min)
    ? Math.round(data.main.temp_min)
    : temperature
  const description: string = data.weather[0].description || ''
  const tempSymbol = unit === 'imperial' ? '°F' : '°C'

  return {
    temperature,
    weatherId,
    description: capitalizeFirstLetter(description),
    iconSrc: getWeatherIcon(weatherId, Math.floor(Date.now() / 1000), tz),
    iconAlt: description || 'Weather icon',
    tempHigh,
    tempLow,
    displayTemp: `${temperature}${tempSymbol}`,
  }
}

// Get hourly forecast (current conditions + next 7 entries from 3-hour forecast)
export async function getHourlyForecast(
  lat: number,
  lng: number,
  tz: string,
  locale: string,
  unit: MeasurementUnit,
  currentWeather: CurrentWeatherData | null,
): Promise<ForecastItem[]> {
  const apiKey = getSetting<string>('openweathermap_api_key')
  if (!apiKey) return []

  try {
    const response = await fetch(
      `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lng}&units=${unit}&cnt=7&appid=${apiKey}`,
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
        const temperature = Math.round(item.main.temp)
        const weatherId = item.weather?.[0]?.id ?? 800
        const description = item.weather?.[0]?.description || 'Weather'
        const iconSrc = getWeatherIcon(weatherId, item.dt, tz)

        const time = formatTime(new Date(item.dt * 1000), locale, tz)
        const timeLabel = `${time.hour}:${time.minute}`
        const timePeriod = time.dayPeriod

        return {
          temperature,
          iconSrc,
          iconAlt: description,
          timeLabel,
          timePeriod,
          timestamp: item.dt * 1000,
          displayTemp: `${temperature}°`,
        }
      },
    )

    // Prepend current weather as "NOW" if available
    if (currentWeather) {
      const nowItem: ForecastItem = {
        temperature: currentWeather.temperature,
        iconSrc: currentWeather.iconSrc,
        iconAlt: currentWeather.iconAlt,
        timeLabel: 'NOW',
        timePeriod: undefined,
        timestamp: Date.now(),
        displayTemp: `${currentWeather.temperature}°`,
      }
      return [nowItem, ...forecastItems]
    }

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
