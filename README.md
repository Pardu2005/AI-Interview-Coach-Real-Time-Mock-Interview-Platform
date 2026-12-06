# AI Interview Coach 🎙️🤖

An intelligent, real-time voice mock interview platform with resume-grounded technical questions and live webcam proctoring. Designed for entry-level candidates and freshers to simulate realistic technical interviews, practice verbal articulation, and receive instant, objective evaluation without hallucinations or generic HR filler.

---

## 🌟 Key Features

- **Resume-Grounded Technical Questions**: Automatically extracts skills, frameworks, and projects from uploaded candidate resumes (PDF or text). Every single question is strictly anchored in the resume text—zero invented projects, zero motivational fluff, and 100% focused on technical fundamentals and practical project implementation.
- **Real-Time Voice Interaction & Speech Synthesis**: Conducts interviews completely hands-free using the browser's native Web Speech API (`SpeechRecognition` and `SpeechSynthesis`) with natural pacing and accent configuration.
- **Live AI Webcam Proctoring**: Integrates MediaPipe FaceLandmarker to detect candidate face alignment, eye contact / gaze orientation, multi-face presence, and tab switching, providing gentle real-time warnings to maintain interview integrity.
- **Instant Per-Answer Evaluation**: Provides real-time rating (*Good*, *OK*, *Bad*), a 1-10 numerical score, and actionable feedback immediately after each spoken response.
- **Comprehensive Final Evaluation Report**: Generates a weighted performance score, breakdown by technical section, key demonstrated competencies, targeted areas of improvement, and a downloadable PDF report.

---

## 🏗️ Architecture

```
[Candidate Browser (React 19 + Vite)]
   │
   ├─► MediaPipe Vision (Local Face Landmark & Gaze Tracking)
   ├─► Web Speech API (Local Voice Recognition & Audio Synthesis)
   │
   ▼ REST API Calls (Proxy Server: Express + Node.js)
   ├─► /api/generate-questions  ──► NVIDIA NIM (nvidia/nemotron-3-ultra-550b-a55b)
   ├─► /api/evaluate-answer     ──► NVIDIA NIM (nvidia/nemotron-3-ultra-550b-a55b)
   └─► /api/generate-report     ──► NVIDIA NIM (nvidia/nemotron-3-ultra-550b-a55b)
```

- **Client**: Single-page application built with React 19, TypeScript, Tailwind CSS, Lucide icons, and MediaPipe Tasks Vision running on-device in the browser.
- **Server**: Express proxy server in Node.js/TypeScript that isolates the NVIDIA API key, validates prompts with strict anti-hallucination constraints, and streams clean structured JSON.
- **LLM Engine**: Powered by NVIDIA Nemotron 3 Ultra (`nvidia/nemotron-3-ultra-550b-a55b`) via the OpenAI-compatible NVIDIA NIM endpoint, with configurable reasoning for accuracy and speed.

---

## 💻 Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Motion
- **Computer Vision & Proctoring**: `@mediapipe/tasks-vision` (FaceLandmarker)
- **Backend**: Node.js, Express, tsx
- **LLM & Reasoning**: OpenAI SDK (`openai`, model: `nvidia/nemotron-3-ultra-550b-a55b` via NVIDIA NIM)
- **Voice & Speech**: Browser Web Speech API (`SpeechRecognition` & `SpeechSynthesis`)
- **Document Processing**: `pdfjs-dist`, `jspdf`, `html2canvas`

---

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v18.0.0 or higher)
- [npm](https://www.npmjs.com/) (bundled with Node.js)
- An NVIDIA API Key (obtain free at [build.nvidia.com/settings/api-keys](https://build.nvidia.com/settings/api-keys))

### 1. Clone the Repository

```bash
git clone https://github.com/Pardu2005/AI-Interview-Coach.git
cd AI-Interview-Coach
```

### 2. Install Dependencies

```bash
npm install
```

*(If using Python utilities, install dependencies using `pip install -r requirements.txt`)*

### 3. Configure Your Environment Key

Never hardcode or commit API keys. Create your local `.env` file from the example template:

**Windows PowerShell:**
```powershell
Copy-Item .env.example .env
```

**macOS / Linux:**
```bash
cp .env.example .env
```

Open `.env` in your editor and insert your private NVIDIA API key:

```env
NVIDIA_API_KEY="PASTE_YOUR_NVIDIA_KEY_HERE"
NVIDIA_MODEL="nvidia/nemotron-3-ultra-550b-a55b"
PORT=3000
```

*(Alternatively, you can copy `config_example.py` to `config_local.py` or `config_example.json` to `config_local.json`—both are pre-configured in `.gitignore`).*

### 4. Run the Application

```bash
npm run dev
```

Open your browser and navigate to:
```
http://localhost:3000
```

---

## 🔒 Security & Privacy Notice

- **API Keys are Never Committed**: All `.env`, `config_local.*`, and secret credential files are strictly ignored via `.gitignore`.
- **Client-Safe Architecture**: The React client communicates with the server via backend proxy routes (`/api/*`). The API key is never exposed to client-side bundles or browser DevTools.
- **On-Device Vision**: Webcam proctoring is computed directly on your local device using client-side WebAssembly delegates; raw video feeds are never transmitted or stored on remote servers.

---

## 📄 License

MIT License. Developed for technical mock interview preparation and portfolio demonstration.
