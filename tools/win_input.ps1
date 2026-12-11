# Real Windows mouse / key input for the one window of a given process (used by tools/exe_check.mjs to test play in the packaged app).
#   powershell -File tools/win_input.ps1 -ProcessId <pid> -Action click|hold -Key W -Millis 3000 -FractionX 0.5 -FractionY 0.5
# The window is brought to the front first and the input is sent only when it really is the foreground window.
param([int]$ProcessId, [string]$Action = 'click', [string]$Key = 'W', [int]$Millis = 3000, [double]$FractionX = 0.5, [double]$FractionY = 0.5)
Add-Type @"
using System; using System.Runtime.InteropServices;
public class Win { 
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, UIntPtr e);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr e);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
"@
$p = Get-Process -Id $ProcessId -ErrorAction Stop
$h = $p.MainWindowHandle
if ($h -eq [IntPtr]::Zero) { Write-Output 'no-window'; exit 2 }
[Win]::ShowWindow($h, 9) | Out-Null
[Win]::SetForegroundWindow($h) | Out-Null
Start-Sleep -Milliseconds 600
if ([Win]::GetForegroundWindow() -ne $h) { Write-Output 'not-foreground'; exit 3 }
$r = New-Object Win+RECT
[Win]::GetWindowRect($h, [ref]$r) | Out-Null
if ($Action -eq 'click') {
  $x = [int]($r.Left + ($r.Right - $r.Left) * $FractionX); $y = [int]($r.Top + ($r.Bottom - $r.Top) * $FractionY)
  [Win]::SetCursorPos($x, $y) | Out-Null
  Start-Sleep -Milliseconds 200
  [Win]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 80; [Win]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
  Write-Output "clicked $x,$y"
} elseif ($Action -eq 'hold') {
  $vk = [byte][char]$Key.ToUpper()
  [Win]::keybd_event($vk, 0, 0, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds $Millis
  [Win]::keybd_event($vk, 0, 2, [UIntPtr]::Zero)
  Write-Output "held $Key"
}
