$proxy = (Get-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings' -ErrorAction SilentlyContinue).ProxyServer
if ($proxy -and $proxy -match 'https=([^;]+)') {
    $env:HTTP_PROXY = "http://$($Matches[1])"
    $env:HTTPS_PROXY = "http://$($Matches[1])"
}

$git = 'C:\Program Files\Git\cmd\git.exe'
if (-not (Test-Path $git)) {
    $git = 'git'
}

& $git -C $PSScriptRoot pull --ff-only
