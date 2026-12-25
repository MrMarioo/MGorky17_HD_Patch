@echo off
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat" >nul 2>nul
cd /d %~dp0
"C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x86\fxc.exe" /nologo /T cs_5_0 /O3 /E main /Vn g_rt_cs /Fh ..\lighting\gpu\rt_cs.h ..\lighting\gpu\rt.hlsl >nul || exit /b 1 && "C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x86\fxc.exe" /nologo /T vs_5_0 /O3 /E vs /Vn g_sm_vs /Fh ..\lighting\gpu\sm_vs.h ..\lighting\gpu\sm.hlsl >nul && "C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x86\fxc.exe" /nologo /T ps_5_0 /O3 /E ps /Vn g_sm_ps /Fh ..\lighting\gpu\sm_ps.h ..\lighting\gpu\sm.hlsl >nul
cl /nologo /O2 /LD /MT /W3 g17mod.c /Fe:winmm_swiatlo.dll /link /DEF:winmm.def user32.lib kernel32.lib dbghelp.lib d3d11.lib
