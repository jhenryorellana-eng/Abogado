'use client'

import { useCallback, useEffect, useState } from 'react'
import { Icon, SemaforoChip } from '@/app/abogado/_components/ui'
import type { Semaforo } from '@/types/db'

interface ReviewerCard {
  id: string
  name: string
  email: string | null
  bar_number: string | null
  bar_state: string | null
  is_active: boolean
  in_review: { case_number: string | null; semaforo: Semaforo | null; locked_at: string | null } | null
  today: { reviewed: number; validated: number; corrections: number; avg_seconds: number | null }
  totals: { reviews: number; earned: number; pending: number }
}

export default function AdminRevisoresPage() {
  const [reviewers, setReviewers] = useState<ReviewerCard[]>([])
  const [loading, setLoading] = useState(true)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', bar_number: '', bar_state: '' })
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'ok' | 'warn' | 'error'; text: string } | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/reviewers')
      if (res.ok) setReviewers((await res.json()).reviewers || [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function invite() {
    if (busy || !form.name.trim() || !form.email.trim()) return
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/lawyers/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await res.json().catch(() => null)
      if (res.ok && data?.lawyer_id) {
        if (data.email_sent) {
          setNotice({ kind: 'ok', text: 'Abogado invitado — credenciales enviadas por email.' })
        } else {
          setNotice({ kind: 'warn', text: `Abogado creado, pero el email falló. Contraseña temporal: ${data.temp_password}` })
        }
        setForm({ name: '', email: '', bar_number: '', bar_state: '' })
        setInviteOpen(false)
        void load()
      } else {
        setNotice({ kind: 'error', text: data?.error || 'No se pudo invitar al abogado.' })
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="content-narrow fade-in">
      <div className="page-head">
        <div>
          <h1>Abogados revisores</h1>
          <div className="sub">Quién está activo, qué tiene en curso y cuánto se le debe.</div>
        </div>
        <div className="ph-right">
          <button className="btn btn-primary btn-pill" onClick={() => setInviteOpen(o => !o)}>
            <Icon name="person_add" />Invitar abogado
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`chip ${notice.kind === 'ok' ? 'chip-green' : notice.kind === 'warn' ? 'chip-amber' : 'chip-red'}`}
          style={{ height: 'auto', padding: '10px 14px', whiteSpace: 'normal', marginBottom: 16, width: '100%' }}
        >
          <Icon name={notice.kind === 'ok' ? 'check_circle' : 'warning'} style={{ fontSize: 18 }} />
          {notice.text}
        </div>
      )}

      {inviteOpen && (
        <div className="card card-pad" style={{ marginBottom: 18 }}>
          <div className="section-title"><Icon name="person_add" style={{ color: 'var(--blue)' }} />Nuevo abogado revisor</div>
          <div className="section-sub">Crea el acceso y envía las credenciales por email.</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
            <div>
              <label className="field-label">Nombre completo *</label>
              <input className="input" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div>
              <label className="field-label">Email *</label>
              <input className="input" type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
            </div>
            <div>
              <label className="field-label">Nº de colegiatura (bar)</label>
              <input className="input" value={form.bar_number} onChange={e => setForm(f => ({ ...f, bar_number: e.target.value }))} />
            </div>
            <div>
              <label className="field-label">Estado (FL, TX…)</label>
              <input className="input" value={form.bar_state} onChange={e => setForm(f => ({ ...f, bar_state: e.target.value }))} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
            <button className="btn btn-primary btn-pill" disabled={busy || !form.name.trim() || !form.email.trim()} onClick={invite}>
              <Icon name="send" />{busy ? 'Creando…' : 'Crear acceso y enviar credenciales'}
            </button>
            <button className="btn btn-ghost btn-pill" onClick={() => setInviteOpen(false)}>Cancelar</button>
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
        {reviewers.map(r => (
          <div key={r.id} className="card card-pad">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="avatar" style={{ width: 42, height: 42 }}>
                {r.name.split(' ').filter(Boolean).slice(0, 2).map(p => p.charAt(0).toUpperCase()).join('')}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 800, fontSize: 15 }}>{r.name}</div>
                <div className="muted-3" style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {r.email}{r.bar_number ? ` · Bar ${r.bar_number}${r.bar_state ? ` (${r.bar_state})` : ''}` : ''}
                </div>
              </div>
              <span className={`chip ${r.is_active ? 'chip-green' : ''}`} style={{ height: 26, fontSize: 12 }}>
                {r.is_active ? 'Activo' : 'Inactivo'}
              </span>
            </div>
            <hr className="divider" style={{ margin: '14px 0' }} />
            <div style={{ fontSize: 13.5, fontWeight: 700 }} className="muted">
              {r.in_review ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  En curso: <b style={{ color: 'var(--text)' }}>{r.in_review.case_number || '—'}</b>
                  <SemaforoChip sf={r.in_review.semaforo} withLabel={false} />
                </span>
              ) : 'Sin expediente en curso'}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10, marginTop: 12 }}>
              {[['Hoy', r.today.reviewed], ['Total', r.totals.reviews], ['Pendiente', `$${r.totals.pending}`]].map(([label, val]) => (
                <div key={String(label)} style={{ textAlign: 'center', background: 'var(--bg)', borderRadius: 11, padding: '8px 4px' }}>
                  <div className="tnum" style={{ fontWeight: 900, fontSize: 16 }}>{val}</div>
                  <div className="muted-3" style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>{label}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
        {!loading && reviewers.length === 0 && (
          <div className="card card-pad" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '40px 20px' }}>
            <Icon name="groups" style={{ fontSize: 44, color: 'var(--text-3)' }} />
            <div style={{ fontWeight: 800, fontSize: 16, marginTop: 8 }}>Aún no hay abogados revisores</div>
            <div className="muted" style={{ fontSize: 13.5 }}>Invita al primero con el botón de arriba.</div>
          </div>
        )}
      </div>
    </div>
  )
}
