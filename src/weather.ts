import { getSetting, type MeasurementUnit } from '@screenly/edge-apps'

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

interface OpenWeatherMapReply {
  /** The reply body as sent, for error messages */
  text: string
  json: unknown
}

/** Requests an OpenWeatherMap endpoint in Celsius; throws on an HTTP error */
async function fetchOpenWeatherMapReply(
  endpoint: 'weather' | 'forecast',
  description: string,
  lat: number,
  lng: number,
  endpointParams: Record<string, string> = {},
): Promise<OpenWeatherMapReply> {
  const apiKey = getSetting<string>('openweathermap_api_key')
  if (!apiKey) {
    throw new Error(
      `OpenWeatherMap ${description} request needs an API key; check it before calling`,
    )
  }

  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lng),
    units: 'metric',
    ...endpointParams,
    appid: apiKey,
  })
  const response = await fetch(
    `https://api.openweathermap.org/data/2.5/${endpoint}?${params}`,
  )
  const text = await response.text()
  if (!response.ok) {
    throw new Error(
      `OpenWeatherMap ${description} for ${lat},${lng} failed with HTTP ${response.status}: ${text}`,
    )
  }
  return { text, json: JSON.parse(text) }
}

export async function getCurrentWeather(
  lat: number,
  lng: number,
): Promise<CurrentWeatherData> {
  const reply = await fetchOpenWeatherMapReply(
    'weather',
    'current weather',
    lat,
    lng,
  )
  const currentWeather = reply.json as {
    main?: { temp?: number; temp_max: number; temp_min: number }
    weather?: { id: number; description: string }[]
  }
  const condition = currentWeather.weather?.[0]
  if (typeof currentWeather.main?.temp !== 'number' || !condition) {
    throw new Error(
      `OpenWeatherMap current weather for ${lat},${lng} has no temperature or condition: ${reply.text}`,
    )
  }

  return {
    temperature: currentWeather.main.temp,
    weatherId: condition.id,
    description: capitalizeFirstLetter(condition.description),
    tempHigh: currentWeather.main.temp_max,
    tempLow: currentWeather.main.temp_min,
  }
}

// Get the next 7 entries from the 3-hour forecast
export async function getHourlyForecast(
  lat: number,
  lng: number,
): Promise<ForecastItem[]> {
  const reply = await fetchOpenWeatherMapReply(
    'forecast',
    'forecast',
    lat,
    lng,
    {
      cnt: '7',
    },
  )
  const forecast = reply.json as {
    list?: {
      dt: number
      main: { temp: number }
      weather?: { id: number; description: string }[]
    }[]
  }
  if (!Array.isArray(forecast.list)) {
    throw new Error(
      `OpenWeatherMap forecast for ${lat},${lng} has no list: ${reply.text}`,
    )
  }

  return forecast.list.map((forecastEntry) => ({
    timestamp: forecastEntry.dt * 1000,
    temperature: forecastEntry.main.temp,
    weatherId: forecastEntry.weather?.[0]?.id ?? 800,
    description: forecastEntry.weather?.[0]?.description || 'Weather',
  }))
}

function capitalizeFirstLetter(str: string): string {
  if (!str) return str
  return str.charAt(0).toUpperCase() + str.slice(1)
}

export function convertCelsius(celsius: number, unit: MeasurementUnit): number {
  if (unit === 'imperial') return Math.round((celsius * 9) / 5 + 32)
  return Math.round(celsius)
}

export function filterUpcomingForecast(
  forecast: ForecastItem[],
  nowTimestamp: number,
): ForecastItem[] {
  return forecast.filter(
    (forecastItem) => forecastItem.timestamp > nowTimestamp,
  )
}
