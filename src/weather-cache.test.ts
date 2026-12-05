import '@screenly/edge-apps/test'
import { beforeEach, describe, test, expect } from 'bun:test'
import {
  loadSavedWeather,
  MAX_SAVED_AGE_MS,
  saveWeather,
} from './weather-cache'
import type { ForecastItem } from './weather'

// jsdom provides localStorage on window; expose it like a browser does
const g = globalThis as unknown as { localStorage: Storage; window: Window }
g.localStorage = g.window.localStorage

const HOUR = 60 * 60 * 1000

function forecastItem(timeLabel: string, timestamp: number): ForecastItem {
  return {
    temperature: 10,
    iconSrc: '',
    iconAlt: '',
    timeLabel,
    timestamp,
    displayTemp: '10°',
  }
}

function save(now: number) {
  saveWeather({
    latitude: 1,
    longitude: 2,
    cityName: 'Oslo, NO',
    countryCode: 'NO',
    unit: 'metric',
    weather: {
      temperature: 10,
      weatherId: 800,
      description: 'Clear sky',
      iconSrc: '',
      iconAlt: '',
      tempHigh: 12,
      tempLow: 8,
      displayTemp: '10°C',
      source: 'openweathermap',
    },
    forecast: [
      forecastItem('NOW', now),
      forecastItem('01:00', now + HOUR),
      forecastItem('04:00', now + 4 * HOUR),
    ],
  })
}

describe('saved weather', () => {
  beforeEach(() => localStorage.clear())

  test('returns what was saved for the same coordinates', () => {
    save(Date.now())
    const saved = loadSavedWeather(1, 2, 'metric')
    expect(saved?.cityName).toBe('Oslo, NO')
    expect(saved?.weather.displayTemp).toBe('10°C')
    expect(saved?.forecast).toHaveLength(3)
  })

  test('ignores weather saved for other coordinates', () => {
    save(Date.now())
    expect(loadSavedWeather(5, 6, 'metric')).toBeNull()
  })

  test('ignores weather saved in another unit', () => {
    save(Date.now())
    expect(loadSavedWeather(1, 2, 'imperial')).toBeNull()
  })

  test('drops forecast hours that have passed', () => {
    const savedAt = Date.now()
    save(savedAt)
    const saved = loadSavedWeather(1, 2, 'metric', savedAt + 2 * HOUR)
    expect(saved?.forecast.map((i) => i.timeLabel)).toEqual(['NOW', '04:00'])
  })

  test('hides the forecast once only NOW is left', () => {
    const savedAt = Date.now()
    save(savedAt)
    expect(
      loadSavedWeather(1, 2, 'metric', savedAt + 5 * HOUR)?.forecast,
    ).toEqual([])
  })

  test('ignores weather that is too old', () => {
    const savedAt = Date.now()
    save(savedAt)
    expect(
      loadSavedWeather(1, 2, 'metric', savedAt + MAX_SAVED_AGE_MS + 1),
    ).toBeNull()
  })

  test('returns null when nothing is saved', () => {
    expect(loadSavedWeather(1, 2, 'metric')).toBeNull()
  })
})
