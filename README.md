# Gorky 17 HD Patch

A graphics mod for **Gorky 17** (1999, Steam version): new character models, sharper textures and icons, and real-time lighting. Work in progress.

- **Lighting:** lamps, shadows and character-on-character shadows computed on the GPU (Direct3D 11), on nine port battle maps so far
- **Fire:** shots, explosions and burning characters light up their surroundings
- **Models:** remade heroes, monsters and weapons that use the original skeletons and animations
- **Interface:** sharp inventory icons and portraits
- **Speed:** faster skinning, textures loaded on demand

## Folders

| Folder | What is inside |
|---|---|
| `src/` | The engine patch (`winmm.dll`), written in C. Start with `g17mod.c` |
| `lighting/` | Shaders, character renderer (`gpu/rys/`), lamp layouts for each map (`gpu/level2.js`) |
| `tools/` | Converters and checks for the game's model, texture and animation formats (Node.js) |
| `models/` | Build scripts for each character and weapon |
| `textures/` | Texture scripts and the packer (`pack_all.ps1`) |
| `icons/` | Scripts that build inventory icons and portraits |
| `effects/` | Fire and explosion frames |
| `installer/` | Install, uninstall and display settings |
| `game_tests/` | Log, memory and screenshot tools used while the game runs |
| `steam/` | Before and after comparison images |

## This repository holds code only

Models, textures, finished packs and game files are not included, so cloning it does not give you a playable mod. You also need your own copy of the game.

## Building the patch

You need Windows, Visual Studio 2022 Community with C++ (x86) and Windows SDK 10.0.22621, both in their default folders. For other versions, change the paths in `src\build_patch.bat` and `lighting\gpu\gdev_shaders.bat`.

```bat
src\build_patch.bat
```

This creates `src\winmm_rys.dll`. To try it:

1. Put [dgVoodoo2](https://dege.freeweb.hu/) (`DDraw.dll`, `D3DImm.dll`) in the game folder.
2. Copy the patch there as `winmm.dll`, next to `gorky17.exe`.
3. To undo it, delete `winmm.dll`.

The patch writes a log to `g17mod.log` in the game folder.

Lighting also needs a file for each map in `mod\swiatlo`. `level2.js` builds these from map data extracted from the game.

---

Unofficial fan project, not affiliated with the authors or publishers of Gorky 17.
