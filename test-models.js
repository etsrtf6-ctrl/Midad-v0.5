import { GoogleGenAI } from "@google/genai";
async function run() {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  let hasMore = true;
  let pageToken = undefined;
  while (hasMore) {
    const response = await ai.models.listModels({ pageToken });
    for (const m of response) {
      console.log(m.name);
    }
    pageToken = response.nextPageToken;
    hasMore = !!pageToken;
    if (!hasMore) break;
  }
}
run().catch(console.error);
