#!/usr/bin/env python3
"""
Setup script to create .env file for AI Summarizer Backend
"""

import os

def create_env_file():
    """Create .env file with template configuration"""
    
    env_content = """# AI Summarizer Backend Configuration

# Server Configuration
PORT=5001

# AI Model Configuration
SUMMARIZER_MODE=local
OLLAMA_MODEL=phi3:mini

# Hugging Face API Configuration
# Get your free token from: https://huggingface.co/settings/tokens
# No credit card required - 30k requests/month free!
HUGGINGFACE_API_TOKEN=your_huggingface_token_here

# OpenAI Configuration (optional - if you want to use OpenAI instead)
# OPENAI_API_KEY=your_openai_api_key_here
# OPENAI_MODEL=gpt-3.5-turbo

# Whisper Configuration
WHISPER_MODEL=base
"""
    
    env_file_path = ".env"
    
    if os.path.exists(env_file_path):
        print(f"⚠️  {env_file_path} already exists!")
        response = input("Do you want to overwrite it? (y/N): ").strip().lower()
        if response != 'y':
            print("❌ Setup cancelled.")
            return
    
    try:
        with open(env_file_path, 'w') as f:
            f.write(env_content)
        
        print("✅ .env file created successfully!")
        print("\n📝 Next steps:")
        print("1. Get your free Hugging Face token from: https://huggingface.co/settings/tokens")
        print("2. Open the .env file and replace 'your_huggingface_token_here' with your actual token")
        print("3. Save the file")
        print("4. Restart the backend server")
        print("\n🎉 You'll then be able to use both Local (Ollama) and Hugging Face AI providers!")
        
    except Exception as e:
        print(f"❌ Error creating .env file: {e}")

if __name__ == "__main__":
    print("🤖 AI Summarizer Backend Setup")
    print("=" * 40)
    create_env_file()
