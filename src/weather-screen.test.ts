import '@screenly/edge-apps/test'
import { beforeEach, describe, expect, mock, test } from 'bun:test'
import type { WeatherSnapshot } from './weather-screen'

let reportedErrors: unknown[] = []

const edgeApps = await import('@screenly/edge-apps')
mock.module('@screenly/edge-apps', () => ({
  ...edgeApps,
  reportError: (error: unknown) => reportedErrors.push(error),
}))

const { resolveWeatherScreen } = await import('./weather-screen')

const globals = globalThis as unknown as { localStorage: Storage }
globals.localStorage = window.localStorage

const CACHE_KEY = '59.9139,10.7522,metric'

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

describe('resolveWeatherScreen', () => {
  beforeEach(() => {
    localStorage.clear()
    reportedErrors = []
  })

  test('test_resolveWeatherScreen__when_fetch_succeeds__should_show_content_and_cache_it', async () => {
    const screen = await resolveWeatherScreen(
      fetchOsloSnapshot,
      CACHE_KEY,
      false,
    )

    expect(screen).toEqual({ kind: 'content', snapshot: OSLO_SNAPSHOT })
    expect(
      JSON.parse(localStorage.getItem('weather:59.9139,10.7522,metric') ?? ''),
    ).toEqual(OSLO_SNAPSHOT)
    expect(reportedErrors).toEqual([])
  })

  test('test_resolveWeatherScreen__when_fetch_fails_with_display_errors_on__should_show_error_even_with_cache', async () => {
    await resolveWeatherScreen(fetchOsloSnapshot, CACHE_KEY, true)

    const screen = await resolveWeatherScreen(failFetch, CACHE_KEY, true)

    expect(screen).toEqual({ kind: 'error', error: OPENWEATHERMAP_DOWN })
    expect(reportedErrors).toEqual([OPENWEATHERMAP_DOWN])
  })

  test('test_resolveWeatherScreen__when_fetch_fails_with_display_errors_off_and_cache__should_show_cached_content', async () => {
    await resolveWeatherScreen(fetchOsloSnapshot, CACHE_KEY, false)

    const screen = await resolveWeatherScreen(failFetch, CACHE_KEY, false)

    expect(screen).toEqual({ kind: 'content', snapshot: OSLO_SNAPSHOT })
    expect(reportedErrors).toEqual([OPENWEATHERMAP_DOWN])
  })

  test('test_resolveWeatherScreen__when_fetch_fails_with_display_errors_off_and_no_cache__should_abort', async () => {
    const screen = await resolveWeatherScreen(failFetch, CACHE_KEY, false)

    expect(screen).toEqual({ kind: 'abort' })
    expect(reportedErrors).toEqual([OPENWEATHERMAP_DOWN])
  })

  test('test_resolveWeatherScreen__when_cache_is_for_other_coordinates__should_abort', async () => {
    await resolveWeatherScreen(fetchOsloSnapshot, CACHE_KEY, false)

    const screen = await resolveWeatherScreen(
      failFetch,
      '40.7128,-74.006,imperial',
      false,
    )

    expect(screen).toEqual({ kind: 'abort' })
  })
})
