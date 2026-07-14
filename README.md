# NEO OS Final Advanced Edition

This package combines all implemented phases into one desktop-first personal AI operating system.

## Included

- React, TypeScript and futuristic responsive UI
- Express API and MongoDB authentication
- Streaming AI chat
- Browser voice recognition and TTS
- Wake phrases
- Electron desktop app and system tray
- Safe app opening and YouTube search
- Secure workspace file creation/editing
- Memory brain and retrieval
- Typed tool engine with risk levels and audit logs
- Screenshot and vision analysis
- Project analysis, scores, search, patch preview and undo
- Study command center
- Career/job tracker
- Smart task system
- Automation definitions
- Multi-agent review pipeline
- Integration connector status framework
- Local AI configuration status
- Honest demo mode

## Install

```powershell
npm install
Copy-Item apps\api\.env.example apps\api\.env
Copy-Item apps\web\.env.example apps\web\.env
```

## Run

Terminal 1:

```powershell
npm run dev -w @neo/api
```

Terminal 2:

```powershell
npm run dev:desktop
```

## Production build

```powershell
npm run build
```

## Important truth about the “final” build

This is the most advanced integrated source package in this project series, but external platforms still require their real services:

- Gmail, Calendar, GitHub, Slack, Discord and Notion require OAuth apps, callback routes, encrypted token storage and provider-specific health calls.
- Fully local wake word requires Porcupine/openWakeWord native service.
- Local Whisper and Piper must run as separate local services.
- Automation definitions are stored, but recurring execution requires a BullMQ/Redis scheduler worker.
- YouTube autoplay may be blocked by browser policy.
- Multi-agent live output uses one configured provider unless separate model credentials are added.
- Arbitrary shell execution and silent file editing remain intentionally disabled.

NEO never reports an integration as connected merely because an environment variable exists.

## Professional Voice-First UI Update

This build includes a new NEO identity/logo, a professional Jarvis-inspired command center, active-agent status rail, one-click voice core, quick commands, always-on-by-default wake listener preference, continuous conversation by default, and the existing desktop/coding/browser/file/memory/vision tools.

Important: desktop actions require the Electron desktop app (`npm run dev:desktop`) because a normal browser cannot safely control Windows applications.
