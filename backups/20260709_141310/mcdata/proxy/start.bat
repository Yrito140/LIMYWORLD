@echo off
chcp 65001 > nul
title LIMYWORLD Proxy Server
echo ============================================
echo   LIMYWORLD - Political RP Server
echo   Starting proxy server...
echo ============================================

set "JAVA=%~dp0..\\..\\java\\jdk-21.0.11+10\\bin\\java.exe"
if not exist "%JAVA%" (
    for /d %%d in ("%~dp0..\\..\\java\\jdk-21*") do (
        if exist "%%d\\bin\\java.exe" set "JAVA=%%d\\bin\\java.exe"
    )
)
if not exist "%JAVA%" (
    set "JAVA=%USERPROFILE%\\AppData\\Roaming\\PrismLauncher\\java\\java-runtime-delta\\bin\\java.exe"
)
if not exist "%JAVA%" (
    if defined JAVA_HOME (
        set "JAVA=%JAVA_HOME%\\bin\\java.exe"
    ) else (
        set "JAVA=java"
    )
)

if not exist "velocity.jar" (
    echo [ERROR] Velocity JAR not found in %CD%
    pause
    exit /b 1
)

if not exist "forwarding.secret" (
    echo [INFO] Generating new forwarding.secret...
    powershell -Command "[guid]::NewGuid().ToString().Trim() | Out-File -NoNewline -Encoding utf8 forwarding.secret"
)

"%JAVA%" -Xms512M -Xmx512M -Dlog4j.configurationFile=log4j2.xml -jar velocity.jar
pause
