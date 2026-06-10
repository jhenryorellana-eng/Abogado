import { createServiceClient } from '@/lib/supabase/service'
import type { ValidationSettings } from '@/types/db'

type Service = ReturnType<typeof createServiceClient>

export async function getSettings(service: Service): Promise<ValidationSettings> {
  const { data } = await service
    .from('legal_validation_settings')
    .select('*')
    .eq('id', true)
    .single()
  if (data) return data as ValidationSettings
  // Espejo de los defaults de la migración (por si el singleton no existe)
  return {
    id: true,
    tariff_per_review: 90,
    pay_corrections: true,
    batch_size: 100,
    auto_trigger_ai: true,
    green_min_score: 85,
    amber_min_score: 70,
    lock_ttl_minutes: 30,
    premium_price: 550,
    normal_price: 350,
    updated_at: new Date().toISOString(),
    updated_by: null,
  }
}
