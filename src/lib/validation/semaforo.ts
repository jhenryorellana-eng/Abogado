import type { Semaforo } from '@/types/db'

/**
 * Deriva el color del semáforo desde la pre-revisión IA. ÚNICA fuente de
 * verdad del mapeo:
 * - rojo:  score < amber_min_score o ≥1 hallazgo critical → requiere foco
 * - verde: ready_to_file (score ≥ green_min_score, 0 críticos) → revisión rápida
 * - ámbar: el resto → verificar con cuidado
 */
export function deriveSemaforo(
  review: { score: number; ready_to_file: boolean; findings: Array<{ severity: string }> },
  settings: { green_min_score: number; amber_min_score: number },
): Semaforo {
  const hasCritical = review.findings.some(f => f.severity === 'critical')
  if (hasCritical || review.score < settings.amber_min_score) return 'red'
  if (review.ready_to_file && review.score >= settings.green_min_score) return 'green'
  return 'amber'
}
