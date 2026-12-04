import {
  getSetting,
  getWeatherIcon,
  fetchCurrentWeatherData,
  formatTime,
  type MeasurementUnit,
} from '@screenly/edge-apps'
import {
  convertTemperature,
  fetchMetNorway,
  getSymbolCode,
  mapSymbolCode,
  type MetNorwayTimestep,
} from './met-norway'

const FORECAST_ITEMS = 7
const FORECAST_STEP_MS = 3 * 60 * 60 * 1000

export type WeatherSource = 'openweathermap' | 'met-norway'

export interface CurrentWeatherData {
  temperature: number
  weatherId: number
  description: string
  iconSrc: string
  iconAlt: string
  tempHigh: number
  tempLow: number
  displayTemp: string
  source: WeatherSource
}

export interface ForecastItem {
  temperature: number
  iconSrc: string
  iconAlt: string
  timeLabel: string
  timePeriod?: string
  timestamp: number
  displayTemp: string
  source?: WeatherSource
}

// Get current weather data: OpenWeatherMap first, MET Norway as fallback
export async function getCurrentWeather(
  lat: number,
  lng: number,
  tz: string,
  unit: MeasurementUnit,
): Promise<CurrentWeatherData | null> {
  const raw = await fetchCurrentWeatherData(lat, lng, tz, unit)
  if (!raw) return getMetNorwayCurrentWeather(lat, lng, tz, unit)

  const tempSymbol = raw.unit === 'imperial' ? '°F' : '°C'

  return {
    temperature: raw.temperature,
    weatherId: raw.weatherId,
    description: capitalizeFirstLetter(raw.description),
    iconSrc: raw.iconSrc,
    iconAlt: raw.iconAlt,
    tempHigh: raw.tempHigh,
    tempLow: raw.tempLow,
    displayTemp: `${raw.temperature}${tempSymbol}`,
    source: 'openweathermap',
  }
}

// Latest timestep at or before now (the first one if all are in the future)
function findCurrentStep(series: MetNorwayTimestep[]): MetNorwayTimestep {
  const now = Date.now()
  let current = series[0]
  for (const step of series) {
    if (Date.parse(step.time) > now) break
    current = step
  }
  return current
}

function localDate(timestamp: number, tz: string): string {
  return new Date(timestamp).toLocaleDateString('en-CA', { timeZone: tz })
}

async function getMetNorwayCurrentWeather(
  lat: number,
  lng: number,
  tz: string,
  unit: MeasurementUnit,
): Promise<CurrentWeatherData | null> {
  const data = await fetchMetNorway(lat, lng)
  if (!data) return null

  const series = data.properties.timeseries
  const step = findCurrentStep(series)
  const celsius = step.data.instant.details.air_temperature
  if (typeof celsius !== 'number') return null

  const temperature = Math.round(convertTemperature(celsius, unit))
  const { weatherId, description } = mapSymbolCode(getSymbolCode(step))

  // High/low over the rest of today in the display timezone
  const today = localDate(Date.now(), tz)
  const todayTemps = series
    .filter((s) => localDate(Date.parse(s.time), tz) === today)
    .map((s) => s.data.instant.details.air_temperature)
    .filter((t): t is number => typeof t === 'number')
    .map((t) => Math.round(convertTemperature(t, unit)))
  todayTemps.push(temperature)

  const tempSymbol = unit === 'imperial' ? '°F' : '°C'

  return {
    temperature,
    weatherId,
    description: capitalizeFirstLetter(description),
    iconSrc: getWeatherIcon(weatherId, Math.floor(Date.now() / 1000), tz),
    iconAlt: description,
    tempHigh: Math.max(...todayTemps),
    tempLow: Math.min(...todayTemps),
    displayTemp: `${temperature}${tempSymbol}`,
    source: 'met-norway',
  }
}

// Get hourly forecast (current conditions + next 7 entries in 3-hour steps).
// Uses OpenWeatherMap when a key is configured, MET Norway otherwise or on failure.
export async function getHourlyForecast(
  lat: number,
  lng: number,
  tz: string,
  locale: string,
  unit: MeasurementUnit,
  currentWeather: CurrentWeatherData | null,
): Promise<ForecastItem[]> {
  let forecastItems = await getOpenWeatherMapForecast(
    lat,
    lng,
    tz,
    locale,
    unit,
  )
  if (forecastItems.length === 0) {
    forecastItems = await getMetNorwayForecast(lat, lng, tz, locale, unit)
  }

  // Prepend current weather as "NOW" if available
  if (currentWeather && forecastItems.length > 0) {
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
}

function toForecastItem(
  dt: number,
  temp: number,
  weatherId: number,
  description: string,
  tz: string,
  locale: string,
  source: WeatherSource,
): ForecastItem {
  const temperature = Math.round(temp)
  const time = formatTime(new Date(dt * 1000), locale, tz)

  return {
    temperature,
    iconSrc: getWeatherIcon(weatherId, dt, tz),
    iconAlt: description,
    timeLabel: `${time.hour}:${time.minute}`,
    timePeriod: time.dayPeriod,
    timestamp: dt * 1000,
    displayTemp: `${temperature}°`,
    source,
  }
}

async function getOpenWeatherMapForecast(
  lat: number,
  lng: number,
  tz: string,
  locale: string,
  unit: MeasurementUnit,
): Promise<ForecastItem[]> {
  const apiKey = getSetting<string>('openweathermap_api_key')
  if (!apiKey) return []

  try {
    const response = await fetch(
      `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lng}&units=${unit}&cnt=${FORECAST_ITEMS}&appid=${apiKey}`,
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

    return data.list.map(
      (item: {
        dt: number
        main: { temp: number }
        weather: { id: number; description: string }[]
      }) =>
        toForecastItem(
          item.dt,
          item.main.temp,
          item.weather?.[0]?.id ?? 800,
          item.weather?.[0]?.description || 'Weather',
          tz,
          locale,
          'openweathermap',
        ),
    )
  } catch (error) {
    console.error('Failed to get forecast data:', error)
    return []
  }
}

// Future timesteps at least 3 hours apart, matching OpenWeatherMap's spacing
async function getMetNorwayForecast(
  lat: number,
  lng: number,
  tz: string,
  locale: string,
  unit: MeasurementUnit,
): Promise<ForecastItem[]> {
  const data = await fetchMetNorway(lat, lng)
  if (!data) return []

  const items: ForecastItem[] = []
  let nextAllowed = Date.now() + 1

  for (const step of data.properties.timeseries) {
    if (items.length >= FORECAST_ITEMS) break

    const timestamp = Date.parse(step.time)
    const celsius = step.data.instant.details.air_temperature
    if (timestamp < nextAllowed || typeof celsius !== 'number') continue

    const { weatherId, description } = mapSymbolCode(getSymbolCode(step))
    items.push(
      toForecastItem(
        Math.floor(timestamp / 1000),
        convertTemperature(celsius, unit),
        weatherId,
        description,
        tz,
        locale,
        'met-norway',
      ),
    )
    nextAllowed = timestamp + FORECAST_STEP_MS
  }
  return items
}

function capitalizeFirstLetter(str: string): string {
  if (!str) return str
  return str.charAt(0).toUpperCase() + str.slice(1)
}
