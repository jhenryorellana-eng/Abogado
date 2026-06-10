'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

function Icon({ name, style }: { name: string; style?: React.CSSProperties }) {
  return <span className="material-symbols-rounded" style={style}>{name}</span>
}

/** Login del abogado revisor — diseño navy del prototipo (01-login). */
export default function LoginPage() {
  const router = useRouter()
  const supabase = createClient()
  const [email, setEmail] = useState('')
  const [pwd, setPwd] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (loading) return
    setLoading(true)
    setError(null)
    const { error: authErr } = await supabase.auth.signInWithPassword({ email, password: pwd })
    if (authErr) {
      setError('Credenciales incorrectas. Verifica tu correo y contraseña.')
      setLoading(false)
      return
    }
    router.refresh()
    router.push('/abogado') // el middleware redirige a /admin si el rol es admin
  }

  return (
    <div className="abg" style={{ display: 'block', height: 'auto', background: 'transparent' }}>
      <div
        style={{
          position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'radial-gradient(120% 120% at 80% 0%, #013a76 0%, #002855 45%, #001b3d 100%)',
          padding: 24,
        }}
      >
        <div
          style={{
            position: 'absolute', inset: 0, opacity: .5, pointerEvents: 'none',
            backgroundImage: 'repeating-linear-gradient(120deg, rgba(255,255,255,.025) 0 1px, transparent 1px 34px)',
          }}
        />
        <div
          style={{
            position: 'absolute', top: -120, right: -80, width: 420, height: 420, borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(255,198,41,.18), transparent 65%)', pointerEvents: 'none',
          }}
        />
        <div className="slide-up" style={{ position: 'relative', width: '100%', maxWidth: 430 }}>
          <form
            className="card"
            onSubmit={onSubmit}
            style={{ borderRadius: 20, padding: '38px 38px 30px', boxShadow: '0 30px 80px rgba(0,0,0,.4)' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 26 }}>
              <div className="sb-mark" style={{ width: 46, height: 46, fontSize: 15 }}>ULP</div>
              <div>
                <div style={{ fontWeight: 900, fontSize: 21, color: '#002855', letterSpacing: '-.02em', lineHeight: 1 }}>
                  UsaLatinoPrime
                </div>
                <div style={{ fontWeight: 800, fontSize: 12.5, color: 'var(--blue)', textTransform: 'uppercase', letterSpacing: '.06em', marginTop: 4 }}>
                  Panel de Revisión Legal
                </div>
              </div>
            </div>
            <p className="muted" style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 24 }}>
              Acceso para abogados revisores.
            </p>

            <div style={{ marginBottom: 16 }}>
              <label className="field-label" htmlFor="email">Correo</label>
              <input
                id="email" className="input" type="email" autoComplete="email" required
                value={email} onChange={e => setEmail(e.target.value)}
              />
            </div>
            <div style={{ marginBottom: 8 }}>
              <label className="field-label" htmlFor="pwd">Contraseña</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="pwd" className="input" type={show ? 'text' : 'password'} autoComplete="current-password" required
                  value={pwd} onChange={e => setPwd(e.target.value)} style={{ paddingRight: 46 }}
                />
                <button
                  type="button" className="icon-btn" tabIndex={-1}
                  style={{ position: 'absolute', right: 5, top: 5, width: 38, height: 38, border: 'none', background: 'transparent' }}
                  onClick={() => setShow(s => !s)}
                  aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  <Icon name={show ? 'visibility_off' : 'visibility'} />
                </button>
              </div>
            </div>

            {error && (
              <div className="chip chip-red" style={{ height: 'auto', padding: '8px 12px', whiteSpace: 'normal', marginBottom: 12 }}>
                <Icon name="error" style={{ fontSize: 17 }} />{error}
              </div>
            )}

            <button className="btn btn-primary btn-pill btn-lg" type="submit" disabled={loading} style={{ width: '100%', marginTop: 10 }}>
              {loading ? 'Ingresando…' : 'Iniciar sesión'}
            </button>
            <hr className="divider" style={{ margin: '22px 0 16px' }} />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: 'var(--text-3)', fontSize: 13, fontWeight: 700 }}>
              <Icon name="lock" style={{ fontSize: 18 }} />Acceso seguro y cifrado.
            </div>
          </form>
          <p style={{ textAlign: 'center', color: 'rgba(255,255,255,.6)', fontSize: 12.5, fontWeight: 600, marginTop: 22, lineHeight: 1.5 }}>
            Validación de cumplimiento documental.<br />No constituye representación legal.
          </p>
        </div>
      </div>
    </div>
  )
}
