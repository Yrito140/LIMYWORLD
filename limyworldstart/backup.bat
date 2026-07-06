@echo off
setlocal enabledelayedexpansion

echo ==============================================
echo   LIMYWORLD AUTOMATIC BACKUP AND RESTART
echo ==============================================

:: Configure paths
set WORKSPACE_DIR=d:\LIMYWORLD
set SURVIVAL_DIR=%WORKSPACE_DIR%\limyworldstart\survival
set BACKUP_DIR=%WORKSPACE_DIR%\backups
set TIMESTAMP=%date:~-4%-%date:~3,2%-%date:~0,2%_%time:~0,2%-%time:~3,2%-%time:~6,2%
set TIMESTAMP=%TIMESTAMP: =0%

if not exist "%BACKUP_DIR%" (
    echo Creating backup directory at %BACKUP_DIR%...
    mkdir "%BACKUP_DIR%"
)

echo.
echo [1/3] Backing up PostgreSQL database...
:: Attempt to run pg_dump. If not available in PATH, skip gracefully to SQLite copy.
pg_dump -U postgres -h 127.0.0.1 -d limyworld -F c -b -v -f "%BACKUP_DIR%\db_backup_%TIMESTAMP%.dump" 2>nul
if %ERRORLEVEL% equ 0 (
    echo Database backup created successfully.
) else (
    echo pg_dump was not found or failed. Attempting SQLite fallback copy...
    if exist "%SURVIVAL_DIR%\plugins\limboauth\limboauth.db" (
        copy "%SURVIVAL_DIR%\plugins\limboauth\limboauth.db" "%BACKUP_DIR%\sqlite_backup_%TIMESTAMP%.db" /Y
        echo SQLite backup copied successfully.
    ) else (
        echo No SQLite file found. Database backup skipped.
    )
)

echo.
echo [2/3] Backing up world directories (this may take a few minutes)...
if exist "%SURVIVAL_DIR%\world" (
    powershell -Command "Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory('%SURVIVAL_DIR%\world', '%BACKUP_DIR%\world_%TIMESTAMP%.zip')"
)
if exist "%SURVIVAL_DIR%\world_nether" (
    powershell -Command "Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory('%SURVIVAL_DIR%\world_nether', '%BACKUP_DIR%\nether_%TIMESTAMP%.zip')"
)
if exist "%SURVIVAL_DIR%\world_the_end" (
    powershell -Command "Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory('%SURVIVAL_DIR%\world_the_end', '%BACKUP_DIR%\end_%TIMESTAMP%.zip')"
)
echo World backups completed.

echo.
echo [3/3] Cleaning up backups older than 7 days...
powershell -Command "if (Test-Path '%BACKUP_DIR%') { Get-ChildItem -Path '%BACKUP_DIR%' | Where-Object { $_.CreationTime -lt (Get-Date).AddDays(-7) } | Remove-Item -Force }"
echo Cleanup completed.

echo.
echo Backup process finished successfully at %date% %time%.
echo ==============================================
