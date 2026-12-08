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
  resolveMeasurementUnit,
  setupBrandingLogo,
  setupErrorHandling,
  setupSentry,
  setupTheme,
  type MeasurementUnit,
} from '@screenly/edge-apps'
// Side-effect import: registers <auto-scaler> as a custom element
import '@screenly/edge-apps/components'
import { convertCelsius, type ForecastItem } from './weather'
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
let forecastCardEl: Element | null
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

function setForecastVisible(visible: boolean) {
  forecastCardEl?.classList.toggle('is-hidden', !visible)
}

function renderForecastItems(items: ForecastItem[], unit: MeasurementUnit) {
  if (!forecastItemsEl) return

  const template = document.getElementById(
    'forecast-item-template',
  ) as HTMLTemplateElement
  if (!template) return

  forecastItemsEl.replaceChildren()

  for (const item of items) {
    const clone = template.content.cloneNode(true) as DocumentFragment
    const itemEl = clone.querySelector('.forecast-item')
    if (!itemEl) continue

    const tempEl = itemEl.querySelector('.forecast-item-temp')
    if (tempEl) {
      tempEl.textContent = `${convertCelsius(item.temperature, unit)}°`
    }

    const iconEl = itemEl.querySelector(
      '.forecast-item-icon',
    ) as HTMLImageElement
    if (iconEl) {
      iconEl.setAttribute('src', item.iconSrc)
      iconEl.setAttribute('alt', item.iconAlt)
    }

    const timeValueEl = itemEl.querySelector('.forecast-item-time-value')
    if (timeValueEl) timeValueEl.textContent = item.timeLabel

    const timePeriodEl = itemEl.querySelector('.forecast-item-time-period')
    if (timePeriodEl && item.timePeriod) {
      timePeriodEl.textContent = ` ${item.timePeriod}`
    }

    forecastItemsEl.appendChild(clone)
  }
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

async function setupLogo(): Promise<void> {
  if (!logoEl) return

  logoEl.onerror = () => {
    console.error('Failed to load branding logo')
    logoEl?.classList.add('is-hidden')
  }
  logoEl.src = await setupBrandingLogo()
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
  signalReady()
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

  setForecastVisible(forecast.length > 0)
  renderTrend(forecast, place)
  if (forecast.length > 0) {
    renderForecastItems(forecast, place.unit)
  }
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
  forecastCardEl = document.querySelector('[data-forecast-card]')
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
  // Not awaited: the logo download must not delay the weather
  setupLogo()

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
})
