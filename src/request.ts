import { WeatherError } from './weather-error'

// A request that hangs (rather than failing) must not block the fallback and
// retries. Two requests in a row still fit in the 30-second startup wait.
export const REQUEST_TIMEOUT_MS = 10 * 1000

/**
 * fetch that gives up after `ms`. The timer is left running so it also covers
 * reading the body; aborting a finished request does nothing.
 * Throws WeatherError('offline') when the request fails or times out.
 */
export async function fetchWithTimeout(
  url: string,
  ms = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController()
  setTimeout(() => controller.abort(), ms)
  try {
    return await fetch(url, { signal: controller.signal })
  } catch (error) {
    // fetch only rejects when the request could not be made or was aborted
    throw new WeatherError('offline', String(error))
  }
}

/** Rejects with WeatherError('offline') if `promise` takes longer than `ms` */
export function withTimeout<T>(
  promise: Promise<T>,
  ms = REQUEST_TIMEOUT_MS,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new WeatherError('offline', `Timed out after ${ms} ms`)),
      ms,
    )
    promise.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}
