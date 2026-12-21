# Adds or removes a folder on the machine PATH for the installer (devup24.nsi):
#   powershell -File path.ps1 add|remove <folder>
# Reads the raw value (keeping %SystemRoot% and the like unexpanded), writes it back as
# REG_EXPAND_SZ, and tells running programs that the environment changed.
param(
  [Parameter(Mandatory)] [ValidateSet('add', 'remove')] [string] $Action,
  [Parameter(Mandatory)] [string] $Dir
)
$ErrorActionPreference = 'Stop'
$key = 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Environment'
$raw = (Get-Item $key).GetValue('Path', '', 'DoNotExpandEnvironmentNames')
$parts = @($raw -split ';' | Where-Object { $_ -ne '' })
$same = { param($p) $p.TrimEnd('\') -ieq $Dir.TrimEnd('\') }
$has = @($parts | Where-Object { & $same $_ }).Count -gt 0
if ($Action -eq 'add' -and -not $has) {
  $parts += $Dir
} elseif ($Action -eq 'remove' -and $has) {
  $parts = @($parts | Where-Object { -not (& $same $_) })
} else {
  exit 0
}
Set-ItemProperty -Path $key -Name Path -Value ($parts -join ';') -Type ExpandString
Add-Type -Namespace Devup24 -Name Env -MemberDefinition @'
[DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint msg, UIntPtr wParam, string lParam, uint flags, uint timeout, out UIntPtr result);
'@
$result = [UIntPtr]::Zero
# HWND_BROADCAST, WM_SETTINGCHANGE, SMTO_ABORTIFHUNG, 5 s
[void][Devup24.Env]::SendMessageTimeout([IntPtr]0xffff, 0x1A, [UIntPtr]::Zero, 'Environment', 2, 5000, [ref]$result)
