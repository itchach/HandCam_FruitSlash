# FRUIT SLASH — Webcam-Controlled Arcade Game

A browser-based, real-time webcam arcade game built with **HTML5 Canvas**, **WebRTC**, and **MediaPipe Hand Landmarker** (`landmark #8` index fingertip tracking). Designed for Career Fair booths and desktop displays.

## Features

- **Index Fingertip Blade Tracking**: Uses MediaPipe Hand Landmarker (`landmark #8`) to track your real index fingertip in real time with mirrored coordinate mapping.
- **Unified Main Gameplay Camera View**: Combines the `assets/backgrounds/game-background.png` arena background, a softly blended live webcam feed, flying fruits, glowing slicing trail, and particle effects in one seamless canvas.
- **8 Recognizable Fruits + Special Objects**: Apple, Watermelon, Orange, Banana, Strawberry, Pineapple, Coconut, Grapes, plus **Golden Fruits** (`+50`), **2X Multiplier Fruits**, and **Bombs** (`-20` & `-1 life`).
- **Career Fair Ready**: Player Setup with camera & hand-tracking verification, dedicated Camera Test screen with 21-landmark debug overlay, How to Play tutorial, Pause system, Game Over stats, and a persistent **Top 10 Leaderboard** (`localStorage`).
- **Synthesized Web Audio SFX & Music**: Zero external audio file dependencies, with Sound/Music toggles and Volume slider.

## How to Run Locally

Because WebRTC (`getUserMedia`) and ES Modules require a secure context (`http://localhost` or `https://`), serve the folder with a local web server rather than opening `index.html` via `file://`.

### Option 1: VS Code Live Server
1. Open the `Take_a_slice` folder in VS Code.
2. Right-click `index.html` and choose **Open with Live Server**.

### Option 2: Node.js (`npx serve`)
```bash
cd Take_a_slice
npx serve .
```
Then open `http://localhost:3000` in **Google Chrome** or **Microsoft Edge**.

### Option 3: Python HTTP Server
```bash
cd Take_a_slice
python -m http.server 8080
```
Then open `http://localhost:8080` in **Google Chrome** or **Microsoft Edge**.

## Controls & Tips

- Stand or sit in front of your webcam with good lighting.
- Raise either your left or right hand and point your **index finger**.
- Swipe swiftly across fruits to slice them into two rotating halves!
