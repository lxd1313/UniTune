$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$exePath = Join-Path $projectRoot 'release\win-unpacked\合声 UniTune.exe'
$iconPath = Join-Path $projectRoot 'release\win-unpacked\resources\assets\icon.ico'

if (-not (Test-Path $exePath)) {
  throw "未找到已打包的应用可执行文件: $exePath，请先执行 npm run pack"
}

if (-not (Test-Path $iconPath)) {
  $iconPath = Join-Path $projectRoot 'assets\icon.ico'
}

$desktop = [Environment]::GetFolderPath('Desktop')
$shortcutPath = Join-Path $desktop '合声 UniTune.lnk'

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $exePath
$shortcut.WorkingDirectory = Split-Path -Parent $exePath
$shortcut.IconLocation = "$iconPath,0"
$shortcut.Description = '合声 UniTune — QQ音乐、网易云与公开免费音源跨平台音乐播放器'
$shortcut.Save()

if (-not (Test-Path $shortcutPath)) {
  throw "桌面快捷方式创建失败: $shortcutPath"
}

Write-Output "已创建桌面快捷方式: $shortcutPath"
Write-Output "目标程序: $($shortcut.TargetPath)"
Write-Output "快捷方式图标: $($shortcut.IconLocation)"
