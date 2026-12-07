# Space Force

A vertical-scrolling arcade space shoot 'em up built with **Three.js**, **HTML5 Canvas**, **TypeScript**, and **Vite**, inspired by *Sky Force* and *Sky Force Reloaded*. Switch live between **3 distinct visual engines** right from the Hangar top bar:

## Features

- **3 Playable Visual Engines (1-Click Switcher):**
  - **3D Sci-Fi (Three.js + WebGL):** Angled top-down camera, banking 3D starfighters, dynamic explosion/laser lighting, tuned `UnrealBloomPass`, and live 3D Hangar showcase.
  - **Retro 32-Bit Pixel Art (HTML5 Canvas 2D):** Integer-scaled low-res pixel buffer (`image-rendering: pixelated`), custom procedural pixel-art sprite sheets, giant scrolling pixel battlecruiser hull, chunky multi-frame arcade explosions, and retro arcade HUD styling.
  - **Sleek Neon / Vector (HTML5 Canvas 2D HiDPI):** Luminous geometric starfighters, hexagonal multi-ring bosses, tactical orbital radar grid, electric wing arcs, and ultra-high-contrast bullet-hell readability.
- **3 Handcrafted Space Sectors & Multi-Phase Bosses:**
  - **Sector 01 — Orbital Shipyard:** Low Earth orbit drydocks and the **Aegis Carrier** boss (destructible wing missile pods + telegraphed hyper-beam).
  - **Sector 02 — Helios Asteroid Belt:** Tumbling 3D asteroid belt, mining rigs, and the **Kronos Drill-Cruiser** boss.
  - **Sector 03 — Iron Dreadnought Core:** Trench flight over a flagship hull and the **Omega Dreadnought** twin-beam boss.
- **Star Economy & Permanent Hangar Upgrades:** Collect spinning 3D stars to upgrade Hull Plating, Main Cannon, Wing Cannons, Homing Missiles, Star Magnet, Energy Shield, Orbital Laser, and Mega Bomb (saved in `localStorage`).
- **3 Unlockable Starfighters:** *Vanguard Mk.I*, *Aegis Bastion*, and *Spectre Phantom*, unlockable via Stars or Stage Medals.
- **4-Medal Mastery & Difficulty Tiers:** Earn 70% Destroyed, 100% Destroyed, All Astronauts Rescued, and Untouched medals to unlock **Hard (1.5× ★)** and **Insane (2.25× ★)** difficulties.
- **Procedural Web Audio:** Built-in synth SFX and toggleable adaptive space soundtrack with zero external audio assets.

## Controls

- **Steer:** Mouse (**Follow** or **Click & Drag** toggleable), **WASD / Arrow Keys**, or **Gamepad Left Stick / D-Pad** (auto-fire enabled)
- **Active Abilities:**
  - Keyboard: `1` / `Q` (Energy Shield), `2` / `E` (Orbital Laser), `3` / `R` (Mega Bomb)
  - Controller (8BitDo Ultimate 2 Wireless, Xbox, PlayStation, Switch Pro): `LB` / `A` (Energy Shield), `RB` / `X` (Orbital Laser), `RT` / `LT` / `B` (Mega Bomb)
- **Pause & Menus:** `P` / `Esc` or `Start` / `Options` (use `LB` / `RB` and `D-Pad` to navigate Hangar tabs, `A` to launch/resume/retry)

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
npm run preview
```
