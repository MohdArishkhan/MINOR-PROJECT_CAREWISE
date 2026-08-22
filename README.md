# Carewise — AI Medical Assistant

Carewise is an AI-powered health companion that helps people understand symptoms, decode lab reports, check medications, find nearby specialists, and talk through health concerns in plain language — all in one workspace, in multiple languages.

> **Carewise provides educational information only. It is not a diagnosis and does not replace professional medical care.** See [Disclaimer](#disclaimer).

Built in [Next.js](https://nextjs.org). This repository is linked to a [v0](https://v0.app) project — start new chats at the v0 link to continue development; merges to `main` deploy automatically.

---

## Features

### 💬 AI Chat Consult
Talk through symptoms, medications, or any health question with an AI assistant grounded in patient-safety guardrails. Supports:
- Text and voice input modes
- Persistent conversation view with assistant/user message threading
- **Export consultation** as a clinical SOAP-style summary (Subjective / Objective / Assessment / Plan), copyable or downloadable as PDF — useful to bring to an actual appointment

### 🧍 Interactive Symptom Mapper
A visual, front/back body diagram lets users tap a region (head, chest, abdomen, spine, limbs, skin, etc.) to see common associated symptoms, then hand that context straight to the AI chat for follow-up.

### 📄 Lab & Document Analysis
Upload a lab report, X-ray, or prescription (PDF, image, or text) and get a plain-language explanation of readable findings — without ever being told to start, stop, or change treatment based on it.

### 💊 Medication Safety
Two tools in one place:
- **Interaction checker** — list medications in chat for a personalized interaction review
- **Pill identifier** — upload a photo of a pill or medication label for AI vision analysis of likely identity, typical uses, and label directions (always paired with a "confirm with a pharmacist" reminder)

### 📚 Patient Knowledge
Ask about a specific result (blood sugar, blood pressure, cholesterol) or general health topics, and get context on what a number means and why it matters — written for patients, not clinicians.

### 🩺 Find a Specialist
Enter an Indian PIN code and a specialty (cardiology, dermatology, neurology, orthopedics, pediatrics, gynecology, ophthalmology, or general care) to get a ranked list of nearby real-world clinics and hospitals, including address, phone, website, and opening hours where available, sourced from OpenStreetMap.

### 🌐 Multi-language Interface
The entire UI — navigation, forms, buttons, and safety messaging — can be switched between English, Hindi, Spanish, Bengali, and Arabic (with automatic RTL layout for Arabic), with the preference remembered across sessions.

### 🚨 Always-on Safety Triage
A persistent banner across every screen flags red-flag symptoms (chest pain, trouble breathing, stroke signs, severe bleeding, loss of consciousness) and routes straight to an emergency-call action — this never depends on the user asking for it.

### 🔒 Privacy by Design
Conversations and uploads are handled with encryption in mind and are never shared without permission — no data is used to train models or shared with third parties without the user's consent.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js (App Router) |
| Language | TypeScript / React |
| Styling | Custom CSS (no framework), Google Fonts (DM Sans, Source Serif 4) |
| Icons | [lucide-react](https://lucide.dev) |
| AI | Google Gemini (chat, document analysis, pill identification, patient knowledge) |
| Location data | OpenStreetMap — [Nominatim](https://nominatim.org) (geocoding) + [Overpass API](https://overpass-api.de) (specialist/clinic search) |

---

## Getting Started

### Prerequisites
- Node.js 18.17 or later
- npm, yarn, or pnpm

### Installation

```bash
git clone <this-repo-url>
cd medical-assistant
npm install
```

### Environment variables

Create a `.env.local` file in the project root:

```bash
GEMINI_API_KEY=your_google_gemini_api_key
OPENAIROUTER_API_KEY="YOUR KEY FOR FALLBACK MECHANISM"
```

Get a Gemini API key from [Google AI Studio](https://aistudio.google.com/app/apikey). The specialist finder uses OpenStreetMap's public Nominatim and Overpass APIs, which don't require a key but are subject to their fair-use rate limits.

### Run the development server

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) to see the app. The main entry point is `app/page.tsx` — the app hot-reloads as you edit it.

### Build for production

```bash
npm run build
npm run start
```

---

## Project Structure

```
app/
├── page.tsx                     # Main app shell — sidebar, routing between views, i18n
├── globals.css                  # Design tokens and all component styling
└── api/
    ├── chat/route.ts            # AI chat consult endpoint
    ├── analyze-report/route.ts  # Lab report / document analysis endpoint
    ├── analyze-pill/route.ts    # Pill / medication label vision analysis endpoint
    ├── patient-knowledge/route.ts # Health topic & result explanation endpoint
    └── find-specialist/route.ts # PIN-based specialist/clinic search (India)
```

---

## API Overview

| Route | Method | Purpose |
|---|---|---|
| `/api/chat` | POST | Send conversation history, receive the assistant's next reply |
| `/api/analyze-report` | POST | Send a base64-encoded document, receive a plain-language analysis |
| `/api/analyze-pill` | POST | Send a base64-encoded image, receive identification and usage info |
| `/api/patient-knowledge` | POST | Send a topic, optional result value, and question; receive an explanation |
| `/api/find-specialist` | POST | Send a 6-digit Indian PIN code and specialty; receive nearby real-world providers ranked by specialty match and distance |

All routes return `{ error: string }` with an appropriate HTTP status on failure, so the UI can surface a clear message rather than fail silently.

---

## Roadmap Ideas

- Verified doctor experience/ratings via a licensed data source (e.g. Google Places, hospital directories) rather than open map data alone
- Persistent consultation history tied to a real user account
- Structured medication interaction lookups against a clinical drug database
- Voice-to-text and text-to-speech for the chat consult

---

## Disclaimer

Carewise is an educational tool. It does not provide medical diagnoses, does not replace a licensed healthcare professional, and should not be used to make treatment decisions on its own. In an emergency, always contact local emergency services immediately rather than relying on this app.

---

## Learn More

- [Next.js Documentation](https://nextjs.org/docs) — Next.js features and API
- [Learn Next.js](https://nextjs.org/learn) — an interactive Next.js tutorial
- [v0 Documentation](https://v0.app/docs) — learn about v0 and how to use it
