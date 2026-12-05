/**
 * Country code for coordinates, looked up on the device (no network), so the
 * "Auto" unit works without an OpenWeatherMap key and while offline.
 * Returns '' if the lookup fails.
 */
export async function getCountryCodeOffline(
  latitude: number,
  longitude: number,
): Promise<string> {
  try {
    // Lazy-loaded: the city database is only fetched when needed
    const { getNearestCity } = await import('offline-geocode-city')
    const city = await getNearestCity(latitude, longitude)
    return city?.countryIso2?.toUpperCase() ?? ''
  } catch (error) {
    console.warn('Failed to look up country offline:', error)
    return ''
  }
}
