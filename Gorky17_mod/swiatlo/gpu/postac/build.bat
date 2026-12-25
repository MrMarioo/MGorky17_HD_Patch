@echo off
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat" >nul 2>nul
cd /d %~dp0
set FXC="C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x86\fxc.exe"
del test.exe pm_*.h 2>nul
for %%s in (vs vsSm vsFull) do %FXC% /nologo /T vs_5_0 /O3 /E %%s /Vn g_pm_%%s /Fh pm_%%s.h character.hlsl >nul || exit /b 1
for %%s in (psDepth psG psSm psVis psLight psMul psId psMulMs psMulId) do %FXC% /nologo /T ps_5_0 /O3 /E %%s /Vn g_pm_%%s /Fh pm_%%s.h character.hlsl >nul || exit /b 1
rem cl sometimes stops with C1001 on code it compiles a moment later.
for %%i in (1 2 3 4) do if not exist test.exe cl /nologo /O2 /W3 test.c /link /out:test.exe
if not exist test.exe exit /b 1
