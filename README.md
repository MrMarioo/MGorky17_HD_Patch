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

## Planned: installer

Not started yet. Goal: every merge to `main` makes GitHub Actions build `Gorky17_HD_Setup.exe` and publish it in Releases.

**Where the models and textures come from.** They are not in this repository, so they go into a separate package in Releases (about 306 MB compressed), uploaded again only when they change. The workflow builds `winmm.dll` from source and adds that package.

**No original game files in the package.** The mod changes 333 of the 1710 files in `other.dat`. The package holds only those 333, and the installer takes the rest from the player's own copy.

**What the installer does** (a small C program without extra libraries):

1. Finds the game in Steam and checks its version.
2. Backs up `gorky17.exe` and sets its 4 GB (Large Address Aware) flag.
3. Builds `mod\dat\common\other.dat` from the player's file and the package.
4. Copies the patch, icons and lighting files.
5. Can remove all of it and restore the backup.

**To do**

- [ ] Confirm in the Steam version that the patch's own renderer works, because the installer will not include dgVoodoo
- [ ] Script that packs the models, textures, icons and lighting files
- [ ] Installer and uninstaller, tested on a copy of the game
- [ ] Build scripts that find Visual Studio and the Windows SDK by themselves
- [ ] GitHub Actions workflow for `main`
- [ ] Decide whether to publish textures that are upscaled originals, since the publisher holds the rights to them

---

Unofficial fan project, not affiliated with the authors or publishers of Gorky 17.
