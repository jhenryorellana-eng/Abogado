import { randomBytes } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { ensureAdmin } from '@/lib/validation/auth'
import { sendEmail } from '@/lib/email/send'
import { createLogger } from '@/lib/logger'

const log = createLogger('admin-lawyers-invite')

function tempPassword(): string {
  return `ULP-${randomBytes(9).toString('base64url')}`
}

/**
 * POST /api/admin/lawyers/invite · { email, name, bar_number?, bar_state? }
 * Alta de abogado revisor: crea el usuario auth (el trigger crea el profile
 * con role del metadata), registra lawyer_profiles y envía credenciales.
 */
export async function POST(request: NextRequest) {
  const { service, userId } = await ensureAdmin()
  if (!service || !userId) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })

  let body: { email?: unknown; name?: unknown; bar_number?: unknown; bar_state?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Body inválido' }, { status: 400 })
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Email inválido' }, { status: 400 })
  }
  if (!name) {
    return NextResponse.json({ error: 'El nombre es obligatorio' }, { status: 400 })
  }
  const barNumber = typeof body.bar_number === 'string' && body.bar_number.trim() ? body.bar_number.trim() : null
  const barState = typeof body.bar_state === 'string' && body.bar_state.trim() ? body.bar_state.trim() : null

  const nameParts = name.split(/\s+/)
  const firstName = nameParts[0]
  const lastName = nameParts.slice(1).join(' ') || null

  try {
    const password = tempPassword()
    const { data: created, error: createErr } = await service.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      // El trigger handle_new_user lee estos campos para crear el profile
      user_metadata: { first_name: firstName, last_name: lastName, role: 'abogado' },
    })

    if (createErr || !created?.user) {
      const msg = createErr?.message || ''
      if (/already|exists|registered/i.test(msg)) {
        return NextResponse.json({ error: 'Ya existe un usuario con ese email' }, { status: 409 })
      }
      log.error('createUser failed', createErr)
      return NextResponse.json({ error: 'No se pudo crear el usuario' }, { status: 500 })
    }

    const lawyerId = created.user.id

    // Refuerzo idempotente por si el trigger no corrió
    const { error: profileErr } = await service
      .from('profiles')
      .upsert(
        { id: lawyerId, email, first_name: firstName, last_name: lastName, role: 'abogado' },
        { onConflict: 'id' },
      )
    if (profileErr) log.error('profile upsert failed', profileErr)

    const { error: lpErr } = await service
      .from('lawyer_profiles')
      .upsert({ id: lawyerId, bar_number: barNumber, bar_state: barState, is_active: true }, { onConflict: 'id' })
    if (lpErr) log.error('lawyer_profiles upsert failed', lpErr)

    const proto = request.headers.get('x-forwarded-proto') ?? 'https'
    const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
    const loginUrl = `${proto}://${host}/`

    const emailSent = await sendEmail({
      to: email,
      subject: 'Acceso al Panel de Revisión Legal — UsaLatinoPrime',
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #002855;">UsaLatinoPrime · Revisión Legal</h2>
          <p>Hola ${firstName},</p>
          <p>Fuiste dado de alta como <b>abogado revisor</b>. Tu trabajo consiste en una
          <b>validación de cumplimiento documental</b>: confirmar que los expedientes cumplen
          estándares antes de entregarse al cliente. No constituye representación legal ante la
          corte ni firma de solicitudes.</p>
          <p>Tus credenciales de acceso:</p>
          <ul>
            <li><b>Portal:</b> <a href="${loginUrl}">${loginUrl}</a></li>
            <li><b>Email:</b> ${email}</li>
            <li><b>Contraseña temporal:</b> <code>${password}</code></li>
          </ul>
          <p>Te recomendamos cambiar la contraseña al ingresar.</p>
          <p style="color: #4C5E78; font-size: 13px;">Pago por revisión efectuada según la tarifa
          vigente del lote. Cualquier duda, responde a este correo.</p>
        </div>
      `,
    })

    log.info('lawyer invited', { lawyerId, email, emailSent: !!emailSent, by: userId })
    return NextResponse.json({
      lawyer_id: lawyerId,
      email_sent: !!emailSent,
      ...(emailSent ? {} : { temp_password: password }),
    })
  } catch (err) {
    log.error('invite failed', err)
    return NextResponse.json({ error: 'No se pudo invitar al abogado' }, { status: 500 })
  }
}
