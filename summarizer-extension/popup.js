async function getPageText(tabId) {
  return new Promise((resolve) => {
    chrome.scripting.executeScript({
      target: { tabId },
      func: () => document.body.innerText.slice(0, 18000)
    }, (results) => resolve(results[0].result));
  });
}

// Global variables to store current summary and page info
let currentSummary = "";
let currentPageTitle = "";
let currentPageUrl = "";

document.getElementById("summarize").addEventListener("click", async () => {
  const backend = document.getElementById("backend").value || "http://localhost:5001";
  const style = document.getElementById("style").value;
  const aiProvider = document.getElementById("aiProvider").value;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const text = await getPageText(tab.id);

  // Store page info for export/save
  currentPageTitle = tab.title;
  currentPageUrl = tab.url;

  const output = document.getElementById("output");
  output.textContent = `Summarizing with ${aiProvider}...`;

  try {
    const res = await fetch(`${backend}/summarize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, style, ai_provider: aiProvider })
    });
    const data = await res.json();
    if (data.summary) {
      currentSummary = data.summary;
      output.textContent = data.summary;
      
      // Show export, save, and quiz buttons
      document.getElementById("export").style.display = "inline-block";
      document.getElementById("save").style.display = "inline-block";
      document.getElementById("generateQuiz").style.display = "inline-block";
    } else {
      output.textContent = "Error: " + JSON.stringify(data);
    }
  } catch (e) {
    output.textContent = "Request failed: " + e.message;
  }
});

// Export as TXT file
document.getElementById("export").addEventListener("click", (e) => {
  e.preventDefault(); // Prevent popup from closing
  if (!currentSummary) return;
  
  const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
  const filename = `summary_${timestamp}.txt`;
  
  const content = `Summary: ${currentPageTitle}
URL: ${currentPageUrl}
Date: ${new Date().toLocaleString()}

${currentSummary}`;
  
  const blob = new Blob([content], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none'; // Hide the link
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  
  // Show success message
  const output = document.getElementById("output");
  const originalText = output.textContent;
  output.textContent = "✅ File exported successfully!\n\n" + originalText;
  
  setTimeout(() => {
    output.textContent = originalText;
  }, 2000);
});

// Save to folder (using Chrome storage)
document.getElementById("save").addEventListener("click", async (e) => {
  e.preventDefault(); // Prevent popup from closing
  if (!currentSummary) return;
  
  const summaryData = {
    title: currentPageTitle,
    url: currentPageUrl,
    summary: currentSummary,
    date: new Date().toISOString(),
    style: document.getElementById("style").value
  };
  
  try {
    // Get existing summaries
    const result = await chrome.storage.local.get(['savedSummaries']);
    const summaries = result.savedSummaries || [];
    
    // Add new summary
    summaries.unshift(summaryData);
    
    // Keep only last 50 summaries
    if (summaries.length > 50) {
      summaries.splice(50);
    }
    
    // Save back to storage
    await chrome.storage.local.set({ savedSummaries: summaries });
    
    // Show confirmation
    const output = document.getElementById("output");
    const originalText = output.textContent;
    output.textContent = "✅ Summary saved to folder!\n\n" + originalText;
    
    // Show notification
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDgiIGhlaWdodD0iNDgiIHZpZXdCb3g9IjAgMCA0OCA0OCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjQ4IiBoZWlnaHQ9IjQ4IiByeD0iOCIgZmlsbD0iIzAwN0JGRiIvPgo8cGF0aCBkPSJNMjQgMTJMMjggMTZMMjAgMTZMMjQgMTJaIiBmaWxsPSJ3aGl0ZSIvPgo8cGF0aCBkPSJNMjQgMzZMMjAgMzJMMjggMzJMMjQgMzZaIiBmaWxsPSJ3aGl0ZSIvPgo8cGF0aCBkPSJNMTIgMjRMMTYgMjBMMTYgMjhMMTIgMjRaIiBmaWxsPSJ3aGl0ZSIvPgo8cGF0aCBkPSJNMzYgMjRMMzIgMjhMMzIgMjBMMzYgMjRaIiBmaWxsPSJ3aGl0ZSIvPgo8L3N2Zz4K',
      title: 'Summary Saved! 📁',
      message: `"${currentPageTitle.slice(0, 50)}${currentPageTitle.length > 50 ? '...' : ''}" has been saved to your folder.`
    });
    
    setTimeout(() => {
      output.textContent = originalText;
    }, 2000);
    
  } catch (e) {
    console.error("Failed to save summary:", e);
  }
});

// Quiz functionality removed - focus on summarizer features

// View saved summaries
document.getElementById("viewSaved").addEventListener("click", (e) => {
  e.preventDefault(); // Prevent popup from closing
  chrome.tabs.create({ url: chrome.runtime.getURL("saved.html") });
});

// Update tip based on AI provider selection
document.getElementById("aiProvider").addEventListener("change", (e) => {
  const provider = e.target.value;
  const tipElement = document.getElementById("providerTip");
  
  const tips = {
    local: "Tip: Local Ollama for privacy and speed. Requires Ollama running locally.",
    huggingface: "Tip: Hugging Face is completely free! 30k requests/month, no credit card needed."
  };
  
  tipElement.textContent = tips[provider] || tips.local;
});

// PDF Summarization
document.getElementById("summarizePdf").addEventListener("click", async (e) => {
  e.preventDefault(); // Prevent popup from closing
  
  const fileInput = document.getElementById("pdfFile");
  const file = fileInput.files[0];
  
  if (!file) {
    document.getElementById("output").textContent = "Please select a PDF file first.";
    return;
  }
  
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    document.getElementById("output").textContent = "Please select a valid PDF file.";
    return;
  }
  
  const backend = document.getElementById("backend").value || "http://localhost:5001";
  const style = document.getElementById("style").value;
  const aiProvider = document.getElementById("aiProvider").value;
  
  const output = document.getElementById("output");
  output.textContent = `Processing PDF "${file.name}" with ${aiProvider}...`;
  
  try {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("ai_provider", aiProvider);
    formData.append("style", style);
    
    const res = await fetch(`${backend}/summarize-pdf`, {
      method: "POST",
      body: formData
    });
    
    const data = await res.json();
    
    if (data.summary) {
      currentSummary = data.summary;
      currentPageTitle = data.filename;
      currentPageUrl = `PDF: ${data.filename}`;
      
      output.textContent = data.summary;
      
      // Show export, save, and quiz buttons
      document.getElementById("export").style.display = "inline-block";
      document.getElementById("save").style.display = "inline-block";
      document.getElementById("generateQuiz").style.display = "inline-block";
      
      // Show success message
      const originalText = output.textContent;
      output.textContent = `✅ PDF processed successfully! (${data.text_length} characters)\n\n${originalText}`;
      
      setTimeout(() => {
        output.textContent = originalText;
      }, 3000);
      
    } else {
      output.textContent = "Error: " + JSON.stringify(data);
    }
  } catch (e) {
    output.textContent = "PDF processing failed: " + e.message;
  }
});

// Quiz Generation
document.getElementById("generateQuiz").addEventListener("click", async (e) => {
  e.preventDefault(); // Prevent popup from closing
  
  if (!currentSummary) {
    document.getElementById("output").textContent = "Please generate a summary first before creating a quiz.";
    return;
  }
  
  const backend = document.getElementById("backend").value || "http://localhost:5001";
  const aiProvider = document.getElementById("aiProvider").value;
  
  // Show quiz options dialog
  const quizType = prompt("Choose quiz type:\n1. True/False only\n2. Multiple Choice only\n3. Mixed (both types)\n\nEnter 1, 2, or 3:", "3");
  
  if (!quizType || !["1", "2", "3"].includes(quizType)) {
    return;
  }
  
  const numQuestions = prompt("How many questions? (3-10):", "5");
  if (!numQuestions || isNaN(numQuestions) || numQuestions < 3 || numQuestions > 10) {
    return;
  }
  
  const quizTypeMap = {
    "1": "true_false",
    "2": "multiple_choice", 
    "3": "mixed"
  };
  
  const output = document.getElementById("output");
  output.textContent = `Generating ${numQuestions} ${quizTypeMap[quizType]} questions with ${aiProvider}...`;
  
  try {
    const res = await fetch(`${backend}/generate-quiz`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ 
        text: currentSummary, 
        quiz_type: quizTypeMap[quizType], 
        num_questions: parseInt(numQuestions),
        ai_provider: aiProvider
      })
    });
    
    const data = await res.json();
    
    if (data.quiz) {
      // Store quiz data for the quiz page
      await chrome.storage.local.set({ 
        currentQuiz: {
          quiz: data.quiz,
          quizType: data.quiz_type,
          numQuestions: data.num_questions,
          pageTitle: currentPageTitle,
          pageUrl: currentPageUrl,
          date: new Date().toISOString()
        }
      });
      
      // Open quiz page
      chrome.tabs.create({ url: chrome.runtime.getURL("quiz.html") });
      output.textContent = "✅ Quiz generated! Opening quiz page...";
    } else {
      output.textContent = "Error: " + JSON.stringify(data);
    }
  } catch (e) {
    output.textContent = "Quiz generation failed: " + e.message;
  }
});
