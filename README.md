# Recon Dashboard

Localhost recon tool GUI — wraps subfinder, httpx, naabu, katana with a live streaming interface.

## Prerequisites

Make sure these are installed in Kali (WSL):
- subfinder, httpx, naabu, katana
- Python 3, pip
- Node.js + npm

## Setup

### 1. Backend (WSL Kali terminal)

```bash
cd recon-dashboard/backend
pip install -r requirements.txt --break-system-packages
python app.py
```

Flask starts on http://0.0.0.0:5000

### 2. Frontend (second WSL terminal or Windows terminal)

```bash
cd recon-dashboard/frontend
npm install
npm run dev
```

React starts on http://localhost:3000

### 3. Open browser

Go to: http://localhost:3000

---

## Usage

1. Enter target domain (e.g. `testphp.vulnweb.com`)
2. Hit **▶ run** on any tool independently
3. Output streams live in each panel
4. Tool status badges (✓/✗) at the top show which tools are installed

## Tool behavior

| Tool | What it does | Input |
|------|-------------|-------|
| subfinder | Passive subdomain enum | domain |
| httpx | HTTP probe (status, title, tech) | domain or subdomains from subfinder |
| naabu | Port scan (top 100) | domain |
| katana | Web crawler (depth 2) | domain |

## Tip for httpx

If you run subfinder first, httpx will automatically pipe those subdomains as input instead of just scanning the root domain. Run subfinder → then httpx for best results.

## Legal

Only scan domains you own or have explicit written permission to test.
