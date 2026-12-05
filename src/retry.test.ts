import { describe, test, expect } from 'bun:test'
import {
  BACKOFF_MS,
  getNextUpdateDelay,
  OFFLINE_RETRY_MS,
  REFRESH_MS,
} from './retry'
import { WeatherError } from './weather-error'

const noJitter = () => 0.5

describe('getNextUpdateDelay', () => {
  test('refreshes every 15 minutes after a success', () => {
    expect(getNextUpdateDelay(null, 0)).toBe(REFRESH_MS)
  })

  test('retries every minute while offline, however long it lasts', () => {
    const offline = new WeatherError('offline')
    for (const failures of [1, 2, 5, 50]) {
      expect(getNextUpdateDelay(offline, failures)).toBe(OFFLINE_RETRY_MS)
    }
  })

  test('backs off 2, 4, 8, then 15 minutes for service errors', () => {
    const error = new WeatherError('service')
    const delays = [1, 2, 3, 4, 10].map((n) =>
      getNextUpdateDelay(error, n, noJitter),
    )
    expect(delays).toEqual([...BACKOFF_MS, REFRESH_MS, REFRESH_MS])
    expect(BACKOFF_MS).toEqual([120000, 240000, 480000])
  })

  test('backs off for rate limits, key problems and unknown errors', () => {
    for (const error of [
      new WeatherError('rate-limited'),
      new WeatherError('invalid-key'),
      new WeatherError('missing-key'),
      new Error('boom'),
    ]) {
      expect(getNextUpdateDelay(error, 1, noJitter)).toBe(BACKOFF_MS[0])
    }
  })

  test('spreads retries by up to ±20%', () => {
    const error = new WeatherError('service')
    expect(getNextUpdateDelay(error, 1, () => 0)).toBe(BACKOFF_MS[0] * 0.8)
    expect(getNextUpdateDelay(error, 1, () => 1)).toBe(BACKOFF_MS[0] * 1.2)
  })
})
