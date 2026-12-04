# WingWing 🪄의 로컬 모델을 현재 Windows PC에서 시작한다.
param(
    [string]$RuntimeDir,
    [switch]$Download,
    [switch]$Cpu,
    [switch]$Site
)

$ErrorActionPreference = 'Stop'
$gitDir = git -C $PSScriptRoot rev-parse --path-format=absolute --git-common-dir
if ($LASTEXITCODE -ne 0) { throw 'WingWing 저장소 위치를 찾지 못했어요.' }
$repoRoot = Split-Path $gitDir -Parent
if (!$RuntimeDir) {
    $RuntimeDir = Join-Path $repoRoot '.local/make-offline-runtime'
}
$RuntimeDir = [IO.Path]::GetFullPath($RuntimeDir)
$exe = Join-Path $RuntimeDir 'llama/llama-server.exe'
$model = Join-Path $RuntimeDir 'Qwen3.5-4B-Q4_K_M.gguf'
$projector = Join-Path $RuntimeDir 'mmproj-Qwen3.5-4B-BF16.gguf'

function Get-VerifiedFile([string]$Uri, [string]$Path, [string]$Sha256) {
    if (Test-Path -LiteralPath $Path) {
        if ((Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash -eq $Sha256) { return }
        throw "파일의 SHA-256이 일치하지 않아요. $Path"
    }
    $partial = "$Path.part"
    curl.exe --fail --location --silent --show-error --retry 2 --output $partial $Uri
    if ($LASTEXITCODE -ne 0) { throw "다운로드하지 못했어요. $Uri" }
    if ((Get-FileHash -LiteralPath $partial -Algorithm SHA256).Hash -ne $Sha256) { throw "다운로드한 파일의 SHA-256이 일치하지 않아요. $partial" }
    Move-Item -LiteralPath $partial -Destination $Path
}

if ($Download) {
    New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null
    $archive = Join-Path $RuntimeDir 'llama-vulkan.zip'
    Get-VerifiedFile 'https://github.com/ggml-org/llama.cpp/releases/download/b12977/llama-b12977-bin-win-vulkan-x64.zip' $archive '7eb25d19b6279242eadcd6bca45a1ffb2660b7de7fe074014ae6e2dc739c511f'
    if (!(Test-Path -LiteralPath $exe)) { Expand-Archive -LiteralPath $archive -DestinationPath (Join-Path $RuntimeDir 'llama') }
    $weights = 'https://huggingface.co/ggml-org/Qwen3.5-4B-GGUF/resolve/main'
    Get-VerifiedFile "$weights/Qwen3.5-4B-Q4_K_M.gguf?download=true" $model '217002fa8008ef4fc6d548353a3aebef055a96e6ff8e0e2c0953ef8254a89c14'
    Get-VerifiedFile "$weights/mmproj-Qwen3.5-4B-BF16.gguf?download=true" $projector 'aebc8a348f0be53d0eb7efc28fd2a42aa224c800a6c83fc9d42d5b96c7fa47c0'
}

foreach ($path in @($exe, $model, $projector)) {
    if (!(Test-Path -LiteralPath $path)) { throw '로컬 모델 파일이 없어요. 처음 한 번 인터넷에 연결해서 -Download 옵션으로 실행해 주세요.' }
}

$liveModel = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 11435 -State Listen -ErrorAction SilentlyContinue
if ($liveModel) {
    $process = Get-Process -Id $liveModel.OwningProcess -ErrorAction SilentlyContinue
    if ($process.Path -ne $exe) { throw '11435 포트를 이미 다른 프로그램이 사용하고 있어요.' }
    Write-Output "WingWing 로컬 모델이 이미 실행 중이에요. PID $($process.Id)"
} else {
    $layers = if ($Cpu) { '0' } else { '99' }
    $parallel = if ($Cpu) { '1' } else { '3' }
    $context = if ($Cpu) { '12288' } else { '36864' }
    $origins = 'http://127.0.0.1:5173,http://localhost:5173,https://wingwing-web.vercel.app'
    $modelArguments = @(
        '--host', '127.0.0.1', '--port', '11435', '--offline', '--no-webui', '--no-agent',
        '--cors-origins', $origins, '--no-cors-credentials', '--cors-methods', 'GET,POST,OPTIONS', '--cors-headers', 'Content-Type',
        '--alias', 'wingwing', '--ctx-size', $context, '--parallel', $parallel, '--reasoning', 'off',
        '--n-gpu-layers', $layers, '--model', ('"{0}"' -f $model), '--mmproj', ('"{0}"' -f $projector)
    )
    if ($Cpu) { $modelArguments += '--no-mmproj-offload' }
    $process = Start-Process -FilePath $exe -ArgumentList $modelArguments -WindowStyle Hidden -PassThru -WorkingDirectory (Split-Path $exe -Parent) `
        -RedirectStandardOutput (Join-Path $RuntimeDir 'runtime.out.log') -RedirectStandardError (Join-Path $RuntimeDir 'runtime.err.log')
    Write-Output "WingWing 로컬 모델을 시작했어요. PID $($process.Id), http://127.0.0.1:11435"
}

if ($Site) {
    $siteRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
    $vite = Join-Path $siteRoot 'node_modules/vite/bin/vite.js'
    if (!(Test-Path -LiteralPath $vite)) { $vite = Join-Path $repoRoot 'node_modules/vite/bin/vite.js' }
    if (!(Test-Path -LiteralPath $vite)) { throw 'WingWing 개발 의존성이 없어요. 저장소에서 npm install을 먼저 실행해 주세요.' }
    if (Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue) {
        Write-Output '5173 포트에서 개발 사이트가 이미 실행 중이에요. http://127.0.0.1:5173/'
    } else {
        $previousSource = $env:VITE_DATA_SOURCE
        try {
            $env:VITE_DATA_SOURCE = 'mock'
            Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList @(('"{0}"' -f $vite), '--host', '127.0.0.1', '--port', '5173', '--strictPort') `
                -WindowStyle Hidden -WorkingDirectory $siteRoot -RedirectStandardOutput (Join-Path $RuntimeDir 'site.out.log') -RedirectStandardError (Join-Path $RuntimeDir 'site.err.log')
        } finally {
            $env:VITE_DATA_SOURCE = $previousSource
        }
        Write-Output 'WingWing 로컬 사이트를 시작했어요. http://127.0.0.1:5173/'
    }
}
