import '@screenly/edge-apps/test'
import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { WeatherSnapshot } from './load-weather'

let reportedErrors: unknown[] = []

const edgeApps = await import('@screenly/edge-apps')
mock.module('@screenly/edge-apps', () => ({
  ...edgeApps,
  reportError: (error: unknown) => reportedErrors.push(error),
}))

const { loadWeather } = await import('./load-weather')

const globals = globalThis as unknown as { localStorage: Storage }
globals.localStorage = window.localStorage

const SAVED_WEATHER_KEY = '59.9139,10.7522,metric'

const OSLO_SNAPSHOT: WeatherSnapshot = {
  weather: {
    temperature: 12,
    weatherId: 800,
    description: 'Clear sky',
    iconSrc: 'clear.svg',
    iconAlt: 'clear sky',
    tempHigh: 14,
    tempLow: 9,
    displayTemp: '12°C',
  },
  forecast: [
    {
      temperature: 12,
      iconSrc: 'clear.svg',
      iconAlt: 'clear sky',
      timeLabel: 'NOW',
      timestamp: 1765180800000,
      displayTemp: '12°',
    },
  ],
}

const OPENWEATHERMAP_DOWN = new Error(
  'OpenWeatherMap returned no current weather',
)

async function fetchOsloSnapshot(): Promise<WeatherSnapshot> {
  return OSLO_SNAPSHOT
}

async function failFetch(): Promise<WeatherSnapshot> {
  throw OPENWEATHERMAP_DOWN
}

describe('loadWeather', () => {
  beforeEach(() => {
    localStorage.clear()
    reportedErrors = []
  })

  test('test_loadWeather__when_fetch_succeeds__should_return_weather_and_save_it', async () => {
    const weatherToShow = await loadWeather(
      fetchOsloSnapshot,
      SAVED_WEATHER_KEY,
      false,
    )

    expect(weatherToShow).toEqual({ kind: 'weather', snapshot: OSLO_SNAPSHOT })
    expect(
      JSON.parse(localStorage.getItem('weather:59.9139,10.7522,metric') ?? ''),
    ).toEqual(OSLO_SNAPSHOT)
    expect(reportedErrors).toEqual([])
  })

  test('test_loadWeather__when_fetch_fails_with_display_errors_on__should_return_error_even_with_saved_weather', async () => {
    await loadWeather(fetchOsloSnapshot, SAVED_WEATHER_KEY, true)

    const weatherToShow = await loadWeather(failFetch, SAVED_WEATHER_KEY, true)

    expect(weatherToShow).toEqual({ kind: 'error', error: OPENWEATHERMAP_DOWN })
    expect(reportedErrors).toEqual([OPENWEATHERMAP_DOWN])
  })

  test('test_loadWeather__when_fetch_fails_with_display_errors_off_and_saved_weather__should_return_saved_weather', async () => {
    await loadWeather(fetchOsloSnapshot, SAVED_WEATHER_KEY, false)

    const weatherToShow = await loadWeather(failFetch, SAVED_WEATHER_KEY, false)

    expect(weatherToShow).toEqual({ kind: 'weather', snapshot: OSLO_SNAPSHOT })
    expect(reportedErrors).toEqual([OPENWEATHERMAP_DOWN])
  })

  test('test_loadWeather__when_fetch_fails_with_display_errors_off_and_no_saved_weather__should_return_nothing', async () => {
    const weatherToShow = await loadWeather(failFetch, SAVED_WEATHER_KEY, false)

    expect(weatherToShow).toEqual({ kind: 'nothing' })
    expect(reportedErrors).toEqual([OPENWEATHERMAP_DOWN])
  })

  test('test_loadWeather__when_saved_weather_is_for_other_coordinates__should_return_nothing', async () => {
    await loadWeather(fetchOsloSnapshot, SAVED_WEATHER_KEY, false)

    const weatherToShow = await loadWeather(
      failFetch,
      '40.7128,-74.006,imperial',
      false,
    )

    expect(weatherToShow).toEqual({ kind: 'nothing' })
  })
})
