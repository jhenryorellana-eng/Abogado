'use client'

import type { CSSProperties, ReactNode } from 'react'
import type { Semaforo } from '@/types/db'

/* ---------- Iconografía (Material Symbols Rounded) ---------- */

export function Icon({ name, fill, className = '', style }: {
  name: string
  fill?: boolean
  className?: string
  style?: CSSProperties
}) {
  return (
    <span className={`material-symbols-rounded ${fill ? 'msr-fill' : ''} ${className}`} style={style}>
      {name}
    </span>
  )
}

/* ---------- Score ring (verde ≥90 · ámbar ≥70 · naranja ≥50 · rojo <50) ---------- */

export function scoreColor(s: number): string {
  if (s >= 90) return 'var(--green)'
  if (s >= 70) return 'var(--amber)'
  if (s >= 50) return '#FB7A1E'
  return 'var(--red)'
}

export function ScoreRing({ score, size = 78, stroke = 8 }: { score: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const off = c - (score / 100) * c
  const col = scoreColor(score)
  return (
    <div className="score-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={col} strokeWidth={stroke}
          strokeDasharray={c} strokeDashoffset={off} strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset .6s ease' }}
        />
      </svg>
      <span className="num" style={{ color: col, fontSize: size * 0.31 }}>{score}</span>
    </div>
  )
}

/* ---------- Semáforo (color + ícono SIEMPRE, por accesibilidad) ---------- */

export const SF_META: Record<Semaforo, {
  label: string
  hint: string
  est: string
  dot: string
  chip: string
  icon: string
}> = {
  green: { label: 'Listo', hint: 'Revisión rápida', est: '~5 min', dot: 'dot-green', chip: 'chip-green', icon: 'check_circle' },
  amber: { label: 'Verificar', hint: 'Verificar con cuidado', est: '~8 min', dot: 'dot-amber', chip: 'chip-amber', icon: 'warning' },
  red: { label: 'A fondo', hint: 'Requiere foco', est: '10+ min', dot: 'dot-red', chip: 'chip-red', icon: 'error' },
}

export function SemaforoChip({ sf, withLabel = true, big = false }: {
  sf: Semaforo | null
  withLabel?: boolean
  big?: boolean
}) {
  if (!sf) {
    return (
      <span className="chip" style={big ? { height: 34, fontSize: 14, padding: '0 14px' } : undefined}>
        <Icon name="help" style={{ fontSize: big ? 19 : 16 }} />
        {withLabel && 'Sin pre-revisión'}
      </span>
    )
  }
  const meta = SF_META[sf]
  return (
    <span className={`chip ${meta.chip}`} style={big ? { height: 34, fontSize: 14, padding: '0 14px' } : undefined}>
      <Icon name={meta.icon} fill style={{ fontSize: big ? 19 : 16 }} />
      {withLabel && meta.label}
    </span>
  )
}

/* ---------- Servicios (slug real del catálogo → etiqueta + ícono) ---------- */

const SERVICE_META: Array<{ match: RegExp; label: string; icon: string }> = [
  { match: /juvenil|sijs/, label: 'Visa Juvenil (SIJS)', icon: 'family_restroom' },
  { match: /asilo|asylum/, label: 'Asilo', icon: 'shield_person' },
  { match: /ajuste/, label: 'Ajuste de estatus', icon: 'swap_horiz' },
  { match: /renuncia|waiver/, label: 'Renuncia / Waiver', icon: 'gavel' },
  { match: /tps/, label: 'TPS', icon: 'public' },
  { match: /daca/, label: 'DACA', icon: 'badge' },
  { match: /corte/, label: 'Cambio de corte', icon: 'gavel' },
  { match: /taxes|itin/, label: 'Taxes / ITIN', icon: 'receipt_long' },
]

export function serviceMeta(slug: string | null, name?: string | null): { label: string; icon: string } {
  const s = (slug || '').toLowerCase()
  const found = SERVICE_META.find(m => m.match.test(s))
  if (found) return found
  return { label: name || slug || 'Servicio', icon: 'description' }
}

export function ServiceLabel({ slug, name }: { slug: string | null; name?: string | null }) {
  const meta = serviceMeta(slug, name)
  return (
    <span className="svc">
      <Icon name={meta.icon} />
      {meta.label}
    </span>
  )
}

/* ---------- Tiempo de espera ---------- */

export function fmtWait(iso: string): string {
  const h = Math.max(0, (Date.now() - new Date(iso).getTime()) / 3_600_000)
  if (h < 1) return `hace ${Math.round(h * 60)} min`
  if (h < 24) return `hace ${Math.round(h)} h`
  const d = Math.floor(h / 24)
  const rh = Math.round(h % 24)
  return `hace ${d} d${rh ? ' ' + rh + ' h' : ''}`
}

/* ---------- KPI ---------- */

export function Kpi({ icon, iconColor, label, val, valColor, sub }: {
  icon: string
  iconColor?: string
  label: string
  val: ReactNode
  valColor?: string
  sub?: ReactNode
}) {
  return (
    <div className="kpi">
      <div className="kpi-top">
        <span className="ic"><Icon name={icon} fill style={{ color: iconColor || 'var(--text-2)' }} /></span>
        {label}
      </div>
      <div className="kpi-val tnum" style={valColor ? { color: valColor } : undefined}>{val}</div>
      {sub && <div className="kpi-sub">{sub}</div>}
    </div>
  )
}

/* ---------- Encuadre legal (obligatorio en pantallas de revisión) ---------- */

export function LegalFrame() {
  return (
    <div className="legal-frame">
      <Icon name="balance" />
      <span>
        <b>Validación de cumplimiento documental.</b> Tu revisión confirma que el documento cumple
        estándares; no constituye representación legal del cliente ante la corte ni firma de la solicitud.
      </span>
    </div>
  )
}

/* ---------- Veredicto ---------- */

export function VerdictChip({ v }: { v: 'validated' | 'needs_corrections' }) {
  return v === 'validated' ? (
    <span className="chip chip-green"><Icon name="check_circle" fill style={{ fontSize: 15 }} />Validado</span>
  ) : (
    <span className="chip chip-amber"><Icon name="edit_note" fill style={{ fontSize: 15 }} />Correcciones</span>
  )
}
