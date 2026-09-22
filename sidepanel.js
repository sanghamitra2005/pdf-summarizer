// Setup PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';

document.addEventListener('DOMContentLoaded', async () => {
  const elements = {
    setup: document.getElementById('setup-message'),
    error: document.getElementById('error-message'),
    loading: document.getElementById('loading-state'),
    summary: document.getElementById('summary-container'),
    errorText: document.getElementById('error-text'),
    loadingText: document.getElementById('loading-text'),
    progressFill: document.getElementById('progress-fill'),
    summaryContent: document.getElementById('summary-content'),
    keyPointsList: document.getElementById('key-points-list'),
    openOptionsBtn: document.getElementById('open-options-btn')
  };

  const showState = (state) => {
    ['setup', 'error', 'loading', 'summary'].forEach(s => {
      elements[s].classList.toggle('hidden', s !== state);
    });
  };

  elements.openOptionsBtn.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  // Check API Key
  const { geminiApiKey } = await chrome.storage.local.get(['geminiApiKey']);
  if (!geminiApiKey) {
    showState('setup');
    return;
  }

  try {
    // Get current tab URL
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tabs.length === 0) throw new Error("No active tab found.");
    
    const tab = tabs[0];
    const url = tab.url;

    if (!url.toLowerCase().endsWith('.pdf') && !url.startsWith('file://')) {
        throw new Error("The current tab doesn't appear to be a PDF. Make sure you are viewing a PDF file.");
    }

    showState('loading');
    elements.loadingText.textContent = 'Extracting text from PDF...';
    elements.progressFill.style.width = '20%';

    // Extract text using PDF.js
    let pdfData;
    if(url.startsWith('file://')) {
        throw new Error("Local file:// PDFs are not directly accessible by default. Please host the PDF or ensure 'Allow access to file URLs' is enabled for this extension, and note that Fetch API from extension to file:// might be blocked by Chrome in MV3. Try a web PDF first.");
    }

    // Fetch PDF as array buffer
    const response = await fetch(url);
    const arrayBuffer = await response.arrayBuffer();
    
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const numPages = pdf.numPages;
    let extractedText = '';

    // Extract text from up to 30 pages to avoid context length overflow and excessive processing
    const maxPages = Math.min(numPages, 30);
    
    for (let i = 1; i <= maxPages; i++) {
      elements.progressFill.style.width = `${20 + ((i / maxPages) * 30)}%`;
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map(item => item.str).join(' ');
      extractedText += pageText + '\n\n';
    }

    if (!extractedText.trim()) {
      throw new Error("Could not extract any text from this PDF. It might be scanned images.");
    }

    elements.loadingText.textContent = 'Generating summary with AI...';
    elements.progressFill.style.width = '70%';

    // Call Gemini API
    const summaryResult = await summarizeWithGemini(extractedText, geminiApiKey);
    
    elements.progressFill.style.width = '100%';
    
    // Render Results
    elements.summaryContent.innerHTML = `<p>${summaryResult.summary}</p>`;
    
    elements.keyPointsList.innerHTML = '';
    summaryResult.keyPoints.forEach(point => {
      const li = document.createElement('li');
      li.textContent = point;
      elements.keyPointsList.appendChild(li);
    });

    showState('summary');

  } catch (err) {
    console.error(err);
    elements.errorText.textContent = err.message || "An unexpected error occurred.";
    showState('error');
  }
});

async function summarizeWithGemini(text, apiKey) {
  const prompt = `
You are an expert document summarizer. 
Please read the following extracted text from a PDF and provide a short, concise summary and exactly 3-5 key points.
Format your response as a JSON object with exactly two keys: "summary" (a string containing a 3-4 sentence paragraph summary) and "keyPoints" (an array of strings). 
Do NOT wrap the JSON in markdown blocks like \`\`\`json, just output the raw JSON object.

Text to summarize:
${text.substring(0, 40000)} // Limiting text to ensure it fits in prompt comfortably
  `;

  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      contents: [{
        parts: [{
          text: prompt
        }]
      }],
      generationConfig: {
        temperature: 0.2
      }
    })
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(`Gemini API Error: ${errorData.error?.message || response.statusText}`);
  }

  const data = await response.json();
  const resultText = data.candidates[0].content.parts[0].text.trim();
  
  try {
      // Clean up the text in case Gemini wraps it in markdown despite instructions
      const cleanText = resultText.replace(/^```json/i, '').replace(/```$/, '').trim();
      return JSON.parse(cleanText);
  } catch(e) {
      console.error("Failed to parse Gemini response:", resultText);
      throw new Error("The AI returned an invalid response format.");
  }
}
