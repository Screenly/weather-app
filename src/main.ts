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
  resolveMeasurementUnit,
  setupBrandingLogo,
  setupErrorHandling,
  setupTheme,
  type MeasurementUnit,
} from '@screenly/edge-apps'
// Side-effect import: registers <auto-scaler> as a custom element
import '@screenly/edge-apps/components'
import { getCurrentWeather, getHourlyForecast, WeatherError } from './weather'
import type { CurrentWeatherData, ForecastItem } from './weather'
import { getStatusMessage, isSettingsError } from './status'
import { loadSavedWeather, saveWeather } from './weather-cache'
import { updateBackground } from './background'
import { getPlaceSizeClass } from './place'
import { buildGraphShape } from './graph'
import { drawTrend } from './trend'

const TICK_MS = 30 * 1000
const REFRESH_MS = 15 * 60 * 1000
// While weather is failing to load, retry sooner than the normal refresh
const RETRY_MS = 60 * 1000
// With Display Errors on, how long to wait for weather before showing a status
const STARTUP_TIMEOUT_MS = 30 * 1000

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

let errorTitleEl: Element | null
let errorMessageEl: Element | null

let dateEl: Element | null
let clockEl: Element | null
let logoEl: HTMLImageElement | null

// State
let timezone: string = 'UTC'
let locale: string = 'en'
let measurementUnit: MeasurementUnit = 'metric'
let place: { cityName: string; countryCode: string } | null = null
let displayErrors = false
let isReady = false
let startupTimedOut = false
let lastError: unknown = null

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

// Tell the player the app can be shown. Only the first call counts.
function markReady(): void {
  if (isReady) return
  isReady = true
  signalReady()
}

// A short, readable status. Only used when Display Errors is on.
function showStatus(error: unknown): void {
  const { title, message } = getStatusMessage(error)
  if (errorTitleEl) errorTitleEl.textContent = title
  if (errorMessageEl) errorMessageEl.textContent = message
  document.getElementById('weather')?.classList.add('has-error')
}

function clearStatus(): void {
  document.getElementById('weather')?.classList.remove('has-error')
}

function setPlace(cityName: string, countryCode: string): void {
  place = { cityName, countryCode }
  if (locationEl) {
    locationEl.textContent = cityName
    locationEl.className = `now-place ${getPlaceSizeClass(cityName)}`.trim()
  }
  // Measurement unit from settings, or auto-detected from the country
  measurementUnit = resolveMeasurementUnit(countryCode)
}

function renderWeather(
  weather: CurrentWeatherData,
  forecast: ForecastItem[],
): void {
  updateBackground(weather.weatherId)

  if (temperatureEl) temperatureEl.textContent = weather.displayTemp
  if (weatherDescriptionEl) {
    weatherDescriptionEl.textContent = weather.description
  }
  if (tempHighEl) tempHighEl.textContent = `${weather.tempHigh}°`
  if (tempLowEl) tempLowEl.textContent = `${weather.tempLow}°`

  setForecastVisible(forecast.length > 0)
  renderTrend(forecast)
  if (forecast.length > 0) {
    renderForecastItems(forecast)
  }
  clearStatus()
}

async function loadLiveWeather(
  latitude: number,
  longitude: number,
): Promise<void> {
  // Look the place up until we know its country (it fails while offline)
  if (!place?.countryCode) {
    const { cityName, countryCode } = await getCityInfo(latitude, longitude)
    if (!place || countryCode) setPlace(cityName, countryCode)
  }

  const weather = await getCurrentWeather(
    latitude,
    longitude,
    timezone,
    measurementUnit,
  )
  const forecast = await getHourlyForecast(
    latitude,
    longitude,
    timezone,
    locale,
    measurementUnit,
    weather,
  )

  renderWeather(weather, forecast)
  saveWeather({
    latitude,
    longitude,
    cityName: place?.cityName ?? '',
    countryCode: place?.countryCode ?? '',
    weather,
    forecast,
  })
}

// Show the last weather that loaded successfully, if there is any
function showSavedWeather(latitude: number, longitude: number): boolean {
  const saved = loadSavedWeather(latitude, longitude)
  if (!saved) return false

  if (!place?.countryCode && saved.cityName) {
    setPlace(saved.cityName, saved.countryCode)
  }
  renderWeather(saved.weather, saved.forecast)
  return true
}

/** Returns true when live weather loaded */
async function refreshWeather(
  latitude: number,
  longitude: number,
): Promise<boolean> {
  try {
    await loadLiveWeather(latitude, longitude)
    lastError = null
    markReady()
    return true
  } catch (error) {
    console.warn('Failed to load weather:', error)
    lastError = error

    if (showSavedWeather(latitude, longitude)) {
      markReady()
    } else if (displayErrors && (isSettingsError(error) || startupTimedOut)) {
      showStatus(error)
      markReady()
    }
    // With Display Errors off and nothing to show, stay hidden until
    // weather loads rather than showing an empty screen.
    return false
  }
}

async function runWeatherUpdates(
  latitude: number,
  longitude: number,
): Promise<void> {
  const loaded = await refreshWeather(latitude, longitude)
  setTimeout(
    () => runWeatherUpdates(latitude, longitude),
    loaded ? REFRESH_MS : RETRY_MS,
  )
}

function startStartupTimeout(): void {
  setTimeout(() => {
    startupTimedOut = true
    if (isReady) return
    showStatus(lastError ?? new WeatherError('offline'))
    markReady()
  }, STARTUP_TIMEOUT_MS)
}

document.addEventListener('DOMContentLoaded', async () => {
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
  errorTitleEl = document.querySelector('[data-error-title]')
  errorMessageEl = document.querySelector('[data-error-message]')
  displayErrors = getSetting<string>('display_errors') === 'true'

  if (displayErrors) startStartupTimeout()

  try {
    const [latitude, longitude] = getCoordinates()

    timezone = await getTimeZone()
    locale = await getLocale()

    renderHeader()
    setInterval(renderHeader, TICK_MS)
    await setupLogo()

    await runWeatherUpdates(latitude, longitude)
  } catch (error) {
    console.error('Weather app initialization failed:', error)
    if (displayErrors) {
      showStatus(error)
      markReady()
    }
  }
})
