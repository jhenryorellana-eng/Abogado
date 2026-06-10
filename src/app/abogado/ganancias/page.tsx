'use client'

import { useEffect, useState } from 'react'
import { Icon, Kpi, SemaforoChip, VerdictChip, serviceMeta } from '../_components/ui'
import { useAbogado } from '../_components/abogado-context'
import type { ReviewHistoryItem } from '../_components/api'

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export default function GananciasPage() {
  const { me } = useAbogado()
  const [items, setItems] = useState<ReviewHistoryItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await fetch('/api/abogado/reviews?limit=200')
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

  const batch = me?.batch
  const earned = batch?.earned_total ?? 0
  const pending = batch?.pending_amount ?? 0
  const done = batch?.reviews_done ?? 0
  const batchSize = batch?.batch_size ?? 100
  const tariff = batch?.tariff_per_review ?? 90
  const estimated = tariff * batchSize
  const pct = Math.min(100, (done / batchSize) * 100)
  const avg = done > 0 ? Math.round(earned / done) : tariff

  return (
    <div className="content-narrow fade-in">
      <div className="page-head">
        <div>
          <h1>Mis ganancias</h1>
          <div className="sub">Estado de cuenta del abogado revisor.</div>
        </div>
      </div>

      <div className="card card-pad" style={{ background: 'var(--gold-bg)', borderColor: 'color-mix(in srgb, var(--gold) 40%, transparent)', marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 30, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 13.5, color: 'var(--gold-deep)' }}>Ganado en este lote</div>
            <div className="tnum" style={{ fontWeight: 900, fontSize: 48, color: 'var(--gold-deep)', lineHeight: 1, margin: '6px 0' }}>
              ${earned}
            </div>
            <div className="muted" style={{ fontWeight: 700, fontSize: 13.5 }}>{done} revisiones · ${tariff} c/u</div>
          </div>
          <div style={{ flex: 1, minWidth: 240 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 7 }}>
              <span style={{ fontWeight: 800, fontSize: 13.5 }}>{done} de ~{batchSize} revisiones</span>
              <span className="muted" style={{ fontWeight: 700, fontSize: 13 }}>≈ ${estimated.toLocaleString('en-US')} al completar el lote</span>
            </div>
            <div className="progress-track"><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
            <div style={{ marginTop: 12 }}>
              <span className="chip chip-gold"><Icon name="event" style={{ fontSize: 15 }} />Próximo pago: por confirmar</span>
            </div>
          </div>
        </div>
      </div>

      <div className="kpi-row" style={{ gridTemplateColumns: 'repeat(3,1fr)', marginBottom: 18 }}>
        <Kpi icon="fact_check" label="Revisiones efectuadas" val={done} sub="validadas + devueltas" />
        <Kpi icon="sell" label="Tarifa promedio" val={`$${avg}`} sub="costo fijo por revisión" />
        <Kpi icon="hourglass_top" iconColor="var(--gold-deep)" label="Pendiente de pago" val={`$${pending}`} valColor="var(--gold-deep)" sub="aún no liquidado" />
      </div>

      <div className="two-col" style={{ gridTemplateColumns: '1fr 320px', alignItems: 'start' }}>
        <div className="card" style={{ overflow: 'hidden' }}>
          <div style={{ padding: '16px 18px' }}>
            <div className="section-title" style={{ margin: 0 }}>Detalle de revisiones</div>
          </div>
          <table className="tbl">
            <thead>
              <tr><th>Fecha</th><th>Expediente</th><th>Veredicto</th><th>Tiempo</th><th>Monto</th><th>Pago</th></tr>
            </thead>
            <tbody>
              {items.map(p => (
                <tr key={p.validation_id}>
                  <td className="tnum" style={{ fontWeight: 700, fontSize: 13 }}>{fmtDate(p.verdict_at)}</td>
                  <td>
                    <div className="case-no" style={{ fontSize: 13 }}>{p.case_number || '—'}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                      <SemaforoChip sf={p.semaforo} withLabel={false} />
                      <span className="muted-3" style={{ fontSize: 12, fontWeight: 700 }}>{serviceMeta(p.service_slug).label}</span>
                    </div>
                  </td>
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
                  <td colSpan={6} style={{ textAlign: 'center', padding: '40px 0' }}>
                    <span className="muted-3" style={{ fontWeight: 700 }}>Aún no hay revisiones registradas.</span>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="card card-pad">
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <Icon name="info" fill style={{ color: 'var(--blue)', fontSize: 22 }} />
            <div>
              <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 6 }}>Sobre tu pago</div>
              <p className="muted" style={{ fontSize: 13, lineHeight: 1.55, fontWeight: 600 }}>
                El pago es un <b>costo fijo por revisión efectuada</b> (validación o devolución con
                correcciones). No depende del resultado del caso ante la corte ni implica representación legal.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
