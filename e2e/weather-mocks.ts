/* eslint-disable max-lines */
/**
 * Mock OpenWeather API responses for screenshot testing
 */

type WeatherCondition = {
  id: number
  main: string
  description: string
  icon: string
}

/**
 * Mock OpenWeather API response for reverse geocoding (Mountain View, CA)
 */
export const mockGeocodingResponse = [
  {
    name: 'Mountain View',
    local_names: {
      en: 'Mountain View',
      ru: 'Маунтин-Вью',
      zh: '山景城',
      ar: 'مونتن فيو',
    },
    lat: 37.3893889,
    lon: -122.0832101,
    country: 'US',
    state: 'California',
  },
]

/**
 * Mock OpenWeather API response for current weather (Mountain View, light rain, 11.67°C)
 */
export const mockWeatherResponse = {
  coord: {
    lon: -122.0839,
    lat: 37.3861,
  },
  weather: [
    {
      id: 500,
      main: 'Rain',
      description: 'light rain',
      icon: '10d',
    },
  ],
  base: 'stations',
  main: {
    temp: 11.67,
    feels_like: 10.67,
    temp_min: 10.28,
    temp_max: 13.22,
    pressure: 1010,
    humidity: 88,
    sea_level: 1010,
    grnd_level: 988,
  },
  visibility: 6000,
  wind: {
    speed: 9.2,
    deg: 230,
    gust: 16.5,
  },
  clouds: {
    all: 95,
  },
  dt: 1771457067,
  sys: {
    type: 2,
    id: 2105119,
    country: 'US',
    sunrise: 1771426439,
    sunset: 1771465849,
  },
  timezone: -28800,
  id: 5375480,
  name: 'Mountain View',
  cod: 200,
}

/**
 * Mock OpenWeather API response for 7-day forecast (Mountain View)
 */
export const mockForecastResponse = {
  cod: '200',
  message: 0,
  cnt: 7,
  list: [
    {
      dt: 1771459200,
      main: {
        temp: 9.93,
        feels_like: 8.24,
        temp_min: 8.02,
        temp_max: 9.93,
        pressure: 1014,
        sea_level: 1014,
        grnd_level: 993,
        humidity: 81,
        temp_kf: 1.91,
      },
      weather: [
        {
          id: 500,
          main: 'Rain',
          description: 'light rain',
          icon: '10d',
        },
      ],
      clouds: {
        all: 75,
      },
      wind: {
        speed: 7.45,
        deg: 253,
        gust: 13.87,
      },
      visibility: 10000,
      pop: 1,
      rain: {
        '3h': 1.64,
      },
      sys: {
        pod: 'd',
      },
      dt_txt: '2026-02-19 00:00:00',
    },
    {
      dt: 1771470000,
      main: {
        temp: 8.8,
        feels_like: 8.03,
        temp_min: 6.55,
        temp_max: 8.8,
        pressure: 1014,
        sea_level: 1014,
        grnd_level: 993,
        humidity: 83,
        temp_kf: 2.25,
      },
      weather: [
        {
          id: 500,
          main: 'Rain',
          description: 'light rain',
          icon: '10n',
        },
      ],
      clouds: {
        all: 83,
      },
      wind: {
        speed: 3.89,
        deg: 177,
        gust: 4.59,
      },
      visibility: 10000,
      pop: 1,
      rain: {
        '3h': 0.95,
      },
      sys: {
        pod: 'n',
      },
      dt_txt: '2026-02-19 03:00:00',
    },
    {
      dt: 1771480800,
      main: {
        temp: 7.09,
        feels_like: 5.19,
        temp_min: 5.67,
        temp_max: 7.09,
        pressure: 1014,
        sea_level: 1014,
        grnd_level: 992,
        humidity: 89,
        temp_kf: 1.42,
      },
      weather: [
        {
          id: 500,
          main: 'Rain',
          description: 'light rain',
          icon: '10n',
        },
      ],
      clouds: {
        all: 91,
      },
      wind: {
        speed: 6.15,
        deg: 140,
        gust: 10.65,
      },
      visibility: 10000,
      pop: 1,
      rain: {
        '3h': 0.23,
      },
      sys: {
        pod: 'n',
      },
      dt_txt: '2026-02-19 06:00:00',
    },
    {
      dt: 1771491600,
      main: {
        temp: 6.26,
        feels_like: 4.99,
        temp_min: 6.26,
        temp_max: 6.26,
        pressure: 1011,
        sea_level: 1011,
        grnd_level: 989,
        humidity: 97,
        temp_kf: 0,
      },
      weather: [
        {
          id: 500,
          main: 'Rain',
          description: 'light rain',
          icon: '10n',
        },
      ],
      clouds: {
        all: 100,
      },
      wind: {
        speed: 4.14,
        deg: 128,
        gust: 12.35,
      },
      visibility: 5945,
      pop: 1,
      rain: {
        '3h': 1.9,
      },
      sys: {
        pod: 'n',
      },
      dt_txt: '2026-02-19 09:00:00',
    },
    {
      dt: 1771502400,
      main: {
        temp: 5.07,
        feels_like: 1.02,
        temp_min: 5.07,
        temp_max: 5.07,
        pressure: 1007,
        sea_level: 1007,
        grnd_level: 985,
        humidity: 97,
        temp_kf: 0,
      },
      weather: [
        {
          id: 502,
          main: 'Rain',
          description: 'heavy intensity rain',
          icon: '10n',
        },
      ],
      clouds: {
        all: 100,
      },
      wind: {
        speed: 13.22,
        deg: 136,
        gust: 26.73,
      },
      visibility: 9900,
      pop: 1,
      rain: {
        '3h': 12.52,
      },
      sys: {
        pod: 'n',
      },
      dt_txt: '2026-02-19 12:00:00',
    },
    {
      dt: 1771513200,
      main: {
        temp: 8.79,
        feels_like: 5.89,
        temp_min: 8.79,
        temp_max: 8.79,
        pressure: 1003,
        sea_level: 1003,
        grnd_level: 981,
        humidity: 92,
        temp_kf: 0,
      },
      weather: [
        {
          id: 500,
          main: 'Rain',
          description: 'light rain',
          icon: '10d',
        },
      ],
      clouds: {
        all: 100,
      },
      wind: {
        speed: 12.26,
        deg: 234,
        gust: 23.49,
      },
      visibility: 10000,
      pop: 0.89,
      rain: {
        '3h': 0.64,
      },
      sys: {
        pod: 'd',
      },
      dt_txt: '2026-02-19 15:00:00',
    },
    {
      dt: 1771524000,
      main: {
        temp: 7.02,
        feels_like: 3.57,
        temp_min: 7.02,
        temp_max: 7.02,
        pressure: 1009,
        sea_level: 1009,
        grnd_level: 987,
        humidity: 83,
        temp_kf: 0,
      },
      weather: [
        {
          id: 500,
          main: 'Rain',
          description: 'light rain',
          icon: '10d',
        },
      ],
      clouds: {
        all: 99,
      },
      wind: {
        speed: 12.77,
        deg: 284,
        gust: 29.01,
      },
      visibility: 10000,
      pop: 1,
      rain: {
        '3h': 1.91,
      },
      sys: {
        pod: 'd',
      },
      dt_txt: '2026-02-19 18:00:00',
    },
  ],
  city: {
    id: 5375480,
    name: 'Mountain View',
    coord: {
      lat: 37.3861,
      lon: -122.0839,
    },
    country: 'US',
    population: 74066,
    timezone: -28800,
    sunrise: 1771426439,
    sunset: 1771465849,
  },
}

function createWeatherResponse(
  condition: WeatherCondition,
  main: Partial<(typeof mockWeatherResponse)['main']>,
  cloudsAll: number,
) {
  return {
    ...mockWeatherResponse,
    weather: [condition],
    main: {
      ...mockWeatherResponse.main,
      ...main,
    },
    clouds: {
      all: cloudsAll,
    },
  }
}

function createForecastResponse(
  condition: WeatherCondition,
  tempOffset: number,
  cloudsAll: number,
) {
  return {
    ...mockForecastResponse,
    list: mockForecastResponse.list.map((entry) => ({
      ...entry,
      main: {
        ...entry.main,
        temp: entry.main.temp + tempOffset,
        feels_like: entry.main.feels_like + tempOffset,
        temp_min: entry.main.temp_min + tempOffset,
        temp_max: entry.main.temp_max + tempOffset,
      },
      weather: [
        {
          ...condition,
          icon: entry.weather[0]?.icon?.endsWith('n')
            ? condition.icon.replace('d', 'n')
            : condition.icon,
        },
      ],
      clouds: {
        all: cloudsAll,
      },
    })),
  }
}

export const mockSunnyWeatherResponse = createWeatherResponse(
  {
    id: 800,
    main: 'Clear',
    description: 'clear sky',
    icon: '01d',
  },
  {
    temp: 22.22,
    feels_like: 21.67,
    temp_min: 17.78,
    temp_max: 24.44,
    humidity: 42,
  },
  5,
)

export const mockSunnyForecastResponse = createForecastResponse(
  {
    id: 800,
    main: 'Clear',
    description: 'clear sky',
    icon: '01d',
  },
  10,
  8,
)

export const mockCloudyWeatherResponse = createWeatherResponse(
  {
    id: 804,
    main: 'Clouds',
    description: 'overcast clouds',
    icon: '04d',
  },
  {
    temp: 16.11,
    feels_like: 15.28,
    temp_min: 13.89,
    temp_max: 17.78,
    humidity: 70,
  },
  92,
)

export const mockCloudyForecastResponse = createForecastResponse(
  {
    id: 804,
    main: 'Clouds',
    description: 'overcast clouds',
    icon: '04d',
  },
  4.44,
  88,
)

export const mockSnowWeatherResponse = createWeatherResponse(
  {
    id: 601,
    main: 'Snow',
    description: 'snow',
    icon: '13d',
  },
  {
    temp: -2.22,
    feels_like: -5.56,
    temp_min: -4.44,
    temp_max: -0.56,
    humidity: 85,
  },
  100,
)

export const mockSnowForecastResponse = createForecastResponse(
  {
    id: 601,
    main: 'Snow',
    description: 'snow',
    icon: '13d',
  },
  -12.22,
  100,
)
