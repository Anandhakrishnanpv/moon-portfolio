# MOON_POTO

An open-world lunar exploration portfolio: drive a rover across a physically modelled stretch of the
Moon, with Earth in the black sky.

```bash
npm install
npm run dev        # http://localhost:5210, with hot reload and the debug overlay
```

| Key | Action |
|---|---|
| W / S (or ↑ / ↓) | Drive forward / reverse |
| A / D (or ← / →) | Steer |
| Shift | Turbo |
| Space | Brake |
| Mouse | Orbit and zoom the camera |
| E | Open the station you're at |
| Esc | Close it |
| Any key / click during the opening | Skip it |

| Command | Purpose |
|---|---|
| `npm run typecheck` | TypeScript, strict |
| `npm run lint` | ESLint |
| `npm test` | vitest: terrain, chunks, rocks, sky geometry, physics ground, rover handling, rover mechanisms, dust, ephemeris, reveal timeline, interaction, autodrive |
| `npm run build` | Production build into `dist/` |
| `npm run rover:build` | Rebuild the runtime rover from `references/rover/rover-source.glb` (`-- 30000 shadow` builds its shadow copy) |

Documentation:
- [Architecture](docs/ARCHITECTURE.md)
- [Lunar surface and its sources](docs/TERRAIN.md)
- [Rover](docs/ROVER.md)
- [Rover physics and driving](docs/PHYSICS.md)
- [Dust, tracks and effects](docs/VFX.md)
- [The lunar sky and its ephemeris](docs/SKY.md)
- [Loading and the holographic reveal](docs/REVEAL.md)
- [Exploration and interaction](docs/INTERACTION.md)
- [Gameplay: autodrive, camera, music](docs/GAMEPLAY.md)
- [Performance](docs/PERFORMANCE.md)
- [Assets and licences](docs/ASSETS.md)
- [Roadmap](docs/ROADMAP.md)
- [Roles](agents/README.md)

## Using the dedicated GPU (Windows laptops with two GPUs)

Windows chooses the GPU per browser. To run Chrome on the dedicated GPU (here the GTX 1650), run this in
PowerShell, then restart Chrome:

```powershell
$chrome = (Get-Item "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe").GetValue('')
New-Item -Path "HKCU:\Software\Microsoft\DirectX\UserGpuPreferences" -Force | Out-Null
Set-ItemProperty -Path "HKCU:\Software\Microsoft\DirectX\UserGpuPreferences" -Name $chrome -Value "GpuPreference=2;"
```

The game logs the GPU it got in the browser console (`[moon_poto] GPU: …`) and picks its quality from it.
