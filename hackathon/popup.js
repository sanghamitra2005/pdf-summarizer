const OPENAI_API_KEY = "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";

document.getElementById("summarizeBtn").addEventListener("click", async () => {
  document.getElementById("summary").innerText = "Summarizing... please wait 🧠";

  let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

 const results = await chrome.scripting.executeScript({
  target: { tabId: tab.id },
  func: () => document.body.innerText // extracts visible text (basic method)
});
const pdfText = results[0].result;


    chrome.runtime.sendMessage({
      action: "summarize_pdf",
      apiKey: OPENAI_API_KEY,
      text: pdfText
    }, (response) => {
      if (response.success) {
        document.getElementById("summary").innerText = response.summary;
      } else {
        document.getElementById("summary").innerText = "Error: " + response.error;
      }
    });
  });

