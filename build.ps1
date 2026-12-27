param([string]$Sdk = $env:ANDROID_HOME, [string]$BuildTools = "35.0.0")
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
function Invoke-CheckedTool($Program) {
    & $Program @args
    if ($LASTEXITCODE -ne 0) { throw "$Program failed ($LASTEXITCODE)" }
}
if ($Sdk) {
    $bin = "$Sdk\build-tools\$BuildTools"
    $platform = "$Sdk\platforms\android-35\android.jar"
} else {
    $bin = "$PSScriptRoot\.sdk\android-15"
    $platform = "$PSScriptRoot\.sdk\android-35\android.jar"
}
if (!(Test-Path $platform)) { throw 'Provide Android SDK 35 with -Sdk' }
New-Item -ItemType Directory -Force build,dist,.local | Out-Null
$stage = "build\" + [guid]::NewGuid().ToString("N")
New-Item -ItemType Directory -Force "$stage\classes","$stage\dex","$stage\assets" | Out-Null
Invoke-CheckedTool node build.mjs
foreach ($asset in 'index.html','app.css','app.js','notices.txt','zxing_reader.wasm') {
    Copy-Item "build\assets\$asset" "$stage\assets\"
}
Invoke-CheckedTool "$bin\aapt2.exe" compile --dir build/launcher-res -o "$stage\res.zip"
Invoke-CheckedTool "$bin\aapt2.exe" link -I $platform --manifest AndroidManifest.xml --min-sdk-version 26 --target-sdk-version 35 -A "$stage\assets" -o "$stage\unsigned.apk" "$stage\res.zip"
Invoke-CheckedTool javac -encoding UTF-8 -source 8 -target 8 -classpath $platform -d "$stage\classes" src/MainActivity.java
Invoke-CheckedTool jar cf "$stage\app.jar" -C "$stage\classes" .
Invoke-CheckedTool "$bin\d8.bat" --lib $platform --min-api 26 --output "$stage\dex" "$stage\app.jar"
Invoke-CheckedTool jar uf "$stage\unsigned.apk" -C "$stage\dex" classes.dex
Invoke-CheckedTool "$bin\zipalign.exe" -f 4 "$stage\unsigned.apk" "$stage\aligned.apk"
$key = '.local\signing.p12'
$secret = '.local\password'
if (!(Test-Path $key)) {
    if (!(Test-Path $secret)) {
        ([guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')) | Set-Content -Encoding ascii $secret
    }
    Invoke-CheckedTool keytool -genkeypair -keystore $key "-storepass:file" $secret -alias lipex -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=LIPEX BOM Scan"
}
$apk = 'dist\LIPEX_BOM_Scan.apk'
Invoke-CheckedTool "$bin\apksigner.bat" sign --ks $key --ks-pass "file:$secret" --out $apk "$stage\aligned.apk"
Invoke-CheckedTool "$bin\apksigner.bat" verify --verbose $apk
Invoke-CheckedTool "$bin\aapt2.exe" dump permissions $apk
Get-FileHash $apk
