import type { MeasurementUnit } from '@screenly/edge-apps'
import { WeatherError } from './weather-error'

/**
 * MET Norway Locationforecast 2.0 (https://api.met.no) is a free weather API
 * that needs no key and allows commercial use (CC BY 4.0 / NLOD 2.0). It is
 * the fallback when OpenWeatherMap is not configured or is unavailable.
 *
 * Terms we follow (https://docs.api.met.no/doc/TermsOfService):
 * - Simple cross-origin GET only, no custom headers. The browser's Origin
 *   header identifies the app, since browsers cannot set User-Agent.
 * - Coordinates limited to 4 decimals (5+ decimals get 403).
 * - No new request before the Expires response header has passed.
 * - Credit "MET Norway" on screen wherever the data is shown.
 */

const MET_NORWAY_URL =
  'https://api.met.no/weatherapi/locationforecast/2.0/compact'
const DEFAULT_TTL_MS = 30 * 60 * 1000

export const MET_NORWAY_ATTRIBUTION = 'Weather data from MET Norway'

export interface MetNorwayTimestep {
  time: string
  data: {
    instant: { details: { air_temperature?: number } }
    next_1_hours?: { summary: { symbol_code: string } }
    next_6_hours?: { summary: { symbol_code: string } }
    next_12_hours?: { summary: { symbol_code: string } }
  }
}

export interface MetNorwayResponse {
  properties: { timeseries: MetNorwayTimestep[] }
}

// MET symbol code (without _day/_night/_polartwilight) ->
// [OpenWeatherMap condition ID, description]. Mapping to OWM IDs lets the
// existing icon and background logic work unchanged.
const SYMBOLS: Record<string, [number, string]> = {
  clearsky: [800, 'clear sky'],
  fair: [801, 'fair'],
  partlycloudy: [802, 'partly cloudy'],
  cloudy: [804, 'cloudy'],
  fog: [741, 'fog'],
  lightrain: [500, 'light rain'],
  rain: [501, 'rain'],
  heavyrain: [502, 'heavy rain'],
  lightrainshowers: [520, 'light rain showers'],
  rainshowers: [521, 'rain showers'],
  heavyrainshowers: [522, 'heavy rain showers'],
  lightsleet: [612, 'light sleet'],
  sleet: [611, 'sleet'],
  heavysleet: [611, 'heavy sleet'],
  lightsleetshowers: [612, 'light sleet showers'],
  sleetshowers: [613, 'sleet showers'],
  heavysleetshowers: [613, 'heavy sleet showers'],
  lightsnow: [600, 'light snow'],
  snow: [601, 'snow'],
  heavysnow: [602, 'heavy snow'],
  lightsnowshowers: [620, 'light snow showers'],
  snowshowers: [621, 'snow showers'],
  heavysnowshowers: [622, 'heavy snow showers'],
}

export function mapSymbolCode(symbolCode: string | undefined): {
  weatherId: number
  description: string
} {
  const base = (symbolCode ?? '').replace(/_(day|night|polartwilight)$/, '')
  const known = SYMBOLS[base]
  if (known) return { weatherId: known[0], description: known[1] }

  // All *thunder* variants (e.g. lightrainshowersandthunder)
  if (base.includes('thunder')) {
    if (base.startsWith('light')) {
      return { weatherId: 210, description: 'light thunderstorm' }
    }
    if (base.startsWith('heavy')) {
      return { weatherId: 212, description: 'heavy thunderstorm' }
    }
    return { weatherId: 211, description: 'thunderstorm' }
  }

  return { weatherId: 800, description: 'clear sky' }
}

export function getSymbolCode(step: MetNorwayTimestep): string | undefined {
  const { next_1_hours, next_6_hours, next_12_hours } = step.data
  return (
    next_1_hours?.summary.symbol_code ??
    next_6_hours?.summary.symbol_code ??
    next_12_hours?.summary.symbol_code
  )
}

/** MET Norway only returns Celsius */
export function convertTemperature(
  celsius: number,
  unit: MeasurementUnit,
): number {
  return unit === 'imperial' ? (celsius * 9) / 5 + 32 : celsius
}

let cache: { key: string; expires: number; data: MetNorwayResponse } | null =
  null

export function clearMetNorwayCache(): void {
  cache = null
}

function isValidResponse(data: unknown): data is MetNorwayResponse {
  const series = (data as Partial<MetNorwayResponse> | null)?.properties
    ?.timeseries
  return Array.isArray(series) && series.length > 0
}

function getExpiry(response: Response): number {
  const expires = Date.parse(response.headers.get('Expires') ?? '')
  return Number.isFinite(expires) && expires > Date.now()
    ? expires
    : Date.now() + DEFAULT_TTL_MS
}

/**
 * Fetch the location forecast. The result is reused until its Expires time,
 * so current weather and the hourly forecast share one request.
 * @throws {WeatherError} 'offline' when the request could not be made,
 * 'service' for any other failure
 */
export async function fetchMetNorway(
  lat: number,
  lng: number,
): Promise<MetNorwayResponse> {
  const latitude = Number(lat.toFixed(4))
  const longitude = Number(lng.toFixed(4))
  const key = `${latitude},${longitude}`

  if (cache && cache.key === key && Date.now() < cache.expires) {
    return cache.data
  }

  let response: Response
  try {
    response = await fetch(`${MET_NORWAY_URL}?lat=${latitude}&lon=${longitude}`)
  } catch (error) {
    throw new WeatherError('offline', String(error))
  }

  if (!response.ok) {
    throw new WeatherError(
      'service',
      `MET Norway responded with ${response.status} ${response.statusText}`,
    )
  }

  const data = await response.json().catch(() => null)
  if (!isValidResponse(data)) {
    throw new WeatherError('service', 'Unexpected MET Norway response')
  }

  cache = { key, expires: getExpiry(response), data }
  return data
}
