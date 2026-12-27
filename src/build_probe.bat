@echo off
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat" >nul 2>nul
cd /d %~dp0
del winmm_probe.dll 2>nul
call "%~dp0..\lighting\gpu\gdev_shaders.bat" || exit /b 1
call "%~dp0d6_shaders.bat" || exit /b 1
cd /d %~dp0
if not exist probe_obj mkdir probe_obj
cl /nologo /O2 /LD /MT /W3 /DPROBE g17mod.c /Fo:probe_obj\ /Fe:winmm_probe.dll /link /DEF:winmm.def /IMPLIB:probe_obj\winmm_probe.lib user32.lib kernel32.lib dbghelp.lib d3d11.lib || exit /b 1
if not exist winmm_probe.dll exit /b 1
