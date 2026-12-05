import './css/style.css'

import {
  formatLocalizedDate,
  formatTime,
  getTimeZone,
  getLocale,
  signalReady,
  getSetting,
  getCityInfo,
  getMetadata,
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
import { MET_NORWAY_ATTRIBUTION } from './met-norway'
import { loadSavedWeather, saveWeather } from './weather-cache'
import { updateBackground } from './background'
import { getPlaceSizeClass } from './place'
import { renderForecastItems, renderTrend } from './render'
import { getNextUpdateDelay } from './retry'
import { getCountryCodeOffline } from './country'
import { getCoordinates } from './coordinates'
import { withTimeout } from './request'

const TICK_MS = 30 * 1000
// With Display Errors on, how long to wait for weather before showing a status
const STARTUP_TIMEOUT_MS = 30 * 1000

// DOM elements
let locationEl: Element | null
let temperatureEl: Element | null
let weatherDescriptionEl: Element | null
let tempHighEl: Element | null
let tempLowEl: Element | null
let forecastCardEl: Element | null
let sourceEl: Element | null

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
// Country from the coordinates, found on the device without network
let deviceCountry = ''
let consecutiveFailures = 0
let displayErrors = false
let isReady = false
let startupTimedOut = false
let lastError: unknown = null
let isUpdating = false
let nextUpdate: ReturnType<typeof setTimeout> | undefined

function setForecastVisible(visible: boolean) {
  forecastCardEl?.classList.toggle('is-hidden', !visible)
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
  measurementUnit = resolveMeasurementUnit(countryCode || deviceCountry)
}

// MET Norway's licence (CC BY 4.0) requires crediting them wherever their data is shown
function renderAttribution(usesMetNorway: boolean): void {
  if (!sourceEl) return
  sourceEl.textContent = usesMetNorway ? MET_NORWAY_ATTRIBUTION : ''
  sourceEl.classList.toggle('is-hidden', !usesMetNorway)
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
  renderTrend(forecast, locale, timezone)
  if (forecast.length > 0) {
    renderForecastItems(forecast)
  }
  renderAttribution(
    weather.source === 'met-norway' ||
      forecast.some((item) => item.source === 'met-norway'),
  )
  clearStatus()
}

async function loadLiveWeather(
  latitude: number,
  longitude: number,
): Promise<void> {
  // Look the place up until we know its country. It's optional: a failure
  // here must never stop the weather from loading.
  const cityLookup = place?.countryCode
    ? Promise.resolve()
    : withTimeout(getCityInfo(latitude, longitude)).then(
        ({ cityName, countryCode }) => {
          if (!place || countryCode) setPlace(cityName, countryCode)
        },
        (error) => {
          console.warn('City lookup failed:', error)
          // Same fallback getCityInfo uses when its request fails
          if (!place) setPlace(getMetadata().location ?? '', '')
        },
      )

  // The unit comes from the country. When the offline lookup already found
  // it, the city lookup runs alongside the weather; otherwise wait for it.
  if (!deviceCountry) await cityLookup
  const unit = measurementUnit
  const weather = await getCurrentWeather(latitude, longitude, timezone, unit)
  const forecast = await getHourlyForecast(
    latitude,
    longitude,
    timezone,
    locale,
    unit,
    weather,
  )
  renderWeather(weather, forecast)
  // setPlace shows the city as soon as it arrives; save it with the weather
  await cityLookup
  saveWeather({
    latitude,
    longitude,
    cityName: place?.cityName ?? '',
    countryCode: place?.countryCode ?? '',
    unit,
    weather,
    forecast,
  })
}

// Show the last weather that loaded successfully, if there is any
function showSavedWeather(latitude: number, longitude: number): boolean {
  const saved = loadSavedWeather(latitude, longitude, measurementUnit)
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
  clearTimeout(nextUpdate)
  isUpdating = true
  const loaded = await refreshWeather(latitude, longitude)
  isUpdating = false
  consecutiveFailures = loaded ? 0 : consecutiveFailures + 1
  nextUpdate = setTimeout(
    () => runWeatherUpdates(latitude, longitude),
    getNextUpdateDelay(loaded ? null : lastError, consecutiveFailures),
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
  forecastCardEl = document.querySelector('[data-forecast-card]')
  sourceEl = document.querySelector('[data-source]')
  errorTitleEl = document.querySelector('[data-error-title]')
  errorMessageEl = document.querySelector('[data-error-message]')
  displayErrors = getSetting<string>('display_errors') === 'true'

  if (displayErrors) startStartupTimeout()

  try {
    const [latitude, longitude] = getCoordinates()

    timezone = await getTimeZone()
    locale = await getLocale()
    deviceCountry = await getCountryCodeOffline(latitude, longitude)
    measurementUnit = resolveMeasurementUnit(deviceCountry)

    renderHeader()
    setInterval(renderHeader, TICK_MS)
    await setupLogo()

    // Retry as soon as the browser reports it's back online. The 1-minute
    // offline retry still runs, since "online" can mean only the local network.
    window.addEventListener('online', () => {
      if (lastError && !isUpdating) runWeatherUpdates(latitude, longitude)
    })

    await runWeatherUpdates(latitude, longitude)
  } catch (error) {
    console.error('Weather app initialization failed:', error)
    if (displayErrors) {
      showStatus(error)
      markReady()
    }
  }
})
