import '@screenly/edge-apps/test'
import { describe, test, expect } from 'bun:test'
import {
  convertCelsius,
  filterUpcomingForecast,
  getCurrentWeather,
  getHourlyForecast,
} from './weather'

let mockGetSetting: <T>(key: string) => T | undefined

const { mock } = await import('bun:test')

// Import the real implementation to delegate to it in the mock
const {
  getMeasurementUnitByCountry: realGetMeasurementUnitByCountry,
  getMeasurementUnitByCountry,
} = await import('@screenly/edge-apps')

mock.module('@screenly/edge-apps', () => ({
  getSetting: <T>(key: string) => mockGetSetting<T>(key),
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

function setupApiKey() {
  mockGetSetting = <T>(key: string) => {
    if (key === 'openweathermap_api_key') return 'test-api-key' as T
    return undefined
  }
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

const CURRENT_WEATHER_RESPONSE = {
  cod: 200,
  main: { temp: 11.67, temp_max: 12.49, temp_min: 9.5 },
  weather: [{ id: 500, description: 'light rain' }],
}

describe('getCurrentWeather', () => {
  test('test_getCurrentWeather__when_no_api_key__should_fail_assertion', async () => {
    mockGetSetting = () => undefined

    await expect(getCurrentWeather(37.39, -122.0812)).rejects.toThrow(
      new Error(
        'OpenWeatherMap current weather request needs an API key; check it before calling',
      ),
    )
  })

  test('test_getCurrentWeather__when_api_responds__should_return_exact_celsius_weather', async () => {
    setupApiKey()
    mockFetchResponse(CURRENT_WEATHER_RESPONSE)

    const result = await getCurrentWeather(37.39, -122.0812)

    expect((global.fetch as ReturnType<typeof mock>).mock.calls[0][0]).toBe(
      'https://api.openweathermap.org/data/2.5/weather?lat=37.39&lon=-122.0812&units=metric&appid=test-api-key',
    )
    expect(result).toEqual({
      temperature: 11.67,
      tempHigh: 12.49,
      tempLow: 9.5,
      weatherId: 500,
      description: 'Light rain',
    })
  })

  test('test_getCurrentWeather__when_api_rejects_key__should_throw_with_status', async () => {
    setupApiKey()
    mockFetchResponse({ cod: 401, message: 'Invalid API key.' }, 401)

    await expect(getCurrentWeather(37.39, -122.0812)).rejects.toThrow(
      new Error(
        'OpenWeatherMap current weather for 37.39,-122.0812 failed with HTTP 401: {"cod":401,"message":"Invalid API key."}',
      ),
    )
  })
})

describe('getCurrentWeather malformed replies', () => {
  test('test_getCurrentWeather__when_reply_has_no_temperature__should_throw', async () => {
    setupApiKey()
    mockFetchResponse({ cod: 200, main: {}, weather: [] })

    await expect(getCurrentWeather(37.39, -122.0812)).rejects.toThrow(
      new Error(
        'OpenWeatherMap current weather for 37.39,-122.0812 has no temperature: {"cod":200,"main":{},"weather":[]}',
      ),
    )
  })

  test('test_getCurrentWeather__when_reply_has_no_high_temperature__should_throw', async () => {
    setupApiKey()
    mockFetchResponse({ cod: 200, main: { temp: 11.67 }, weather: [] })

    await expect(getCurrentWeather(37.39, -122.0812)).rejects.toThrow(
      new Error(
        'OpenWeatherMap current weather for 37.39,-122.0812 has no high temperature: {"cod":200,"main":{"temp":11.67},"weather":[]}',
      ),
    )
  })

  test('test_getCurrentWeather__when_reply_has_no_low_temperature__should_throw', async () => {
    setupApiKey()
    mockFetchResponse({
      cod: 200,
      main: { temp: 11.67, temp_max: 12.49 },
      weather: [],
    })

    await expect(getCurrentWeather(37.39, -122.0812)).rejects.toThrow(
      new Error(
        'OpenWeatherMap current weather for 37.39,-122.0812 has no low temperature: {"cod":200,"main":{"temp":11.67,"temp_max":12.49},"weather":[]}',
      ),
    )
  })

  test('test_getCurrentWeather__when_reply_has_no_condition__should_throw', async () => {
    setupApiKey()
    mockFetchResponse({
      cod: 200,
      main: { temp: 11.67, temp_max: 12.49, temp_min: 9.5 },
      weather: [],
    })

    await expect(getCurrentWeather(37.39, -122.0812)).rejects.toThrow(
      new Error(
        'OpenWeatherMap current weather for 37.39,-122.0812 has no condition: {"cod":200,"main":{"temp":11.67,"temp_max":12.49,"temp_min":9.5},"weather":[]}',
      ),
    )
  })
})

describe('getHourlyForecast', () => {
  test('test_getHourlyForecast__when_no_api_key__should_fail_assertion', async () => {
    mockGetSetting = () => undefined

    await expect(getHourlyForecast(37.39, -122.0812)).rejects.toThrow(
      new Error(
        'OpenWeatherMap forecast request needs an API key; check it before calling',
      ),
    )
  })

  test('test_getHourlyForecast__when_api_responds__should_return_raw_celsius_forecast', async () => {
    setupApiKey()
    mockFetchResponse(FORECAST_RESPONSE)

    const result = await getHourlyForecast(37.39, -122.0812)

    expect((global.fetch as ReturnType<typeof mock>).mock.calls[0][0]).toBe(
      'https://api.openweathermap.org/data/2.5/forecast?lat=37.39&lon=-122.0812&units=metric&cnt=7&appid=test-api-key',
    )
    expect(result).toEqual([
      {
        timestamp: 1770670800000,
        temperature: 60.08,
        weatherId: 802,
        description: 'scattered clouds',
      },
      {
        timestamp: 1770681600000,
        temperature: 59.72,
        weatherId: 803,
        description: 'broken clouds',
      },
      {
        timestamp: 1770692400000,
        temperature: 56.71,
        weatherId: 804,
        description: 'overcast clouds',
      },
    ])
  })

  test('test_getHourlyForecast__when_api_responds_with_error__should_throw_with_status', async () => {
    setupApiKey()
    mockFetchResponse({ cod: 500, message: 'Internal error' }, 500)

    await expect(getHourlyForecast(37.39, -122.0812)).rejects.toThrow(
      new Error(
        'OpenWeatherMap forecast for 37.39,-122.0812 failed with HTTP 500: {"cod":500,"message":"Internal error"}',
      ),
    )
  })
})

describe('getHourlyForecast malformed replies', () => {
  test('test_getHourlyForecast__when_reply_has_no_list__should_throw', async () => {
    setupApiKey()
    mockFetchResponse({ cod: '200' })

    await expect(getHourlyForecast(37.39, -122.0812)).rejects.toThrow(
      new Error(
        'OpenWeatherMap forecast for 37.39,-122.0812 has no list: {"cod":"200"}',
      ),
    )
  })

  test('test_getHourlyForecast__when_entry_has_no_temperature__should_throw', async () => {
    setupApiKey()
    mockFetchResponse({
      cod: '200',
      list: [{ dt: 1770670800, main: {}, weather: [] }],
    })

    await expect(getHourlyForecast(37.39, -122.0812)).rejects.toThrow(
      new Error(
        'OpenWeatherMap forecast for 37.39,-122.0812 has an entry with no temperature: {"dt":1770670800,"main":{},"weather":[]}',
      ),
    )
  })

  test('test_getHourlyForecast__when_entry_has_no_condition__should_throw', async () => {
    setupApiKey()
    mockFetchResponse({
      cod: '200',
      list: [{ dt: 1770670800, main: { temp: 15.6 }, weather: [] }],
    })

    await expect(getHourlyForecast(37.39, -122.0812)).rejects.toThrow(
      new Error(
        'OpenWeatherMap forecast for 37.39,-122.0812 has an entry with no condition: {"dt":1770670800,"main":{"temp":15.6},"weather":[]}',
      ),
    )
  })
})

describe('convertCelsius', () => {
  test('test_convertCelsius__when_metric__should_round_celsius', () => {
    expect(convertCelsius(11.6, 'metric')).toBe(12)
  })

  test('test_convertCelsius__when_imperial__should_return_rounded_fahrenheit', () => {
    expect(convertCelsius(11.67, 'imperial')).toBe(53)
  })

  test('test_convertCelsius__when_temperature_is_nan__should_throw', () => {
    expect(() => convertCelsius(NaN, 'imperial')).toThrow(
      new Error('convertCelsius needs a temperature in Celsius, got NaN'),
    )
  })
})

describe('filterUpcomingForecast', () => {
  test('test_filterUpcomingForecast__when_some_entries_have_passed__should_keep_only_later_entries', () => {
    const forecast = [
      {
        timestamp: 1770670800000,
        temperature: 15.6,
        weatherId: 802,
        description: 'scattered clouds',
      },
      {
        timestamp: 1770681600000,
        temperature: 15.4,
        weatherId: 803,
        description: 'broken clouds',
      },
      {
        timestamp: 1770692400000,
        temperature: 13.7,
        weatherId: 804,
        description: 'overcast clouds',
      },
    ]

    expect(filterUpcomingForecast(forecast, 1770681600000)).toEqual([
      {
        timestamp: 1770692400000,
        temperature: 13.7,
        weatherId: 804,
        description: 'overcast clouds',
      },
    ])
  })
})

describe('OpenWeatherMap replies that are not JSON', () => {
  function mockTextResponse(replyText: string) {
    global.fetch = mock(async () => new Response(replyText, { status: 200 }))
  }

  test('test_getCurrentWeather__when_reply_is_long_html__should_throw_with_first_1024_characters', async () => {
    setupApiKey()
    mockTextResponse('<!DOCTYPE html>' + 'x'.repeat(2000))
    const expectedMessage = await Bun.file(
      new URL('./fixtures/not-json-reply-error.txt', import.meta.url),
    ).text()

    await expect(getCurrentWeather(37.39, -122.0812)).rejects.toThrow(
      new Error(expectedMessage),
    )
  })

  test('test_getCurrentWeather__when_reply_is_empty__should_throw_without_reply', async () => {
    setupApiKey()
    mockTextResponse('')

    await expect(getCurrentWeather(37.39, -122.0812)).rejects.toThrow(
      new Error(
        'OpenWeatherMap current weather for 37.39,-122.0812 sent a reply that is not JSON',
      ),
    )
  })
})
