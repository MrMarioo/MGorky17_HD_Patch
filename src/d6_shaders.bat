@echo off
rem Compiles d6.hlsl into the headers used by ddraw11.h.
cd /d %~dp0
set FXC="C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x86\fxc.exe" /nologo /O3
%FXC% /T vs_5_0 /E vs /Vn g_d6_vs /Fh d6_vs.h d6.hlsl >nul || exit /b 1
%FXC% /T ps_5_0 /E ps /Vn g_d6_ps /Fh d6_ps.h d6.hlsl >nul || exit /b 1
%FXC% /T vs_5_0 /E full /Vn g_d6_full /Fh d6_full.h d6.hlsl >nul || exit /b 1
%FXC% /T ps_5_0 /E psDown /Vn g_d6_down /Fh d6_down.h d6.hlsl >nul || exit /b 1
%FXC% /T ps_5_0 /E psUp /Vn g_d6_up /Fh d6_up.h d6.hlsl >nul || exit /b 1
%FXC% /T ps_5_0 /E psBlt /Vn g_d6_blt /Fh d6_blt.h d6.hlsl >nul || exit /b 1
%FXC% /T ps_5_0 /E psDepth /Vn g_d6_depth /Fh d6_depth.h d6.hlsl >nul || exit /b 1
%FXC% /T ps_5_0 /E psDeep /Vn g_d6_deep /Fh d6_deep.h d6.hlsl >nul || exit /b 1
%FXC% /T ps_5_0 /E psShow /Vn g_d6_show /Fh d6_show.h d6.hlsl >nul || exit /b 1
