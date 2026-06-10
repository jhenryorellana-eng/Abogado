import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { createLogger } from '@/lib/logger'

const log = createLogger('cron-release-stale-locks')

/**
 * GET /api/cron/release-stale-locks  (Vercel Cron — ver vercel.json)
 * Vercel envía Authorization: Bearer ${CRON_SECRET} automáticamente.
 *
 * Barredor anti-zombi: libera locks vencidos → el expediente vuelve a la cola
 * conservando su enqueued_at (lugar FIFO).
 */
export async function GET(request: NextRequest) {
  const auth = request.headers.get('authorization')
  if (process.env.CRON_SECRET && auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse('Forbidden', { status: 403 })
  }

  const service = createServiceClient()
  const { data: released, error } = await service
    .from('legal_validations')
    .update({
      status: 'queued',
      locked_by: null,
      locked_at: null,
      lock_expires_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('status', 'in_review')
    .lt('lock_expires_at', new Date().toISOString())
    .select('id')

  if (error) {
    log.error('sweep failed', error)
    return NextResponse.json({ error: 'sweep failed' }, { status: 500 })
  }

  const count = released?.length ?? 0
  if (count > 0) log.info('stale locks released', { count })
  return NextResponse.json({ released: count })
}
