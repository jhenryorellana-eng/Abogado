# Siembra 3 casos demo en PRODUCCIÓN (abogados.usalatinoprime.com) para prueba manual:
#   101 VERDE  (visa juvenil, review provista, score 92)  → flujo "Validar"
#   102 ÁMBAR  (renuncia, review provista, score 76)      → revisar con cuidado
#   103 ROJO   (asilo, review provista, score 54, crítico) → flujo "Marcar correcciones"
# Limpieza posterior: node scripts/qa-cleanup.mjs (borra todo lo que empiece con test-case-flow-)
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$envFile = Get-Content (Join-Path $root '.env.local') -Raw
if ($envFile -match 'INTEGRATION_API_KEY=(\S+)') { $apiKey = $Matches[1] } else { throw 'sin api key' }
$base = 'https://abogados.usalatinoprime.com/api/integration/validations'
$headers = @{ 'x-api-key' = $apiKey; 'Content-Type' = 'application/json; charset=utf-8' }

function Send-Validation($payload, $label) {
  try {
    # Body en bytes UTF-8 explícitos: PS 5.1 codifica strings como Latin-1 y rompe el JSON
    $bytes = [System.Text.Encoding]::UTF8.GetBytes(($payload | ConvertTo-Json -Depth 8))
    $res = Invoke-WebRequest -Uri $base -Method Post -Headers $headers -Body $bytes -UseBasicParsing
    Write-Output ("{0} -> HTTP {1} : {2}" -f $label, $res.StatusCode, $res.Content)
  } catch {
    $body = ''
    if ($_.Exception.Response) {
      $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
      $body = $reader.ReadToEnd()
    }
    Write-Output ("{0} -> HTTP {1} : {2}" -f $label, $_.Exception.Response.StatusCode.value__, $body)
  }
}

# ---------- 101 · VERDE · Visa Juvenil (SIJS) ----------
$docSijs = @"
DECLARATION OF GUARDIAN IN SUPPORT OF SIJS PETITION

I, Rosa Amelia Fuentes, residing at 2847 SW 8th Street, Miami, FL 33135, declare under penalty of perjury under the laws of the United States that the following is true and correct.

1. I am the maternal aunt and court-appointed guardian of the minor child, K.M.F., born on July 22, 2010, in Tegucigalpa, Honduras.

2. The minor entered the United States on or about March 15, 2024, near Eagle Pass, Texas, after fleeing recruitment threats from the MS-13 gang directed at him when he was 13 years old.

3. The minor's father abandoned the family in 2015 and his whereabouts remain unknown. The minor's mother passed away on November 3, 2023, in Tegucigalpa.

4. On February 6, 2026, the Circuit Court of Miami-Dade County, Juvenile Division (Case No. 2026-000412-FC-04), issued an order appointing me as guardian and finding that reunification with the parents is not viable due to abandonment and death, and that it is not in the minor's best interest to return to Honduras.

5. The minor is currently enrolled in the 9th grade at Miami Senior High School, where he was matriculated on April 2, 2024, and receives counseling services twice per month.

I declare under penalty of perjury that the foregoing is true and correct. Executed on June 8, 2026, in Miami, Florida.

Rosa Amelia Fuentes
"@
$verde = @{
  external_case_id = 'test-case-flow-demo-101'
  source = 'henryflow'
  case_number = 'ULP-DEMO-0101'
  service_slug = 'visa-juvenil'
  service_name = 'Visa Juvenil (SIJS)'
  client_label = 'K. Fuentes (menor) — tutora R. Fuentes'
  documents = @(@{ name = 'Declaración de la tutora (EN)'; kind = 'declaration'; content = $docSijs })
  review = @{
    score = 92; ready_to_file = $true
    summary = 'Declaración sólida y completa: orden judicial citada con número de caso, fechas consistentes, narrativa de abandono y fallecimiento bien documentada, mejor interés del menor abordado.'
    findings = @(@{ severity = 'suggestion'; category = 'supporting_evidence'; location = 'Párrafo 5'; description = 'La matrícula escolar se menciona pero no se adjunta constancia.'; recommendation = 'Adjuntar carta de matrícula de Miami Senior High School si está disponible.' })
    strengths = @('Orden de la corte juvenil con número de caso y fecha exacta.', 'Cadena de custodia del menor clara (abandono 2015 + fallecimiento 2023).', 'Firmada bajo pena de perjurio con fecha y lugar.')
    playbook_name = 'Visa Juvenil (SIJS)'
    reviewer_model = 'claude-opus-4-7'
  }
  callback_url = $null
}
Send-Validation $verde '101 VERDE (SIJS)'

# ---------- 102 · ÁMBAR · Renuncia (waiver) ----------
$docWaiver = @"
DECLARATION IN SUPPORT OF I-601A PROVISIONAL WAIVER — EXTREME HARDSHIP

I, Carmen Lucía Beltrán, U.S. citizen, declare under penalty of perjury that the following is true and correct.

1. I am the spouse of the applicant, Jorge Andrés Beltrán, a citizen of Colombia. We married on September 12, 2019, in Orlando, Florida.

2. I suffer from type 2 diabetes and chronic hypertension, and my husband is my primary caregiver. He drives me to my medical appointments and manages my medication schedule.

3. If my husband were required to remain in Colombia, I would face extreme financial hardship. He contributes approximately 60% of our household income working as an HVAC technician.

4. We have two U.S. citizen children, ages 4 and 7. Relocating to Colombia would interrupt their schooling and separate them from my extended family support network.

5. I am unable to relocate to Colombia due to my ongoing medical treatment.

I declare under penalty of perjury that the foregoing is true and correct.

Carmen Lucía Beltrán
"@
$ambar = @{
  external_case_id = 'test-case-flow-demo-102'
  source = 'henryflow'
  case_number = 'ULP-DEMO-0102'
  service_slug = 'renuncia'
  service_name = 'Renuncia (I-601A)'
  client_label = 'J. Beltrán — cónyuge C. Beltrán'
  documents = @(@{ name = 'Declaración de extreme hardship (EN)'; kind = 'declaration'; content = $docWaiver })
  review = @{
    score = 76; ready_to_file = $false
    summary = 'Base de hardship razonable (salud + económico + hijos ciudadanos) pero la evidencia médica y financiera se afirma sin documentos de soporte citados, y falta la fecha de ejecución de la declaración.'
    findings = @(
      @{ severity = 'moderate'; category = 'missing_evidence'; location = 'Párrafos 2 y 3'; description = 'Se afirman condiciones médicas y porcentaje de ingreso sin citar récords médicos ni declaraciones de impuestos.'; recommendation = 'Citar y adjuntar récords médicos recientes y los W-2/tax returns que sustenten el 60%.' },
      @{ severity = 'moderate'; category = 'execution_defect'; location = 'Cierre'; description = 'La declaración no indica fecha ni lugar de ejecución.'; recommendation = 'Añadir "Executed on [fecha], in [ciudad, estado]" antes de la firma.' }
    )
    strengths = @('Teoría de hardship clara y múltiple (salud, económica, hijos).', 'Relación matrimonial con fecha y lugar verificables.')
    playbook_name = 'Renuncia / waivers'
    reviewer_model = 'claude-opus-4-7'
  }
  callback_url = $null
}
Send-Validation $ambar '102 ÁMBAR (Renuncia)'

# ---------- 103 · ROJO · Asilo político ----------
$docAsilo = @"
PERSONAL DECLARATION IN SUPPORT OF ASYLUM APPLICATION

I, Miguel Ángel Torres, declare the following.

1. I am a citizen of Venezuela. I entered the United States on [FECHA_DE_ENTRADA] through [PUERTO_DE_ENTRADA].

2. I fear persecution in my country because of my political opinions. I participated in protests and the government considers me an enemy.

3. If I return to Venezuela, I believe something bad will happen to me because the situation is very dangerous for people like me.

4. I request that my asylum application be granted.

Miguel Ángel Torres
"@
$rojo = @{
  external_case_id = 'test-case-flow-demo-103'
  source = 'henryflow'
  case_number = 'ULP-DEMO-0103'
  service_slug = 'asilo-politico'
  service_name = 'Asilo Político'
  client_label = 'M. Torres'
  documents = @(@{ name = 'Declaración personal (EN)'; kind = 'declaration'; content = $docAsilo })
  review = @{
    score = 54; ready_to_file = $false
    summary = 'NO presentable: placeholders sin resolver en datos esenciales y narrativa de persecución completamente genérica, sin incidentes, fechas, lugares ni nexo con un motivo protegido desarrollado.'
    findings = @(
      @{ severity = 'critical'; category = 'placeholder_unresolved'; location = 'Párrafo 1'; description = 'Los marcadores [FECHA_DE_ENTRADA] y [PUERTO_DE_ENTRADA] siguen sin resolver.'; recommendation = 'Reemplazar por la fecha y puerto de entrada reales verificados con el I-94.' },
      @{ severity = 'critical'; category = 'weak_narrative'; location = 'Párrafos 2-3'; description = 'No hay un solo incidente concreto de persecución: sin fechas, lugares, actores ni daño sufrido.'; recommendation = 'Desarrollar cronología de incidentes específicos (qué pasó, cuándo, dónde, quién) y el nexo político.' },
      @{ severity = 'moderate'; category = 'execution_defect'; location = 'Cierre'; description = 'Falta la cláusula de pena de perjurio y la fecha de ejecución.'; recommendation = 'Añadir la cláusula 28 U.S.C. § 1746 y fecha/lugar.' }
    )
    strengths = @('Identifica un motivo protegido (opinión política) como base del temor.')
    playbook_name = 'Asilo afirmativo'
    reviewer_model = 'claude-opus-4-7'
  }
  callback_url = $null
}
Send-Validation $rojo '103 ROJO (Asilo)'

exit 0

# ---------- 104 · SIN REVIEW · dispara la IA real (desactivado para la demo de 3 casos) ----------
$docIa = @"
DECLARATION OF GUARDIAN IN SUPPORT OF SIJS PETITION

I, Pedro Joaquín Salas, declare under penalty of perjury that the following is true and correct.

1. I am the uncle and guardian of the minor child, D.S.R., born on January 30, 2012, in San Salvador, El Salvador.

2. The minor came to the United States in 2024 because his parents could not take care of him. His father left when he was a baby and his mother has health problems.

3. A court in Texas gave me guardianship of the minor in 2025.

4. The minor lives with me in Houston and goes to school.

I declare under penalty of perjury that the foregoing is true and correct. Executed on June 9, 2026, in Houston, Texas.

Pedro Joaquín Salas
"@
$ia = @{
  external_case_id = 'test-case-flow-demo-104'
  source = 'henryflow'
  case_number = 'ULP-DEMO-0104'
  service_slug = 'visa-juvenil'
  service_name = 'Visa Juvenil (SIJS)'
  client_label = 'D. Salas (menor) — tutor P. Salas'
  documents = @(@{ name = 'Declaración del tutor (EN)'; kind = 'declaration'; content = $docIa })
  review = $null
  callback_url = $null
}
Send-Validation $ia '104 SIN REVIEW (IA real)'
