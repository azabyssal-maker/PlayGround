# PlayGround

<!-- omgithub:readme:start -->
## 🚀 Build, play, and remix with OMGithub

**Created using [OMGithub.com](https://go.ondev.store/).**

[![OMGithub](https://img.shields.io/badge/OMGithub-Open%20project-orange?style=for-the-badge)](https://go.ondev.store/azabyssal-maker/PlayGround)
[![GitHub](https://img.shields.io/badge/GitHub-Source-181717?logo=github&style=for-the-badge)](https://github.com/azabyssal-maker/PlayGround)

- 🎮 [Open the project](https://go.ondev.store/azabyssal-maker/PlayGround).
- ✨ [Remix this project](https://go.ondev.store/azabyssal-maker/PlayGround?remix=1).
- 💻 [Explore the source](https://github.com/azabyssal-maker/PlayGround).
- 🛠️ [Check build runs](https://github.com/azabyssal-maker/PlayGround/actions).
- 🐛 [Report an issue](https://github.com/azabyssal-maker/PlayGround/issues).
- 👤 [Explore the creator's projects](https://go.ondev.store/azabyssal-maker).
- 🌍 [Create with OMGithub](https://go.ondev.store/).
<!-- omgithub:readme:end -->

## Run locally

This project uses a small Node.js server for both the website and the private Gemini API proxy. Node.js 20 or newer is required; no npm packages need to be installed.

```bash
./start.sh
```

Open the address printed by the server (usually `http://localhost:3000`). To enable AI chat and Google Search grounding, create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey) and set it on the server before starting:

```bash
AI_API_KEY="your-key" ./start.sh
```

You can alternatively use `GEMINI_API_KEY`. The default model is `gemini-2.5-flash`; override it with `GEMINI_MODEL` if needed. The key stays on the server and is not sent to the browser. Without a key, the site still loads, but AI chat and search are unavailable. API availability, free quotas, model access, and Google Search grounding limits depend on Google's current account and region policies. Mori's spoken replies use your browser's built-in speech synthesis and do not require an API key.

## Features

- **Weather:** Mori asks the browser for location permission, then uses Open-Meteo for current weather and Open-Meteo geocoding for manual city lookup. If permission is denied or a network request fails, Mori shows a clear fallback instead of inventing weather data. Location lookup is refreshed manually or by the weather button.
- **Workspace:** Local notes and today's plan are stored in `localStorage` on the current browser/device.
- **Agent workspace:** Research, planning, and writing modes turn a goal into a structured prompt for Mori's model-backed chat. This is a safe task assistant: it does not claim operating-system access, autonomous shell execution, or unlimited background control.
- **Chrome Side Panel:** The `chrome-extension` directory contains a Manifest V3 side-panel extension that loads Mori in Chrome. It reuses the Mori server and does not store AI keys in extension code.

## Chrome installation

1. Start Mori locally with `./start.sh`.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode**.
4. Choose **Load unpacked** and select the project's `chrome-extension` directory.
5. Open Mori from the extensions button and pin it, or click the Mori action to open the Side Panel.

The extension expects Mori at `http://127.0.0.1:3000/` by default. If Mori is hosted elsewhere, enter that complete URL when prompted. For a published extension or remote deployment, the server URL must use HTTPS and permit embedding in Chrome; browser, location, and iframe policies may also require the deployment to be served securely.
