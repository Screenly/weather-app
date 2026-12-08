import '@screenly/edge-apps/test'
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test'

let reportedErrors: unknown[] = []
let settings: Record<string, string> = {}
let currentWeatherReply: Promise<void> = Promise.resolve()

const edgeApps = await import('@screenly/edge-apps')
mock.module('@screenly/edge-apps', () => ({
  ...edgeApps,
  getSetting: (setting: string) => settings[setting],
  reportError: (error: unknown) => reportedErrors.push(error),
}))

const { loadWeather } = await import('./load-weather')

const globals = globalThis as unknown as {
  localStorage: Storage
  fetch: typeof fetch
}
globals.localStorage = window.localStorage
const realFetch = globals.fetch

const OSLO_SNAPSHOT = {
  weather: {
    temperature: 11.67,
    weatherId: 800,
    description: 'Clear sky',
    tempHigh: 14.2,
    tempLow: 9.5,
  },
  forecast: [],
}

const MISSING_API_KEY = new Error(
  'OpenWeatherMap API key is required. Please configure it in the app settings.',
)

function loadOsloWeather() {
  return loadWeather({
    latitude: 59.9139,
    longitude: 10.7522,
    timezone: 'Europe/Oslo',
    locale: 'en',
    unit: 'metric',
  })
}

function saveOsloSnapshot() {
  localStorage.setItem('weather:59.9139,10.7522', JSON.stringify(OSLO_SNAPSHOT))
}

let forecastRequestUrls: string[] = []

beforeEach(() => {
  localStorage.clear()
  reportedErrors = []
  settings = {
    openweathermap_api_key: 'test-api-key',
    display_errors: 'false',
  }
  currentWeatherReply = Promise.resolve()
  forecastRequestUrls = []
  globals.fetch = (async (url: string) => {
    if (url.includes('/forecast?')) {
      forecastRequestUrls.push(url)
      return Response.json({ cod: '200', list: [] })
    }
    await currentWeatherReply
    return Response.json({
      cod: 200,
      main: { temp: 11.67, temp_max: 14.2, temp_min: 9.5 },
      weather: [{ id: 800, description: 'clear sky' }],
    })
  }) as unknown as typeof fetch
})

afterEach(() => {
  globals.fetch = realFetch
})

describe('loadWeather requests', () => {
  test('test_loadWeather__when_current_weather_is_pending__should_already_request_forecast', async () => {
    let sendCurrentWeather = () => {}
    currentWeatherReply = new Promise((resolve) => {
      sendCurrentWeather = resolve
    })

    const weatherRequest = loadOsloWeather()
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(forecastRequestUrls).toEqual([
      'https://api.openweathermap.org/data/2.5/forecast?lat=59.9139&lon=10.7522&units=metric&cnt=7&appid=test-api-key',
    ])
    sendCurrentWeather()
    expect(await weatherRequest).toEqual(OSLO_SNAPSHOT)
  })
})

describe('loadWeather', () => {
  test('test_loadWeather__when_fetch_succeeds__should_return_weather_and_save_it', async () => {
    const weather = await loadOsloWeather()

    expect(weather).toEqual(OSLO_SNAPSHOT)
    expect(
      JSON.parse(localStorage.getItem('weather:59.9139,10.7522') ?? ''),
    ).toEqual(OSLO_SNAPSHOT)
    expect(reportedErrors).toEqual([])
  })

  test('test_loadWeather__when_fetch_fails_with_display_errors_on__should_throw_even_with_saved_weather', async () => {
    saveOsloSnapshot()
    settings = { openweathermap_api_key: '', display_errors: 'true' }

    await expect(loadOsloWeather()).rejects.toEqual(MISSING_API_KEY)
    expect(reportedErrors).toEqual([])
  })

  test('test_loadWeather__when_fetch_fails_with_display_errors_off_and_saved_weather__should_return_saved_weather', async () => {
    saveOsloSnapshot()
    settings.openweathermap_api_key = ''

    const weather = await loadOsloWeather()

    expect(weather).toEqual(OSLO_SNAPSHOT)
    expect(reportedErrors).toEqual([MISSING_API_KEY])
  })

  test('test_loadWeather__when_fetch_fails_with_display_errors_off_and_no_saved_weather__should_throw', async () => {
    settings.openweathermap_api_key = ''

    await expect(loadOsloWeather()).rejects.toEqual(MISSING_API_KEY)
    expect(reportedErrors).toEqual([])
  })

  test('test_loadWeather__when_saved_weather_is_for_same_coordinates_and_other_unit__should_return_saved_weather', async () => {
    saveOsloSnapshot()
    settings.openweathermap_api_key = ''

    const weather = await loadWeather({
      latitude: 59.9139,
      longitude: 10.7522,
      timezone: 'Europe/Oslo',
      locale: 'en',
      unit: 'imperial',
    })

    expect(weather).toEqual(OSLO_SNAPSHOT)
  })

  test('test_loadWeather__when_saved_weather_is_for_other_coordinates__should_throw', async () => {
    saveOsloSnapshot()
    settings.openweathermap_api_key = ''

    await expect(
      loadWeather({
        latitude: 40.7128,
        longitude: -74.006,
        timezone: 'America/New_York',
        locale: 'en',
        unit: 'imperial',
      }),
    ).rejects.toEqual(MISSING_API_KEY)
  })
})

describe('loadWeather forecast failures', () => {
  test('test_loadWeather__when_forecast_fails_with_display_errors_off_and_saved_weather__should_return_and_keep_saved_weather', async () => {
    saveOsloSnapshot()
    globals.fetch = (async (url: string) => {
      if (url.includes('/forecast?')) {
        return Response.json(
          { cod: 500, message: 'Internal error' },
          { status: 500 },
        )
      }
      return Response.json({
        cod: 200,
        main: { temp: 20.5, temp_max: 21, temp_min: 19 },
        weather: [{ id: 801, description: 'few clouds' }],
      })
    }) as unknown as typeof fetch

    const weather = await loadOsloWeather()

    expect(weather).toEqual(OSLO_SNAPSHOT)
    expect(
      JSON.parse(localStorage.getItem('weather:59.9139,10.7522') ?? ''),
    ).toEqual(OSLO_SNAPSHOT)
    expect(reportedErrors).toEqual([
      new Error(
        'OpenWeatherMap forecast for 59.9139,10.7522 failed with HTTP 500: {"cod":500,"message":"Internal error"}',
      ),
    ])
  })
})
