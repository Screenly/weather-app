import '@screenly/edge-apps/test'
import { describe, test, expect } from 'bun:test'
import { getCurrentWeather, getHourlyForecast } from './weather'
import { clearMetNorwayCache, mapSymbolCode } from './met-norway'

let mockFetchCurrentWeatherData: (
  lat: number,
  lng: number,
  tz: string,
  unit: 'metric' | 'imperial',
) => Promise<{
  temperature: number
  tempHigh: number
  tempLow: number
  weatherId: number
  description: string
  iconSrc: string
  iconAlt: string
  unit: 'metric' | 'imperial'
} | null>

let mockGetSetting: <T>(key: string) => T | undefined
let mockGetWeatherIcon: (
  weatherId: number,
  timestamp: number,
  timezone: string,
) => string

const { mock } = await import('bun:test')

// Import the real implementation to delegate to it in the mock
const {
  getMeasurementUnitByCountry: realGetMeasurementUnitByCountry,
  getMeasurementUnitByCountry,
} = await import('@screenly/edge-apps')

mock.module('@screenly/edge-apps', () => ({
  fetchCurrentWeatherData: (
    lat: number,
    lng: number,
    tz: string,
    unit: 'metric' | 'imperial',
  ) => mockFetchCurrentWeatherData(lat, lng, tz, unit),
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
  getMeasurementUnitByCountry: (countryCode: string) =>
    realGetMeasurementUnitByCountry(countryCode),
}))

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

// Helper to mock a fetch response
function mockFetchResponse(data: object, status = 200) {
  global.fetch = mock(async () => {
    return new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  })
}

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

describe('getCurrentWeather', () => {
  test('should return null when both providers fail', async () => {
    clearMetNorwayCache()
    mockFetchCurrentWeatherData = async () => null
    global.fetch = mock(async () => new Response('error', { status: 500 }))

    const result = await getCurrentWeather(
      37.39,
      -122.0812,
      'America/Los_Angeles',
      'imperial',
    )

    expect(result).toBeNull()
  })

  test('should return weather data with imperial units', async () => {
    mockFetchCurrentWeatherData = async () => ({
      temperature: 58,
      tempHigh: 61,
      tempLow: 55,
      weatherId: 800,
      description: 'clear sky',
      iconSrc: '/static/images/icons/clear.svg',
      iconAlt: 'clear sky',
      unit: 'imperial',
    })

    const result = await getCurrentWeather(
      37.39,
      -122.0812,
      'America/Los_Angeles',
      'imperial',
    )

    expect(result).not.toBeNull()
    expect(result?.temperature).toBe(58)
    expect(result?.tempHigh).toBe(61)
    expect(result?.tempLow).toBe(55)
    expect(result?.displayTemp).toBe('58°F')
    expect(result?.description).toBe('Clear sky')
  })

  test('should capitalize description', async () => {
    mockFetchCurrentWeatherData = async () => ({
      temperature: 15,
      tempHigh: 18,
      tempLow: 12,
      weatherId: 802,
      description: 'scattered clouds',
      iconSrc: '/static/images/icons/mostly-cloudy.svg',
      iconAlt: 'scattered clouds',
      unit: 'metric',
    })

    const result = await getCurrentWeather(
      37.39,
      -122.0812,
      'America/Los_Angeles',
      'metric',
    )

    expect(result?.description).toBe('Scattered clouds')
    expect(result?.displayTemp).toBe('15°C')
  })
})

describe('getCurrentWeather MET Norway fallback', () => {
  test('uses MET Norway when OpenWeatherMap returns nothing', async () => {
    clearMetNorwayCache()
    mockFetchCurrentWeatherData = async () => null
    mockGetWeatherIcon = () => '/static/images/icons/cloudy.svg'
    mockFetchResponse(buildMetNorwayResponse())

    const result = await getCurrentWeather(37.39, -122.0812, 'UTC', 'metric')

    expect(result).not.toBeNull()
    expect(result?.temperature).toBe(20)
    expect(result?.weatherId).toBe(804)
    expect(result?.description).toBe('Cloudy')
    expect(result?.displayTemp).toBe('20°C')
    expect(result?.source).toBe('met-norway')
    expect(result?.tempHigh).toBeGreaterThanOrEqual(result!.tempLow)
    const fetchMock = global.fetch as ReturnType<typeof mock>
    const url = String(fetchMock.mock.calls[0][0])
    expect(url).toContain('api.met.no')
    // Coordinates are limited to 4 decimals per MET Norway terms
    expect(url).toContain('lat=37.39&lon=-122.0812')
  })

  test('converts Celsius to Fahrenheit for imperial', async () => {
    clearMetNorwayCache()
    mockFetchCurrentWeatherData = async () => null
    mockFetchResponse(buildMetNorwayResponse())

    const result = await getCurrentWeather(37.39, -122.0812, 'UTC', 'imperial')

    expect(result?.temperature).toBe(68)
    expect(result?.displayTemp).toBe('68°F')
  })

  test('limits coordinates to 4 decimals', async () => {
    clearMetNorwayCache()
    mockFetchCurrentWeatherData = async () => null
    mockFetchResponse(buildMetNorwayResponse())

    await getCurrentWeather(37.3893889, -122.0832101, 'UTC', 'metric')

    const fetchMock = global.fetch as ReturnType<typeof mock>
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      'lat=37.3894&lon=-122.0832',
    )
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
    global.fetch = mock(async () => {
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
    const fetchMock = global.fetch as ReturnType<typeof mock>
    expect(String(fetchMock.mock.calls[0][0])).toContain('api.met.no')
  })

  test('falls back when OpenWeatherMap responds with error', async () => {
    clearMetNorwayCache()
    setupForecastMocks()
    const metNorway = buildMetNorwayResponse()
    global.fetch = mock(async (url: string | URL | Request) => {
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
    mockFetchCurrentWeatherData = async () => null
    mockFetchResponse(buildMetNorwayResponse())

    await getCurrentWeather(37.39, -122.0812, 'UTC', 'metric')
    await getHourlyForecast(37.39, -122.0812, 'UTC', 'en', 'metric', null)

    const fetchMock = global.fetch as ReturnType<typeof mock>
    expect(fetchMock.mock.calls).toHaveLength(1)
  })
})
