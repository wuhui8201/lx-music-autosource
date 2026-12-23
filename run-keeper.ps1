$ErrorActionPreference = 'Stop'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$log = Join-Path $dir 'keeper.log'
$stamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
Add-Content -LiteralPath $log -Value "=== $stamp health check ===" -Encoding UTF8
try {
    $output = & python (Join-Path $dir 'keeper.py') --ci 2>&1
    foreach ($line in $output) {
        Add-Content -LiteralPath $log -Value $line.ToString() -Encoding UTF8
    }
} catch {
    Add-Content -LiteralPath $log -Value ("ERROR: " + $_.Exception.Message) -Encoding UTF8
}
