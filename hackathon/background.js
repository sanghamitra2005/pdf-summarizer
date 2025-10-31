// background.js

async function summarizeWithOpenAI(apiKey, pdfText) {
  const prompt = `Summarize this PDF content in simple language:\n\n${pdfText.slice(0, 8000)}`;

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: "gpt-3.5-turbo",
      messages: [
        { role: "system", content: "You are a helpful assistant that summarizes PDF text." },
        { role: "user", content: prompt }
      ],
      temperature: 0.5,
      max_tokens: 500
    })
  });

  const data = await response.json();
  return data.choices[0].message.content.trim();
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "summarize_pdf") {
    summarizeWithOpenAI(msg.apiKey, msg.text)
      .then(summary => sendResponse({ success: true, summary }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true; // Keeps message channel open for async response
  }
});
