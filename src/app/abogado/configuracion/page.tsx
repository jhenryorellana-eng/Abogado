'use client'

import { Icon } from '../_components/ui'
import { useAbogado } from '../_components/abogado-context'

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!on)}
      style={{
        width: 50, height: 28, borderRadius: 999, border: 'none',
        background: on ? 'var(--blue)' : 'var(--border)', position: 'relative', transition: 'background .15s',
      }}
      aria-pressed={on}
    >
      <span style={{
        position: 'absolute', top: 3, left: on ? 25 : 3, width: 22, height: 22, borderRadius: '50%',
        background: '#fff', transition: 'left .18s', boxShadow: '0 1px 3px rgba(0,0,0,.3)',
      }} />
    </button>
  )
}

function SettingRow({ icon, title, desc, children, last }: {
  icon: string
  title: string
  desc: string
  children: React.ReactNode
  last?: boolean
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 0', borderBottom: last ? 'none' : '1px solid var(--border-soft)' }}>
      <span style={{ width: 38, height: 38, borderRadius: 11, background: 'var(--bg)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} style={{ color: 'var(--text-2)' }} />
      </span>
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 800, fontSize: 14.5 }}>{title}</div>
        <div className="muted-3" style={{ fontSize: 12.5, fontWeight: 600 }}>{desc}</div>
      </div>
      {children}
    </div>
  )
}

export default function ConfiguracionPage() {
  const { me, dark, setDark } = useAbogado()
  const name = me?.lawyer.name || 'Abogado revisor'
  const initials = name.split(' ').filter(Boolean).slice(0, 2).map(p => p.charAt(0).toUpperCase()).join('') || 'AB'

  return (
    <div className="content-narrow fade-in" style={{ maxWidth: 760 }}>
      <div className="page-head">
        <div>
          <h1>Configuración</h1>
          <div className="sub">Perfil y apariencia.</div>
        </div>
      </div>
      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="section-title" style={{ marginBottom: 16 }}>Perfil</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div className="avatar" style={{ width: 58, height: 58, fontSize: 22 }}>{initials}</div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 16 }}>{name}</div>
            <div className="muted" style={{ fontSize: 13.5, fontWeight: 600 }}>Abogado revisor · Validación de cumplimiento</div>
          </div>
        </div>
      </div>
      <div className="card card-pad">
        <div className="section-title" style={{ marginBottom: 16 }}>Apariencia e idioma</div>
        <SettingRow icon="dark_mode" title="Modo oscuro" desc="Para sesiones largas de revisión.">
          <Toggle on={dark} onChange={setDark} />
        </SettingRow>
        <SettingRow icon="translate" title="Idioma" desc="Idioma del panel." last>
          <span className="chip">Español</span>
        </SettingRow>
      </div>
    </div>
  )
}
