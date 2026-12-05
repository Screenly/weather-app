import { afterEach, describe, test, expect } from 'bun:test'
import { fetchWithTimeout, withTimeout } from './request'
import { WeatherError } from './weather-error'

const originalFetch = globalThis.fetch

// A request that never answers until it is aborted, like a blackholed network
function hangingFetch(): typeof fetch {
  return ((_url: string, init?: RequestInit) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () =>
        reject(new DOMException('Aborted', 'AbortError')),
      )
    })) as unknown as typeof fetch
}

async function expectOffline(promise: Promise<unknown>) {
  const error = await promise.catch((e) => e)
  expect(error).toBeInstanceOf(WeatherError)
  expect((error as WeatherError).kind).toBe('offline')
}

describe('fetchWithTimeout', () => {
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  test('gives up on a request that hangs', async () => {
    globalThis.fetch = hangingFetch()
    await expectOffline(fetchWithTimeout('https://example.com', 20))
  })

  test('reports a failed request as offline', async () => {
    globalThis.fetch = (() =>
      Promise.reject(
        new TypeError('Failed to fetch'),
      )) as unknown as typeof fetch
    await expectOffline(fetchWithTimeout('https://example.com', 20))
  })

  test('returns the response when it answers in time', async () => {
    globalThis.fetch = (() =>
      Promise.resolve(new Response('ok'))) as unknown as typeof fetch
    const response = await fetchWithTimeout('https://example.com', 1000)
    expect(await response.text()).toBe('ok')
  })
})

describe('withTimeout', () => {
  test('rejects when the promise takes too long', async () => {
    await expectOffline(withTimeout(new Promise(() => {}), 20))
  })

  test('passes through the result and errors', async () => {
    expect(await withTimeout(Promise.resolve(5), 1000)).toBe(5)
    const error = await withTimeout(Promise.reject(new Error('x')), 1000).catch(
      (e) => e,
    )
    expect(error.message).toBe('x')
  })
})
