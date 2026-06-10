'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Icon } from '@/app/abogado/_components/ui'

const NAV = [
  { href: '/admin', label: 'Cola global', icon: 'inbox' },
  { href: '/admin/revisores', label: 'Revisores', icon: 'groups' },
  { href: '/admin/pagos', label: 'Pagos', icon: 'payments' },
  { href: '/admin/ajustes', label: 'Ajustes', icon: 'settings' },
]

/** Supervisión de Henry — mismo design system que el panel del abogado. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()
  const [name, setName] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) return
      const { data } = await supabase
        .from('profiles')
        .select('first_name, last_name')
        .eq('id', user.id)
        .single()
      if (!cancelled && data) {
        setName([data.first_name, data.last_name].filter(Boolean).join(' '))
      }
    }
    void load()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function logout() {
    await supabase.auth.signOut()
    router.push('/')
    router.refresh()
  }

  const initials = name.split(' ').filter(Boolean).slice(0, 2).map(p => p.charAt(0).toUpperCase()).join('') || 'HV'

  return (
    <div className="abg">
      <aside className="sidebar">
        <div className="sb-brand">
          <div className="sb-mark">ULP</div>
          <div className="sb-brand-txt">
            <div className="wm">UsaLatinoPrime</div>
            <div className="sub">Supervisión Premium</div>
          </div>
        </div>
        <nav className="sb-nav">
          {NAV.map(n => {
            const active = pathname === n.href
            return (
              <Link key={n.href} href={n.href} className={`nav-item ${active ? 'active' : ''}`}>
                <Icon name={n.icon} fill={active} />
                {n.label}
              </Link>
            )
          })}
        </nav>
        <div className="sb-foot">
          <div className="muted-3" style={{ fontSize: 12, fontWeight: 700, textAlign: 'center' }}>
            Validación de cumplimiento — no representación legal
          </div>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="tb-greet">
            <div className="hi">Supervisión del servicio Premium</div>
            <div className="date">{name || 'Administrador'}</div>
          </div>
          <div className="tb-spacer" />
          <button className="icon-btn tooltip" data-tip="Cerrar sesión" onClick={logout}>
            <Icon name="logout" />
          </button>
          <div className="avatar" title={name}>{initials}</div>
        </header>
        <div className="content">{children}</div>
      </div>
    </div>
  )
}
