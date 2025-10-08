# 🤗 Hugging Face API Setup Guide

## Quick Setup (3 steps!)

### Step 1: Get Your Free Token
1. Go to [https://huggingface.co/settings/tokens](https://huggingface.co/settings/tokens)
2. Sign up for a free account (no credit card required!)
3. Click "New token"
4. Give it a name like "AI Summarizer"
5. Select "Read" permissions
6. Click "Generate a token"
7. **Copy the token** (it looks like `hf_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`)

### Step 2: Create Configuration File
Run this command in the backend directory:
```bash
python setup_env.py
```

### Step 3: Add Your Token
1. Open the `.env` file that was created
2. Find this line: `HUGGINGFACE_API_TOKEN=your_huggingface_token_here`
3. Replace `your_huggingface_token_here` with your actual token
4. Save the file

### Step 4: Restart the Server
```bash
cd backend
source .venv/bin/activate
python app.py
```

## 🎉 You're Done!

Now you can use both AI providers in the extension:
- **🏠 Local (Ollama)** - For privacy and speed
- **🤗 Hugging Face** - For free online AI (30k requests/month!)

## 🔧 Manual Setup (Alternative)

If you prefer to create the `.env` file manually:

1. Create a new file called `.env` in the `backend` directory
2. Copy this content:

```env
# AI Summarizer Backend Configuration
PORT=5001
SUMMARIZER_MODE=local
OLLAMA_MODEL=phi3:mini
HUGGINGFACE_API_TOKEN=your_huggingface_token_here
WHISPER_MODEL=base
```

3. Replace `your_huggingface_token_here` with your actual token
4. Save the file

## 🚨 Troubleshooting

**"Hugging Face token not configured"**
- Make sure you created the `.env` file in the `backend` directory
- Check that your token is correct (starts with `hf_`)
- Restart the backend server after adding the token

**"Invalid Hugging Face token"**
- Double-check your token from [https://huggingface.co/settings/tokens](https://huggingface.co/settings/tokens)
- Make sure there are no extra spaces or characters

**"Rate limit exceeded"**
- Hugging Face free tier has limits
- Wait a few minutes and try again
- Consider using Local (Ollama) for unlimited usage

## 💡 Pro Tips

- **Free Tier**: 30,000 requests per month
- **No Credit Card**: Completely free to use
- **Fast**: Usually responds in 1-3 seconds
- **Reliable**: Backed by Hugging Face's infrastructure

## 🔗 Useful Links

- [Hugging Face Tokens](https://huggingface.co/settings/tokens)
- [Hugging Face Models](https://huggingface.co/models)
- [API Documentation](https://huggingface.co/docs/api-inference)
