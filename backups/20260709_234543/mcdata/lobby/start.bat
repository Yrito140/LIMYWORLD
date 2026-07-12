@echo off
chcp 65001 > nul
title LIMYWORLD Lobby Server
echo ============================================
echo   LIMYWORLD - Political RP Server
echo   Starting lobby server...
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

if not exist "purpur.jar" (
    echo [ERROR] Lobby JAR not found in %CD%
    pause
    exit /b 1
)

"%JAVA%" -Xms2G -Xmx2G -XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200 -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC -XX:+AlwaysPreTouch -XX:G1NewSizePercent=30 -XX:G1MaxNewSizePercent=40 -XX:G1HeapRegionSize=8M -XX:G1ReservePercent=20 -XX:G1HeapWastePercent=5 -XX:G1MixedGCCountTarget=4 -XX:InitiatingHeapOccupancyPercent=15 -XX:G1MixedGCLiveThresholdPercent=90 -XX:G1RSetUpdatingPauseTimePercent=5 -XX:SurvivorRatio=32 -XX:+PerfDisableSharedMem -XX:MaxTenuringThreshold=1 -Dusing.aikars.flags=https://mcflags.emc.gs -Daikars.new.flags=true -Dlog4j.configurationFile=log4j2.xml -jar purpur.jar --nogui
pause
