'use client'

import { useEffect, useState } from 'react'
import { Icon, SemaforoChip, VerdictChip, serviceMeta } from '../_components/ui'
import type { ReviewHistoryItem } from '../_components/api'

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export default function RevisionesPage() {
  const [items, setItems] = useState<ReviewHistoryItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await fetch('/api/abogado/reviews')
        if (!cancelled && res.ok) {
          const data = await res.json()
          setItems(data.items || [])
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [])

  return (
    <div className="content-narrow fade-in">
      <div className="page-head">
        <div>
          <h1>Mis revisiones</h1>
          <div className="sub">Historial de expedientes que has cerrado.</div>
        </div>
      </div>
      <div className="card" style={{ overflow: 'hidden' }}>
        <table className="tbl">
          <thead>
            <tr><th>Fecha</th><th>Expediente</th><th>Semáforo</th><th>Veredicto</th><th>Tiempo</th><th>Monto</th><th>Pago</th></tr>
          </thead>
          <tbody>
            {items.map(p => (
              <tr key={p.validation_id}>
                <td className="tnum" style={{ fontWeight: 700, fontSize: 13 }}>{fmtDate(p.verdict_at)}</td>
                <td>
                  <div className="case-no" style={{ fontSize: 13 }}>{p.case_number || '—'}</div>
                  <span className="muted-3" style={{ fontSize: 12, fontWeight: 700 }}>
                    {serviceMeta(p.service_slug).label}
                  </span>
                </td>
                <td><SemaforoChip sf={p.semaforo} /></td>
                <td><VerdictChip v={p.verdict} /></td>
                <td className="tnum muted" style={{ fontWeight: 700, fontSize: 13 }}>
                  {p.review_seconds != null ? `${Math.max(1, Math.round(p.review_seconds / 60))} min` : '—'}
                </td>
                <td className="tnum" style={{ fontWeight: 900, color: 'var(--gold-deep)' }}>
                  {p.payout_amount != null ? `$${p.payout_amount}` : '—'}
                </td>
                <td>
                  {p.payout_status === 'paid'
                    ? <span className="chip chip-green" style={{ height: 26, fontSize: 12 }}>Pagado</span>
                    : p.payout_status === 'pending'
                      ? <span className="chip" style={{ height: 26, fontSize: 12 }}>Pendiente</span>
                      : <span className="muted-3">—</span>}
                </td>
              </tr>
            ))}
            {!loading && items.length === 0 && (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: '50px 0' }}>
                  <Icon name="fact_check" style={{ fontSize: 46, color: 'var(--text-3)' }} />
                  <div style={{ fontWeight: 800, fontSize: 16, marginTop: 8 }}>Aún no has cerrado revisiones</div>
                  <div className="muted" style={{ fontSize: 13.5 }}>Cuando valides o devuelvas un expediente aparecerá aquí.</div>
                </td>
              </tr>
            )}
            {loading && (
              <tr><td colSpan={7} style={{ textAlign: 'center', padding: '40px 0' }}>
                <span className="muted-3" style={{ fontWeight: 700 }}>Cargando historial…</span>
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
