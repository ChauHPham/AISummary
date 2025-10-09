from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
import os
import requests
import tempfile
import logging
import time
from datetime import datetime

# --- Optional local transcription ---
try:
    import whisper
except Exception:
    whisper = None

# --- PDF processing ---
try:
    import PyPDF2
    import io
except Exception:
    PyPDF2 = None

load_dotenv()

# Configure logging
def setup_logging():
    """Setup structured logging with file and console output"""
    log_format = '%(asctime)s - %(name)s - %(levelname)s - %(message)s'
    
    # Create logs directory if it doesn't exist
    os.makedirs('logs', exist_ok=True)
    
    # Configure logging
    logging.basicConfig(
        level=logging.INFO,
        format=log_format,
        handlers=[
            logging.FileHandler('logs/app.log'),
            logging.StreamHandler()
        ]
    )
    
    # Set specific loggers
    logging.getLogger('requests').setLevel(logging.WARNING)  # Reduce requests library noise
    logging.getLogger('urllib3').setLevel(logging.WARNING)   # Reduce urllib3 noise
    
    return logging.getLogger(__name__)

# Initialize logging
logger = setup_logging()

app = Flask(__name__)
CORS(app)

# Config - Hybrid AI (Local + Online)
OLLAMA_HOST = os.getenv("OLLAMA_HOST", "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "phi3:mini")
WHISPER_MODEL = os.getenv("WHISPER_MODEL", "base")  # tiny/base/small/medium/large

# Online AI Config
HUGGINGFACE_TOKEN = os.getenv("HUGGINGFACE_API_TOKEN")
HUGGINGFACE_MODEL = os.getenv("HUGGINGFACE_MODEL", "facebook/bart-large-cnn")

# Lazy init
_whisper_model = None

def get_whisper_model():
    global _whisper_model
    if _whisper_model is None:
        if whisper is None:
            raise RuntimeError("whisper package not installed. Install it to use transcription.")
        _whisper_model = whisper.load_model(WHISPER_MODEL)
    return _whisper_model

def summarize_with_ollama(prompt):
    """Summarize using local Ollama"""
    start_time = time.time()
    prompt_length = len(prompt)
    
    logger.info(f"Starting Ollama request - Model: {OLLAMA_MODEL}, Prompt length: {prompt_length} chars")
    
    try:
        r = requests.post(
            f"{OLLAMA_HOST}/api/generate",
            json={"model": OLLAMA_MODEL, "prompt": prompt, "stream": False},
            timeout=120
        )
        
        duration = time.time() - start_time
        
        if r.status_code != 200:
            logger.error(f"Ollama request failed - Status: {r.status_code}, Duration: {duration:.2f}s, Response: {r.text}")
            raise Exception(f"Ollama request failed: {r.text}")
        
        response = r.json().get("response", "").strip()
        response_length = len(response)
        
        logger.info(f"Ollama request completed - Duration: {duration:.2f}s, Response length: {response_length} chars")
        return response
        
    except requests.exceptions.Timeout:
        duration = time.time() - start_time
        logger.error(f"Ollama request timeout - Duration: {duration:.2f}s")
        raise Exception("Ollama request timed out after 120 seconds")
    except requests.exceptions.ConnectionError:
        duration = time.time() - start_time
        logger.error(f"Ollama connection error - Duration: {duration:.2f}s, Host: {OLLAMA_HOST}")
        raise Exception(f"Cannot connect to Ollama at {OLLAMA_HOST}. Is Ollama running?")
    except Exception as e:
        duration = time.time() - start_time
        logger.error(f"Ollama request error - Duration: {duration:.2f}s, Error: {str(e)}")
        raise

def summarize_with_huggingface(text):
    """Summarize using Hugging Face API"""
    start_time = time.time()
    original_length = len(text)
    
    if not HUGGINGFACE_TOKEN:
        logger.error("Hugging Face token not configured")
        raise Exception("Hugging Face token not configured. Please add HUGGINGFACE_API_TOKEN to your .env file")
    
    headers = {"Authorization": f"Bearer {HUGGINGFACE_TOKEN}"}
    
    # Clean and truncate text if it's too long (BART has token limits)
    max_length = 1024  # Conservative limit for BART
    if len(text) > max_length:
        text = text[:max_length] + "..."
        logger.warning(f"Text truncated from {original_length} to {len(text)} chars for Hugging Face API")
    
    logger.info(f"Starting Hugging Face request - Model: {HUGGINGFACE_MODEL}, Text length: {len(text)} chars")
    
    # For BART model, we send the text directly (it's designed for summarization)
    payload = {
        "inputs": text,
        "parameters": {
            "max_length": 150,  # Limit summary length
            "min_length": 30,   # Minimum summary length
            "do_sample": False,  # Deterministic output
            "early_stopping": True  # Stop when summary is complete
        }
    }
    
    try:
        r = requests.post(
            f"https://api-inference.huggingface.co/models/{HUGGINGFACE_MODEL}",
            headers=headers,
            json=payload,
            timeout=60
        )
        
        duration = time.time() - start_time
        
        if r.status_code != 200:
            logger.error(f"Hugging Face request failed - Status: {r.status_code}, Duration: {duration:.2f}s, Response: {r.text}")
            error_msg = f"Hugging Face request failed (status {r.status_code}): {r.text}"
            if r.status_code == 401:
                error_msg = "Invalid Hugging Face token. Please check your HUGGINGFACE_API_TOKEN in .env file"
            elif r.status_code == 429:
                error_msg = "Hugging Face rate limit exceeded. Please try again later"
            elif r.status_code == 400:
                error_msg = "Text too long or invalid format. Try with shorter text or use Local (Ollama) instead."
            raise Exception(error_msg)
        
        result = r.json()
        if isinstance(result, list) and len(result) > 0:
            summary = result[0].get("summary_text", "").strip()
        elif isinstance(result, dict) and "summary_text" in result:
            summary = result["summary_text"].strip()
        else:
            summary = str(result)
        
        # Clean up the summary to remove any unwanted prefixes or formatting
        if summary.startswith("BBC News") or summary.startswith("CNN") or summary.startswith("Reuters"):
            # If it's generating news-style summaries, try to extract the actual content
            lines = summary.split('\n')
            for line in lines:
                if not any(news_prefix in line for news_prefix in ["BBC News", "CNN", "Reuters", "Associated Press"]):
                    summary = line.strip()
                    break
        
        summary_length = len(summary)
        logger.info(f"Hugging Face request completed - Duration: {duration:.2f}s, Summary length: {summary_length} chars")
        return summary
        
    except requests.exceptions.Timeout:
        duration = time.time() - start_time
        logger.error(f"Hugging Face request timeout - Duration: {duration:.2f}s")
        raise Exception("Hugging Face request timed out after 60 seconds")
    except requests.exceptions.ConnectionError:
        duration = time.time() - start_time
        logger.error(f"Hugging Face connection error - Duration: {duration:.2f}s")
        raise Exception("Cannot connect to Hugging Face API. Check your internet connection.")
    except Exception as e:
        duration = time.time() - start_time
        logger.error(f"Hugging Face request error - Duration: {duration:.2f}s, Error: {str(e)}")
        raise

def extract_text_from_pdf(file):
    """Extract text from uploaded PDF file"""
    if PyPDF2 is None:
        logger.error("PyPDF2 not installed for PDF processing")
        raise Exception("PyPDF2 not installed. Please install it to process PDF files.")
    
    try:
        logger.info(f"Starting PDF text extraction - Filename: {file.filename}")
        start_time = time.time()
        
        # Read the PDF file
        pdf_reader = PyPDF2.PdfReader(file)
        num_pages = len(pdf_reader.pages)
        text = ""
        
        # Extract text from all pages
        for page_num in range(num_pages):
            page = pdf_reader.pages[page_num]
            page_text = page.extract_text()
            text += page_text + "\n"
        
        extracted_text = text.strip()
        duration = time.time() - start_time
        
        logger.info(f"PDF text extraction completed - Pages: {num_pages}, Text length: {len(extracted_text)} chars, Duration: {duration:.2f}s")
        return extracted_text
        
    except Exception as e:
        duration = time.time() - start_time if 'start_time' in locals() else 0
        logger.error(f"PDF text extraction failed - Duration: {duration:.2f}s, Error: {str(e)}")
        raise Exception(f"Failed to extract text from PDF: {str(e)}")

@app.route("/summarize-pdf", methods=["POST"])
def summarize_pdf():
    """Summarize uploaded PDF file"""
    start_time = time.time()
    
    if "file" not in request.files:
        logger.warning("PDF summarize request without file")
        return jsonify({"error": "No PDF file uploaded"}), 400
    
    file = request.files["file"]
    if file.filename == "":
        logger.warning("PDF summarize request with empty filename")
        return jsonify({"error": "No file selected"}), 400
    
    if not file.filename.lower().endswith('.pdf'):
        logger.warning(f"PDF summarize request with non-PDF file: {file.filename}")
        return jsonify({"error": "File must be a PDF"}), 400
    
    # Get AI provider and style from form data
    ai_provider = request.form.get("ai_provider", "local")
    style = request.form.get("style", "simple")
    
    logger.info(f"Starting PDF summarization - File: {file.filename}, Provider: {ai_provider}, Style: {style}")
    
    try:
        # Extract text from PDF
        text = extract_text_from_pdf(file)
        
        if not text.strip():
            logger.warning(f"No text extracted from PDF: {file.filename}")
            return jsonify({"error": "No text found in PDF"}), 400
        
        # Choose AI provider and summarize
        if ai_provider == "local":
            # Create prompt based on style
            style_prompts = {
                "simple": f"Summarize the following text in 2-3 clear, concise sentences:\n\n{text}",
                "detailed": f"Create detailed notes from the following text. Include key points, important details, and main concepts:\n\n{text}",
                "bullet": f"Summarize the following text as bullet points. Extract the main ideas and key information:\n\n{text}",
                "outline": f"Create an outline format summary of the following text. Use headings and subheadings to organize the main topics:\n\n{text}"
            }
            prompt = style_prompts.get(style, style_prompts["simple"])
            summary = summarize_with_ollama(prompt)
            model_name = OLLAMA_MODEL
        elif ai_provider == "huggingface":
            # For Hugging Face, we pass the original text directly
            summary = summarize_with_huggingface(text)
            model_name = HUGGINGFACE_MODEL
        else:
            logger.error(f"Unknown AI provider for PDF: {ai_provider}")
            return jsonify({"error": f"Unknown AI provider: {ai_provider}"}), 400
        
        total_duration = time.time() - start_time
        logger.info(f"PDF summarization completed - File: {file.filename}, Duration: {total_duration:.2f}s, Summary length: {len(summary)} chars")
        
        return jsonify({
            "summary": summary,
            "mode": ai_provider,
            "model": model_name,
            "style": style,
            "filename": file.filename,
            "text_length": len(text)
        })
        
    except Exception as e:
        total_duration = time.time() - start_time
        logger.error(f"PDF summarization failed - File: {file.filename}, Duration: {total_duration:.2f}s, Error: {str(e)}")
        return jsonify({"error": f"PDF processing failed: {str(e)}"}), 500

@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "ok": True,
        "modes": {
            "local": {
                "ollama_host": OLLAMA_HOST,
                "ollama_model": OLLAMA_MODEL,
                "available": True
            },
            "huggingface": {
                "model": HUGGINGFACE_MODEL,
                "available": bool(HUGGINGFACE_TOKEN)
            }
        },
        "whisper": WHISPER_MODEL,
        "pdf_support": PyPDF2 is not None
    })

@app.route("/summarize", methods=["POST"])
def summarize():
    start_time = time.time()
    data = request.get_json(silent=True) or {}
    text = data.get("text", "")
    
    if not text.strip():
        logger.warning("Summarize request with empty text")
        return jsonify({"error": "No text provided"}), 400

    # Get style and AI provider from request
    style = data.get("style", "simple")
    ai_provider = data.get("ai_provider", "local")  # local, huggingface
    
    logger.info(f"Starting text summarization - Text length: {len(text)} chars, Provider: {ai_provider}, Style: {style}")
    
    # Different prompts based on style
    style_prompts = {
        "simple": f"Summarize the following text in 2-3 clear, concise sentences:\n\n{text}",
        "detailed": f"Create detailed notes from the following text. Include key points, important details, and main concepts:\n\n{text}",
        "bullet": f"Summarize the following text as bullet points. Extract the main ideas and key information:\n\n{text}",
        "outline": f"Create an outline format summary of the following text. Use headings and subheadings to organize the main topics:\n\n{text}"
    }
    
    prompt = style_prompts.get(style, style_prompts["simple"])
    
    try:
        # Choose AI provider
        if ai_provider == "local":
            summary = summarize_with_ollama(prompt)
            model_name = OLLAMA_MODEL
        elif ai_provider == "huggingface":
            # For Hugging Face, we pass the original text directly (BART is designed for summarization)
            summary = summarize_with_huggingface(text)
            model_name = HUGGINGFACE_MODEL
        else:
            logger.error(f"Unknown AI provider: {ai_provider}")
            return jsonify({"error": f"Unknown AI provider: {ai_provider}"}), 400
        
        total_duration = time.time() - start_time
        logger.info(f"Text summarization completed - Duration: {total_duration:.2f}s, Summary length: {len(summary)} chars")
        
        return jsonify({
            "summary": summary, 
            "mode": ai_provider, 
            "model": model_name, 
            "style": style
        })
        
    except Exception as e:
        total_duration = time.time() - start_time
        logger.error(f"Text summarization failed - Duration: {total_duration:.2f}s, Error: {str(e)}")
        return jsonify({"error": f"AI request failed: {str(e)}"}), 500

@app.route("/transcribe", methods=["POST"])
def transcribe():
    start_time = time.time()
    
    if "file" not in request.files:
        logger.warning("Transcribe request without file")
        return jsonify({"error": "No file uploaded under field 'file'"}), 400

    f = request.files["file"]
    logger.info(f"Starting audio transcription - Filename: {f.filename}")
    
    # Save to temp and pass to whisper
    with tempfile.NamedTemporaryFile(delete=False, suffix=".webm") as tmp:
        f.save(tmp.name)
        tmp_path = tmp.name

    try:
        model = get_whisper_model()
        transcription_start = time.time()
        result = model.transcribe(tmp_path)
        transcription_duration = time.time() - transcription_start
        
        transcribed_text = result.get("text", "")
        total_duration = time.time() - start_time
        
        logger.info(f"Audio transcription completed - Duration: {total_duration:.2f}s (Whisper: {transcription_duration:.2f}s), Text length: {len(transcribed_text)} chars")
        return jsonify({"text": transcribed_text})
        
    except Exception as e:
        total_duration = time.time() - start_time
        logger.error(f"Audio transcription failed - Duration: {total_duration:.2f}s, Error: {str(e)}")
        return jsonify({"error": f"Transcription failed: {str(e)}"}), 500
    finally:
        try:
            os.remove(tmp_path)
        except Exception:
            pass


if __name__ == "__main__":
    port = int(os.getenv("PORT", "5000"))
    
    logger.info("=" * 50)
    logger.info("🤖 AI Summarizer Backend Starting")
    logger.info("=" * 50)
    logger.info(f"Port: {port}")
    logger.info(f"Ollama Host: {OLLAMA_HOST}")
    logger.info(f"Ollama Model: {OLLAMA_MODEL}")
    logger.info(f"Hugging Face Model: {HUGGINGFACE_MODEL}")
    logger.info(f"Hugging Face Available: {bool(HUGGINGFACE_TOKEN)}")
    logger.info(f"Whisper Model: {WHISPER_MODEL}")
    logger.info(f"PDF Support: {PyPDF2 is not None}")
    logger.info("=" * 50)
    
    app.run(host="0.0.0.0", port=port, debug=True)
