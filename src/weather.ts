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
  return { text, json: parseReplyJson(text, description, lat, lng) }
}

const NOT_JSON_REPLY_EXCERPT_LENGTH = 1024

function parseReplyJson(
  text: string,
  description: string,
  lat: number,
  lng: number,
): unknown {
  try {
    return JSON.parse(text)
  } catch {
    const notJsonMessage = `OpenWeatherMap ${description} for ${lat},${lng} sent a reply that is not JSON`
    if (!text) throw new Error(notJsonMessage)
    throw new Error(
      `${notJsonMessage}: ${text.slice(0, NOT_JSON_REPLY_EXCERPT_LENGTH)}`,
    )
  }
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
    main?: { temp?: number; temp_max?: number; temp_min?: number }
    weather?: { id: number; description: string }[]
  }
  const replyProblem = `OpenWeatherMap current weather for ${lat},${lng} has no`
  if (typeof currentWeather.main?.temp !== 'number') {
    throw new Error(`${replyProblem} temperature: ${reply.text}`)
  }
  if (typeof currentWeather.main.temp_max !== 'number') {
    throw new Error(`${replyProblem} high temperature: ${reply.text}`)
  }
  if (typeof currentWeather.main.temp_min !== 'number') {
    throw new Error(`${replyProblem} low temperature: ${reply.text}`)
  }
  const condition = currentWeather.weather?.[0]
  if (!condition) {
    throw new Error(`${replyProblem} condition: ${reply.text}`)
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
  const forecast = reply.json as { list?: OpenWeatherMapForecastEntry[] }
  if (!Array.isArray(forecast.list)) {
    throw new Error(
      `OpenWeatherMap forecast for ${lat},${lng} has no list: ${reply.text}`,
    )
  }

  return forecast.list.map((forecastEntry) =>
    parseForecastEntry(forecastEntry, lat, lng),
  )
}

interface OpenWeatherMapForecastEntry {
  dt: number
  main?: { temp?: number }
  weather?: { id: number; description: string }[]
}

function parseForecastEntry(
  forecastEntry: OpenWeatherMapForecastEntry,
  lat: number,
  lng: number,
): ForecastItem {
  const entryProblem = `OpenWeatherMap forecast for ${lat},${lng} has an entry with no`
  if (typeof forecastEntry.main?.temp !== 'number') {
    throw new Error(
      `${entryProblem} temperature: ${JSON.stringify(forecastEntry)}`,
    )
  }
  const condition = forecastEntry.weather?.[0]
  if (!condition) {
    throw new Error(
      `${entryProblem} condition: ${JSON.stringify(forecastEntry)}`,
    )
  }

  return {
    timestamp: forecastEntry.dt * 1000,
    temperature: forecastEntry.main.temp,
    weatherId: condition.id,
    description: condition.description,
  }
}

function capitalizeFirstLetter(str: string): string {
  if (!str) return str
  return str.charAt(0).toUpperCase() + str.slice(1)
}

export function convertCelsius(celsius: number, unit: MeasurementUnit): number {
  if (!Number.isFinite(celsius)) {
    throw new Error(
      `convertCelsius needs a temperature in Celsius, got ${celsius}`,
    )
  }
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
