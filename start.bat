@echo off
:: Check for admin privileges and auto-elevate
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [INFO] Requesting Administrator privileges...
    powershell -NoProfile -Command "Start-Process '%~f0' -Verb RunAs"
    exit /b
)
chcp 65001 > nul
title LIMYWORLD Unified Launcher

setlocal EnableDelayedExpansion

echo ====================================================
echo   LIMYWORLD - Unified Server and Web Launcher
echo ====================================================
echo.

set "BASEDIR=%~dp0"
set "BASEDIR=%BASEDIR:~0,-1%"
set "PATH=%BASEDIR%\node\node-v20.12.2-win-x64;%PATH%"

:: Clean temporary logs on start
del /q "%BASEDIR%\site\web.log" >nul 2>&1
del /q "%BASEDIR%\site\ws.log" >nul 2>&1
del /q "%BASEDIR%\limyworld_bot\bot.log" >nul 2>&1
del /q "%BASEDIR%\limyworldstart\proxy\proxy.log" >nul 2>&1
del /q "%BASEDIR%\limyworldstart\lobby\lobby.log" >nul 2>&1
del /q "%BASEDIR%\limyworldstart\survival\survival.log" >nul 2>&1

:: 0. Locate Java Runtime (Prefer local Java 21 JDK, then fallback to PrismLauncher/JAVA_HOME/system java)
set "JAVA=%BASEDIR%\java\jdk-21.0.11+10\bin\java.exe"
if not exist "%JAVA%" (
    for /d %%d in ("%BASEDIR%\java\jdk-21*") do (
        if exist "%%d\bin\java.exe" set "JAVA=%%d\bin\java.exe"
    )
)
if not exist "%JAVA%" (
    set "JAVA=%USERPROFILE%\AppData\Roaming\PrismLauncher\java\java-runtime-delta\bin\java.exe"
)
if not exist "%JAVA%" (
    if defined JAVA_HOME (
        set "JAVA=%JAVA_HOME%\bin\java.exe"
    ) else (
        set "JAVA=java"
    )
)

for /f "tokens=*" %%i in ('"%JAVA%" -version 2^>^&1') do echo [INFO] Java: %%i

:: 1. Verify required JAR files exist
if not exist "%BASEDIR%\limyworldstart\proxy\velocity.jar" (
    echo [ERROR] Velocity proxy JAR not found: %BASEDIR%\limyworldstart\proxy\velocity.jar
    pause
    exit /b 1
)
if not exist "%BASEDIR%\limyworldstart\lobby\purpur.jar" (
    echo [ERROR] Lobby server JAR not found: %BASEDIR%\limyworldstart\lobby\purpur.jar
    pause
    exit /b 1
)
if not exist "%BASEDIR%\limyworldstart\survival\purpur-1.20.1-2062.jar" (
    echo [ERROR] Survival server JAR not found: %BASEDIR%\limyworldstart\survival\purpur-1.20.1-2062.jar
    pause
    exit /b 1
)

:: 2. Start Docker Containers (Database & Cache)
echo [1/4] Starting PostgreSQL and Redis containers...
set "DOCKER_CMD=docker compose"
docker compose version > nul 2>&1
if errorlevel 1 (
    echo [INFO] Modern "docker compose" not found, falling back to "docker-compose"...
    set "DOCKER_CMD=docker-compose"
)
start "LIMYWORLD Database" cmd /c "cd /d %BASEDIR% && %DOCKER_CMD% up -d"

:: Wait for PostgreSQL to be ready (max 30 attempts)
echo Bypassing PostgreSQL database check...
goto database_skipped
:wait_postgres
set /a count+=1
powershell -Command "try { $socket = New-Object System.Net.Sockets.TcpClient('127.0.0.1', 5432); $socket.Close(); exit 0 } catch { exit 1 }"
if errorlevel 1 (
    if !count! geq 30 (
        echo [WARNING] PostgreSQL did not start in time. Continuing startup anyway...
        goto database_skipped
    )
    ping -n 2 127.0.0.1 > nul
    goto wait_postgres
)
echo PostgreSQL is ready!
:database_skipped

:: 3. Start Web Applications in background
echo [2/4] Starting Website and WebSocket server in background...
if not exist "%BASEDIR%\site\package.json" (
    echo [ERROR] Website package.json not found at %BASEDIR%\site\package.json
    pause
    exit /b 1
)
start /b "LIMYWORLD Website" cmd /c "cd /d %BASEDIR%\site && npm start > %BASEDIR%\site\web.log 2>&1"
start /b "LIMYWORLD WebSocket" cmd /c "cd /d %BASEDIR%\site && node src/websocket/server.js > %BASEDIR%\site\ws.log 2>&1"
start /b "LIMYWORLD Bot" cmd /c "cd /d %BASEDIR%\limyworld_bot && %BASEDIR%\python\python.exe bot.py > %BASEDIR%\limyworld_bot\bot.log 2>&1"
ping -n 4 127.0.0.1 > nul

:: 4. Start Minecraft Servers in separate interactive windows
echo [3/4] Starting Velocity Proxy...
if not exist "%BASEDIR%\limyworldstart\proxy\forwarding.secret" (
    echo [INFO] Generating new forwarding.secret...
    powershell -Command "[guid]::NewGuid().ToString().Trim() | Out-File -NoNewline -Encoding utf8 '%BASEDIR%\limyworldstart\proxy\forwarding.secret'"
)
:: Sync forwarding.secret into backend Paper configs so velocity proxying works.
:: Also force proxies.velocity to: enabled: true, online-mode: false, secret: <forwarding.secret>.
if exist "%BASEDIR%\limyworldstart\proxy\forwarding.secret" (
    powershell -NoProfile -Command "$secret = (Get-Content '%BASEDIR%\limyworldstart\proxy\forwarding.secret' -Raw).Trim(); $path = '%BASEDIR%\limyworldstart\survival\config\paper-global.yml'; $content = Get-Content $path -Raw; $re = [regex]'(?m)(^  velocity:\s*\r?\n)(    enabled: .*\r?\n)(    online-mode: .*\r?\n)(    secret: .*)'; $r = '$1    enabled: true' + [Environment]::NewLine + '    online-mode: false' + [Environment]::NewLine + '    secret: ' + $secret; $re.Replace($content, $r) | Set-Content -NoNewline $path"
    powershell -NoProfile -Command "$secret = (Get-Content '%BASEDIR%\limyworldstart\proxy\forwarding.secret' -Raw).Trim(); $path = '%BASEDIR%\limyworldstart\lobby\config\paper-global.yml'; $content = Get-Content $path -Raw; $re = [regex]'(?m)(^  velocity:\s*\r?\n)(    enabled: .*\r?\n)(    online-mode: .*\r?\n)(    secret: .*)'; $r = '$1    enabled: true' + [Environment]::NewLine + '    online-mode: false' + [Environment]::NewLine + '    secret: ' + $secret; $re.Replace($content, $r) | Set-Content -NoNewline $path"
)
start "LIMYWORLD Proxy" /d "%BASEDIR%\limyworldstart\proxy" cmd /k "%JAVA%" -Xms512M -Xmx512M -jar velocity.jar
ping -n 4 127.0.0.1 > nul

echo [4/4] Starting Lobby and Survival Servers...
start "LIMYWORLD Lobby" /d "%BASEDIR%\limyworldstart\lobby" cmd /k "%JAVA%" -Xms2G -Xmx2G -XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200 -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC -XX:+AlwaysPreTouch -XX:G1NewSizePercent=30 -XX:G1MaxNewSizePercent=40 -XX:G1HeapRegionSize=8M -XX:G1ReservePercent=20 -XX:G1HeapWastePercent=5 -XX:G1MixedGCCountTarget=4 -XX:InitiatingHeapOccupancyPercent=15 -XX:G1MixedGCLiveThresholdPercent=90 -XX:G1RSetUpdatingPauseTimePercent=5 -XX:SurvivorRatio=32 -XX:+PerfDisableSharedMem -XX:MaxTenuringThreshold=1 -Dusing.aikars.flags=https://mcflags.emc.gs -Daikars.new.flags=true -jar purpur.jar --nogui
ping -n 6 127.0.0.1 > nul
start "LIMYWORLD Survival" /d "%BASEDIR%\limyworldstart\survival" cmd /k "%JAVA%" -Xms4G -Xmx4G -XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200 -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC -XX:+AlwaysPreTouch -XX:G1NewSizePercent=30 -XX:G1MaxNewSizePercent=40 -XX:G1HeapRegionSize=8m -XX:G1ReservePercent=20 -XX:G1HeapWastePercent=5 -XX:G1MixedGCCountTarget=4 -XX:InitiatingHeapOccupancyPercent=15 -XX:G1MixedGCLiveThresholdPercent=90 -XX:G1RSetUpdatingPauseTimePercent=5 -XX:SurvivorRatio=32 -XX:+PerfDisableSharedMem -XX:MaxTenuringThreshold=1 -Dusing.aikars.flags=https://mcflags.emc.gs -Daikars.new.flags=true -jar purpur-1.20.1-2062.jar --nogui

echo.
echo ====================================================
echo   All services launched!
echo   Web URL: http://localhost:3000
echo   Minecraft Proxy Port: localhost:25565
echo   Note: Web and WebSocket logs are saved in site/web.log and site/ws.log
echo ====================================================
echo.
pause
