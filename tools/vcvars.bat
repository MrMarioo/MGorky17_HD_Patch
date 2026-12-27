@echo off
rem vcvars.bat x86|x64: finds Visual Studio 2022 with C++ and sets up its compiler
if defined VCINSTALLDIR if "%VSCMD_ARG_TGT_ARCH%"=="%1" exit /b 0
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
for /f "usebackq delims=" %%i in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "VSDIR=%%i"
if not defined VSDIR echo Visual Studio with C++ not found & exit /b 1
call "%VSDIR%\VC\Auxiliary\Build\vcvarsall.bat" %1 >nul 2>nul
where cl >nul 2>nul || (echo no compiler & exit /b 1)
exit /b 0
