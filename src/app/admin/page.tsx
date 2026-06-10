'use client'

import { useCallback, useEffect, useState } from 'react'
import { Icon, SemaforoChip, ServiceLabel, fmtWait } from '@/app/abogado/_components/ui'
import type { Semaforo, ValidationStatus } from '@/types/db'

interface GlobalRow {
  validation_id: string
  external_case_id: string
  source: string
  case_number: string | null
  client_name: string | null
  service_slug: string | null
  semaforo: Semaforo | null
  ai_score: number | null
  prereview_status: string
  status: ValidationStatus
  enqueued_at: string
  locked_by_name: string | null
  verdict: string | null
  verdict_at: string | null
  reviewed_by_name: string | null
  review_seconds: number | null
  webhook_delivered_at: string | null
}

const STATUS_META: Record<string, { label: string; chip: string; icon: string }> = {
  queued: { label: 'En cola', chip: 'chip-blue', icon: 'schedule' },
  in_review: { label: 'En revisión', chip: 'chip-amber', icon: 'visibility' },
  validated: { label: 'Validado', chip: 'chip-green', icon: 'check_circle' },
  needs_corrections: { label: 'Correcciones', chip: 'chip-red', icon: 'edit_note' },
  cancelled: { label: 'Cancelado', chip: '', icon: 'block' },
}

const FILTERS = [
  { k: '', label: 'Todos' },
  { k: 'queued', label: 'En cola' },
  { k: 'in_review', label: 'En revisión' },
  { k: 'validated', label: 'Validados' },
  { k: 'needs_corrections', label: 'Correcciones' },
]

export default function AdminColaGlobalPage() {
  const [items, setItems] = useState<GlobalRow[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async (status: string) => {
    setLoading(true)
    try {
      const res = await fetch(`/api/admin/validations${status ? `?status=${status}` : ''}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setCounts(data.counts || {})
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load(filter)
  }, [filter, load])

  return (
    <div className="content-narrow fade-in">
      <div className="page-head">
        <div>
          <h1>Cola global de validación</h1>
          <div className="sub">Estado en vivo de todos los expedientes Premium — solo lectura.</div>
        </div>
        <div className="ph-right">
          <button className="btn btn-sm btn-soft btn-pill" onClick={() => void load(filter)}>
            <Icon name="refresh" />Actualizar
          </button>
        </div>
      </div>

      <div className="kpi-row" style={{ marginBottom: 18 }}>
        {[['En cola', counts.queued ?? 0, 'inbox'], ['En revisión', counts.in_review ?? 0, 'visibility'],
          ['Validados', counts.validated ?? 0, 'check_circle'], ['Correcciones', counts.needs_corrections ?? 0, 'edit_note']]
          .map(([label, val, icon]) => (
            <div key={String(label)} className="kpi">
              <div className="kpi-top"><span className="ic"><Icon name={String(icon)} fill /></span>{label}</div>
              <div className="kpi-val tnum">{val}</div>
            </div>
          ))}
      </div>

      <div className="filters" style={{ marginBottom: 16 }}>
        {FILTERS.map(f => (
          <button key={f.k} className={`filter-chip ${filter === f.k ? 'on' : ''}`} onClick={() => setFilter(f.k)}>
            {f.label}
          </button>
        ))}
      </div>

      <div className="card" style={{ overflow: 'hidden' }}>
        <table className="tbl">
          <thead>
            <tr><th>Estado</th><th>Expediente</th><th>Semáforo · Score</th><th>Abogado</th><th>Espera / Cierre</th><th>Webhook</th></tr>
          </thead>
          <tbody>
            {items.map(r => {
              const meta = STATUS_META[r.status] ?? STATUS_META.cancelled
              const isActive = r.status === 'queued' || r.status === 'in_review'
              return (
                <tr key={r.validation_id}>
                  <td><span className={`chip ${meta.chip}`}><Icon name={meta.icon} fill style={{ fontSize: 16 }} />{meta.label}</span></td>
                  <td>
                    <div className="case-no">{r.case_number || r.external_case_id}</div>
                    <div className="muted-3" style={{ fontSize: 12, fontWeight: 700 }}>
                      {r.client_name || ''}{r.client_name ? ' · ' : ''}<ServiceLabel slug={r.service_slug} />
                    </div>
                  </td>
                  <td>
                    {r.semaforo ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <SemaforoChip sf={r.semaforo} withLabel={false} />
                        <span className="tnum" style={{ fontWeight: 800 }}>{r.ai_score ?? '—'}</span>
                      </span>
                    ) : (
                      <span className="muted-3" style={{ fontSize: 12.5, fontWeight: 700 }}>
                        {r.prereview_status === 'pending' ? 'IA en curso…' : 'sin pre-revisión'}
                      </span>
                    )}
                  </td>
                  <td className="muted" style={{ fontWeight: 700, fontSize: 13.5 }}>
                    {r.status === 'in_review' ? (r.locked_by_name || '—') : (r.reviewed_by_name || '—')}
                  </td>
                  <td className="muted" style={{ fontSize: 13, fontWeight: 600 }}>
                    {isActive
                      ? `esperando ${fmtWait(r.enqueued_at).replace('hace ', '')}`
                      : r.verdict_at
                        ? new Date(r.verdict_at).toLocaleString('es-ES')
                        : '—'}
                  </td>
                  <td>
                    {r.verdict ? (
                      r.webhook_delivered_at
                        ? <span className="chip chip-green" style={{ height: 26, fontSize: 12 }}>Entregado</span>
                        : <span className="chip chip-amber" style={{ height: 26, fontSize: 12 }}>Pendiente</span>
                    ) : <span className="muted-3">—</span>}
                  </td>
                </tr>
              )
            })}
            {!loading && items.length === 0 && (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '50px 0' }}>
                  <Icon name="inbox" style={{ fontSize: 46, color: 'var(--text-3)' }} />
                  <div style={{ fontWeight: 800, fontSize: 16, marginTop: 8 }}>Sin validaciones</div>
                  <div className="muted" style={{ fontSize: 13.5 }}>
                    Llegarán cuando un sistema externo envíe expedientes por la API de integración.
                  </div>
                </td>
              </tr>
            )}
            {loading && (
              <tr><td colSpan={6} style={{ textAlign: 'center', padding: '40px 0' }}>
                <span className="muted-3" style={{ fontWeight: 700 }}>Cargando…</span>
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
