T=../tools; t(){ m="$1"; tex="$2"; j="$3"; k="${m//[@#]/}"; { echo "== $k"; node $T/limb_test.js "raw_all/gfx_3d/$m.msh" _test_pach/$k.obj "$j"; } > _test_pach/$k.txt 2>&1; node $T/obj_preview_tex.js _test_pach/$k.png ../tekstury_nowe/$tex.png _test_pach/$k.obj --grid6 --cams "0,0.05,0,0;0.8,-0.2,0,1;3.1416,0.05,0,2"; }
t garcia garcia '{"arms":[[2,3,4],[5,6,7]],"legs":[[19,20],[21,22]]}' &
t '@#cutter_pill' cutter_pill '{"arms":[[4,5,6,7,8,9],[10,11,12,13,14,15,16]],"legs":[[19,20,21,22],[23,24,25]]}' &
t sulivan sullivan '{"arms":[[18,19,20,21,22],[24,25,26,27,28]],"legs":[[1,2,3,4,5],[6,7,8,9,10]]}' &
t owicz owicz '{"arms":[[18,19,20,21,22],[24,25,26,27,28]],"legs":[[1,2,3,4,5],[6,7,8,9,10]]}' &
t trantin trantin '{"arms":[[19,20,21,22,23],[25,26,27,28,29]],"legs":[[1,2,3,4,5],[6,7,8,9,10]]}' &
t bt bt '{"arms":[[18,19,20,21,22],[24,25,26,27,28]],"legs":[[1,2,3,4,5],[6,7,8,9,10]]}' &
wait
t '@#judge2' judge_man '{"arms":[[12,13,14,15,16]],"legs":[[0,1,2],[3,4,5]]}' &
t squeaker squeaker '{"arms":[[5],[9]],"legs":[[28,29,30,31],[24,25,26,27]]}' &
t stinger stiner_1 '{"arms":[[23,24,25,26,27,28],[30,31,32,33,34,35]],"legs":[[1,2,3,4,5],[6,7,8,9,10]]}' &
t madsingingmutant blank '{"arms":[[9,10,11,12]],"legs":[[0,1,2],[22,23,24]]}' &
t incubus incubus5 '{"arms":[[29,30,31,32,33,34,35,36],[38,39,40,41,42,43,44,45]],"legs":[[1,2,3,4],[5,6,7,8]]}' &
t hound haund '{"legs":[[1,2,3],[4,5,6],[14,15,16,17],[19,20,21,22]]}' &
wait
