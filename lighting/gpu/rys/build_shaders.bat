@echo off
cd /d %~dp0
set FXC="C:\Program Files (x86)\Windows Kits\10\bin\10.0.22621.0\x86\fxc.exe" /nologo
for %%s in (vs vsG vsSm vsFull) do %FXC% /T vs_5_0 /O3 /E %%s /Vn g_ry_%%s /Fh ry_%%s.h draw.hlsl >nul || exit /b 1
for %%s in (ps psG psVis psLight) do %FXC% /T ps_5_0 /O3 /E %%s /Vn g_ry_%%s /Fh ry_%%s.h draw.hlsl >nul || exit /b 1
%FXC% /T cs_5_0 /O3 /E pos /Vn g_sk_pos /Fh skin_pos_cs.h skin.hlsl >nul || exit /b 1
%FXC% /T cs_5_0 /O3 /E nrm /Vn g_sk_nrm /Fh skin_nrm_cs.h skin.hlsl >nul || exit /b 1
%FXC% /T cs_5_0 /O3 /E nrm_cheap /Vn g_sk_nrm2 /Fh skin_nrm2_cs.h skin.hlsl >nul || exit /b 1
set RT=%FXC% /O3
%RT% /T cs_5_0 /E main /Vn g_rt_cs /Fh baza\rt_cs.h baza\rt.hlsl >nul || exit /b 1
%RT% /T cs_5_0 /D RYS /E main /Vn g_rt_csc /Fh baza\rt_csc.h baza\rt.hlsl >nul || exit /b 1
%RT% /T cs_5_0 /E fin /Vn g_rt_cs2 /Fh baza\rt_cs2.h baza\rt.hlsl >nul || exit /b 1
%RT% /T cs_5_0 /E pre /Vn g_rt_cs3 /Fh baza\rt_cs3.h baza\rt.hlsl >nul || exit /b 1
%RT% /T vs_5_0 /E vs /Vn g_sm_vs /Fh baza\sm_vs.h baza\sm.hlsl >nul || exit /b 1
%RT% /T ps_5_0 /E ps /Vn g_sm_ps /Fh baza\sm_ps.h baza\sm.hlsl >nul || exit /b 1
