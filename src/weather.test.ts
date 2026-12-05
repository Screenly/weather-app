import '@screenly/edge-apps/test'
import { describe, test, expect } from 'bun:test'
import { getCurrentWeather, getHourlyForecast, WeatherError } from './weather'
import { clearMetNorwayCache, mapSymbolCode } from './met-norway'

let mockGetSetting: <T>(key: string) => T | undefined
let mockGetWeatherIcon: (
  weatherId: number,
  timestamp: number,
  timezone: string,
) => string = () => '/static/images/icons/clear.svg'

const { mock } = await import('bun:test')

// Import the real implementations to delegate to them in the mock
const {
  getMeasurementUnitByCountry: realGetMeasurementUnitByCountry,
  getMeasurementUnitByCountry,
  isValidWeatherResponse,
} = await import('@screenly/edge-apps')

mock.module('@screenly/edge-apps', () => ({
  getSetting: <T>(key: string) => mockGetSetting<T>(key),
  getWeatherIcon: (weatherId: number, timestamp: number, timezone: string) =>
    mockGetWeatherIcon(weatherId, timestamp, timezone),
  formatTime: (
    _date: Date,
    _locale: string,
    _timezone: string,
    _options?: { hour12?: boolean },
  ) => ({
    hour: '12',
    minute: '00',
    second: '00',
    dayPeriod: 'AM',
    formatted: '12:00:00 AM',
  }),
  isValidWeatherResponse,
  getMeasurementUnitByCountry: (countryCode: string) =>
    realGetMeasurementUnitByCountry(countryCode),
}))

function weatherResponse(temp: number, id: number, description: string) {
  return {
    cod: 200,
    main: { temp, temp_max: temp + 3.2, temp_min: temp - 2.6 },
    weather: [{ id, description }],
  }
}

// Sample forecast API response based on real OpenWeatherMap data
const FORECAST_RESPONSE = {
  cod: '200',
  message: 0,
  cnt: 8,
  list: [
    {
      dt: 1770670800,
      main: { temp: 60.08 },
      weather: [{ id: 802, description: 'scattered clouds' }],
    },
    {
      dt: 1770681600,
      main: { temp: 59.72 },
      weather: [{ id: 803, description: 'broken clouds' }],
    },
    {
      dt: 1770692400,
      main: { temp: 56.71 },
      weather: [{ id: 804, description: 'overcast clouds' }],
    },
  ],
}

// Helper to set up mocks for forecast tests that require an API key
function setupForecastMocks() {
  mockGetSetting = <T>(key: string) => {
    if (key === 'openweathermap_api_key') return 'test-api-key' as T
    return undefined
  }
  mockGetWeatherIcon = () => '/static/images/icons/mostly-cloudy.svg'
}

// Replace global fetch with a mock (cast: the mock lacks fetch.preconnect)
function setFetch(impl: (url: string | URL | Request) => Promise<Response>) {
  const fetchMock = mock(impl)
  global.fetch = fetchMock as unknown as typeof fetch
  return fetchMock
}

function fetchCalls(): unknown[][] {
  return (global.fetch as unknown as ReturnType<typeof mock>).mock.calls
}

// Helper to mock a fetch response
function mockFetchResponse(data: object, status = 200) {
  setFetch(async () => {
    return new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  })
}

describe('getMeasurementUnitByCountry', () => {
  test('should return imperial for US', () => {
    expect(getMeasurementUnitByCountry('US')).toBe('imperial')
  })

  test('should return imperial for all Fahrenheit countries', () => {
    const fahrenheitCountries = ['US', 'BS', 'KY', 'LR', 'PW', 'FM', 'MH']
    fahrenheitCountries.forEach((country) => {
      expect(getMeasurementUnitByCountry(country)).toBe('imperial')
    })
  })

  test('should return metric for non-Fahrenheit countries', () => {
    expect(getMeasurementUnitByCountry('GB')).toBe('metric')
    expect(getMeasurementUnitByCountry('FR')).toBe('metric')
    expect(getMeasurementUnitByCountry('JP')).toBe('metric')
    expect(getMeasurementUnitByCountry('DE')).toBe('metric')
    expect(getMeasurementUnitByCountry('CA')).toBe('metric')
  })

  test('should return metric for empty string', () => {
    expect(getMeasurementUnitByCountry('')).toBe('metric')
  })
})

// MET Norway response with hourly steps starting at the current hour
function buildMetNorwayResponse() {
  const now = Date.now()
  const hourStart = now - (now % 3600000)
  return {
    properties: {
      timeseries: Array.from({ length: 30 }, (_, i) => ({
        time: new Date(hourStart + i * 3600000).toISOString(),
        data: {
          instant: { details: { air_temperature: 20 + i * 0.1 } },
          next_1_hours: {
            summary: { symbol_code: i === 0 ? 'cloudy' : 'lightrain' },
          },
        },
      })),
    },
  }
}

describe('mapSymbolCode', () => {
  test('maps MET symbol codes to OpenWeatherMap IDs', () => {
    expect(mapSymbolCode('clearsky_day').weatherId).toBe(800)
    expect(mapSymbolCode('partlycloudy_night').weatherId).toBe(802)
    expect(mapSymbolCode('cloudy').weatherId).toBe(804)
    expect(mapSymbolCode('rain').weatherId).toBe(501)
    expect(mapSymbolCode('heavysnowshowers_polartwilight').weatherId).toBe(622)
  })

  test('maps thunder variants', () => {
    expect(mapSymbolCode('lightrainandthunder').weatherId).toBe(210)
    expect(mapSymbolCode('rainshowersandthunder_day').weatherId).toBe(211)
    expect(mapSymbolCode('heavysnowandthunder').weatherId).toBe(212)
  })

  test('falls back to clear sky for unknown codes', () => {
    expect(mapSymbolCode('unknown')).toEqual({
      weatherId: 800,
      description: 'clear sky',
    })
    expect(mapSymbolCode(undefined).weatherId).toBe(800)
  })
})

describe('getCurrentWeather', () => {
  test('should return weather data with imperial units', async () => {
    setupForecastMocks()
    mockFetchResponse(weatherResponse(58.4, 800, 'clear sky'))
    clearMetNorwayCache()

    const result = await getCurrentWeather(
      37.39,
      -122.0812,
      'America/Los_Angeles',
      'imperial',
    )

    expect(result.temperature).toBe(58)
    expect(result.tempHigh).toBe(62)
    expect(result.tempLow).toBe(56)
    expect(result.displayTemp).toBe('58°F')
    expect(result.description).toBe('Clear sky')
    expect(result.source).toBe('openweathermap')
  })

  test('should capitalize description and use °C for metric', async () => {
    setupForecastMocks()
    mockFetchResponse(weatherResponse(15, 802, 'scattered clouds'))

    const result = await getCurrentWeather(37.39, -122.0812, 'UTC', 'metric')

    expect(result.description).toBe('Scattered clouds')
    expect(result.displayTemp).toBe('15°C')
  })
})

type Reply = Response | 'offline'
const json =
  (data: object, status = 200): (() => Reply) =>
  () =>
    new Response(JSON.stringify(data), { status })
const offline = (): Reply => 'offline'

// Route fetches to OpenWeatherMap or MET Norway replies
function mockApis(owm: () => Reply, met: () => Reply) {
  clearMetNorwayCache()
  setFetch(async (url: string | URL | Request) => {
    const reply = String(url).includes('api.met.no') ? met() : owm()
    if (reply === 'offline') throw new TypeError('Failed to fetch')
    return reply
  })
}

async function currentWeatherError(): Promise<WeatherError> {
  const error = await getCurrentWeather(1, 2, 'UTC', 'metric').catch(
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(WeatherError)
  return error as WeatherError
}

describe('getCurrentWeather when OpenWeatherMap fails and MET Norway works', () => {
  test.each([
    ['missing API key', () => undefined, offline],
    ['rejected API key', () => 'key', json({ cod: 401 }, 401)],
    ['rate limited', () => 'key', json({ cod: 429 }, 429)],
    ['service error', () => 'key', json({ cod: 500 }, 500)],
    ['unexpected response', () => 'key', json({ cod: 200, main: {} })],
    ['OpenWeatherMap unreachable', () => 'key', offline],
  ])('%s: uses MET Norway', async (_name, key, owm) => {
    mockGetSetting = <T>() => key() as T
    mockApis(owm, json(buildMetNorwayResponse()))

    const result = await getCurrentWeather(37.39, -122.0812, 'UTC', 'metric')

    expect(result.source).toBe('met-norway')
    expect(result.temperature).toBe(20)
    expect(result.description).toBe('Cloudy')
  })

  test('OpenWeatherMap timed out: uses MET Norway', async () => {
    mockGetSetting = <T>() => 'key' as T
    clearMetNorwayCache()
    const met = json(buildMetNorwayResponse())
    setFetch(async (url) => {
      if (String(url).includes('api.met.no')) return met() as Response
      throw new DOMException('The operation was aborted', 'AbortError')
    })

    const result = await getCurrentWeather(1, 2, 'UTC', 'metric')

    expect(result.source).toBe('met-norway')
    // Both requests can be aborted by the timeout
    for (const call of fetchCalls()) {
      expect((call[1] as RequestInit).signal).toBeInstanceOf(AbortSignal)
    }
  })

  test('converts Celsius to Fahrenheit for imperial', async () => {
    mockGetSetting = () => undefined
    mockApis(offline, json(buildMetNorwayResponse()))

    const result = await getCurrentWeather(1, 2, 'UTC', 'imperial')

    expect(result.displayTemp).toBe('68°F')
  })

  test('limits coordinates to 4 decimals for MET Norway', async () => {
    mockGetSetting = () => undefined
    mockApis(offline, json(buildMetNorwayResponse()))

    await getCurrentWeather(37.3893889, -122.0832101, 'UTC', 'metric')

    expect(String(fetchCalls()[0][0])).toContain('lat=37.3894&lon=-122.0832')
  })
})

describe('getCurrentWeather when both providers fail', () => {
  test('no internet at all reports offline', async () => {
    setupForecastMocks()
    mockApis(offline, offline)
    expect((await currentWeatherError()).kind).toBe('offline')
  })

  test('missing key and MET Norway offline reports offline', async () => {
    mockGetSetting = () => undefined
    mockApis(offline, offline)
    expect((await currentWeatherError()).kind).toBe('offline')
  })

  test('missing key and MET Norway down reports the missing key', async () => {
    mockGetSetting = () => undefined
    mockApis(offline, json({}, 503))
    expect((await currentWeatherError()).kind).toBe('missing-key')
  })

  test('rejected key and MET Norway down reports the rejected key', async () => {
    setupForecastMocks()
    mockApis(json({ cod: 401 }, 401), json({}, 500))
    expect((await currentWeatherError()).kind).toBe('invalid-key')
  })

  test('OpenWeatherMap unreachable but MET Norway answers with an error reports service', async () => {
    setupForecastMocks()
    mockApis(offline, json({}, 500))
    expect((await currentWeatherError()).kind).toBe('service')
  })

  test('both services down reports service', async () => {
    setupForecastMocks()
    mockApis(json({}, 502), json({ properties: { timeseries: [] } }))
    expect((await currentWeatherError()).kind).toBe('service')
  })
})

describe('getHourlyForecast', () => {
  const mockCurrentWeather = {
    temperature: 58,
    tempHigh: 61,
    tempLow: 55,
    weatherId: 800,
    description: 'Clear sky',
    iconSrc: '/static/images/icons/clear.svg',
    iconAlt: 'clear sky',
    displayTemp: '58°F',
    source: 'openweathermap' as const,
  }

  test('should prepend current weather as NOW and return forecast items', async () => {
    setupForecastMocks()
    mockFetchResponse(FORECAST_RESPONSE)

    const result = await getHourlyForecast(
      37.39,
      -122.0812,
      'America/Los_Angeles',
      'en',
      'imperial',
      mockCurrentWeather,
    )

    // Should have 1 (NOW) + 3 (forecast) = 4 items
    expect(result).toHaveLength(4)

    // First item should be current weather as NOW
    expect(result[0].temperature).toBe(58)
    expect(result[0].displayTemp).toBe('58°')
    expect(result[0].timeLabel).toBe('NOW')
    expect(result[0].timePeriod).toBeUndefined()
    expect(result[0].iconAlt).toBe('clear sky')

    // Subsequent items should be forecast data with time labels
    expect(result[1].temperature).toBe(60)
    expect(result[1].timeLabel).not.toBe('NOW')

    expect(result[2].temperature).toBe(60)
    expect(result[3].temperature).toBe(57)
  })

  test('should return empty array when both providers fail', async () => {
    clearMetNorwayCache()
    setupForecastMocks()
    setFetch(async () => {
      return new Response('Not Found', {
        status: 404,
        statusText: 'Not Found',
      })
    })

    const result = await getHourlyForecast(
      37.39,
      -122.0812,
      'America/Los_Angeles',
      'en',
      'imperial',
      mockCurrentWeather,
    )

    expect(result).toEqual([])
  })
})

describe('getHourlyForecast MET Norway fallback', () => {
  const currentWeather = {
    temperature: 20,
    tempHigh: 22,
    tempLow: 15,
    weatherId: 804,
    description: 'Cloudy',
    iconSrc: '/static/images/icons/cloudy.svg',
    iconAlt: 'cloudy',
    displayTemp: '20°C',
    source: 'met-norway' as const,
  }

  test('uses MET Norway when no API key is provided', async () => {
    clearMetNorwayCache()
    mockGetSetting = () => undefined
    mockGetWeatherIcon = () => '/static/images/icons/rainy.svg'
    mockFetchResponse(buildMetNorwayResponse())

    const result = await getHourlyForecast(
      37.39,
      -122.0812,
      'UTC',
      'en',
      'metric',
      currentWeather,
    )

    // NOW + 7 forecast entries, 3 hours apart
    expect(result).toHaveLength(8)
    expect(result[0].timeLabel).toBe('NOW')
    expect(result[1].iconAlt).toBe('light rain')
    expect(result[1].source).toBe('met-norway')
    expect(result[2].timestamp - result[1].timestamp).toBe(3 * 3600 * 1000)
    expect(String(fetchCalls()[0][0])).toContain('api.met.no')
  })

  test('falls back when OpenWeatherMap responds with error', async () => {
    clearMetNorwayCache()
    setupForecastMocks()
    const metNorway = buildMetNorwayResponse()
    setFetch(async (url: string | URL | Request) => {
      if (String(url).includes('api.met.no')) {
        return new Response(JSON.stringify(metNorway), { status: 200 })
      }
      return new Response('Not Found', { status: 404, statusText: 'Not Found' })
    })

    const result = await getHourlyForecast(
      37.39,
      -122.0812,
      'UTC',
      'en',
      'imperial',
      currentWeather,
    )

    expect(result).toHaveLength(8)
    expect(result[1].temperature).toBe(68)
  })

  test('reuses the cached response until it expires', async () => {
    clearMetNorwayCache()
    mockGetSetting = () => undefined
    mockFetchResponse(buildMetNorwayResponse())

    await getCurrentWeather(37.39, -122.0812, 'UTC', 'metric')
    await getHourlyForecast(37.39, -122.0812, 'UTC', 'en', 'metric', null)

    expect(fetchCalls()).toHaveLength(1)
  })
})
