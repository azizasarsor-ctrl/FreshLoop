<#
  Unauthenticated smoke checks for a deployed FreshLoop backend. Writes nothing and needs no account.
  Usage:  powershell -ExecutionPolicy Bypass -File .\scripts\preview-checks.ps1 -Url https://<preview>.vercel.app
  If the deployment is behind Vercel Authentication, the script asks for the "Protection Bypass for Automation"
  secret in the terminal (hidden input). The secret is sent only as a request header and never printed.
#>
param(
  [Parameter(Mandatory = $true)][string]$Url,
  # Skip the questions. The bypass secret is then read from $env:VERCEL_BYPASS_SECRET if that is set.
  [switch]$NoPrompt
)

$Url = $Url.TrimEnd('/')
$bypass = $null
if ($NoPrompt) {
  if ($env:VERCEL_BYPASS_SECRET) { $bypass = $env:VERCEL_BYPASS_SECRET }
} else {
  $ans = Read-Host 'Is Vercel Authentication on for this deployment? (y/N)'
  if ($ans -match '^[yY]') {
    $sec = Read-Host 'Paste the protection bypass secret (input is hidden)' -AsSecureString
    $bypass = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
  }
}

function B64Url([string]$s) {
  [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($s)).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}

# curl.exe prints the raw status line and headers, which is what these checks need.
function Call([string]$Method, [string]$Path, [string[]]$Headers = @()) {
  $curlArgs = @('-s', '-i', '-m', '25', '-X', $Method)
  if ($bypass) { $curlArgs += @('-H', "x-vercel-protection-bypass: $bypass") }
  foreach ($h in $Headers) { $curlArgs += @('-H', $h) }
  $curlArgs += "$Url$Path"
  $raw = (& curl.exe @curlArgs) -join "`n"
  $status = if ($raw -match '^HTTP/[\d.]+ (\d{3})') { [int]$Matches[1] } else { 0 }
  $split = $raw -split "(?:\r?\n){2}", 2
  [pscustomobject]@{ Status = $status; Headers = $split[0]; Body = $(if ($split.Count -gt 1) { $split[-1] } else { '' }) }
}

$results = @()
function Check([string]$Name, [bool]$Pass, [string]$Detail) {
  $script:results += [pscustomobject]@{ Name = $Name; Pass = $Pass }
  $mark = if ($Pass) { 'PASS' } else { 'FAIL' }
  Write-Host ("{0}  {1}  {2}" -f $mark, $Name, $Detail)
}

$sub = '00000000-0000-4000-8000-000000000000'
$payload = B64Url ('{"sub":"' + $sub + '","exp":9999999999}')
$hs256 = "$(B64Url '{"alg":"HS256","typ":"JWT"}').$payload.AAAA"
$none = "$(B64Url '{"alg":"none","typ":"JWT"}').$payload."

$r = Call 'GET' '/api/health'
if ($r.Status -eq 302 -or $r.Body -match 'Vercel Authentication') {
  Write-Host 'The request was stopped by Vercel Authentication. Re-run and answer y, with the bypass secret.' -ForegroundColor Yellow
  exit 2
}
if ($r.Status -eq 0) {
  Write-Host 'No HTTP response at all (status 0). Check the URL and your internet connection; nothing was tested.' -ForegroundColor Red
  exit 3
}
Check 'health is reachable' ($r.Status -eq 200) "(status $($r.Status))"

$r = Call 'GET' '/api/items'
Check 'items without a token is refused' ($r.Status -eq 401) "(status $($r.Status))"
$r = Call 'POST' '/api/items'
Check 'create without a token is refused' ($r.Status -eq 401) "(status $($r.Status))"
$r = Call 'GET' '/api/settings'
Check 'settings without a token is refused' ($r.Status -eq 401) "(status $($r.Status))"
$r = Call 'GET' '/api/me'
Check 'me without a token is refused' ($r.Status -eq 401) "(status $($r.Status))"

$r = Call 'GET' '/api/items' @('Authorization: Bearer not-a-real-token')
Check 'garbage token is refused' ($r.Status -eq 401) "(status $($r.Status))"
$r = Call 'GET' '/api/items' @("Authorization: Bearer $hs256")
Check 'forged HS256 token is refused' ($r.Status -eq 401) "(status $($r.Status))"
$r = Call 'GET' '/api/items' @("Authorization: Bearer $none")
# An unsigned alg=none token is refused either by our API (401) or, earlier, by Vercel's firewall (403 with
# "x-vercel-mitigated: deny"). A bare 403 without that header does NOT count: it would be unexplained.
$firewall = ($r.Status -eq 403) -and ($r.Headers -match '(?im)^x-vercel-mitigated:\s*deny\b')
$noneRefused = ($r.Status -eq 401) -or $firewall
$via = if ($firewall) { 'blocked by the Vercel firewall' } elseif ($r.Status -eq 401) { 'refused by the API' } else { '' }
Check 'alg=none token is refused' $noneRefused "(status $($r.Status)$(if ($via) { ', ' + $via }))"
if (-not $noneRefused) {
  # Who answered? Only identifying, non-secret headers and the start of the body are shown.
  Write-Host '  --- diagnostics for the alg=none response ---'
  ($r.Headers -split "`n") | Where-Object { $_ -match '(?i)^(HTTP/|server:|x-vercel-[a-z-]+:|content-type:|www-authenticate:)' } |
    ForEach-Object { Write-Host ('  ' + $_.Trim()) }
  $snippet = ($r.Body -replace '\s+', ' ')
  Write-Host ('  body: ' + $snippet.Substring(0, [Math]::Min(200, $snippet.Length)))
}

$r = Call 'DELETE' '/api/items'
Check 'unsupported method is rejected' ($r.Status -eq 405) "(status $($r.Status))"

$r = Call 'OPTIONS' '/api/items' @('Origin: https://evil.example', 'Access-Control-Request-Method: GET')
$allowsEvil = $r.Headers -match '(?im)^access-control-allow-origin:\s*(\*|https://evil\.example)'
Check 'unlisted origin gets no CORS permission' (($r.Status -gt 0) -and (-not $allowsEvil)) "(status $($r.Status))"

$r = Call 'GET' '/api/items' @('Authorization: Bearer not-a-real-token')
$leak = $r.Body -match '(?i)postgres|password|neon_auth|stack|at .*\.ts'
Check 'error bodies leak no internals' (($r.Status -eq 401) -and ($r.Body.Length -gt 0) -and (-not $leak)) "(status $($r.Status))"

$bad = @($results | Where-Object { -not $_.Pass }).Count
Write-Host ''
Write-Host ("{0} of {1} checks passed." -f ($results.Count - $bad), $results.Count)
if ($bad) { exit 1 }
