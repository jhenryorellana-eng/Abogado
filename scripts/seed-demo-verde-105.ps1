# Siembra 1 caso demo VERDE adicional (asilo político bien preparado, score 91).
# Limpieza posterior: node scripts/qa-cleanup.mjs
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$envFile = Get-Content (Join-Path $root '.env.local') -Raw
if ($envFile -match 'INTEGRATION_API_KEY=(\S+)') { $apiKey = $Matches[1] } else { throw 'sin api key' }
$base = 'https://abogados.usalatinoprime.com/api/integration/validations'
$headers = @{ 'x-api-key' = $apiKey; 'Content-Type' = 'application/json; charset=utf-8' }

$doc = @"
PERSONAL DECLARATION IN SUPPORT OF ASYLUM APPLICATION

I, Daniela Sofía Mendoza, declare under penalty of perjury pursuant to 28 U.S.C. § 1746 that the following is true and correct.

1. I am a citizen of Nicaragua, born on April 17, 1995, in Masaya. I entered the United States on August 21, 2024, at the San Ysidro Port of Entry, where I presented myself to immigration officers and expressed my fear of returning to Nicaragua.

2. From 2021 to 2024, I worked as a community organizer for the civic movement "Juventud por Masaya," documenting irregularities in local elections and organizing peaceful assemblies.

3. On November 12, 2023, after publishing a report on the misuse of municipal funds, two members of the Sandinista Youth intercepted me outside my home on Calle El Calvario, Masaya. They showed me a list with my name marked, told me I was "identified as a traitor," and struck me in the face, fracturing my nose. I was treated at Hospital Humberto Alvarado (medical record attached as Exhibit C).

4. On January 9, 2024, the police raided the movement's office and detained three of my colleagues. Officer Ramón Gutiérrez told my colleague, in my presence, that I was "next on the list." That night, patrol vehicles circled my home three times.

5. On February 2, 2024, I received a summons from the Masaya police station (Exhibit D). My attorney advised me not to appear, as two summoned activists from our movement, Carlos Espinoza and María Téllez, had been imprisoned without trial since December 2023 (their cases are documented by the CENIDH report attached as Exhibit E).

6. I fled to Costa Rica on February 18, 2024, and later traveled north, entering the United States as described above. My persecution is on account of my political opinion, expressed publicly through my civic work, and the Nicaraguan government is the agent of persecution, making internal relocation impossible.

I declare under penalty of perjury that the foregoing is true and correct. Executed on June 5, 2026, in Miami, Florida.

Daniela Sofía Mendoza
"@

$verde = @{
  external_case_id = 'test-case-flow-demo-105'
  source = 'henryflow'
  case_number = 'ULP-DEMO-0105'
  service_slug = 'asilo-politico'
  service_name = 'Asilo Político'
  client_label = 'D. Mendoza'
  documents = @(@{ name = 'Declaración personal (EN)'; kind = 'declaration'; content = $doc })
  review = @{
    score = 91; ready_to_file = $true
    summary = 'Declaración de asilo sólida: incidentes concretos con fechas, lugares y actores identificados, nexo político explícito, evidencia corroborante citada (récord médico, citación policial, informe CENIDH) y cláusula 1746 con fecha de ejecución.'
    findings = @(@{ severity = 'suggestion'; category = 'supporting_evidence'; location = 'Párrafo 6'; description = 'La imposibilidad de reubicación interna se afirma correctamente pero podría reforzarse.'; recommendation = 'Añadir una línea sobre el alcance nacional del aparato de seguridad (p. ej. informe de país del DOS).' })
    strengths = @('Cronología de persecución con 3 incidentes fechados y ubicados.', 'Agentes de persecución identificados (Juventud Sandinista, policía de Masaya).', 'Exhibits C, D y E citados en el texto.', 'Presentación voluntaria en el puerto de entrada documentada.')
    playbook_name = 'Asilo afirmativo'
    reviewer_model = 'claude-opus-4-7'
  }
  callback_url = $null
}

$bytes = [System.Text.Encoding]::UTF8.GetBytes(($verde | ConvertTo-Json -Depth 8))
try {
  $res = Invoke-WebRequest -Uri $base -Method Post -Headers $headers -Body $bytes -UseBasicParsing
  Write-Output ("105 VERDE (Asilo) -> HTTP {0} : {1}" -f $res.StatusCode, $res.Content)
} catch {
  $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
  Write-Output ("105 VERDE (Asilo) -> HTTP {0} : {1}" -f $_.Exception.Response.StatusCode.value__, $reader.ReadToEnd())
}
