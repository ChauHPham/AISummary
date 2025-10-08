# AI Summarizer Setup Guide

## 🎯 Quick Start

Your extension now supports **2 AI providers**:

1. **🏠 Local (Ollama)** - Private, fast, free
2. **🤗 Hugging Face** - Free online AI (30k requests/month)

## 🚀 Setup Instructions

### Option 1: Local Ollama (Default)
```bash
# Install Ollama
curl -fsSL https://ollama.ai/install.sh | sh

# Pull a model
ollama pull phi3:mini

# Start your backend
cd backend
python app.py
```

### Option 2: Hugging Face (Free Online)
1. Go to [Hugging Face Settings](https://huggingface.co/settings/tokens)
2. Create a free token
3. Create `.env` file in backend folder:
```bash
HUGGINGFACE_TOKEN=your_token_here
```
4. Start backend: `python app.py`


## 📦 Publishing to Chrome Web Store

### For Local Users:
- Keep using local Ollama
- No additional setup needed

### For Online Users:
- Deploy backend to cloud (Heroku, Railway, Vercel)
- Update extension to point to your deployed URL
- Users can choose Hugging Face (free)

## 🔧 Backend Deployment

### Heroku Example:
```bash
# Install Heroku CLI
# Create Procfile
echo "web: python app.py" > Procfile

# Deploy
git init
git add .
git commit -m "Initial commit"
heroku create your-app-name
git push heroku main
```

### Environment Variables on Heroku:
```bash
heroku config:set HUGGINGFACE_TOKEN=your_token
```

## 🎨 Extension Features

- **AI Provider Selection**: Choose between local/online AI
- **Multiple Styles**: Simple, detailed, bullet points, outline
- **Export Options**: Save as TXT or to extension storage
- **Quiz Generation**: Create quizzes from content
- **Saved Summaries**: View and manage past summaries

## 💡 Tips

- **Development**: Use local Ollama for testing
- **Publishing**: Deploy backend and use Hugging Face for free tier
- **Privacy**: Local Ollama keeps everything on your machine
- **Quality**: Hugging Face provides good results and is completely free
