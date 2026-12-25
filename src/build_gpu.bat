@echo off
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat" >nul 2>nul
cd /d %~dp0
del winmm_gpu.dll 2>nul
call "%~dp0..\lighting\gpu\gdev_shaders.bat" || exit /b 1
cd /d %~dp0
if not exist gpu_obj mkdir gpu_obj
cl /nologo /O2 /LD /MT /W3 g17mod.c /Fo:gpu_obj\ /Fe:winmm_gpu.dll /link /DEF:winmm.def /IMPLIB:gpu_obj\winmm_gpu.lib user32.lib kernel32.lib dbghelp.lib d3d11.lib || exit /b 1
if not exist winmm_gpu.dll exit /b 1
