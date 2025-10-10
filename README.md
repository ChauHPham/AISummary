# TLDR (AI Summarizer)

<img width="768" height="1202" alt="TLDR" src="https://github.com/user-attachments/assets/c8049f9b-161a-49cf-9e50-13909ad90e0d" />


This bundle includes:
- **backend/** Flask server with both **cloud (Hugging Face)** and **local (Ollama)** summarization
- **summarizer-extension/** Chrome extension to summarize any page

## macOS Quick Start

### 1) Backend
```bash
cd backend
./setup_mac.sh
cp .env.example .env
# Edit .env:
#   - If using Hugging Face: set HUGGINGFACE_TOKEN
#   - If using local: ensure Ollama installed (https://ollama.com) and `ollama run phi3:mini`
source .venv/bin/activate
python app.py
```

The server runs at http://localhost:5001

Health check:
```bash
curl http://localhost:5001/health
```

### 2) Chrome Extension
- Open Chrome → `chrome://extensions`
- Enable **Developer mode**
- **Load unpacked** → select `summarizer-extension`

### 3) Use
- Open any article → click **AI Article Summarizer** → *Summarize Current Page*

## Notes

- If you choose **local summarization**, install **Ollama** and pull a model (e.g., `ollama pull phi3:mini`).
- For security: keep your `HUGGINGFACE_TOKEN` in `.env` (do not hardcode in extensions).
