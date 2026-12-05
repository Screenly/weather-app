import '@screenly/edge-apps/test'
import { describe, test, expect } from 'bun:test'
import { getStatusMessage, isSettingsError } from './status'
import { WeatherError } from './weather'

describe('getStatusMessage', () => {
  test('shows a connection message when offline', () => {
    const status = getStatusMessage(
      new WeatherError('offline', 'TypeError: Failed to fetch'),
    )
    expect(status.title).toBe('Waiting for connection')
    // Never shows the raw error
    expect(status.message).not.toContain('TypeError')
  })

  test('explains API key problems', () => {
    expect(getStatusMessage(new WeatherError('missing-key')).message).toContain(
      'API key',
    )
    expect(getStatusMessage(new WeatherError('invalid-key')).message).toContain(
      'rejected',
    )
  })

  test('hides unexpected errors behind a generic message', () => {
    const status = getStatusMessage(new Error('x is undefined'))
    expect(status.title).toBe('Weather unavailable')
    expect(status.message).not.toContain('undefined')
  })
})

describe('isSettingsError', () => {
  test('is true only for API key problems', () => {
    expect(isSettingsError(new WeatherError('missing-key'))).toBe(true)
    expect(isSettingsError(new WeatherError('invalid-key'))).toBe(true)
    expect(isSettingsError(new WeatherError('offline'))).toBe(false)
    expect(isSettingsError(new WeatherError('service'))).toBe(false)
    expect(isSettingsError(new Error('boom'))).toBe(false)
  })
})
