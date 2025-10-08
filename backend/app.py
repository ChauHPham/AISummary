from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
import os
import requests
import tempfile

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
    r = requests.post(
        f"{OLLAMA_HOST}/api/generate",
        json={"model": OLLAMA_MODEL, "prompt": prompt, "stream": False},
        timeout=120
    )
    if r.status_code != 200:
        raise Exception(f"Ollama request failed: {r.text}")
    return r.json().get("response", "").strip()

def summarize_with_huggingface(text):
    """Summarize using Hugging Face API"""
    if not HUGGINGFACE_TOKEN:
        raise Exception("Hugging Face token not configured. Please add HUGGINGFACE_API_TOKEN to your .env file")
    
    headers = {"Authorization": f"Bearer {HUGGINGFACE_TOKEN}"}
    
    # Clean and truncate text if it's too long (BART has token limits)
    max_length = 1024  # Conservative limit for BART
    if len(text) > max_length:
        text = text[:max_length] + "..."
    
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
    
    r = requests.post(
        f"https://api-inference.huggingface.co/models/{HUGGINGFACE_MODEL}",
        headers=headers,
        json=payload,
        timeout=60
    )
    
    if r.status_code != 200:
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
    
    return summary

def extract_text_from_pdf(file):
    """Extract text from uploaded PDF file"""
    if PyPDF2 is None:
        raise Exception("PyPDF2 not installed. Please install it to process PDF files.")
    
    try:
        # Read the PDF file
        pdf_reader = PyPDF2.PdfReader(file)
        text = ""
        
        # Extract text from all pages
        for page_num in range(len(pdf_reader.pages)):
            page = pdf_reader.pages[page_num]
            text += page.extract_text() + "\n"
        
        return text.strip()
    except Exception as e:
        raise Exception(f"Failed to extract text from PDF: {str(e)}")

@app.route("/summarize-pdf", methods=["POST"])
def summarize_pdf():
    """Summarize uploaded PDF file"""
    if "file" not in request.files:
        return jsonify({"error": "No PDF file uploaded"}), 400
    
    file = request.files["file"]
    if file.filename == "":
        return jsonify({"error": "No file selected"}), 400
    
    if not file.filename.lower().endswith('.pdf'):
        return jsonify({"error": "File must be a PDF"}), 400
    
    # Get AI provider and style from form data
    ai_provider = request.form.get("ai_provider", "local")
    style = request.form.get("style", "simple")
    
    try:
        # Extract text from PDF
        text = extract_text_from_pdf(file)
        
        if not text.strip():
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
            return jsonify({"error": f"Unknown AI provider: {ai_provider}"}), 400
        
        return jsonify({
            "summary": summary,
            "mode": ai_provider,
            "model": model_name,
            "style": style,
            "filename": file.filename,
            "text_length": len(text)
        })
        
    except Exception as e:
        return jsonify({"error": f"PDF processing failed: {str(e)}"}), 500

@app.route("/generate-quiz", methods=["POST"])
def generate_quiz():
    """Generate quiz questions from text"""
    data = request.get_json(silent=True) or {}
    text = data.get("text", "")
    quiz_type = data.get("quiz_type", "mixed")  # "true_false", "multiple_choice", "mixed"
    num_questions = data.get("num_questions", 5)
    
    if not text.strip():
        return jsonify({"error": "No text provided"}), 400
    
    try:
        # Choose AI provider
        ai_provider = data.get("ai_provider", "local")
        
        if ai_provider == "local":
            quiz = generate_quiz_with_ollama(text, quiz_type, num_questions)
            model_name = OLLAMA_MODEL
        elif ai_provider == "huggingface":
            quiz = generate_quiz_with_huggingface(text, quiz_type, num_questions)
            model_name = HUGGINGFACE_MODEL
        else:
            return jsonify({"error": f"Unknown AI provider: {ai_provider}"}), 400
        
        return jsonify({
            "quiz": quiz,
            "quiz_type": quiz_type,
            "num_questions": num_questions,
            "mode": ai_provider,
            "model": model_name
        })
        
    except Exception as e:
        return jsonify({"error": f"Quiz generation failed: {str(e)}"}), 500

def generate_quiz_with_ollama(text, quiz_type, num_questions):
    """Generate quiz using Ollama"""
    if not OLLAMA_HOST:
        raise Exception("Ollama not configured. Please set OLLAMA_HOST in your .env file")
    
    # Create quiz generation prompt
    if quiz_type == "true_false":
        prompt = f"""Generate {num_questions} true/false questions based on the following text. Format each question as:
Q1: [Question] (True/False)
Q2: [Question] (True/False)
etc.

Text: {text[:8000]}"""
    elif quiz_type == "multiple_choice":
        prompt = f"""Generate {num_questions} multiple choice questions based on the following text. Format each question as:
Q1: [Question]
A) [Option 1]
B) [Option 2] 
C) [Option 3]
D) [Option 4]
Correct Answer: [Letter]

Q2: [Question]
A) [Option 1]
B) [Option 2]
C) [Option 3] 
D) [Option 4]
Correct Answer: [Letter]
etc.

Text: {text[:8000]}"""
    else:  # mixed
        tf_count = num_questions // 2
        mc_count = num_questions - tf_count
        prompt = f"""Generate {num_questions} quiz questions based on the following text. Create {tf_count} true/false questions and {mc_count} multiple choice questions.

Format true/false questions as:
Q1: [Question] (True/False)

Format multiple choice questions as:
Q2: [Question]
A) [Option 1]
B) [Option 2]
C) [Option 3]
D) [Option 4]
Correct Answer: [Letter]

Text: {text[:8000]}"""
    
    r = requests.post(
        f"{OLLAMA_HOST}/api/generate",
        json={
            "model": OLLAMA_MODEL,
            "prompt": prompt,
            "stream": False
        },
        timeout=120
    )
    
    if r.status_code != 200:
        raise Exception(f"Ollama request failed: {r.text}")
    
    result = r.json()
    return result.get("response", "").strip()

def generate_quiz_with_huggingface(text, quiz_type, num_questions):
    """Generate quiz using Hugging Face (fallback to Ollama-style prompt)"""
    if not HUGGINGFACE_TOKEN:
        raise Exception("Hugging Face token not configured. Please add HUGGINGFACE_API_TOKEN to your .env file")
    
    # For Hugging Face, we'll use a simpler approach since it's not great at structured output
    # We'll create a prompt and use it as a "summarization" task
    if quiz_type == "true_false":
        prompt = f"Create {num_questions} true/false questions from this text: {text[:1000]}"
    elif quiz_type == "multiple_choice":
        prompt = f"Create {num_questions} multiple choice questions from this text: {text[:1000]}"
    else:  # mixed
        prompt = f"Create {num_questions} quiz questions (mix of true/false and multiple choice) from this text: {text[:1000]}"
    
    headers = {"Authorization": f"Bearer {HUGGINGFACE_TOKEN}"}
    payload = {
        "inputs": prompt,
        "parameters": {
            "max_length": 800,
            "min_length": 200,
            "do_sample": False,
            "early_stopping": True
        }
    }
    
    r = requests.post(
        f"https://api-inference.huggingface.co/models/{HUGGINGFACE_MODEL}",
        headers=headers,
        json=payload,
        timeout=60
    )
    
    if r.status_code != 200:
        error_msg = f"Hugging Face request failed (status {r.status_code}): {r.text}"
        if r.status_code == 401:
            error_msg = "Invalid Hugging Face token. Please check your HUGGINGFACE_API_TOKEN in .env file"
        elif r.status_code == 429:
            error_msg = "Hugging Face rate limit exceeded. Please try again later"
        raise Exception(error_msg)
    
    result = r.json()
    if isinstance(result, list) and len(result) > 0:
        return result[0].get("summary_text", "").strip()
    elif isinstance(result, dict) and "summary_text" in result:
        return result["summary_text"].strip()
    else:
        return str(result)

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
    data = request.get_json(silent=True) or {}
    text = data.get("text", "")
    if not text.strip():
        return jsonify({"error": "No text provided"}), 400

    # Get style and AI provider from request
    style = data.get("style", "simple")
    ai_provider = data.get("ai_provider", "local")  # local, huggingface
    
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
            return jsonify({"error": f"Unknown AI provider: {ai_provider}"}), 400
        
        return jsonify({
            "summary": summary, 
            "mode": ai_provider, 
            "model": model_name, 
            "style": style
        })
        
    except Exception as e:
        return jsonify({"error": f"AI request failed: {str(e)}"}), 500

@app.route("/transcribe", methods=["POST"])
def transcribe():
    if "file" not in request.files:
        return jsonify({"error": "No file uploaded under field 'file'"}), 400

    f = request.files["file"]
    # Save to temp and pass to whisper
    with tempfile.NamedTemporaryFile(delete=False, suffix=".webm") as tmp:
        f.save(tmp.name)
        tmp_path = tmp.name

    try:
        model = get_whisper_model()
        result = model.transcribe(tmp_path)
        return jsonify({"text": result.get("text", "")})
    except Exception as e:
        return jsonify({"error": f"Transcription failed: {str(e)}"}), 500
    finally:
        try:
            os.remove(tmp_path)
        except Exception:
            pass


if __name__ == "__main__":
    port = int(os.getenv("PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=True)
