# MicrosoftAgentFramework

## Proctoring sample React app

This repository contains a lightweight sample React app that demonstrates client-side proctoring signals for online assessments.

### Features
- Consent modal before any monitoring begins.
- Camera/microphone checks via `getUserMedia`.
- Screen sharing checks via `getDisplayMedia`.
- Visibility/focus monitoring with warning banners.
- Periodic heartbeat events and an event log.

### Run the React app

```bash
npm install
npm run dev
```

### Optional proctoring event API

A minimal Express server stores received proctoring events in memory.

```bash
cd server
npm install
npm run dev
```

You can POST JSON to `http://localhost:4000/api/proctoring/events` to simulate server logging.

To send events directly from the React app, set an environment variable before starting Vite:

```bash
VITE_PROCTORING_ENDPOINT=http://localhost:4000/api/proctoring/events npm run dev
```
