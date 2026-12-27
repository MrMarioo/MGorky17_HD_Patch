# unpack_levels.sh LEVEL... : level files to levels/<level>, background, depth and .cfg to tla/
G="D:/Steam/steamapps/common/Gorky 17/dat"
for n in "$@"; do
  mkdir -p "levels/$n"
  for t in 1 2 3; do node ../tools/dat_extract.js "$G/$n/other.dat" "levels/$n" "\.(lev|cm|lts|ftr|hro|cfg)$" >/dev/null 2>&1 && break; done
  for t in 1 2 3; do node ../tools/dat_extract.js "$G/$n/sprite.dat" "levels/$n" "$n\.(cfg|zbf|jpg)$" >/dev/null 2>&1 && break; done
  echo "$n: $(ls "levels/$n" | wc -l)"
done
