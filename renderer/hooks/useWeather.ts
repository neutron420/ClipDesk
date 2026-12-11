import { useEffect, useState } from 'react'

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

export function useWeather(city: WidgetCity | null | undefined, unit: 'C' | 'F' = 'C') {
  const [weather, setWeather] = useState<WeatherData | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!city) {
      setWeather(null)
      return
    }
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const res = await window.bridge?.invoke<WeatherData | null>('weather:get', {
          latitude: city.latitude,
          longitude: city.longitude,
          timezone: city.timezone,
          unit,
        })
        if (!cancelled) setWeather(res ?? null)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    const timer = setInterval(() => void load(), 10 * 60_000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [city?.latitude, city?.longitude, city?.timezone, unit])

  return { weather, loading }
}
