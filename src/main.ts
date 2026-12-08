import './css/style.css'

import {
  formatLocalizedDate,
  formatTime,
  getMetadata,
  getTimeZone,
  getLocale,
  signalReady,
  getSetting,
  getCityInfo,
  getSettingWithDefault,
  getWeatherIcon,
  resolveMeasurementUnit,
  setupBrandingLogo,
  setupErrorHandling,
  setupSentry,
  setupTheme,
  type MeasurementUnit,
} from '@screenly/edge-apps'
// Side-effect import: registers <auto-scaler> as a custom element
import '@screenly/edge-apps/components'
import {
  convertCelsius,
  filterUpcomingForecast,
  type ForecastItem,
} from './weather'
import { loadWeather, type Place, type WeatherSnapshot } from './load-weather'
import { updateBackground } from './background'
import { getPlaceSizeClass } from './place'
import { buildGraphShape } from './graph'
import { drawTrend } from './trend'

const TICK_MS = 30 * 1000

const TEMPERATURE_SYMBOLS: Record<MeasurementUnit, string> = {
  metric: '°C',
  imperial: '°F',
}

// DOM elements
let locationEl: Element | null
let temperatureEl: Element | null
let weatherDescriptionEl: Element | null
let tempHighEl: Element | null
let tempLowEl: Element | null
let forecastItemsEl: Element | null
let trendEl: Element | null
let trendChartEl: SVGSVGElement | null
let trendHighEl: Element | null
let trendLowEl: Element | null

let dateEl: Element | null
let clockEl: Element | null
let logoEl: HTMLImageElement | null

function getCoordinates(): [number, number] {
  const overrideCoordinates = getSetting<string>('override_coordinates')

  if (overrideCoordinates) {
    const coords = overrideCoordinates
      .split(',')
      .map((c) => parseFloat(c.trim()))
    if (coords.length === 2 && !isNaN(coords[0]) && !isNaN(coords[1])) {
      return [coords[0], coords[1]]
    }
  }

  return getMetadata().coordinates
}

function renderForecastItems(
  nowForecast: ForecastItem,
  laterForecast: ForecastItem[],
  place: Place,
) {
  forecastItemsEl?.replaceChildren()
  appendForecastItem(nowForecast, 'NOW', '', place)

  for (const forecastItem of laterForecast) {
    const time = formatTime(
      new Date(forecastItem.timestamp),
      place.locale,
      place.timezone,
    )
    appendForecastItem(
      forecastItem,
      `${time.hour}:${time.minute}`,
      time.dayPeriod ?? '',
      place,
    )
  }
}

function appendForecastItem(
  forecastItem: ForecastItem,
  timeLabel: string,
  timePeriod: string,
  place: Place,
) {
  const template = document.getElementById(
    'forecast-item-template',
  ) as HTMLTemplateElement
  if (!forecastItemsEl || !template) return

  const clone = template.content.cloneNode(true) as DocumentFragment
  const itemEl = clone.querySelector('.forecast-item')
  if (!itemEl) return

  const tempEl = itemEl.querySelector('.forecast-item-temp')
  if (tempEl) {
    tempEl.textContent = `${convertCelsius(forecastItem.temperature, place.unit)}°`
  }

  const iconEl = itemEl.querySelector('.forecast-item-icon')
  if (iconEl) {
    iconEl.setAttribute(
      'src',
      getWeatherIcon(
        forecastItem.weatherId,
        Math.floor(forecastItem.timestamp / 1000),
        place.timezone,
      ),
    )
    iconEl.setAttribute('alt', forecastItem.description)
  }

  const timeValueEl = itemEl.querySelector('.forecast-item-time-value')
  if (timeValueEl) timeValueEl.textContent = timeLabel

  const timePeriodEl = itemEl.querySelector('.forecast-item-time-period')
  if (timePeriodEl && timePeriod) timePeriodEl.textContent = ` ${timePeriod}`

  forecastItemsEl.appendChild(clone)
}

function renderHeader(timezone: string, locale: string): void {
  const now = new Date()

  if (dateEl) {
    dateEl.textContent = formatLocalizedDate(now, locale, {
      timeZone: timezone,
      weekday: 'long',
    })
  }

  if (!clockEl) return

  const time = formatTime(now, locale, timezone)
  const period = time.dayPeriod ? ` ${time.dayPeriod}` : ''
  clockEl.textContent = `${time.hour}:${time.minute}${period}`
}

/** Resolves once the logo is drawn, or hidden because it failed to load */
async function showLogo(): Promise<void> {
  if (!logoEl) return

  logoEl.src = await setupBrandingLogo()
  try {
    await logoEl.decode()
  } catch (error) {
    console.error('Failed to load branding logo %s: %s', logoEl.src, error)
    logoEl.classList.add('is-hidden')
  }
}

function renderTrend(items: ForecastItem[], place: Place): void {
  const shape = buildGraphShape(
    items.map((item) => ({
      temperature: convertCelsius(item.temperature, place.unit),
      timestamp: item.timestamp,
    })),
  )

  trendEl?.classList.toggle('is-hidden', !shape)
  if (!shape || !trendChartEl) return

  drawTrend(trendChartEl, shape, (timestamp) => formatHour(timestamp, place))

  if (trendHighEl) {
    trendHighEl.textContent = `${Math.round(shape.high.temperature)}°`
  }
  if (trendLowEl) {
    trendLowEl.textContent = `${Math.round(shape.low.temperature)}°`
  }
}

function formatHour(timestamp: number, place: Place): string {
  const time = formatTime(new Date(timestamp), place.locale, place.timezone)
  return time.dayPeriod ? `${time.hour} ${time.dayPeriod}` : `${time.hour}:00`
}

async function refreshWeather(place: Place) {
  const snapshot = await loadWeather(place)
  renderWeather(snapshot, place)
}

function renderWeather({ weather, forecast }: WeatherSnapshot, place: Place) {
  updateBackground(weather.weatherId)

  if (temperatureEl) {
    temperatureEl.textContent = `${convertCelsius(weather.temperature, place.unit)}${TEMPERATURE_SYMBOLS[place.unit]}`
  }

  if (weatherDescriptionEl) {
    weatherDescriptionEl.textContent = weather.description
  }

  if (tempHighEl) {
    tempHighEl.textContent = `${convertCelsius(weather.tempHigh, place.unit)}°`
  }

  if (tempLowEl) {
    tempLowEl.textContent = `${convertCelsius(weather.tempLow, place.unit)}°`
  }

  const nowForecast: ForecastItem = {
    timestamp: Date.now(),
    temperature: weather.temperature,
    weatherId: weather.weatherId,
    description: weather.description,
  }
  // Saved weather shown during an outage can hold hours that have passed
  const laterForecast = filterUpcomingForecast(forecast, nowForecast.timestamp)
  renderTrend([nowForecast, ...laterForecast], place)
  renderForecastItems(nowForecast, laterForecast, place)
}

document.addEventListener('DOMContentLoaded', async () => {
  if (getSettingWithDefault('enable_analytics', true)) setupSentry('weather')
  setupErrorHandling()
  setupTheme()

  dateEl = document.querySelector('[data-date]')
  clockEl = document.querySelector('[data-clock]')
  logoEl = document.querySelector('[data-logo]')
  locationEl = document.querySelector('[data-location]')
  temperatureEl = document.querySelector('[data-temperature]')
  weatherDescriptionEl = document.querySelector('[data-weather-description]')
  tempHighEl = document.querySelector('[data-temp-high]')
  tempLowEl = document.querySelector('[data-temp-low]')
  forecastItemsEl = document.querySelector('[data-forecast-items]')
  trendEl = document.querySelector('[data-trend]')
  trendChartEl = document.querySelector('[data-trend-chart]')
  trendHighEl = document.querySelector('[data-trend-high]')
  trendLowEl = document.querySelector('[data-trend-low]')

  // Errors here go uncaught: Sentry reports them, and with Display Errors on the
  // panic overlay shows them
  const [latitude, longitude] = getCoordinates()
  const cityInfoRequest = getCityInfo(latitude, longitude)

  const timezone = await getTimeZone()
  const locale = await getLocale()

  renderHeader(timezone, locale)
  setInterval(() => renderHeader(timezone, locale), TICK_MS)
  // Downloads alongside the weather; awaited before signalling ready
  const logoShown = showLogo()

  // The weather request needs the unit, which comes from the country
  const { cityName, countryCode } = await cityInfoRequest
  if (locationEl) {
    locationEl.textContent = cityName
    locationEl.className = `now-place ${getPlaceSizeClass(cityName)}`.trim()
  }

  const place: Place = {
    latitude,
    longitude,
    timezone,
    locale,
    // From the unit setting, or auto-detected from the country
    unit: resolveMeasurementUnit(countryCode),
  }

  // Refresh weather every 15 minutes
  setInterval(() => refreshWeather(place), 15 * 60 * 1000)
  await refreshWeather(place)
  await logoShown
  signalReady()
})
