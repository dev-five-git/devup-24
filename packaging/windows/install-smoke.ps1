# Windows installer smoke (administrator PowerShell): packaging/windows/install-smoke.ps1 <setup.exe>
# Installs silently and checks the service, the screens, the command they show, first setup with
# "devup24 setup-code" from PATH, an update over it keeping the data, and uninstall keeping data\.
param([Parameter(Mandatory)] [string] $Setup)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$app = Join-Path $env:ProgramFiles 'Devup24'
$base = 'http://127.0.0.1:3000'
$lastAnswer = 'none yet'

function Fail([string] $why) {
  Write-Host "FAIL: $why"
  Get-Service devup24 -ErrorAction SilentlyContinue | Format-List | Out-String | Write-Host
  # The service has no console: its lines and the screens' output are in data\devup24.log.
  $log = Join-Path $app 'data\devup24.log'
  if (Test-Path $log) { Write-Host '--- data\devup24.log'; Get-Content $log -Tail 60 | Write-Host }
  Get-NetTCPConnection -LocalPort 3000, 8000 -ErrorAction SilentlyContinue | Format-Table | Out-String | Write-Host
  Write-Host '--- GET /login'
  & curl.exe -s -i --max-time 10 "$base/login" | Select-Object -First 20 | Write-Host
  exit 1
}
function WaitUp {
  for ($i = 0; $i -lt 60; $i++) {
    # curl.exe as in scripts/bundle-smoke.sh: the 307 to /setup is an answer. Invoke-WebRequest
    # throws on a redirect it may not follow, which read as 'not up' for a whole minute.
    $code = & curl.exe -s -o NUL -w '%{http_code}' --max-time 10 "$base/login"
    if ($code -in '200', '307') { return }
    $script:lastAnswer = "HTTP $code"
    Start-Sleep 1
  }
  Fail "screens not up on 3000 (last answer: $script:lastAnswer)"
}
function Install {
  $p = Start-Process $Setup -ArgumentList '/S' -Wait -PassThru
  if ($p.ExitCode -ne 0) { Fail "installer exited $($p.ExitCode)" }
}

Install
if ((Get-Service devup24).Status -ne 'Running') { Fail 'service not running' }
if ((Get-Service devup24).StartType -ne 'Automatic') { Fail 'service not automatic' }
WaitUp
Write-Host 'ok installed, service running, screens up'
# People see the product name in services.msc; the service name stays devup24 (검수 00:16).
# The display name is 'Devup24 서비스' (검수 02:51): the service manager drops a display name
# that differs from the name only in case, so plain 'Devup24' was stored as devup24.
# WMI reads what the service manager holds.
$service = Get-CimInstance Win32_Service -Filter "Name='devup24'"
if ($service.Name -cne 'devup24' -or $service.DisplayName -cne 'Devup24 서비스') {
  Fail "service name/display name: $($service.Name) / $($service.DisplayName)"
}
if ($service.Description -cne 'Devup24 감시 서버와 관리 화면을 실행합니다.') {
  Fail "service description: $($service.Description)"
}
Write-Host 'ok service shown as Devup24 서비스'

# The first-run screen as a Windows user sees it (for review): the browser the runner has.
if ($env:DEVUP24_SCREENS) {
  New-Item -ItemType Directory -Force $env:DEVUP24_SCREENS | Out-Null
  $browser = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
  ) | Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($browser) {
    foreach ($size in @(@{ name = 'pc'; w = 1440; h = 900 }, @{ name = 'mobile'; w = 390; h = 844 })) {
      $file = Join-Path $env:DEVUP24_SCREENS "setup-$($size.name).png"
      # Edge keeps its window about 500 wide at least, so a 390 window still laid the page out
      # wider and the shot cut it on the right (9341e80). The phone width is an iframe of that
      # width in a 600 window, and the shot is cut back to it afterwards.
      $url = "$base/setup"
      $window = $size.w
      if ($size.w -lt 600) {
        $frame = Join-Path $env:TEMP 'devup24-phone.html'
        Set-Content -Encoding utf8 $frame "<html><body style='margin:0'><iframe src='$base/setup' style='border:0;width:$($size.w)px;height:$($size.h)px'></iframe></body></html>"
        $url = ([Uri]$frame).AbsoluteUri
        $window = 600
      }
      $shot = Start-Process $browser -PassThru -ArgumentList '--headless=new', '--disable-gpu',
        '--hide-scrollbars', '--force-device-scale-factor=1', "--window-size=$window,$($size.h)",
        "--screenshot=$file", $url
      if (-not $shot.WaitForExit(30000)) { $shot.Kill() }
      if ($window -ne $size.w -and (Test-Path $file)) {
        # For review only: a failed cut leaves the wide shot and does not fail the install check.
        try {
          Add-Type -AssemblyName System.Drawing
          $wide = [System.Drawing.Image]::FromFile($file)
          $part = New-Object System.Drawing.Bitmap $size.w, $size.h
          $pen = [System.Drawing.Graphics]::FromImage($part)
          $box = New-Object System.Drawing.Rectangle 0, 0, $size.w, $size.h
          $pen.DrawImage($wide, $box, $box, [System.Drawing.GraphicsUnit]::Pixel)
          $pen.Dispose()
          $wide.Dispose()
          $part.Save($file, [System.Drawing.Imaging.ImageFormat]::Png)
          $part.Dispose()
        } catch {
          Write-Host "phone shot not cut: $_"
        }
      }
    }
    Write-Host "ok first-run screen captured with $browser"
  }
}

$status = Invoke-RestMethod "$base/api/setup"
if ($status.setupCodeCommand -ne 'devup24 setup-code') { Fail "command: $($status.setupCodeCommand)" }
$machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
if (-not ($machinePath -split ';' -contains $app)) { Fail 'install folder not on PATH' }
Write-Host 'ok screens show devup24 setup-code, folder on PATH'

$out = & (Join-Path $app 'devup24.exe') setup-code | Out-String
$code = [regex]::Match($out, '(\d{8})').Groups[1].Value
if (-not $code) { Fail "setup-code printed: $out" }
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$body = @{ setupCode = $code; username = 'admin'; password = 'devup24-pass!' } | ConvertTo-Json
$me = Invoke-RestMethod "$base/api/setup" -Method Post -Body $body -ContentType 'application/json' -WebSession $session
if ($me.username -ne 'admin') { Fail "setup: $me" }
if (-not (Test-Path (Join-Path $app 'data\devup24.db'))) { Fail 'no data\devup24.db' }
if (-not (Test-Path (Join-Path $app 'data\secret.key'))) { Fail 'no data\secret.key' }
Write-Host 'ok first setup with devup24 setup-code'

Install
WaitUp
if ((Invoke-RestMethod "$base/api/setup").needsSetup) { Fail 'update lost the admin' }
Write-Host 'ok update keeps the data'

& (Join-Path $app 'devup24.exe') service install | Out-Null
if ($LASTEXITCODE -ne 0) { Fail 'service install again' }
Write-Host 'ok service install twice'

# _?= keeps the uninstaller in place so -Wait really waits for it.
$p = Start-Process (Join-Path $app 'uninstall.exe') -ArgumentList '/S', "_?=$app" -Wait -PassThru
if ($p.ExitCode -ne 0) { Fail "uninstaller exited $($p.ExitCode)" }
Start-Sleep 3
if (Get-Service devup24 -ErrorAction SilentlyContinue) { Fail 'service left after uninstall' }
if (Test-Path (Join-Path $app 'devup24.exe')) { Fail 'program left after uninstall' }
if (Test-Path (Join-Path $app 'LICENSE')) { Fail 'LICENSE left after uninstall' }
if (-not (Test-Path (Join-Path $app 'data\devup24.db'))) { Fail 'uninstall removed the data' }
if (-not (Test-Path (Join-Path $app 'data\secret.key'))) { Fail 'uninstall removed secret.key' }
$machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
if ($machinePath -split ';' -contains $app) { Fail 'folder still on PATH' }
Write-Host 'ok uninstall keeps the data, removes service and PATH'
Write-Host 'installer smoke passed'
