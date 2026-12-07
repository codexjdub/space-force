# Space Force

A 3D vertical-scrolling arcade space shoot 'em up built with **Three.js**, **TypeScript**, and **Vite**, inspired by *Sky Force* and *Sky Force Reloaded*.

## Features

- **3D WebGL Engine & Post-Processing:** Angled top-down camera, banking starfighters, dynamic explosion/laser lighting, tuned `UnrealBloomPass`, and a live interactive 3D Hangar showcase.
- **3 Handcrafted Space Sectors & Multi-Phase Bosses:**
  - **Sector 01 — Orbital Shipyard:** Low Earth orbit drydocks and the **Aegis Carrier** boss (destructible wing missile pods + telegraphed hyper-beam).
  - **Sector 02 — Helios Asteroid Belt:** Tumbling 3D asteroid belt, mining rigs, and the **Kronos Drill-Cruiser** boss.
  - **Sector 03 — Iron Dreadnought Core:** Trench flight over a flagship hull and the **Omega Dreadnought** twin-beam boss.
- **Star Economy & Permanent Hangar Upgrades:** Collect spinning 3D stars to upgrade Hull Plating, Main Cannon, Wing Cannons, Homing Missiles, Star Magnet, Energy Shield, Orbital Laser, and Mega Bomb (saved in `localStorage`).
- **3 Unlockable Starfighters:** *Vanguard Mk.I*, *Aegis Bastion*, and *Spectre Phantom*, unlockable via Stars or Stage Medals.
- **4-Medal Mastery & Difficulty Tiers:** Earn 70% Destroyed, 100% Destroyed, All Astronauts Rescued, and Untouched medals to unlock **Hard (1.5× ★)** and **Insane (2.25× ★)** difficulties.
- **Procedural Web Audio:** Built-in synth SFX and toggleable adaptive space soundtrack with zero external audio assets.

## Controls

- **Steer:** Mouse (**Follow** or **Click & Drag** toggleable) or **WASD / Arrow Keys** (auto-fire enabled)
- **Active Abilities:** `1` / `Q` (Energy Shield), `2` / `E` (Orbital Laser), `3` / `R` (Mega Bomb)
- **Pause:** `P` or `Esc`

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
