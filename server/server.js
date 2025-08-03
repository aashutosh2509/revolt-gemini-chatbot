import express from "express";
import { WebSocketServer } from "ws";
import dotenv from "dotenv";
import { GoogleGenerativeAI } from "@google/generative-ai";

dotenv.config();
const app = express();
const PORT = process.env.PORT || 5000;

// ================== API KEY ROTATION ==================
let keys = process.env.GEMINI_KEYS.split(",");
let keyIndex = 0;

function getNextKey() {
  keyIndex = (keyIndex + 1) % keys.length;
  return keys[keyIndex];
}

// ================== REVOLT FILTER ==================
function isRevoltQuery(text) {
  if (!text || typeof text !== "string") return false;
  const query = text.toLowerCase();
  const keywords = [
    "revolt", "rv300", "rv400", "motorcycle",
    "bike", "price", "booking", "service", "warranty", "showroom"
  ];
  return keywords.some((word) => query.includes(word));
}

// ================== FAQ CACHE ==================
const cache = {
  "what is the price of rv400": "The RV400 is priced at approximately ₹1.25 lakh (ex-showroom).",
  "what is the price of rv300": "The RV300 is priced at approximately ₹1.10 lakh (ex-showroom).",
  "how can i book a revolt bike": "You can book a Revolt bike on the official website revoltmotors.com by paying a small booking amount.",
  "where is the revolt showroom": "Revolt showrooms are located in major cities across India. Please visit revoltmotors.com for the nearest showroom.",
  "what is the warranty of rv400": "The RV400 comes with a 5-year warranty on the bike and 8 years or 1.5 lakh km warranty on the battery."
};

// ================== ASK GEMINI (WITH ROTATION + CACHE) ==================
async function askGemini(prompt) {
  try {
    // Normalize and check cache first
    const normalized = prompt.toLowerCase().trim();
    if (cache[normalized]) {
      console.log("Cache hit:", normalized);
      return cache[normalized];
    }

    // Try all keys
    for (let i = 0; i < keys.length; i++) {
      try {
        const genAI = new GoogleGenerativeAI(getNextKey());
        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
        const result = await model.generateContent(
          `You are Rev, the official assistant for Revolt Motors. Only answer questions about Revolt motorcycles (RV300/RV400), pricing, booking, features, or company info. Politely decline unrelated questions.\n\nUser: ${prompt}`
        );
        return result.response.text();
      } catch (err) {
        if (err.status === 429) {
          console.log("Quota hit. Switching key...");
          continue; // Try next key
        } else {
          throw err;
        }
      }
    }

    return "Our systems are busy. Please try again later or visit revoltmotors.com";
  } catch (err) {
    console.error("Gemini API Error:", err);
    return "Our systems are busy. Please try again later or visit revoltmotors.com";
  }
}

// ================== WEBSOCKET SERVER ==================
const wss = new WebSocketServer({ noServer: true });

wss.on("connection", (clientWs) => {
  console.log("Frontend connected.");

  clientWs.on("message", async (msg) => {
    try {
      const parsed = JSON.parse(msg);

      if (parsed.text && typeof parsed.text === "string") {
        if (!isRevoltQuery(parsed.text)) {
          clientWs.send(JSON.stringify({
            text: "I can only answer questions about Revolt motorcycles. Please ask about RV300/RV400, pricing, booking, or features."
          }));
          return;
        }

        const reply = await askGemini(parsed.text);
        clientWs.send(JSON.stringify({ text: reply }));
      } else {
        console.log("Ignored invalid frontend message:", parsed);
      }
    } catch (err) {
      console.error("Error processing frontend message:", err);
      clientWs.send(JSON.stringify({
        text: "Our systems are busy. Please try again later or visit revoltmotors.com"
      }));
    }
  });

  clientWs.on("close", () => console.log("Frontend disconnected."));
});

// ================== EXPRESS SERVER ==================
app.get("/", (req, res) => res.send("Revolt Motors Voice Assistant Running"));

const server = app.listen(PORT, () =>
  console.log(`Server running on http://localhost:${PORT}`)
);

server.on("upgrade", (req, socket, head) => {
  if (req.url === "/ws") {
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
  } else {
    socket.destroy();
  }
});
