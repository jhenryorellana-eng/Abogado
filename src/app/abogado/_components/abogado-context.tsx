'use client'

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { claimNext, type MeResponse } from './api'
import type { Semaforo } from '@/types/db'

interface AbogadoState {
  me: MeResponse | null
  queueCount: number
  loading: boolean
  dark: boolean
  setDark: (v: boolean) => void
  refresh: () => Promise<void>
  /** Toma el siguiente expediente y navega al espacio de revisión. */
  reviewNext: (semaforo?: Semaforo | null) => Promise<'ok' | 'empty' | 'error'>
}

const Ctx = createContext<AbogadoState | null>(null)

export function useAbogado(): AbogadoState {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAbogado debe usarse dentro de AbogadoProvider')
  return ctx
}

const THEME_KEY = 'abogado-theme'

export function AbogadoProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [me, setMe] = useState<MeResponse | null>(null)
  const [queueCount, setQueueCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [dark, setDarkState] = useState(false)

  useEffect(() => {
    try {
      setDarkState(localStorage.getItem(THEME_KEY) === 'dark')
    } catch {
      // sin acceso a localStorage (SSR/privacidad) — tema claro por defecto
    }
  }, [])

  const setDark = useCallback((v: boolean) => {
    setDarkState(v)
    try {
      localStorage.setItem(THEME_KEY, v ? 'dark' : 'light')
    } catch {
      // best-effort: el toggle funciona aunque no persista
    }
  }, [])

  const refresh = useCallback(async () => {
    try {
      const [meRes, queueRes] = await Promise.all([
        fetch('/api/abogado/me'),
        fetch('/api/abogado/queue?limit=1'),
      ])
      if (meRes.ok) setMe(await meRes.json())
      if (queueRes.ok) {
        const q = await queueRes.json()
        setQueueCount(q?.counts?.total ?? 0)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const reviewNext = useCallback(async (semaforo?: Semaforo | null): Promise<'ok' | 'empty' | 'error'> => {
    const result = await claimNext(semaforo)
    if (result.status === 'claimed' || result.status === 'busy') {
      void refresh()
      router.push(`/abogado/revision/${result.context.validation.id}`)
      return 'ok'
    }
    if (result.status === 'empty') return 'empty'
    return 'error'
  }, [refresh, router])

  return (
    <Ctx.Provider value={{ me, queueCount, loading, dark, setDark, refresh, reviewNext }}>
      {children}
    </Ctx.Provider>
  )
}

export { Ctx as AbogadoCtx }
