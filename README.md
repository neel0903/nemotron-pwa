# Nemo — Personal AI PWA

An installable Progressive Web App for everyday life and development, powered by **NVIDIA Nemotron 3 Ultra** (550B MoE, 55B active) via the free OpenRouter endpoint.

## Features

| Tab | What it does |
|---|---|
| **Chat** | General assistant with streaming replies, Markdown, collapsible reasoning, and saved history |
| **Dev** | Coding helper with presets: .NET / C#, Oracle PL/SQL, Web / React, Python / Django, SSRS / Crystal, Linux / DevOps |
| **Planner** | To-dos (due date, priority, Today/Upcoming filters), **Plan my day** with AI, and Markdown notes with AI *Tidy up / Summarize / Extract to-dos* |
| **Prompts** | One-tap templates (summarize, draft email, translate to Gujarati, code review, explain error, optimize SQL, xUnit tests, commit message). Add your own with `{{input}}` |
| **Settings** | API key, model, reasoning effort, temperature, "About me" context, backup export/import |

Works offline for the app shell and your saved data. AI calls need a connection.

## Stack

React 19 · TypeScript · Vite 8 · Tailwind CSS v4 · vite-plugin-pwa (Workbox) · Dexie (IndexedDB) · react-markdown

## Setup

1. Create a free key at <https://openrouter.ai/settings/keys>.
2. Open the app → **Settings** → paste the key → **Test connection**.
3. On your phone: open the site → *Share → Add to Home Screen* (iOS) or *Install app* (Android/Chrome).

### Privacy

- Your key and all data stay **in your browser** (localStorage + IndexedDB). There is no server.
- The **free** Nemotron endpoint is logged by NVIDIA. Don't send confidential work code or personal data. Switch to the paid model in Settings if needed.

## Develop

```bash
npm install
npm run dev        # http://localhost:5173/nemotron-pwa/
npm run build      # production build in dist/
npm run preview
```

## Deploy

Pushing to `main` builds the app and deploys it to GitHub Pages through `.github/workflows/deploy.yml`.
One-time step: **Repo → Settings → Pages → Source: GitHub Actions**.

Site URL: `https://<user>.github.io/nemotron-pwa/`
