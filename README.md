# VDS.LEGA.DJ MOBILE PRO

Offline-first landscape DJ audio & video mixing studio built with React, TypeScript, Tailwind CSS, Web Audio API, and PWA offline caching.

## Features
- Dual decks (Deck A Blue / Deck B Red) with bidirectional vinyl scratching, pitch bend, 4 Hot Cues, and Auto Scratch FX (`Baby`, `Chirp`, `Crab`, `Spin`)
- Algoriddim djay-style center dual stacked RGB Spectrum Waveforms + live upward-rising FFT spectrum analyzer
- Movable central HD Video Preview (dock left/center/right or drag freely) with editable DJ logo name, direct video scratching, and Video FX (`Fade`, `Zoom`, `Mirror`, `Blur`)
- 3-band EQ mixer, volume faders, Master Volume, Headphone Cue A/B, stereo VU meters, and crossfader (`Smooth` / `Scratch`)
- 11 real-time Web Audio FX (`FX1`: Echo, Reverb, Flanger, LPF, Delay; `FX2`: Crush, Gate, Phaser, Chorus, HPF, Brake)
- Sampler (`Applause`, `Horn`, `Siren`, `Boom`) + 4 offline phone Jingle slots saved in IndexedDB
- 2 switchable skins: **Hardware** and **djay Neon**
- **Lite Mode** auto-enabled for 4GB RAM / Android 11+ devices
- Mix recording (`MediaRecorder`), Music/Video libraries, and Playlists

## Build Offline Web / PWA
```bash
npm install
npm run build
```
The compiled offline-ready bundle is written to `dist/` with relative asset paths (`./`) and service worker caching (`sw.js`).

## Package as Android 11+ APK (minSdk 30)
Open **More → Android Studio Files** inside the running app to download `AndroidManifest.xml`, `MainActivity.kt` (Media3 + immersive landscape + audio focus), and `build.gradle.kts` (`minSdk = 30`, R8 minification & shrinking enabled). Copy the built `dist/` files into `app/src/main/assets/www/` and build your APK in Android Studio.
