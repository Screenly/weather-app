import { WeatherError, type WeatherErrorKind } from './weather-error'

/** A short, readable status for the screen. Never a raw error or stack trace. */
export interface StatusMessage {
  title: string
  message: string
}

const MESSAGES: Record<WeatherErrorKind, StatusMessage> = {
  'missing-key': {
    title: 'Weather unavailable',
    message: 'Add an OpenWeatherMap API key in the app settings.',
  },
  'invalid-key': {
    title: 'Weather unavailable',
    message:
      'The OpenWeatherMap API key was rejected. Check it in the app settings.',
  },
  'rate-limited': {
    title: 'Weather unavailable',
    message: 'The OpenWeatherMap request limit was reached. Retrying shortly.',
  },
  offline: {
    title: 'Waiting for connection',
    message:
      "Can't reach the weather service. Check this screen's internet connection.",
  },
  service: {
    title: 'Weather unavailable',
    message: 'The weather service is not responding. Retrying shortly.',
  },
}

const UNKNOWN: StatusMessage = {
  title: 'Weather unavailable',
  message: 'Something went wrong loading the weather. Retrying shortly.',
}

export function getStatusMessage(error: unknown): StatusMessage {
  return error instanceof WeatherError ? MESSAGES[error.kind] : UNKNOWN
}

/**
 * Settings problems won't fix themselves, so they can be shown right away.
 * Everything else (no connection, service down) may recover, so it waits
 * for the startup timeout first.
 */
export function isSettingsError(error: unknown): boolean {
  return (
    error instanceof WeatherError &&
    (error.kind === 'missing-key' || error.kind === 'invalid-key')
  )
}
