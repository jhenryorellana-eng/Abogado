# Diagnóstico: reproduce el 400 del seed-demo y muestra el cuerpo del error.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$envFile = Get-Content (Join-Path $root '.env.local') -Raw
if ($envFile -match 'INTEGRATION_API_KEY=(\S+)') { $apiKey = $Matches[1] } else { throw 'sin api key' }

$payload = @{
  external_case_id = 'test-case-flow-demo-diag'
  source = 'henryflow'
  case_number = 'ULP-DEMO-DIAG'
  service_slug = 'visa-juvenil'
  service_name = 'Visa Juvenil (SIJS)'
  client_label = 'Diag'
  documents = @(@{ name = 'Declaración de la tutora (EN)'; kind = 'declaration'; content = 'Texto con acentos: declaración, pérdida, niño.' })
  review = $null
  callback_url = $null
} | ConvertTo-Json -Depth 8

try {
  $res = Invoke-WebRequest -Uri 'https://abogados.usalatinoprime.com/api/integration/validations' -Method Post `
    -Headers @{ 'x-api-key' = $apiKey; 'Content-Type' = 'application/json' } -Body $payload -UseBasicParsing
  Write-Output "OK: HTTP $($res.StatusCode) : $($res.Content)"
} catch {
  $stream = $_.Exception.Response.GetResponseStream()
  $reader = New-Object System.IO.StreamReader($stream)
  Write-Output "HTTP $($_.Exception.Response.StatusCode.value__) BODY: $($reader.ReadToEnd())"
}
