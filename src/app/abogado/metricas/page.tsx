'use client'

import { useEffect, useState } from 'react'
import { Icon, Kpi, scoreColor } from '../_components/ui'

interface MetricsResponse {
  totals: {
    reviews: number
    validated: number
    corrections: number
    validation_rate: number | null
    avg_seconds: number | null
    reviews_per_hour: number | null
  }
  by_semaforo: Array<{ semaforo: 'green' | 'amber' | 'red'; count: number; avg_seconds: number | null }>
  score_bins: Array<{ label: string; count: number }>
  batch: { done: number; size: number; remaining: number; projected_hours_to_finish: number | null }
}

const SF_LABEL = { green: 'Verde', amber: 'Ámbar', red: 'Rojo' } as const
const BIN_COLOR_SCORE = [40, 60, 78, 87, 95]

function Donut({ data }: { data: Array<[string, number, string]> }) {
  const total = data.reduce((a, d) => a + d[1], 0)
  if (!total) return <div className="muted-3" style={{ fontWeight: 700, fontSize: 13 }}>Sin datos todavía.</div>
  const r = 54
  const c = 2 * Math.PI * r
  // Offsets acumulados precalculados (el React Compiler prohíbe mutar en render)
  const segments = data.map((d, i) => {
    const before = data.slice(0, i).reduce((a, x) => a + x[1], 0) / total
    const frac = d[1] / total
    return { label: d[0], color: d[2], dash: frac * c, off: -before * c }
  })
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
      <svg width={130} height={130} style={{ transform: 'rotate(-90deg)' }}>
        {segments.map((s, i) => (
          <circle key={i} cx={65} cy={65} r={r} fill="none" stroke={s.color} strokeWidth={18}
            strokeDasharray={`${s.dash} ${c - s.dash}`} strokeDashoffset={s.off} />
        ))}
        <circle cx={65} cy={65} r={36} fill="var(--card)" />
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {data.map((d, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 9, fontWeight: 700, fontSize: 13.5 }}>
            <span style={{ width: 13, height: 13, borderRadius: 4, background: d[2] }} />
            {d[0]} <b className="tnum" style={{ marginLeft: 4 }}>{total ? Math.round((d[1] / total) * 100) : 0}%</b>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function MetricasPage() {
  const [m, setM] = useState<MetricsResponse | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await fetch('/api/abogado/metrics')
        if (!cancelled && res.ok) setM(await res.json())
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [])

  if (loading || !m) {
    return (
      <div className="content-narrow" style={{ textAlign: 'center', paddingTop: 60 }}>
        <span className="muted-3" style={{ fontWeight: 700 }}>{loading ? 'Cargando métricas…' : 'Sin datos.'}</span>
      </div>
    )
  }

  const avgMin = m.totals.avg_seconds != null ? `${(m.totals.avg_seconds / 60).toFixed(1)} min` : '—'
  const maxBarMin = Math.max(14, ...m.by_semaforo.map(b => (b.avg_seconds ?? 0) / 60))
  const maxBin = Math.max(1, ...m.score_bins.map(b => b.count))
  const lotPct = m.batch.size ? Math.min(100, (m.batch.done / m.batch.size) * 100) : 0

  return (
    <div className="content-narrow fade-in">
      <div className="page-head">
        <div>
          <h1>Métricas</h1>
          <div className="sub">Tu rendimiento como revisor.</div>
        </div>
      </div>

      <div className="kpi-row" style={{ marginBottom: 18 }}>
        <Kpi icon="fact_check" label="Revisiones efectuadas" val={m.totals.reviews} sub="validadas + devueltas" />
        <Kpi icon="speed" label="Revisiones por hora" val={m.totals.reviews_per_hour ?? '—'} sub="meta 6–10" />
        <Kpi icon="timer" label="Tiempo promedio" val={avgMin} sub="meta 5–10 min" />
        <Kpi icon="verified" label="Tasa de validación" val={m.totals.validation_rate != null ? `${m.totals.validation_rate}%` : '—'} sub="validados vs. devueltos" />
      </div>

      <div className="card card-pad" style={{ marginBottom: 18 }}>
        <div className="section-title"><Icon name="bar_chart" style={{ color: 'var(--blue)' }} />Tiempo promedio por semáforo</div>
        <div className="section-sub">Los verdes son tu volumen rápido; los rojos consumen más foco — útil para planificar tus 10–20 h del mes.</div>
        {m.by_semaforo.map(b => {
          const mins = b.avg_seconds != null ? b.avg_seconds / 60 : 0
          const color = b.semaforo === 'green' ? 'var(--green)' : b.semaforo === 'amber' ? 'var(--amber)' : 'var(--red)'
          return (
            <div key={b.semaforo} style={{ display: 'grid', gridTemplateColumns: '90px 1fr 84px', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13.5 }}>
                <span className={`sf-dot dot-${b.semaforo}`} />{SF_LABEL[b.semaforo]}
              </div>
              <div style={{ height: 16, background: 'var(--bg)', borderRadius: 999, overflow: 'hidden' }}>
                <div style={{ height: '100%', borderRadius: 999, width: `${(mins / maxBarMin) * 100}%`, background: color, transition: 'width .5s' }} />
              </div>
              <div className="tnum" style={{ fontWeight: 800, textAlign: 'right' }}>
                {b.avg_seconds != null ? `${mins.toFixed(1)} min` : '—'} <span className="muted-3">({b.count})</span>
              </div>
            </div>
          )
        })}
      </div>

      <div className="two-col" style={{ gridTemplateColumns: 'repeat(2,1fr)' }}>
        <div className="card card-pad">
          <div className="section-title"><Icon name="donut_small" style={{ color: 'var(--blue)' }} />Mezcla de veredictos</div>
          <div className="section-sub">Validados vs. devueltos con correcciones.</div>
          <Donut data={[['Validados', m.totals.validated, 'var(--green)'], ['Correcciones', m.totals.corrections, 'var(--amber)']]} />
        </div>

        <div className="card card-pad">
          <div className="section-title"><Icon name="flag" style={{ color: 'var(--gold-deep)' }} />Avance del lote</div>
          <div className="section-sub">{m.batch.done} de {m.batch.size} revisados.</div>
          <div className="progress-track" style={{ height: 14 }}>
            <div className="progress-fill" style={{ width: `${lotPct}%` }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12 }}>
            <div>
              <div className="tnum" style={{ fontWeight: 900, fontSize: 22 }}>{m.batch.remaining}</div>
              <div className="muted-3" style={{ fontSize: 12, fontWeight: 700 }}>restantes</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="tnum" style={{ fontWeight: 900, fontSize: 22 }}>
                {m.batch.projected_hours_to_finish != null ? `≈ ${m.batch.projected_hours_to_finish} h` : '—'}
              </div>
              <div className="muted-3" style={{ fontSize: 12, fontWeight: 700 }}>proyección para cerrar</div>
            </div>
          </div>
        </div>

        <div className="card card-pad" style={{ gridColumn: '1 / -1' }}>
          <div className="section-title"><Icon name="analytics" style={{ color: 'var(--blue)' }} />Distribución de score IA</div>
          <div className="section-sub">Expedientes que revisaste, por tramo de score.</div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 120, marginTop: 8 }}>
            {m.score_bins.map((b, i) => (
              <div key={b.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <div className="tnum" style={{ fontWeight: 800, fontSize: 13 }}>{b.count}</div>
                <div style={{ width: '100%', height: `${(b.count / maxBin) * 86}px`, background: scoreColor(BIN_COLOR_SCORE[i] ?? 90), borderRadius: '7px 7px 0 0' }} />
                <div className="muted-3" style={{ fontSize: 11, fontWeight: 700 }}>{b.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
