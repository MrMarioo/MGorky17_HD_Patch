@echo off
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat" >nul 2>nul
cd /d %~dp0
"C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x86\fxc.exe" /nologo /T cs_5_0 /O3 /E main /Vn g_rt_cs /Fh rt_cs.h rt.hlsl >nul || exit /b 1
"C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x86\fxc.exe" /nologo /T cs_5_0 /O3 /E fin /Vn g_rt_cs2 /Fh rt_cs2.h rt.hlsl >nul || exit /b 1
"C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x86\fxc.exe" /nologo /T cs_5_0 /O3 /E pre /Vn g_rt_cs3 /Fh rt_cs3.h rt.hlsl >nul || exit /b 1
"C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x86\fxc.exe" /nologo /T vs_5_0 /O3 /E vs /Vn g_sm_vs /Fh sm_vs.h sm.hlsl >nul || exit /b 1
"C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x86\fxc.exe" /nologo /T ps_5_0 /O3 /E ps /Vn g_sm_ps /Fh sm_ps.h sm.hlsl >nul || exit /b 1
cl /nologo /O2 /W3 test.c /link /out:test.exe
