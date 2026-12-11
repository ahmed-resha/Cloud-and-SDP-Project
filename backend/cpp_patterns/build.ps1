$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$binDir = Join-Path $scriptDir "bin"
New-Item -ItemType Directory -Force -Path $binDir | Out-Null

$cxx = $env:CXX
if (-not $cxx) {
    $cmd = Get-Command g++ -ErrorAction SilentlyContinue
    if ($cmd) { $cxx = $cmd.Source }
}
if (-not $cxx) {
    throw "g++ compiler not found. Ensure MinGW/WinLibs g++ is installed and on PATH."
}

$includeDir = Join-Path $scriptDir "include"
$engineSrc = Join-Path $scriptDir "src\engine_cli.cpp"
$testSrc = Join-Path $scriptDir "tests\test_patterns.cpp"

$engineExe = Join-Path $binDir "cms_patterns_engine.exe"
$testExe = Join-Path $binDir "test_patterns.exe"

& $cxx -std=c++17 -O2 -Wall -Wextra -static "-I$includeDir" $engineSrc -o $engineExe
if ($LASTEXITCODE -ne 0) { throw "Failed to compile cms_patterns_engine.exe" }

& $cxx -std=c++17 -O2 -Wall -Wextra -static "-I$includeDir" $testSrc -o $testExe
if ($LASTEXITCODE -ne 0) { throw "Failed to compile test_patterns.exe" }

& $testExe
if ($LASTEXITCODE -ne 0) { throw "C++ pattern tests failed" }
