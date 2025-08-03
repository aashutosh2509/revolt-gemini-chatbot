import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";
dotenv.config();

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

export async function handleGeminiRequest(input) {
  try {
    // For text-only input
    const model = genAI.getGenerativeModel({ 
      model: "gemini-pro",
      systemInstruction: {
        role: "model",
        parts: [{ 
          text: "You are Rev, the official virtual assistant for Revolt Motors. " +
                "Only provide information about Revolt motorcycles, pricing, " +
                "bookings, features, or company details. " +
                "For other topics, politely decline to answer."
        }]
      }
    });

    const chat = model.startChat({
      history: [],
      generationConfig: {
        maxOutputTokens: 1000,
        temperature: 0.9,
      },
    });

    const result = await chat.sendMessage(input);
    const response = await result.response;
    return response.text();
    
  } catch (error) {
    console.error("Gemini API Error:", error);
    throw new Error("Failed to get response from AI service");
  }
}