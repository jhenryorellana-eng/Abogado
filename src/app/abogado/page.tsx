'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Icon, Kpi, SemaforoChip, ServiceLabel, fmtWait } from './_components/ui'
import { useAbogado } from './_components/abogado-context'
import type { QueueResponse } from './_components/api'
import type { Semaforo } from '@/types/db'

const SF_ROWS: Array<{ key: Semaforo; name: string; hint: string }> = [
  { key: 'green', name: 'Verde', hint: 'Revisión rápida' },
  { key: 'amber', name: 'Ámbar', hint: 'Verificar con cuidado' },
  { key: 'red', name: 'Rojo', hint: 'Requiere foco' },
]

export default function MiDiaPage() {
  const router = useRouter()
  const { me, reviewNext } = useAbogado()
  const [queue, setQueue] = useState<QueueResponse | null>(null)
  const [claiming, setClaiming] = useState(false)
  const [emptyMsg, setEmptyMsg] = useState(false)

  const loadQueue = useCallback(async () => {
    const res = await fetch('/api/abogado/queue?limit=4')
    if (res.ok) setQueue(await res.json())
  }, [])

  useEffect(() => {
    void loadQueue()
  }, [loadQueue])

  const counts = queue?.counts ?? { total: 0, green: 0, amber: 0, red: 0, sin_semaforo: 0 }
  const preview = queue?.items ?? []
  const oldest = preview[0] ?? null
  const inReview = me?.in_review ?? null

  async function onReviewNext() {
    if (claiming) return
    setClaiming(true)
    try {
      const r = await reviewNext()
      if (r === 'empty') setEmptyMsg(true)
    } finally {
      setClaiming(false)
    }
  }

  function gotoFiltered(sf: Semaforo) {
    router.push(`/abogado/cola?sf=${sf}`)
  }

  const avgMin = me?.today.avg_seconds != null ? `${(me.today.avg_seconds / 60).toFixed(1)} min` : '—'
  const estimated = me ? me.batch.tariff_per_review * me.batch.batch_size : 0

  return (
    <div className="content-narrow fade-in">
      <div className="action-band" style={{ marginBottom: 18 }}>
        <div className="ab-txt">
          <h2>Tienes <b>{counts.total} expedientes</b> en cola</h2>
          <div className="ab-sub">
            {emptyMsg
              ? 'La cola está vacía — vuelve más tarde.'
              : oldest
                ? `El más antiguo lleva ${fmtWait(oldest.enqueued_at).replace('hace ', '')} esperando.`
                : 'Cola vacía.'}
          </div>
        </div>
        <div className="ab-right">
          {inReview ? (
            <>
              <button
                className="btn btn-lg btn-pill"
                style={{ background: 'rgba(255,255,255,.15)', color: '#fff', cursor: 'not-allowed', opacity: .7 }}
                title="Termina el expediente en curso para continuar"
              >
                <Icon name="play_arrow" fill />Revisar siguiente
              </button>
              <button
                className="btn btn-pill btn-sm"
                style={{ background: 'var(--gold)', color: '#002855' }}
                onClick={() => router.push(`/abogado/revision/${inReview.validation_id}`)}
              >
                <Icon name="undo" />Volver al expediente en curso
              </button>
            </>
          ) : (
            <button className="btn btn-primary btn-lg btn-pill" onClick={onReviewNext} disabled={claiming}>
              <Icon name="play_arrow" fill />{claiming ? 'Tomando…' : 'Revisar siguiente'}
            </button>
          )}
        </div>
      </div>

      <div className="kpi-row" style={{ marginBottom: 18 }}>
        <Kpi icon="inbox" label="En cola" val={counts.total} sub="orden de llegada (FIFO)" />
        <Kpi
          icon="task_alt" iconColor="var(--green)" label="Revisados hoy"
          val={me?.today.reviewed ?? 0}
          sub={`${me?.today.validated ?? 0} validados · ${me?.today.corrections ?? 0} con correcciones`}
        />
        <Kpi
          icon="payments" iconColor="var(--gold-deep)" label="Ganado este lote"
          val={`$${me?.batch.earned_total ?? 0}`} valColor="var(--gold-deep)"
          sub={`de ~$${estimated.toLocaleString('en-US')} estimados · ${me?.batch.batch_size ?? 100} casos`}
        />
        <Kpi icon="timer" label="Tiempo promedio" val={avgMin} sub="meta 5–10 min" />
      </div>

      <div className="two-col">
        <div className="card card-pad">
          <div className="section-title"><Icon name="donut_small" style={{ color: 'var(--blue)' }} />Distribución de la cola</div>
          <div className="section-sub">Empieza por los verdes para avanzar rápido; reserva los rojos para cuando tengas foco.</div>
          <div className="sf-bar">
            {counts.green > 0 && <div className="sf-seg" style={{ flex: counts.green, background: 'var(--green)' }} onClick={() => gotoFiltered('green')} title="Verde" />}
            {counts.amber > 0 && <div className="sf-seg" style={{ flex: counts.amber, background: 'var(--amber)' }} onClick={() => gotoFiltered('amber')} title="Ámbar" />}
            {counts.red > 0 && <div className="sf-seg" style={{ flex: counts.red, background: 'var(--red)' }} onClick={() => gotoFiltered('red')} title="Rojo" />}
            {counts.total === 0 && <div className="sf-seg" style={{ flex: 1, background: 'var(--border)' }} />}
          </div>
          <div className="sf-legend">
            {SF_ROWS.map(row => (
              <div key={row.key} className="sf-legend-row" onClick={() => gotoFiltered(row.key)}>
                <span className={`sf-dot dot-${row.key}`} />
                <div>
                  <div className="nm">{row.name}</div>
                  <div className="hint">{row.hint}</div>
                </div>
                <span className="ct">{counts[row.key]}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card card-pad">
          <div className="section-title"><Icon name="schedule" style={{ color: 'var(--blue)' }} />Próximos en la cola</div>
          <div className="section-sub">Orden de llegada — solo lectura, no se puede reordenar.</div>
          <div>
            {preview.map((item, i) => (
              <div key={item.validation_id} className="preview-row">
                <SemaforoChip sf={item.semaforo} withLabel={false} />
                <div style={{ minWidth: 0 }}>
                  <div className="pr-svc"><ServiceLabel slug={item.service_slug} /></div>
                  <div className="pr-meta">
                    {item.case_number || '—'}{item.ai_score != null ? ` · score IA ${item.ai_score}` : ' · sin pre-revisión'}
                  </div>
                </div>
                <div className="pr-wait">
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{fmtWait(item.enqueued_at)}</div>
                  {i === 0 && !inReview && <div className="next-ribbon" style={{ marginTop: 2, marginBottom: 0 }}>Siguiente</div>}
                </div>
              </div>
            ))}
            {preview.length === 0 && (
              <div style={{ textAlign: 'center', padding: '28px 0' }}>
                <Icon name="inbox" style={{ fontSize: 40, color: 'var(--text-3)' }} />
                <div style={{ fontWeight: 800, fontSize: 15, marginTop: 6 }}>Cola vacía</div>
                <div className="muted" style={{ fontSize: 13 }}>Te avisaremos cuando entren expedientes nuevos.</div>
              </div>
            )}
          </div>
          <button
            onClick={() => router.push('/abogado/cola')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 800, fontSize: 14, marginTop: 12, background: 'none', border: 0, color: 'var(--blue)', padding: 0 }}
          >
            Ver toda la cola <Icon name="arrow_forward" style={{ fontSize: 18 }} />
          </button>
        </div>
      </div>
    </div>
  )
}
