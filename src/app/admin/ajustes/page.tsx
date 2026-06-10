'use client'

import { useEffect, useState } from 'react'
import { Icon } from '@/app/abogado/_components/ui'
import type { ValidationSettings } from '@/types/db'

type FormState = Omit<ValidationSettings, 'id' | 'updated_at' | 'updated_by'>

const NUMERIC_FIELDS: Array<{ key: keyof FormState; label: string; hint?: string }> = [
  { key: 'tariff_per_review', label: 'Tarifa por revisión ($)', hint: '80–100 recomendado' },
  { key: 'batch_size', label: 'Tamaño del lote' },
  { key: 'green_min_score', label: 'Umbral verde (score ≥)' },
  { key: 'amber_min_score', label: 'Umbral ámbar (score ≥)' },
  { key: 'lock_ttl_minutes', label: 'TTL del lock (min)' },
  { key: 'premium_price', label: 'Precio Premium ($)' },
  { key: 'normal_price', label: 'Precio Normal ($)' },
]

export default function AdminAjustesPage() {
  const [form, setForm] = useState<FormState | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      const res = await fetch('/api/admin/settings')
      if (!cancelled && res.ok) {
        const data = await res.json()
        setForm(data.settings)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [])

  function setNum(key: keyof FormState, raw: string) {
    const v = Number(raw)
    if (!Number.isNaN(v)) setForm(f => (f ? { ...f, [key]: v } : f))
  }

  async function save() {
    if (!form || busy) return
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await res.json().catch(() => null)
      if (res.ok) {
        setNotice({ ok: true, text: 'Ajustes guardados.' })
        setForm(data.settings)
      } else {
        setNotice({ ok: false, text: data?.error || 'No se pudieron guardar los ajustes.' })
      }
    } finally {
      setBusy(false)
    }
  }

  if (!form) {
    return (
      <div className="content-narrow" style={{ textAlign: 'center', paddingTop: 60 }}>
        <span className="muted-3" style={{ fontWeight: 700 }}>Cargando ajustes…</span>
      </div>
    )
  }

  return (
    <div className="content-narrow fade-in" style={{ maxWidth: 860 }}>
      <div className="page-head">
        <div>
          <h1>Ajustes del servicio</h1>
          <div className="sub">Tarifa, umbrales del semáforo y comportamiento — sin tocar código.</div>
        </div>
      </div>

      {notice && (
        <div className={`chip ${notice.ok ? 'chip-green' : 'chip-red'}`} style={{ height: 'auto', padding: '10px 14px', whiteSpace: 'normal', marginBottom: 16 }}>
          <Icon name={notice.ok ? 'check_circle' : 'error'} style={{ fontSize: 18 }} />{notice.text}
        </div>
      )}

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="section-title"><Icon name="tune" style={{ color: 'var(--blue)' }} />Parámetros</div>
        <div className="section-sub">Los umbrales del semáforo aplican a las pre-revisiones nuevas.</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 14 }}>
          {NUMERIC_FIELDS.map(f => (
            <div key={f.key}>
              <label className="field-label">{f.label}</label>
              <input
                className="input tnum" type="number"
                value={String(form[f.key])}
                onChange={e => setNum(f.key, e.target.value)}
              />
              {f.hint && <div className="muted-3" style={{ fontSize: 11.5, fontWeight: 600, marginTop: 4 }}>{f.hint}</div>}
            </div>
          ))}
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="section-title"><Icon name="toggle_on" style={{ color: 'var(--blue)' }} />Comportamiento</div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', cursor: 'pointer' }}>
          <input
            type="checkbox" className="checkbox"
            checked={form.pay_corrections}
            onChange={e => setForm(f => (f ? { ...f, pay_corrections: e.target.checked } : f))}
          />
          <span style={{ fontWeight: 700, fontSize: 14 }}>Pagar también las devoluciones con correcciones</span>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', cursor: 'pointer' }}>
          <input
            type="checkbox" className="checkbox"
            checked={form.auto_trigger_ai}
            onChange={e => setForm(f => (f ? { ...f, auto_trigger_ai: e.target.checked } : f))}
          />
          <span style={{ fontWeight: 700, fontSize: 14 }}>
            Correr la pre-revisión IA automáticamente cuando el paquete llega sin análisis
          </span>
        </label>
      </div>

      <button className="btn btn-primary btn-pill btn-lg" disabled={busy} onClick={save}>
        <Icon name="save" />{busy ? 'Guardando…' : 'Guardar ajustes'}
      </button>
    </div>
  )
}
