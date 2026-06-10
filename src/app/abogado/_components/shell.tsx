'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Icon } from './ui'
import { useAbogado } from './abogado-context'

const NAV = [
  { href: '/abogado', label: 'Mi día', icon: 'wb_sunny' },
  { href: '/abogado/cola', label: 'Cola', icon: 'inbox' },
  { href: '/abogado/revisiones', label: 'Mis revisiones', icon: 'fact_check' },
  { href: '/abogado/ganancias', label: 'Mis ganancias', icon: 'payments' },
  { href: '/abogado/metricas', label: 'Métricas', icon: 'monitoring' },
  { href: '/abogado/configuracion', label: 'Configuración', icon: 'settings' },
]

export function Sidebar() {
  const pathname = usePathname()
  const { queueCount, me, reviewNext } = useAbogado()
  const [claiming, setClaiming] = useState(false)
  const inProgress = !!me?.in_review

  async function onReviewNext() {
    if (claiming || inProgress) return
    setClaiming(true)
    try {
      await reviewNext()
    } finally {
      setClaiming(false)
    }
  }

  return (
    <aside className="sidebar">
      <div className="sb-brand">
        <div className="sb-mark">ULP</div>
        <div className="sb-brand-txt">
          <div className="wm">UsaLatinoPrime</div>
          <div className="sub">Revisión Legal</div>
        </div>
      </div>
      <nav className="sb-nav">
        {NAV.map(n => {
          const active = pathname === n.href
          return (
            <Link key={n.href} href={n.href} className={`nav-item ${active ? 'active' : ''}`}>
              <Icon name={n.icon} fill={active} />
              {n.label}
              {n.href === '/abogado/cola' && queueCount > 0 && (
                <span className="nav-badge badge-count" style={{ background: 'var(--blue)' }}>{queueCount}</span>
              )}
            </Link>
          )
        })}
      </nav>
      <div className="sb-foot">
        <button
          className="btn btn-primary btn-pill sb-cta"
          disabled={inProgress || claiming}
          onClick={onReviewNext}
          title={inProgress ? 'Termina el expediente en curso para continuar' : ''}
        >
          <Icon name="play_arrow" fill />
          {claiming ? 'Tomando…' : 'Revisar siguiente'}
        </button>
      </div>
    </aside>
  )
}

export function TopBar() {
  const router = useRouter()
  const { me } = useAbogado()
  const supabase = createClient()

  // Reloj solo en cliente: en SSR (Vercel corre en UTC) el saludo/fecha/tz no
  // coinciden con el navegador del abogado y rompen la hidratación.
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => { setNow(new Date()) }, [])

  const greet = now
    ? (now.getHours() < 12 ? 'Buenos días' : now.getHours() < 19 ? 'Buenas tardes' : 'Buenas noches')
    : 'Hola'
  const dateStr = now ? now.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }) : ''
  const tz = now ? (Intl.DateTimeFormat().resolvedOptions().timeZone?.split('/').pop()?.replace('_', ' ') || 'local') : '…'

  const name = me?.lawyer.name || ''
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(p => p.charAt(0).toUpperCase())
    .join('') || 'AB'

  async function logout() {
    await supabase.auth.signOut()
    router.push('/')
    router.refresh()
  }

  return (
    <header className="topbar">
      <div className="tb-greet">
        <div className="hi">{greet}{name ? `, ${name}` : ''}</div>
        <div className="date">{dateStr}</div>
      </div>
      <div className="tb-spacer" />
      {me?.in_review && (
        <button
          className="tb-inprog"
          onClick={() => router.push(`/abogado/revision/${me.in_review!.validation_id}`)}
          title="Volver al expediente en curso"
        >
          <span className="pulse" />1 expediente en curso — termínalo antes de tomar otro
        </button>
      )}
      <div className="chip"><Icon name="schedule" />Hora local: {tz}</div>
      <button className="icon-btn tooltip" data-tip="Cerrar sesión" onClick={logout}>
        <Icon name="logout" />
      </button>
      <div className="avatar" title={name}>{initials}</div>
    </header>
  )
}
