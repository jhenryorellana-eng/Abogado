'use client'

import { use, useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Icon, ScoreRing, SemaforoChip, LegalFrame, scoreColor, serviceMeta } from '../../_components/ui'
import { useAbogado } from '../../_components/abogado-context'
import { claimNext, type ReviewFinding, type ValidationContextResponse } from '../../_components/api'

type DocItem = ValidationContextResponse['documents'][number]

/* ---------- Cronómetro desde locked_at ---------- */
function useElapsed(lockedAt: string | null): { label: string; seconds: number } {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const start = lockedAt ? new Date(lockedAt).getTime() : now
  const s = Math.max(0, Math.floor((now - start) / 1000))
  const mm = String(Math.floor(s / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return { label: `${mm}:${ss}`, seconds: s }
}

/* ---------- Visor de documentos (panel izquierdo) ---------- */
function DocViewer({ docs }: { docs: DocItem[] }) {
  const [activeId, setActiveId] = useState(docs[0]?.id ?? '')
  const doc = docs.find(d => d.id === activeId) || docs[0]
  const [zoom, setZoom] = useState(100)

  if (!doc) {
    return (
      <div className="doc-scroll" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center' }}>
          <Icon name="folder_off" style={{ fontSize: 44, color: 'var(--text-3)' }} />
          <div style={{ fontWeight: 800, marginTop: 8 }}>Sin documentos para mostrar</div>
          <div className="muted" style={{ fontSize: 13.5 }}>Este expediente no tiene declaraciones generadas.</div>
        </div>
      </div>
    )
  }

  const paras = doc.content
    ? doc.content.split(/\n{2,}|\r\n{2,}/).map(p => p.trim()).filter(Boolean)
    : []

  return (
    <>
      <div className="doc-tabs">
        {docs.map(d => (
          <button key={d.id} className={`doc-tab ${d.id === doc.id ? 'active' : ''}`} onClick={() => setActiveId(d.id)}>
            <Icon name={d.kind === 'official_form' ? 'picture_as_pdf' : 'description'} />{d.name}
          </button>
        ))}
      </div>
      <div className="doc-toolbar" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', background: 'var(--card)', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
        <button className="icon-btn" style={{ width: 34, height: 34 }} onClick={() => setZoom(z => Math.max(70, z - 10))}><Icon name="zoom_out" /></button>
        <span style={{ margin: 0, minWidth: 46, textAlign: 'center', fontWeight: 700, fontSize: 13, color: 'var(--text-2)' }} className="tnum">{zoom}%</span>
        <button className="icon-btn" style={{ width: 34, height: 34 }} onClick={() => setZoom(z => Math.min(150, z + 10))}><Icon name="zoom_in" /></button>
      </div>
      <div className="doc-scroll">
        <div className="doc-page" style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}>
          <h3>{doc.name}</h3>
          <div className="doc-sub">Documento del paquete — texto íntegro a validar</div>
          {paras.map((p, i) => (
            <div key={i} className="doc-para">
              <span className="pn">{i + 1}</span>
              <span>{p}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

/* ---------- Panel de pre-revisión IA (panel derecho) ---------- */
function AIPanel({ ctx }: { ctx: ValidationContextResponse }) {
  const review = ctx.review
  if (!review) {
    const pending = ctx.validation.prereview_status === 'pending'
    return (
      <div className="rv-ai">
        <div className="summary-card" style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <Icon name={pending ? 'hourglass_top' : 'info'} fill style={{ color: 'var(--blue)', fontSize: 22 }} />
          <span>
            {pending ? (
              <><b>La pre-revisión IA está en curso.</b> Puedes empezar a leer los documentos; el análisis
              aparecerá aquí al recargar en unos minutos.</>
            ) : (
              <><b>Pre-revisión IA no disponible para este expediente.</b> Revisa los documentos manualmente
              con el mismo estándar; tu veredicto humano es el que cuenta.</>
            )}
          </span>
        </div>
      </div>
    )
  }

  const crit = review.findings.filter(f => f.severity === 'critical')
  const mod = review.findings.filter(f => f.severity === 'moderate')
  const sug = review.findings.filter(f => f.severity === 'suggestion')
  const stateLbl = review.score >= 90 ? 'Listo para presentar'
    : review.score >= 70 ? 'Base sólida — pulir'
      : review.score >= 50 ? 'Requiere correcciones'
        : 'NO presentar aún'

  return (
    <div className="rv-ai">
      <div className="ai-head">
        <ScoreRing score={review.score} size={78} />
        <div>
          <div className="lbl" style={{ color: scoreColor(review.score) }}>{stateLbl}</div>
          <div className="by"><Icon name="auto_awesome" />Pre-revisión IA ({review.reviewer_model || 'Claude'})</div>
        </div>
      </div>

      {crit.length === 0 && (
        <div className="green-banner"><Icon name="check_circle" fill />Sin hallazgos críticos — apto para validación rápida.</div>
      )}

      <div className="ai-block">
        <div className="h"><Icon name="summarize" style={{ fontSize: 17 }} />Resumen</div>
        <div className="summary-card">{review.summary}</div>
      </div>

      {crit.length > 0 && <FindingGroup title="Críticos" sev="critical" items={crit} />}
      {mod.length > 0 && <FindingGroup title="Moderados" sev="moderate" items={mod} />}
      {sug.length > 0 && <FindingGroup title="Sugerencias" sev="suggestion" items={sug} />}

      {review.strengths.length > 0 && (
        <div className="ai-block">
          <div className="h"><Icon name="verified" style={{ fontSize: 17 }} />Fortalezas <span className="n">{review.strengths.length}</span></div>
          {review.strengths.map((s, i) => (
            <div key={i} className="strength"><Icon name="check_circle" fill /><span className="t">{s}</span></div>
          ))}
        </div>
      )}

      <div className="ai-block">
        <div className="h"><Icon name="folder_open" style={{ fontSize: 17 }} />Documentos del expediente</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
          {ctx.documents.map(d => (
            <span key={d.id} className="chip"><Icon name="description" />{d.name}</span>
          ))}
        </div>
      </div>
    </div>
  )
}

function FindingGroup({ title, sev, items }: { title: string; sev: ReviewFinding['severity']; items: ReviewFinding[] }) {
  const badge = sev === 'critical' ? 'Crítico' : sev === 'moderate' ? 'Moderado' : 'Sugerencia'
  const ic = sev === 'critical' ? 'error' : sev === 'moderate' ? 'warning' : 'info'
  const col = sev === 'critical' ? 'var(--red)' : sev === 'moderate' ? 'var(--amber)' : 'var(--blue)'
  return (
    <div className="ai-block">
      <div className="h">
        <Icon name={ic} fill style={{ fontSize: 17, color: col }} />
        {title} <span className="n">{items.length}</span>
      </div>
      {items.map((f, i) => (
        <div key={i} className={`finding f-${sev}`}>
          <div className="f-top">
            <span className="f-badge"><Icon name={ic} fill style={{ fontSize: 14 }} />{badge}</span>
            <span className="f-cat">{f.category}</span>
          </div>
          <div className="f-loc"><Icon name="location_on" fill />{f.location}</div>
          <div className="f-desc">{f.description}</div>
          <div className="f-rec">Recomendación: {f.recommendation}</div>
        </div>
      ))}
    </div>
  )
}

/* ---------- Modal: Validar ---------- */
function ValidateModal({ ctx, tariff, onClose, onConfirm, submitting }: {
  ctx: ValidationContextResponse
  tariff: number
  onClose: () => void
  onConfirm: (notes: string) => void
  submitting: boolean
}) {
  const [agreed, setAgreed] = useState(false)
  const [note, setNote] = useState('')
  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <div className="modal-ic green"><Icon name="verified" fill /></div>
          <div><h2>Validar expediente — cumple estándares</h2></div>
        </div>
        <div className="modal-body">
          <div className="summary-pill-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div>
                <div className="case-no" style={{ fontSize: 15 }}>{ctx.case.case_number || '—'}</div>
                <span className="svc"><Icon name={serviceMeta(ctx.case.service_slug, ctx.case.service_name).icon} />{serviceMeta(ctx.case.service_slug, ctx.case.service_name).label}</span>
              </div>
              {ctx.review && (
                <span className="chip chip-green">
                  <Icon name="check_circle" fill />
                  Score {ctx.review.score} · {ctx.review.findings.filter(f => f.severity === 'critical').length} críticos
                </span>
              )}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {ctx.documents.map(d => (
                <span key={d.id} className="chip" style={{ height: 26, fontSize: 12 }}>
                  <Icon name="description" style={{ fontSize: 15 }} />{d.name}
                </span>
              ))}
            </div>
          </div>

          <div className="legal-box">
            <div className="lb-head"><Icon name="balance" style={{ fontSize: 18 }} />Encuadre legal</div>
            <label className="confirm-row">
              <input type="checkbox" className="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} />
              <span className="ctxt">
                Confirmo que realicé una <b>validación de cumplimiento</b> de estos documentos. Entiendo y
                declaro que <b>NO asumo representación legal</b> del cliente ante la corte, NO firmo la
                solicitud y NO establezco relación abogado-cliente.
              </span>
            </label>
            <div className="muted-3" style={{ fontSize: 12, fontWeight: 600, marginTop: 9, paddingLeft: 34 }}>
              Tu validación libera el expediente para que el cliente lo reciba.
            </div>
          </div>

          <div className="pay-card">
            <div className="pic"><Icon name="paid" fill /></div>
            <div>
              <div className="pamt tnum">Se acreditará ${tariff} por esta revisión</div>
              <div className="psub">Costo fijo por revisión efectuada — no depende del resultado del caso.</div>
            </div>
          </div>

          <div>
            <label className="field-label">
              Nota interna de validación <span className="muted-3" style={{ fontWeight: 600 }}>(opcional · no la ve el cliente)</span>
            </label>
            <textarea className="input" rows={2} placeholder="Ej. Datos verificados contra evidencia oficial." value={note} onChange={e => setNote(e.target.value)} />
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn btn-ghost btn-pill" onClick={onClose} disabled={submitting}>Cancelar</button>
          <button className="btn btn-green btn-pill" disabled={!agreed || submitting} onClick={() => onConfirm(note)}>
            <Icon name="check" />{submitting ? 'Validando…' : 'Validar y liberar al cliente'}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ---------- Modal: Marcar correcciones ---------- */
const TMPL = ['Placeholder sin resolver', 'Fecha inconsistente', 'Falta documento de soporte', 'Narrativa demasiado genérica', 'Dato del solicitante no coincide']

function CorrectionsModal({ ctx, onClose, onConfirm, submitting }: {
  ctx: ValidationContextResponse
  onClose: () => void
  onConfirm: (args: { notes: string; findings: ReviewFinding[]; returnTo: 'team' | 'client' }) => void
  submitting: boolean
}) {
  const findings = ctx.review?.findings ?? []
  const [picked, setPicked] = useState<Record<number, boolean>>(() =>
    findings.reduce<Record<number, boolean>>((acc, f, i) => {
      acc[i] = f.severity === 'critical'
      return acc
    }, {}),
  )
  const [summary, setSummary] = useState('')
  const [target, setTarget] = useState<'team' | 'client'>('team')
  const count = Object.values(picked).filter(Boolean).length
  const canSubmit = summary.trim().length > 0

  function addTmpl(t: string) {
    setSummary(s => (s ? `${s}\n• ${t}` : `• ${t}`))
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal modal-wide" onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <div className="modal-ic amber"><Icon name="warning" fill /></div>
          <div>
            <h2>Este expediente necesita correcciones</h2>
            <div className="mh-sub">Volverá al flujo para ajustarse. No se valida ni se entrega al cliente todavía.</div>
          </div>
        </div>
        <div className="modal-body">
          {findings.length > 0 && (
            <div>
              <label className="field-label">Selecciona los puntos a corregir</label>
              {findings.map((f, i) => {
                const ic = f.severity === 'critical' ? 'error' : f.severity === 'moderate' ? 'warning' : 'info'
                const col = f.severity === 'critical' ? 'var(--red)' : f.severity === 'moderate' ? 'var(--amber)' : 'var(--blue)'
                return (
                  <label key={i} className={`correction-item ${picked[i] ? 'checked' : ''}`}>
                    <input
                      type="checkbox" className="checkbox" checked={!!picked[i]}
                      onChange={e => setPicked(p => ({ ...p, [i]: e.target.checked }))}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 3 }}>
                        <Icon name={ic} fill style={{ fontSize: 16, color: col }} />
                        <span style={{ fontSize: 12, fontWeight: 800, color: col, textTransform: 'uppercase' }}>{f.location}</span>
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.4 }}>{f.description}</div>
                    </div>
                  </label>
                )
              })}
            </div>
          )}

          <div>
            <label className="field-label">Plantillas rápidas</label>
            <div className="tmpl-chips">
              {TMPL.map(t => (<button key={t} className="tmpl-chip" onClick={() => addTmpl(t)}>+ {t}</button>))}
            </div>
          </div>

          <div>
            <label className="field-label">Resumen de correcciones <span className="muted-3" style={{ fontWeight: 600 }}>(obligatorio)</span></label>
            <textarea className="input" rows={3} placeholder="Explica en lenguaje claro qué ajustar…" value={summary} onChange={e => setSummary(e.target.value)} />
          </div>

          <div>
            <label className="field-label">¿A quién regresa?</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className={`filter-chip ${target === 'team' ? 'on' : ''}`} onClick={() => setTarget('team')} style={{ height: 40 }}>
                Al equipo de UsaLatinoPrime
              </button>
              <button className={`filter-chip ${target === 'client' ? 'on' : ''}`} onClick={() => setTarget('client')} style={{ height: 40 }}>
                Al cliente para corregir
              </button>
            </div>
          </div>

          <div className="muted-3" style={{ fontSize: 12, fontWeight: 600, display: 'flex', gap: 7, alignItems: 'flex-start' }}>
            <Icon name="balance" style={{ fontSize: 16 }} />
            Marcar correcciones es parte de tu validación de cumplimiento; no implica representación ni firma.
          </div>
        </div>
        <div className="modal-foot">
          <span className="muted-3" style={{ marginRight: 'auto', fontSize: 12.5, fontWeight: 700 }}>
            {count} punto{count !== 1 ? 's' : ''} marcado{count !== 1 ? 's' : ''}
          </span>
          <button className="btn btn-ghost btn-pill" onClick={onClose} disabled={submitting}>Cancelar</button>
          <button
            className="btn btn-amber btn-pill" disabled={!canSubmit || submitting}
            onClick={() => onConfirm({
              notes: summary.trim(),
              findings: findings.filter((_, i) => picked[i]),
              returnTo: target,
            })}
          >
            <Icon name="reply" />{submitting ? 'Devolviendo…' : 'Devolver con correcciones'}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ---------- Pantalla de éxito ---------- */
function SuccessScreen({ kind, amount, count, hasNext, onNext, onQueue, claiming }: {
  kind: 'validated' | 'corrections'
  amount: number | null
  count: number
  hasNext: boolean
  onNext: () => void
  onQueue: () => void
  claiming: boolean
}) {
  const validated = kind === 'validated'
  return (
    <div className="success-wrap">
      <div className="success-card slide-up">
        <div className="success-ring" style={validated ? undefined : { background: 'var(--amber)', animation: 'none' }}>
          <Icon name={validated ? 'check' : 'reply'} fill />
        </div>
        <h2>{validated ? 'Expediente validado' : `Expediente devuelto con ${count} punto${count !== 1 ? 's' : ''} a corregir`}</h2>
        <p>
          {validated ? (
            <>{amount != null && <>Se acreditaron <span className="amt">${amount}</span>. </>}El cliente ya puede recibir su documento.</>
          ) : (
            <>Se notificó al equipo y el expediente sale de tu cola.{amount != null && <> Se acreditaron <span className="amt">${amount}</span> por la revisión efectuada.</>}</>
          )}
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
          {hasNext && (
            <button className="btn btn-primary btn-lg btn-pill" onClick={onNext} disabled={claiming}>
              <Icon name="play_arrow" fill />{claiming ? 'Tomando…' : 'Revisar siguiente'}
            </button>
          )}
          <button className="btn btn-soft btn-lg btn-pill" onClick={onQueue}>Volver a la cola</button>
        </div>
      </div>
    </div>
  )
}

/* ---------- Página ---------- */
export default function RevisionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const { me, refresh } = useAbogado()

  const [ctx, setCtx] = useState<ValidationContextResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [modal, setModal] = useState<'validate' | 'corrections' | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState<{ kind: 'validated' | 'corrections'; amount: number | null; count: number; hasNext: boolean } | null>(null)
  const [claimingNext, setClaimingNext] = useState(false)
  const [leftPct, setLeftPct] = useState(54)
  const dragging = useRef(false)
  const [checks, setChecks] = useState<Record<number, boolean>>({})

  const elapsed = useElapsed(ctx?.validation.locked_at ?? null)
  const tariff = me?.batch.tariff_per_review ?? 90

  useEffect(() => {
    let cancelled = false
    async function load() {
      const res = await fetch(`/api/abogado/validations/${id}`)
      const data = await res.json().catch(() => null)
      if (cancelled) return
      if (res.ok && data?.validation) setCtx(data)
      else setError(data?.error || 'No se pudo cargar el expediente')
    }
    void load()
    return () => { cancelled = true }
  }, [id])

  // Divisor arrastrable del split-screen
  useEffect(() => {
    function move(e: MouseEvent) {
      if (!dragging.current) return
      const x = (e.clientX / window.innerWidth) * 100
      setLeftPct(Math.min(72, Math.max(32, x)))
    }
    function up() {
      dragging.current = false
      document.body.style.cursor = ''
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    return () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
    }
  }, [])

  // Atajos de teclado: V validar · C correcciones · Esc volver
  useEffect(() => {
    function key(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (success || modal) {
        if (e.key === 'Escape') setModal(null)
        return
      }
      if (e.key === 'v' || e.key === 'V') setModal('validate')
      if (e.key === 'c' || e.key === 'C') setModal('corrections')
      if (e.key === 'Escape') router.push('/abogado/cola')
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [modal, success, router])

  const doValidate = useCallback(async (notes: string) => {
    if (!ctx) return
    setSubmitting(true)
    try {
      const res = await fetch(`/api/abogado/validations/${ctx.validation.id}/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: notes || undefined, review_seconds: elapsed.seconds }),
      })
      const data = await res.json().catch(() => null)
      if (res.ok && data?.ok) {
        setModal(null)
        setSuccess({ kind: 'validated', amount: data.payout?.amount ?? null, count: 0, hasNext: !!data.next_available })
        void refresh()
      } else {
        setError(data?.error || 'No se pudo registrar el veredicto')
        setModal(null)
      }
    } finally {
      setSubmitting(false)
    }
  }, [ctx, elapsed.seconds, refresh])

  const doCorrections = useCallback(async (args: { notes: string; findings: ReviewFinding[]; returnTo: 'team' | 'client' }) => {
    if (!ctx) return
    setSubmitting(true)
    try {
      const res = await fetch(`/api/abogado/validations/${ctx.validation.id}/request-corrections`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notes: args.notes,
          findings: args.findings,
          return_to: args.returnTo,
          review_seconds: elapsed.seconds,
        }),
      })
      const data = await res.json().catch(() => null)
      if (res.ok && data?.ok) {
        setModal(null)
        setSuccess({ kind: 'corrections', amount: data.payout?.amount ?? null, count: args.findings.length, hasNext: true })
        void refresh()
      } else {
        setError(data?.error || 'No se pudo registrar el veredicto')
        setModal(null)
      }
    } finally {
      setSubmitting(false)
    }
  }, [ctx, elapsed.seconds, refresh])

  async function onSuccessNext() {
    setClaimingNext(true)
    try {
      const result = await claimNext()
      if (result.status === 'claimed' || result.status === 'busy') {
        setSuccess(null)
        setCtx(null)
        router.replace(`/abogado/revision/${result.context.validation.id}`)
      } else {
        router.push('/abogado/cola')
      }
    } finally {
      setClaimingNext(false)
    }
  }

  if (success) {
    return (
      <SuccessScreen
        kind={success.kind} amount={success.amount} count={success.count} hasNext={success.hasNext}
        onNext={onSuccessNext} onQueue={() => router.push('/abogado/cola')} claiming={claimingNext}
      />
    )
  }

  if (error) {
    return (
      <div className="content-narrow fade-in" style={{ textAlign: 'center', paddingTop: 60 }}>
        <Icon name="lock" style={{ fontSize: 48, color: 'var(--text-3)' }} />
        <h2 style={{ marginTop: 12 }}>No se pudo abrir el expediente</h2>
        <p className="muted" style={{ marginTop: 8, fontWeight: 600 }}>{error}</p>
        <button className="btn btn-primary btn-pill" style={{ marginTop: 20 }} onClick={() => router.push('/abogado/cola')}>
          <Icon name="arrow_back" />Volver a la cola
        </button>
      </div>
    )
  }

  if (!ctx) {
    return (
      <div className="content-narrow" style={{ textAlign: 'center', paddingTop: 80 }}>
        <span className="muted-3" style={{ fontWeight: 700 }}>Cargando expediente…</span>
      </div>
    )
  }

  const svc = serviceMeta(ctx.case.service_slug, ctx.case.service_name)
  const CHECKLIST = ['Datos del solicitante coinciden', 'Sin placeholders', 'Fechas consistentes']

  return (
    <div className="review">
      <div className="rv-top">
        <button className="rv-back" onClick={() => router.push('/abogado/cola')}>
          <Icon name="arrow_back" />Volver a la cola
        </button>
        <div style={{ width: 1, height: 24, background: 'var(--border)' }} />
        <span className="case-no" style={{ fontSize: 14 }}>{ctx.case.case_number || '—'}</span>
        <span className="chip"><Icon name={svc.icon} />{svc.label}</span>
        {ctx.review?.playbook_name && (
          <span className="chip chip-blue"><Icon name="menu_book" />Playbook: {ctx.review.playbook_name}</span>
        )}
        <div style={{ flex: 1 }} />
        <div className="rv-timer"><Icon name="schedule" />{elapsed.label}</div>
        <SemaforoChip sf={ctx.validation.semaforo} big />
      </div>

      <LegalFrame />

      <div className="rv-body">
        <div className="rv-pane rv-left" style={{ width: `${leftPct}%` }}>
          <DocViewer docs={ctx.documents} />
        </div>
        <div
          className="rv-divider"
          onMouseDown={() => {
            dragging.current = true
            document.body.style.cursor = 'col-resize'
          }}
        />
        <div className="rv-pane rv-right" style={{ flex: 1 }}>
          <AIPanel ctx={ctx} />
        </div>
      </div>

      <div className="rv-foot">
        <div className="rv-checklist">
          {CHECKLIST.map((c, i) => (
            <label key={i} className="rv-check" onClick={() => setChecks(p => ({ ...p, [i]: !p[i] }))}>
              <input type="checkbox" className="checkbox" checked={!!checks[i]} readOnly style={{ width: 18, height: 18 }} />
              {c}
            </label>
          ))}
        </div>
        <div className="rv-foot-actions">
          <button className="btn btn-amber btn-pill tooltip" data-tip="Atajo: C" onClick={() => setModal('corrections')}>
            <Icon name="edit_note" />Marcar correcciones
          </button>
          <button className="btn btn-green btn-pill tooltip" data-tip="Atajo: V" onClick={() => setModal('validate')}>
            <Icon name="check" />Validar (cumple estándares)
          </button>
        </div>
      </div>

      {modal === 'validate' && (
        <ValidateModal ctx={ctx} tariff={tariff} onClose={() => setModal(null)} onConfirm={doValidate} submitting={submitting} />
      )}
      {modal === 'corrections' && (
        <CorrectionsModal ctx={ctx} onClose={() => setModal(null)} onConfirm={doCorrections} submitting={submitting} />
      )}
    </div>
  )
}
