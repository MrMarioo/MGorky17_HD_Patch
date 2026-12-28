@echo off
rem build_setup.bat [version]: Gorky17_HD_Setup.exe from the patches in src and out\package.bin
setlocal
cd /d %~dp0
set "VER=%~1"
if "%VER%"=="" set "VER=local"
node package.js check || exit /b 1
node languages.js build || exit /b 1
call ..\tools\vcvars.bat x86 || exit /b 1
rc /nologo /fo out\setup.res setup.rc || exit /b 1
cl /nologo /utf-8 /O2 /MT /W3 /DUNICODE /D_UNICODE /DVERSION="L\"%VER%\"" setup.c out\setup.res /Fo:out\ /Fe:out\stub.exe /link /SUBSYSTEM:WINDOWS /MANIFEST:NO || exit /b 1
copy /b /y out\stub.exe+out\package.bin out\Gorky17_HD_Setup.exe >nul || exit /b 1
echo ok: out\Gorky17_HD_Setup.exe, version %VER%
