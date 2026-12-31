<p align="center">
  <img src=".github/images/logo.png" alt="Gorky 17 HD" width="560">
</p>

<h3 align="center">Gorky 17 HD Patch</h3>

<p align="center">
  <a href="https://github.com/MrMarioo/MGorky17_HD_Patch/actions"><img src="https://img.shields.io/github/actions/workflow/status/MrMarioo/MGorky17_HD_Patch/release.yml?branch=main&label=build" alt="Build"></a>
  <a href="https://github.com/MrMarioo/MGorky17_HD_Patch/releases/latest"><img src="https://img.shields.io/github/v/release/MrMarioo/MGorky17_HD_Patch?label=version" alt="Version"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-blue" alt="Windows 10 or 11">
</p>

<p align="center">
  <a href="https://github.com/MrMarioo/MGorky17_HD_Patch/releases/latest"><b>Download</b></a> ·
  <a href="#installing">Installing</a> ·
  <a href="https://github.com/MrMarioo/MGorky17_HD_Patch/issues">Issues</a>
</p>

## About

A graphics mod for **Gorky 17** (1999, Steam and GOG versions): new character models, sharper textures and icons, and real-time lighting.

- **Lighting:** lamps, shadows and character-on-character shadows computed on the GPU (Direct3D 11), on all 44 battles and 23 walking maps
- **Fire:** shots, explosions and burning characters light up their surroundings
- **Models:** 97 remade heroes, monsters, other characters, weapons and props that use the original skeletons and animations
- **Backgrounds:** sharper battle backgrounds, as close to the originals as possible
- **Interface:** sharp text, panels, inventory icons and portraits, window mode and resolution in the options menu
- **Speed:** smooth 60 fps movement, faster skinning, textures loaded on demand

## Before and after

The same places in the original game and with the mod. Click a picture to enlarge it.

<table>
  <tr>
    <th width="50%">Original</th>
    <th width="50%">Gorky 17 HD</th>
  </tr>
  <tr>
    <td><img src=".github/images/yard_before.jpg" alt="Original: a yard with a lamp over the door"></td>
    <td><img src=".github/images/yard_after.jpg" alt="Gorky 17 HD: a yard with a lamp over the door"></td>
  </tr>
  <tr>
    <td><img src=".github/images/lamp_before.jpg" alt="Original: a street lamp in the port"></td>
    <td><img src=".github/images/lamp_after.jpg" alt="Gorky 17 HD: a street lamp in the port"></td>
  </tr>
  <tr>
    <td><img src=".github/images/warehouse_before.jpg" alt="Original: a fight in the warehouse"></td>
    <td><img src=".github/images/warehouse_after.jpg" alt="Gorky 17 HD: a fight in the warehouse"></td>
  </tr>
  <tr>
    <td><img src=".github/images/street_before.jpg" alt="Original: a city street at night"></td>
    <td><img src=".github/images/street_after.jpg" alt="Gorky 17 HD: a city street at night"></td>
  </tr>
  <tr>
    <td><img src=".github/images/inventory_before.jpg" alt="Original: the inventory"></td>
    <td><img src=".github/images/inventory_after.jpg" alt="Gorky 17 HD: the inventory"></td>
  </tr>
</table>

New models, shown in neutral light:

<img src=".github/images/monster.jpg" alt="A monster before and after, in three poses">

<img src=".github/images/weapons.jpg" alt="Nineteen weapons before and after">

## Installing

You need the Steam or GOG version of Gorky 17 with the game language set to **English**, **French**, **German**, **Polish** or **Russian**, Windows 10 or 11, and about 3.5 GB of free space. The setup program detects the language version by itself. Spanish has different game files and is not supported yet.

1. Download `Gorky17_HD_Setup.exe` from [Releases](../../releases/latest).
2. Run it and click **Install**. It finds the game from Steam or GOG by itself. If you have both, use **Change…** to choose the folder.
3. Start the game as usual.

The program is not signed, so Windows may warn you about an unknown publisher: choose **More info**, then **Run anyway**. Each release lists the SHA-256 checksum of the file.

Run the setup program again after changing the game language, or after Steam ("Verify integrity of game files") or GOG Galaxy ("Verify / Repair") has restored the game files.

The new models are also available separately for modders, as `Gorky17_HD_Models.zip`. You do not need it to play.

To remove the mod, use **Gorky 17 HD** in Windows settings (Apps) or `Gorky17_HD_Uninstall.exe` in the game folder. Saved games stay.

## Folders

| Folder | What is inside |
|---|---|
| `src/` | The engine patch (`winmm.dll`), written in C. Start with `g17mod.c` |
| `lighting/` | Shaders, character renderer (`gpu/rys/`), lamp layouts (`gpu/level2.js`, `gpu/level_lamps.js`) |
| `tools/` | Converters and checks for the game's model, texture and animation formats (Node.js) |
| `models/` | Build scripts for characters, weapons and props |
| `textures/` | Texture scripts and the packer (`pack_all.ps1`) |
| `icons/` | Scripts that build icons, portraits, panels, letters and the cursor |
| `effects/` | Scripts that convert fire and explosion frames |
| `installer/` | Setup program and the scripts that pack the mod files |
| `steam/` | Scripts that render the before and after images |

## This repository holds code only

Models, textures, finished packs and game files are not included, so cloning it does not give you a playable mod. Use the setup program for that. You also need your own copy of the game.

## Building the patch

You need Windows and Visual Studio 2022 with C++ (x86) and a Windows SDK. The scripts find both by themselves.

```bat
src\build_patch.bat
```

This creates `src\winmm_rys.dll` for the Polish version, and `src\winmm_english.dll`, `src\winmm_french.dll`, `src\winmm_german.dll` and `src\winmm_russian.dll` for the others. Most language versions of `gorky17.exe` have their own addresses: the source has the Polish ones, and `tools/translate_addresses.js` replaces them using the lists in `src/versions/`. The Russian exe is the same as the Polish one, only the text of the patch is different. To try it:

1. Copy the patch to the game folder as `winmm.dll`, next to `gorky17.exe`.
2. To undo it, delete `winmm.dll`.

The patch draws the game with Direct3D 11 by itself. [dgVoodoo2](https://dege.freeweb.hu/) is no longer needed.

The patch writes a log to `g17mod.log` in the game folder.

Lighting also needs a file for each map in `mod\swiatlo`. `level2.js` builds these from map data extracted from the game.

## Building the setup program

Every merge to `main` makes GitHub Actions build the patch and `Gorky17_HD_Setup.exe` and publish it as the newest release (`.github/workflows/release.yml`). Older builds are deleted.

**Mod files.** Models, textures, icons and lighting are not in this repository. They are in one file, `package.bin` (872 MB), kept in a separate release. `installer/package.txt` lists its contents with checksums, and the build stops if the file does not match.

**No original game archives in the package.** The mod changes 339 of the 1710 files in `other.dat` and 140 of the 167 in `sprite.dat`. The package holds only those. The setup program takes the rest from the player's own copy and checks the result.

**Models for modders.** `Gorky17_HD_Models.zip` (782 MB) has the 97 new models (`.msh`, the format of the game) and their 97 textures (PNG). It is published next to the setup program.

After changing models, textures, icons or lighting:

1. Run `installer\build_package.bat` on the computer that has these files.
2. Create a **pre-release** with the tag `data-` plus the first 8 characters of `installer/package.txt`, and add `package.bin` and `Gorky17_HD_Models.zip` from `installer\out` to it.
3. Commit the new `installer/package.txt`, `installer/versions.txt` (the checksums for each language version) and `installer/extras` (the files with text or pictures of that language).

To build the setup program locally, run `src\build_patch.bat`, then `installer\build_setup.bat`. It also works without a window: `Gorky17_HD_Setup.exe /quiet /dir "game folder"`, with `/uninstall` to remove the mod.

---

Unofficial fan project, not affiliated with the authors or publishers of Gorky 17.
