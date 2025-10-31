// content.js
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "extract_pdf_text") {
    let text = "";

    // Chrome’s PDF viewer makes text accessible via innerText (if selectable)
    try {
      text = document.body.innerText || "";
    } catch (err) {
      text = "";
    }

    if (!text || text.length < 100) {
      sendResponse({ success: false, error: "Unable to extract text from this PDF." });
    } else {
      sendResponse({ success: true, text });
    }
  }
});
