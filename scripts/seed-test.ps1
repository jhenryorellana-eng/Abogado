# Test interno de la API de integración: siembra 3 expedientes de prueba.
#  1. Verde con review provista (sin costo IA)
#  2. Rojo con review provista (crítico)
#  3. SIN review → dispara la pre-revisión IA propia (1 llamada a Claude)
# También prueba la idempotencia (re-POST del caso 1).
$ErrorActionPreference = 'Stop'

$envFile = Get-Content "E:\Plataforma abogado\abogados-app\.env.local" -Raw
if ($envFile -match 'INTEGRATION_API_KEY=(\S+)') { $apiKey = $Matches[1] } else { throw 'sin api key' }
$base = 'http://localhost:3003/api/integration/validations'
$headers = @{ 'x-api-key' = $apiKey; 'Content-Type' = 'application/json' }

function Send-Validation($payload, $label) {
  try {
    $res = Invoke-WebRequest -Uri $base -Method Post -Headers $headers -Body ($payload | ConvertTo-Json -Depth 8)
    Write-Output ("{0} -> HTTP {1} : {2}" -f $label, $res.StatusCode, $res.Content)
  } catch {
    $code = $_.Exception.Response.StatusCode.value__
    Write-Output ("{0} -> HTTP {1} : {2}" -f $label, $code, $_.ErrorDetails.Message)
  }
}

$docGuardian = @"
DECLARATION OF GUARDIAN IN SUPPORT OF SIJS PETITION

I, Maria Elena Vasquez, declare under penalty of perjury under the laws of the United States that the following is true and correct.

I am the maternal aunt and court-appointed guardian of the minor child, J.V., born on March 14, 2009, in San Pedro Sula, Honduras.

The minor entered the United States on or about June 2, 2023, near Hidalgo, Texas, after fleeing gang violence.

On August 9, 2024, the Juvenile Court of Miami-Dade County issued an order finding that reunification with the parents is not viable due to abandonment.

I declare under penalty of perjury that the foregoing is true and correct.
"@

# 1. Verde con review provista
$green = @{
  external_case_id = 'test-case-green-001'
  source = 'henryflow'
  case_number = 'ULP-TEST-0001'
  service_slug = 'visa-juvenil'
  service_name = 'Visa Juvenil (SIJS)'
  client_label = 'J. Vasquez'
  documents = @(@{ name = 'Declaracion del tutor (EN)'; kind = 'declaration'; content = $docGuardian })
  review = @{
    score = 93; ready_to_file = $true
    summary = 'Declaracion consistente y bien estructurada. La evidencia de soporte esta completa.'
    findings = @(@{ severity = 'suggestion'; category = 'narrative_strength'; location = 'Declaracion del tutor - parrafo 4'; description = 'La narrativa escolar podria reforzarse con la fecha de matricula.'; recommendation = 'Anadir la fecha exacta de matricula escolar.' })
    strengths = @('Orden de la corte juvenil adjunta y reciente.', 'Firmada bajo pena de perjurio.')
    playbook_name = 'Visa Juvenil (SIJS)'
    reviewer_model = 'claude-opus-4-7'
  }
  callback_url = $null
}
Send-Validation $green 'CASO VERDE'

# 1b. Idempotencia
Send-Validation $green 'IDEMPOTENCIA (re-POST verde)'

# 2. Rojo con critico
$red = @{
  external_case_id = 'test-case-red-002'
  source = 'henryflow'
  case_number = 'ULP-TEST-0002'
  service_slug = 'asilo-politico'
  service_name = 'Asilo Politico'
  client_label = 'A. Morales'
  documents = @(@{ name = 'Declaracion personal (EN)'; kind = 'declaration'; content = "I, A.M., declare the following. I entered the US on [ENTRY_DATE_PLACEHOLDER]. I fear persecution in my country." })
  review = @{
    score = 58; ready_to_file = $false
    summary = 'Requiere correcciones antes de validar: marcador sin resolver y narrativa generica.'
    findings = @(
      @{ severity = 'critical'; category = 'placeholder_unresolved'; location = 'Declaracion personal - parrafo 1'; description = 'Contiene el marcador [ENTRY_DATE_PLACEHOLDER] sin resolver.'; recommendation = 'Reemplazar por la fecha real verificada.' },
      @{ severity = 'moderate'; category = 'weak_narrative'; location = 'Declaracion personal - general'; description = 'La narrativa de persecucion es generica, sin fechas ni lugares.'; recommendation = 'Anadir incidentes concretos con fecha y lugar.' }
    )
    strengths = @('Declaracion firmada.')
    playbook_name = 'Asilo afirmativo'
    reviewer_model = 'claude-opus-4-7'
  }
  callback_url = $null
}
Send-Validation $red 'CASO ROJO'

# 3. SIN review -> pre-revision IA propia
$noReview = @{
  external_case_id = 'test-case-ai-003'
  source = 'henryflow'
  case_number = 'ULP-TEST-0003'
  service_slug = 'visa-juvenil'
  service_name = 'Visa Juvenil (SIJS)'
  client_label = 'L. Castro'
  documents = @(@{ name = 'Declaracion del tutor (EN)'; kind = 'declaration'; content = $docGuardian })
  review = $null
  callback_url = $null
}
Send-Validation $noReview 'CASO SIN REVIEW (IA propia)'

# 4. API key invalida -> 401
try {
  Invoke-WebRequest -Uri $base -Method Post -Headers @{ 'x-api-key' = 'mala'; 'Content-Type' = 'application/json' } -Body '{}' | Out-Null
  Write-Output 'KEY INVALIDA -> ERROR: no rechazo'
} catch {
  Write-Output ("KEY INVALIDA -> HTTP {0} (esperado 401)" -f $_.Exception.Response.StatusCode.value__)
}
