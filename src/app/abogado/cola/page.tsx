'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Icon, ScoreRing, SemaforoChip, ServiceLabel, SF_META, fmtWait } from '../_components/ui'
import { useAbogado } from '../_components/abogado-context'
import type { QueueResponse } from '../_components/api'
import type { Semaforo } from '@/types/db'

type Filter = 'all' | Semaforo

const FILTERS: Array<{ k: Filter; label: string }> = [
  { k: 'all', label: 'Todos' },
  { k: 'green', label: 'Verde' },
  { k: 'amber', label: 'Ámbar' },
  { k: 'red', label: 'Rojo' },
]

function ColaContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { me, refresh, reviewNext } = useAbogado()

  const initialSf = searchParams.get('sf')
  const [filter, setFilter] = useState<Filter>(
    initialSf === 'green' || initialSf === 'amber' || initialSf === 'red' ? initialSf : 'all',
  )
  const [search, setSearch] = useState('')
  const [queue, setQueue] = useState<QueueResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [claiming, setClaiming] = useState(false)
  const [releasing, setReleasing] = useState(false)

  const load = useCallback(async (f: Filter) => {
    setLoading(true)
    try {
      const param = f === 'all' ? '' : `&semaforo=${f}`
      const res = await fetch(`/api/abogado/queue?limit=50${param}`)
      if (res.ok) setQueue(await res.json())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load(filter)
  }, [filter, load])

  const counts = queue?.counts ?? { total: 0, green: 0, amber: 0, red: 0, sin_semaforo: 0 }
  const inReview = me?.in_review ?? queue?.in_review ?? null

  let rows = queue?.items ?? []
  if (search.trim()) {
    const q = search.trim().toLowerCase()
    rows = rows.filter(r => (r.case_number || '').toLowerCase().includes(q))
  }

  async function onClaim() {
    if (claiming || inReview) return
    setClaiming(true)
    try {
      const r = await reviewNext(filter === 'all' ? null : filter)
      if (r === 'empty') void load(filter)
    } finally {
      setClaiming(false)
    }
  }

  async function onRelease() {
    if (!inReview || releasing) return
    setReleasing(true)
    try {
      const res = await fetch(`/api/abogado/validations/${inReview.validation_id}/release`, { method: 'POST' })
      if (res.ok) {
        await refresh()
        await load(filter)
      }
    } finally {
      setReleasing(false)
    }
  }

  const countFor = (k: Filter) => (k === 'all' ? counts.total : counts[k])

  return (
    <div className="fade-in">
      <div className="page-head">
        <div>
          <h1>Cola de expedientes</h1>
          <div className="sub">Orden de llegada — el más antiguo primero. No se puede reordenar.</div>
        </div>
        <div className="ph-right">
          <div className="search-box">
            <Icon name="search" />
            <input placeholder="Buscar nº de expediente…" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
        </div>
      </div>

      {inReview && (
        <div className="lock-banner">
          <Icon name="lock" fill />
          Tienes 1 expediente en curso ({inReview.case_number || '—'}). Termínalo (validar o marcar correcciones) para tomar otro.
          <div className="lb-actions">
            <button className="btn btn-sm btn-ghost btn-pill" onClick={onRelease} disabled={releasing}>
              <Icon name="lock_open" />{releasing ? 'Soltando…' : 'Soltar expediente'}
            </button>
            <button className="btn btn-sm btn-amber btn-pill" onClick={() => router.push(`/abogado/revision/${inReview.validation_id}`)}>
              <Icon name="undo" />Volver al expediente
            </button>
          </div>
        </div>
      )}

      <div className="filters" style={{ marginBottom: 16 }}>
        {FILTERS.map(f => (
          <button key={f.k} className={`filter-chip ${filter === f.k ? 'on' : ''}`} onClick={() => setFilter(f.k)}>
            {f.k !== 'all' && <span className={`sf-dot dot-${f.k}`} />}
            {f.label} <span className="cnt">({countFor(f.k)})</span>
          </button>
        ))}
        <div style={{ width: 1, height: 24, background: 'var(--border)', margin: '0 4px' }} />
        <span className="muted-3" style={{ fontSize: 12.5, fontWeight: 700 }}>Filtrar por color no cambia el orden cronológico.</span>
      </div>

      <div className="card" style={{ overflow: 'hidden' }}>
        <table className="tbl">
          <thead>
            <tr>
              <th>Semáforo</th><th>Expediente</th><th>Pre-revisión IA</th><th>En cola desde</th><th>Tiempo est.</th><th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((item, idx) => {
              const isNext = !inReview && idx === 0
              const locked = !!inReview
              const cls = isNext ? 'is-next' : locked ? 'locked' : ''
              return (
                <tr key={item.validation_id} className={cls}>
                  <td><SemaforoChip sf={item.semaforo} /></td>
                  <td>
                    {isNext && <div className="next-ribbon"><Icon name="arrow_forward" style={{ fontSize: 14 }} />Siguiente en revisar</div>}
                    <div className="case-no">{item.case_number || '—'}</div>
                    <ServiceLabel slug={item.service_slug} />
                  </td>
                  <td>
                    {item.ai_score != null ? (
                      <div className="score-mini">
                        <div className="score-ring-sm"><ScoreRing score={item.ai_score} size={38} stroke={5} /></div>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: 13 }}>
                            {item.findings_summary.critical} crítico{item.findings_summary.critical !== 1 ? 's' : ''} · {item.findings_summary.moderate} a verificar
                          </div>
                          <div className="muted-3" style={{ fontSize: 12, fontWeight: 600, maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.summary || ''}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <span className="muted-3" style={{ fontSize: 13, fontWeight: 700 }}>Pre-revisión no disponible — revisar manualmente</span>
                    )}
                  </td>
                  <td>
                    <span className="tooltip" data-tip={`Ingresó ${fmtWait(item.enqueued_at)}`} style={{ fontWeight: 700, fontSize: 13.5 }}>
                      {fmtWait(item.enqueued_at)}
                    </span>
                  </td>
                  <td>
                    <span className="tnum" style={{ fontWeight: 700, color: 'var(--text-2)' }}>
                      {item.semaforo ? SF_META[item.semaforo].est : '—'}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      className={`btn btn-sm btn-pill ${isNext ? 'btn-primary' : 'btn-soft'}`}
                      disabled={!isNext || claiming}
                      onClick={onClaim}
                      title={isNext ? '' : 'Se revisa en orden de llegada, de a uno'}
                    >
                      {claiming && isNext ? 'Tomando…' : 'Revisar'}
                    </button>
                  </td>
                </tr>
              )
            })}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '50px 0' }}>
                  <Icon name="inbox" style={{ fontSize: 46, color: 'var(--text-3)' }} />
                  <div style={{ fontWeight: 800, fontSize: 16, marginTop: 8 }}>Sin resultados</div>
                  <div className="muted" style={{ fontSize: 13.5 }}>No hay expedientes con ese filtro o búsqueda.</div>
                </td>
              </tr>
            )}
            {loading && (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '40px 0' }}>
                  <span className="muted-3" style={{ fontWeight: 700 }}>Cargando cola…</span>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="muted-3" style={{ textAlign: 'center', fontSize: 13, fontWeight: 700, marginTop: 16 }}>
        {counts.total} expedientes en cola
      </div>
    </div>
  )
}

export default function ColaPage() {
  return (
    <Suspense fallback={null}>
      <ColaContent />
    </Suspense>
  )
}
