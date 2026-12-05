import { describe, test, expect } from 'bun:test'
import { getCountryCodeOffline } from './country'

describe('getCountryCodeOffline', () => {
  test('finds the country without network', async () => {
    expect(await getCountryCodeOffline(37.3894, -122.0832)).toBe('US') // Mountain View
    expect(await getCountryCodeOffline(59.9139, 10.7522)).toBe('NO') // Oslo
    expect(await getCountryCodeOffline(51.5072, -0.1276)).toBe('GB') // London
  })
})
