@echo off
rem Regenerates every shader header used by rtlib.h and gdev_pass.h.
cd /d %~dp0
set FXC="C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x86\fxc.exe" /nologo /O3
%FXC% /T cs_5_0 /E main /Vn g_rt_cs /Fh rt_cs.h rt.hlsl >nul 2>nul || exit /b 1
%FXC% /T cs_5_0 /D RYS /E main /Vn g_rt_csc /Fh rt_csc.h rt.hlsl >nul 2>nul || exit /b 1
%FXC% /T cs_5_0 /E fin /Vn g_rt_cs2 /Fh rt_cs2.h rt.hlsl >nul 2>nul || exit /b 1
%FXC% /T cs_5_0 /E pre /Vn g_rt_cs3 /Fh rt_cs3.h rt.hlsl >nul 2>nul || exit /b 1
%FXC% /T vs_5_0 /E vs /Vn g_sm_vs /Fh sm_vs.h sm.hlsl >nul 2>nul || exit /b 1
%FXC% /T ps_5_0 /E ps /Vn g_sm_ps /Fh sm_ps.h sm.hlsl >nul 2>nul || exit /b 1
%FXC% /T vs_5_0 /E vs /Vn g_gd_vs /Fh gdev_vs.h gdev.hlsl >nul 2>nul || exit /b 1
%FXC% /T ps_5_0 /E ps /Vn g_gd_ps /Fh gdev_ps.h gdev.hlsl >nul 2>nul || exit /b 1
%FXC% /T ps_5_0 /E psHd /Vn g_gd_pshd /Fh gdev_pshd.h gdev.hlsl >nul 2>nul || exit /b 1
