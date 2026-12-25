import { GoogleGenAI } from "@google/genai";
import fetch from "node-fetch";

async function run() {
  try {
    const res = await fetch("http://localhost:3000/api/gemini/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "A cute cat", model: "imagen-3.0-generate-002" })
    });
    console.log("Status:", res.status);
    console.log("Text:", (await res.text()).substring(0, 200));
  } catch(e) {
    console.error("Error:", e.message);
  }
}
run();
