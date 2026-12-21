# Best-effort screenshots of the installer and uninstaller for review:
#   packaging/windows/capture-wizard.ps1 <setup.exe> <out folder>
# Runs them with their windows, presses the default buttons, and captures the screen at the
# folder page, the finish page and the uninstaller's data question (answered with its default,
# 아니요). A runner without a usable desktop just ends up with fewer pictures.
param([Parameter(Mandatory)] [string] $Setup, [Parameter(Mandatory)] [string] $Out)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
New-Item -ItemType Directory -Force $Out | Out-Null
$shell = New-Object -ComObject WScript.Shell

function Shot([string] $name) {
  $bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $bitmap = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
  $bitmap.Save((Join-Path $Out "$name.png"))
  $graphics.Dispose()
  $bitmap.Dispose()
  Write-Host "captured $name"
}
function Press([System.Diagnostics.Process] $process, [string] $keys) {
  [void]$shell.AppActivate($process.Id)
  Start-Sleep -Milliseconds 500
  [System.Windows.Forms.SendKeys]::SendWait($keys)
}

$app = Join-Path $env:ProgramFiles 'Devup24'
# Not $setup: PowerShell names are case-blind, so that is the [string] $Setup parameter and the
# process would be turned into its name (Press then failed after the first shot, e2f880a).
$wizard = Start-Process $Setup -PassThru
Start-Sleep 5
Shot 'wizard-1-folder'
Press $wizard '{ENTER}'    # 설치
for ($i = 0; $i -lt 60 -and -not (Get-Service devup24 -ErrorAction SilentlyContinue); $i++) { Start-Sleep 1 }
Start-Sleep 8
Shot 'wizard-2-finish'
Press $wizard '{ENTER}'    # 마침
[void]$wizard.WaitForExit(30000)

$uninstall = Start-Process (Join-Path $app 'uninstall.exe') -PassThru
Start-Sleep 4
Shot 'uninstall-1-confirm'
Press $uninstall '{ENTER}' # 제거
Start-Sleep 12
Shot 'uninstall-2-data-question'
Press $uninstall '{ENTER}' # 아니요 (the default)
Start-Sleep 4
Press $uninstall '{ENTER}' # 닫음
