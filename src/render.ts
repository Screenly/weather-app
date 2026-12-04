import { formatTime } from '@screenly/edge-apps'
import type { ForecastItem } from './weather'
import { buildGraphShape } from './graph'
import { drawTrend } from './trend'

export function renderForecastItems(items: ForecastItem[]): void {
  const forecastItemsEl = document.querySelector('[data-forecast-items]')
  if (!forecastItemsEl) return

  const template = document.getElementById(
    'forecast-item-template',
  ) as HTMLTemplateElement
  if (!template) return

  forecastItemsEl.replaceChildren()

  for (const item of items) {
    const clone = template.content.cloneNode(true) as DocumentFragment
    const itemEl = clone.querySelector('.forecast-item')
    if (!itemEl) continue

    const tempEl = itemEl.querySelector('.forecast-item-temp')
    if (tempEl) tempEl.textContent = item.displayTemp

    const iconEl = itemEl.querySelector(
      '.forecast-item-icon',
    ) as HTMLImageElement
    if (iconEl) {
      iconEl.setAttribute('src', item.iconSrc)
      iconEl.setAttribute('alt', item.iconAlt)
    }

    const timeValueEl = itemEl.querySelector('.forecast-item-time-value')
    if (timeValueEl) timeValueEl.textContent = item.timeLabel

    const timePeriodEl = itemEl.querySelector('.forecast-item-time-period')
    if (timePeriodEl && item.timePeriod) {
      timePeriodEl.textContent = ` ${item.timePeriod}`
    }

    forecastItemsEl.appendChild(clone)
  }
}

export function renderTrend(
  items: ForecastItem[],
  locale: string,
  timezone: string,
): void {
  const trendEl = document.querySelector('[data-trend]')
  const trendChartEl =
    document.querySelector<SVGSVGElement>('[data-trend-chart]')
  const trendHighEl = document.querySelector('[data-trend-high]')
  const trendLowEl = document.querySelector('[data-trend-low]')

  const shape = buildGraphShape(
    items.map((item) => ({
      temperature: item.temperature,
      timestamp: item.timestamp,
    })),
  )

  trendEl?.classList.toggle('is-hidden', !shape)
  if (!shape || !trendChartEl) return

  drawTrend(trendChartEl, shape, (timestamp) =>
    formatHour(timestamp, locale, timezone),
  )

  if (trendHighEl) {
    trendHighEl.textContent = `${Math.round(shape.high.temperature)}°`
  }
  if (trendLowEl) {
    trendLowEl.textContent = `${Math.round(shape.low.temperature)}°`
  }
}

function formatHour(
  timestamp: number,
  locale: string,
  timezone: string,
): string {
  const time = formatTime(new Date(timestamp), locale, timezone)
  return time.dayPeriod ? `${time.hour} ${time.dayPeriod}` : `${time.hour}:00`
}
