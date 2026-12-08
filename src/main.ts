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
  reportError,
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
  getCurrentWeather,
  getHourlyForecast,
  MISSING_API_KEY_ERROR,
} from './weather'
import type { ForecastItem } from './weather'
import { loadWeather, type WeatherSnapshot } from './load-weather'
import { updateBackground } from './background'
import { getPlaceSizeClass } from './place'
import { buildGraphShape } from './graph'
import { drawTrend } from './trend'

const TICK_MS = 30 * 1000

let displayErrors = false
let isReady = false

function markReady(): void {
  if (isReady) return
  isReady = true
  signalReady()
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

// State
let timezone: string = 'UTC'
let locale: string = 'en'
let measurementUnit: MeasurementUnit = 'metric'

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

function renderForecastItems(items: ForecastItem[]) {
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
    if (tempEl) tempEl.textContent = item.displayTemp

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

function renderHeader(): void {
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

function renderTrend(items: ForecastItem[]): void {
  const shape = buildGraphShape(
    items.map((item) => ({
      temperature: item.temperature,
      timestamp: item.timestamp,
    })),
  )

  trendEl?.classList.toggle('is-hidden', !shape)
  if (!shape || !trendChartEl) return

  drawTrend(trendChartEl, shape, formatHour)

  if (trendHighEl) {
    trendHighEl.textContent = `${Math.round(shape.high.temperature)}°`
  }
  if (trendLowEl) {
    trendLowEl.textContent = `${Math.round(shape.low.temperature)}°`
  }
}

function formatHour(timestamp: number): string {
  const time = formatTime(new Date(timestamp), locale, timezone)
  return time.dayPeriod ? `${time.hour} ${time.dayPeriod}` : `${time.hour}:00`
}

async function fetchWeatherSnapshot(
  latitude: number,
  longitude: number,
  unit: MeasurementUnit,
): Promise<WeatherSnapshot> {
  if (!getSetting<string>('openweathermap_api_key')) {
    throw new Error(MISSING_API_KEY_ERROR)
  }

  const weather = await getCurrentWeather(latitude, longitude, timezone, unit)
  if (!weather) {
    throw new Error(
      `OpenWeatherMap returned no current weather for ${latitude},${longitude}`,
    )
  }

  const forecast = await getHourlyForecast(
    latitude,
    longitude,
    timezone,
    locale,
    unit,
    weather,
  )
  return { weather, forecast }
}

async function refreshWeather(latitude: number, longitude: number) {
  const unit = measurementUnit
  const weatherToShow = await loadWeather(
    () => fetchWeatherSnapshot(latitude, longitude, unit),
    `${latitude},${longitude},${unit}`,
    displayErrors,
  )

  if (weatherToShow.kind === 'nothing') return
  // Uncaught, so the panic overlay from setupErrorHandling shows it and signals ready
  if (weatherToShow.kind === 'error') throw weatherToShow.error
  renderWeather(weatherToShow.snapshot)
  markReady()
}

function renderWeather({ weather, forecast }: WeatherSnapshot) {
  updateBackground(weather.weatherId)

  if (temperatureEl) {
    temperatureEl.textContent = weather.displayTemp
  }

  if (weatherDescriptionEl) {
    weatherDescriptionEl.textContent = weather.description
  }

  if (tempHighEl) {
    tempHighEl.textContent = `${weather.tempHigh}°`
  }

  if (tempLowEl) {
    tempLowEl.textContent = `${weather.tempLow}°`
  }

  setForecastVisible(forecast.length > 0)
  renderTrend(forecast)
  if (forecast.length > 0) {
    renderForecastItems(forecast)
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
  displayErrors = getSetting<string>('display_errors') === 'true'

  try {
    const [latitude, longitude] = getCoordinates()
    const cityInfoRequest = getCityInfo(latitude, longitude)

    timezone = await getTimeZone()
    locale = await getLocale()

    renderHeader()
    setInterval(renderHeader, TICK_MS)
    // Not awaited: the logo download must not delay the weather
    setupLogo()

    // The weather request needs the unit, which comes from the country
    const { cityName, countryCode } = await cityInfoRequest
    if (locationEl) {
      locationEl.textContent = cityName
      locationEl.className = `now-place ${getPlaceSizeClass(cityName)}`.trim()
    }

    // Get measurement unit from settings, or auto-detect based on location
    measurementUnit = resolveMeasurementUnit(countryCode)

    // Refresh weather every 15 minutes; also retries after an abort
    setInterval(() => refreshWeather(latitude, longitude), 15 * 60 * 1000)
    // Not awaited: with Display Errors on, its error reaches the panic overlay
    // directly instead of being reported a second time by the catch below
    refreshWeather(latitude, longitude)
  } catch (error) {
    console.error('Weather app initialization failed:', error)
    reportError(error)
    if (displayErrors) throw error
  }
})
