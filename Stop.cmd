@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; if ((Invoke-RestMethod 'http://127.0.0.1:5087/regal-health') -ne 'RegalCheck-2') {exit 1}; $service=Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 5087 -State Listen; $proc=Get-CimInstance Win32_Process -Filter ('ProcessId='+$service.OwningProcess); if ($proc.Name -eq 'python.exe' -and $proc.CommandLine.EndsWith(' app.py')) { Stop-Process -Id $proc.ProcessId }"
