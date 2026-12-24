@echo off
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat" >nul 2>nul
cd /d %~dp0
set FXC="C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x86\fxc.exe"
%FXC% /nologo /T cs_5_0 /O3 /E pos /Vn g_sk_pos /Fh skin_pos_cs.h skin.hlsl >nul || exit /b 1
%FXC% /nologo /T cs_5_0 /O3 /E nrm /Vn g_sk_nrm /Fh skin_nrm_cs.h skin.hlsl >nul || exit /b 1
%FXC% /nologo /T cs_5_0 /O3 /E nrm_cheap /Vn g_sk_nrm2 /Fh skin_nrm2_cs.h skin.hlsl >nul || exit /b 1
%FXC% /nologo /T vs_5_0 /O3 /E vs /Vn g_d_vs /Fh draw_vs.h draw.hlsl >nul || exit /b 1
%FXC% /nologo /T ps_5_0 /O3 /E ps /Vn g_d_ps /Fh draw_ps.h draw.hlsl >nul || exit /b 1
%FXC% /nologo /T vs_5_0 /O3 /E vs_depth /Vn g_z_vs /Fh depth_vs.h draw.hlsl >nul || exit /b 1
%FXC% /nologo /T ps_5_0 /O3 /E ps_depth /Vn g_z_ps /Fh depth_ps.h draw.hlsl >nul || exit /b 1
del test.exe 2>nul
cl /nologo /O2 /MT /W3 test.c /Fe:test.exe /link /BASE:0x10000000 /FIXED /DYNAMICBASE:NO d3d11.lib dxgi.lib user32.lib || exit /b 1
