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

// Debug mode helper function
function debugLog(message, data = null) {
  const debugMode = document.getElementById("debugMode").checked;
  if (debugMode) {
    if (data) {
      console.log(`🔧 [DEBUG] ${message}`, data);
    } else {
      console.log(`🔧 [DEBUG] ${message}`);
    }
  }
}

// Test debug mode functionality
function testDebugMode() {
  debugLog("Debug mode test - this should only appear when debug mode is enabled");
  debugLog("Test with data", { test: "data", timestamp: new Date().toISOString() });
  console.log("ℹ️ [INFO] This message always appears (debug mode test)");
}

document.getElementById("summarize").addEventListener("click", async () => {
  const backend = document.getElementById("backend").value || "http://localhost:5001";
  const style = document.getElementById("style").value;
  const aiProvider = document.getElementById("aiProvider").value;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const text = await getPageText(tab.id);

  // Store page info for export/save
  currentPageTitle = tab.title;
  currentPageUrl = tab.url;

  // Debug logging
  debugLog("Starting summarization", {
    backend: backend,
    aiProvider: aiProvider,
    style: style,
    pageTitle: tab.title,
    pageUrl: tab.url,
    textLength: text.length,
    textPreview: text.substring(0, 200) + "..."
  });

  const output = document.getElementById("output");
  output.textContent = `Summarizing with ${aiProvider}...`;

  try {
    const startTime = Date.now();
    const res = await fetch(`${backend}/summarize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, style, ai_provider: aiProvider })
    });
    
    const duration = Date.now() - startTime;
    const data = await res.json();
    
    if (data.summary) {
      currentSummary = data.summary;
      output.textContent = data.summary;
      
      // Show export and save buttons
      document.getElementById("export").style.display = "inline-block";
      document.getElementById("save").style.display = "inline-block";
      
      // Log success for debugging
      console.log(`✅ Summarization successful - Duration: ${duration}ms, Provider: ${aiProvider}, Style: ${style}, Text length: ${text.length} chars, Summary length: ${data.summary.length} chars`);
    } else {
      const errorMsg = `❌ Server Error (${res.status}): ${data.error || 'Unknown error'}`;
      output.textContent = errorMsg;
      console.error("Server error details:", {
        status: res.status,
        statusText: res.statusText,
        data: data,
        duration: duration + "ms",
        backend: backend,
        aiProvider: aiProvider,
        style: style,
        textLength: text.length
      });
    }
  } catch (e) {
    const errorMsg = `❌ Connection Error: ${e.message}`;
    output.textContent = errorMsg;
    console.error("Connection error details:", {
      error: e.message,
      backend: backend,
      aiProvider: aiProvider,
      style: style,
      textLength: text.length,
      stack: e.stack
    });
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
  e.stopPropagation(); // Stop event bubbling
  
  debugLog("Opening saved summaries in new tab");
  
  // Show feedback to user
  const output = document.getElementById("output");
  const originalText = output.textContent;
  output.textContent = "📂 Opening saved summaries in new tab...";
  
  // Create a temporary link element to open in new tab without closing popup
  const link = document.createElement('a');
  link.href = chrome.runtime.getURL("saved.html");
  link.target = '_blank';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  
  // Reset output after a short delay
  setTimeout(() => {
    output.textContent = originalText;
  }, 1000);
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

// Debug mode toggle listener
document.getElementById("debugMode").addEventListener("change", (e) => {
  const isEnabled = e.target.checked;
  console.log(`🔧 Debug mode ${isEnabled ? 'ENABLED' : 'DISABLED'}`);
  
  if (isEnabled) {
    console.log("🔧 Debug mode is now active! Detailed logs will appear below.");
    console.log("🔧 Try using the extension features to see debug information.");
    testDebugMode();
  } else {
    console.log("🔧 Debug mode disabled. Only essential logs will appear.");
  }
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
    const startTime = Date.now();
    const formData = new FormData();
    formData.append("file", file);
    formData.append("ai_provider", aiProvider);
    formData.append("style", style);
    
    const res = await fetch(`${backend}/summarize-pdf`, {
      method: "POST",
      body: formData
    });
    
    const duration = Date.now() - startTime;
    const data = await res.json();
    
    if (data.summary) {
      currentSummary = data.summary;
      currentPageTitle = data.filename;
      currentPageUrl = `PDF: ${data.filename}`;
      
      output.textContent = data.summary;
      
      // Show export and save buttons
      document.getElementById("export").style.display = "inline-block";
      document.getElementById("save").style.display = "inline-block";
      
      // Show success message
      const originalText = output.textContent;
      output.textContent = `✅ PDF processed successfully! (${data.text_length} characters)\n\n${originalText}`;
      
      // Log success for debugging
      console.log(`✅ PDF summarization successful - Duration: ${duration}ms, File: ${file.name}, Provider: ${aiProvider}, Style: ${style}, Text length: ${data.text_length} chars, Summary length: ${data.summary.length} chars`);
      
      setTimeout(() => {
        output.textContent = originalText;
      }, 3000);
      
    } else {
      const errorMsg = `❌ PDF Processing Error (${res.status}): ${data.error || 'Unknown error'}`;
      output.textContent = errorMsg;
      console.error("PDF processing error details:", {
        status: res.status,
        statusText: res.statusText,
        data: data,
        duration: duration + "ms",
        backend: backend,
        aiProvider: aiProvider,
        style: style,
        filename: file.name,
        fileSize: file.size
      });
    }
  } catch (e) {
    const errorMsg = `❌ PDF Upload Error: ${e.message}`;
    output.textContent = errorMsg;
    console.error("PDF upload error details:", {
      error: e.message,
      backend: backend,
      aiProvider: aiProvider,
      style: style,
      filename: file.name,
      fileSize: file.size,
      stack: e.stack
    });
  }
});

