@echo off
chcp 65001 > nul
title LIMYWORLD Survival Server
echo ============================================
echo   LIMYWORLD - Political RP Server
echo   Starting survival server...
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

if not exist "purpur-1.20.1-2062.jar" (
    echo [ERROR] Survival JAR not found in %CD%
    pause
    exit /b 1
)

"%JAVA%" -Xms4G -Xmx4G -XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200 -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC -XX:+AlwaysPreTouch -XX:G1NewSizePercent=30 -XX:G1MaxNewSizePercent=40 -XX:G1HeapRegionSize=8m -XX:G1ReservePercent=20 -XX:G1HeapWastePercent=5 -XX:G1MixedGCCountTarget=4 -XX:InitiatingHeapOccupancyPercent=15 -XX:G1MixedGCLiveThresholdPercent=90 -XX:G1RSetUpdatingPauseTimePercent=5 -XX:SurvivorRatio=32 -XX:+PerfDisableSharedMem -XX:MaxTenuringThreshold=1 -Dusing.aikars.flags=https://mcflags.emc.gs -Daikars.new.flags=true -Dlog4j.configurationFile=log4j2.xml -jar purpur-1.20.1-2062.jar --nogui
pause
