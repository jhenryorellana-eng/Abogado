'use client'

import { useCallback, useEffect, useState } from 'react'
import { Icon, VerdictChip } from '@/app/abogado/_components/ui'
import type { ValidationVerdict } from '@/types/db'

interface PayoutRow {
  payout_id: string
  case_number: string | null
  reviewer_id: string
  reviewer_name: string | null
  amount: number
  verdict: ValidationVerdict
  status: 'pending' | 'paid'
  paid_at: string | null
  created_at: string
}

export default function AdminPagosPage() {
  const [items, setItems] = useState<PayoutRow[]>([])
  const [selected, setSelected] = useState<Record<string, boolean>>({})
  const [method, setMethod] = useState('zelle')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/payouts')
      if (res.ok) setItems((await res.json()).items || [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const pending = items.filter(p => p.status === 'pending')
  const chosen = pending.filter(p => selected[p.payout_id])
  const total = chosen.reduce((a, p) => a + p.amount, 0)
  const pendingTotal = pending.reduce((a, p) => a + p.amount, 0)

  async function markPaid() {
    if (chosen.length === 0 || busy) return
    setBusy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/payouts/mark-paid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payout_ids: chosen.map(p => p.payout_id), method }),
      })
      const data = await res.json().catch(() => null)
      if (res.ok) {
        setNotice(`${data?.paid ?? chosen.length} pago(s) liquidado(s) — $${total}`)
        setSelected({})
        void load()
      } else {
        setNotice(data?.error || 'No se pudo liquidar')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="content-narrow fade-in">
      <div className="page-head">
        <div>
          <h1>Pagos a revisores</h1>
          <div className="sub">Costo fijo por revisión efectuada — pendiente: ${pendingTotal}.</div>
        </div>
        <div className="ph-right">
          <select className="input" style={{ height: 40, width: 'auto', fontWeight: 700 }} value={method} onChange={e => setMethod(e.target.value)}>
            <option value="zelle">Zelle</option>
            <option value="transferencia">Transferencia</option>
            <option value="cheque">Cheque</option>
            <option value="manual">Otro</option>
          </select>
          <button className="btn btn-green btn-pill" disabled={chosen.length === 0 || busy} onClick={markPaid}>
            <Icon name="paid" />{busy ? 'Liquidando…' : `Marcar pagado (${chosen.length} · $${total})`}
          </button>
        </div>
      </div>

      {notice && (
        <div className="chip chip-green" style={{ height: 'auto', padding: '10px 14px', whiteSpace: 'normal', marginBottom: 16 }}>
          <Icon name="check_circle" style={{ fontSize: 18 }} />{notice}
        </div>
      )}

      <div className="card" style={{ overflow: 'hidden' }}>
        <table className="tbl">
          <thead>
            <tr><th style={{ width: 40 }}></th><th>Abogado</th><th>Expediente</th><th>Veredicto</th><th>Monto</th><th>Estado</th></tr>
          </thead>
          <tbody>
            {items.map(p => (
              <tr key={p.payout_id}>
                <td>
                  {p.status === 'pending' && (
                    <input
                      type="checkbox" className="checkbox" style={{ width: 18, height: 18 }}
                      checked={!!selected[p.payout_id]}
                      onChange={e => setSelected(s => ({ ...s, [p.payout_id]: e.target.checked }))}
                    />
                  )}
                </td>
                <td style={{ fontWeight: 700 }}>{p.reviewer_name || '—'}</td>
                <td><span className="case-no" style={{ fontSize: 13 }}>{p.case_number || '—'}</span></td>
                <td><VerdictChip v={p.verdict} /></td>
                <td className="tnum" style={{ fontWeight: 900, color: 'var(--gold-deep)' }}>${p.amount}</td>
                <td>
                  {p.status === 'paid'
                    ? <span className="chip chip-green" style={{ height: 26, fontSize: 12 }}>
                        Pagado{p.paid_at ? ` · ${new Date(p.paid_at).toLocaleDateString('es-ES')}` : ''}
                      </span>
                    : <span className="chip" style={{ height: 26, fontSize: 12 }}>Pendiente</span>}
                </td>
              </tr>
            ))}
            {!loading && items.length === 0 && (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '50px 0' }}>
                  <Icon name="payments" style={{ fontSize: 46, color: 'var(--text-3)' }} />
                  <div style={{ fontWeight: 800, fontSize: 16, marginTop: 8 }}>Sin pagos registrados</div>
                  <div className="muted" style={{ fontSize: 13.5 }}>Se generan automáticamente con cada revisión efectuada.</div>
                </td>
              </tr>
            )}
            {loading && (
              <tr><td colSpan={6} style={{ textAlign: 'center', padding: '40px 0' }}>
                <span className="muted-3" style={{ fontWeight: 700 }}>Cargando…</span>
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
