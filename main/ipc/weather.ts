/**
 * Live weather and city search via Open-Meteo (no API key required).
 */
import { ipcMain } from 'electron'

export interface WidgetCity {
  name: string
  region?: string
  country?: string
  latitude: number
  longitude: number
  timezone: string
}

export interface WeatherData {
  temp: number
  feelsLike: number
  high: number | null
  low: number | null
  code: number
  isDay: boolean
  unit: 'C' | 'F'
}

const CACHE_MS = 10 * 60_000
const cache = new Map<string, { at: number; data: WeatherData }>()

export function registerWeatherIpc() {
  ipcMain.handle('weather:search', async (_event, rawQuery: unknown) => {
    const query = typeof rawQuery === 'string' ? rawQuery.trim() : ''
    if (query.length < 2) return []
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=en&format=json`
      const res = await fetch(url)
      if (!res.ok) return []
      const json = (await res.json()) as { results?: any[] }
      return (Array.isArray(json.results) ? json.results : [])
        .filter((r) => typeof r?.name === 'string' && typeof r?.latitude === 'number' && typeof r?.longitude === 'number')
        .map((r) => ({
          name: r.name as string,
          region: typeof r.admin1 === 'string' ? r.admin1 : undefined,
          country: typeof r.country === 'string' ? r.country : undefined,
          latitude: r.latitude as number,
          longitude: r.longitude as number,
          timezone: typeof r.timezone === 'string' ? r.timezone : 'auto',
        })) as WidgetCity[]
    } catch {
      return []
    }
  })

  ipcMain.handle('weather:get', async (_event, params: unknown) => {
    if (!params || typeof params !== 'object') return null
    const { latitude, longitude, timezone = 'auto', unit = 'C' } = params as Partial<WidgetCity> & { unit?: 'C' | 'F' }
    if (typeof latitude !== 'number' || typeof longitude !== 'number' || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return null
    }
    const tempUnit: 'C' | 'F' = unit === 'F' ? 'F' : 'C'
    const key = `${latitude.toFixed(3)},${longitude.toFixed(3)},${tempUnit}`
    const hit = cache.get(key)
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.data

    try {
      const unitParam = tempUnit === 'F' ? '&temperature_unit=fahrenheit' : ''
      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
        `&current=temperature_2m,apparent_temperature,weather_code,is_day` +
        `&daily=temperature_2m_max,temperature_2m_min&timezone=${encodeURIComponent(timezone)}&forecast_days=1${unitParam}`
      const res = await fetch(url)
      if (!res.ok) return hit?.data ?? null
      const json = (await res.json()) as any
      if (typeof json?.current?.temperature_2m !== 'number') return hit?.data ?? null

      const data: WeatherData = {
        temp: Math.round(json.current.temperature_2m),
        feelsLike: Math.round(json.current.apparent_temperature ?? json.current.temperature_2m),
        high: typeof json.daily?.temperature_2m_max?.[0] === 'number' ? Math.round(json.daily.temperature_2m_max[0]) : null,
        low: typeof json.daily?.temperature_2m_min?.[0] === 'number' ? Math.round(json.daily.temperature_2m_min[0]) : null,
        code: Number(json.current.weather_code) || 0,
        isDay: json.current.is_day !== 0,
        unit: tempUnit,
      }
      cache.set(key, { at: Date.now(), data })
      return data
    } catch {
      return hit?.data ?? null
    }
  })
}
