import { GoogleGenAI, Modality, ThinkingLevel } from "@google/genai";
import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import cors from "cors";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json({ limit: '100mb' }));
  app.use(express.urlencoded({ limit: '100mb', extended: true }));

  const getEnvKey = (val: string | undefined, isGemini: boolean = false): string | undefined => {
    if (val && typeof val === 'string' && val.trim() !== '') {
      const v = val.trim();
      if (v.startsWith('YOUR_') || v.startsWith('MY_') || v.length < 10) return undefined;
      return v;
    }
    return undefined;
  };

  const getFinalKey = (apiKey: string | undefined): string | undefined => {
    return getEnvKey(apiKey, true) || getEnvKey(process.env.GEMINI_API_KEY, true) || getEnvKey(process.env.API_KEY, true);
  };

  const extractErrorMessage = (e: any, defaultMsg: string): string => {
    try {
      let msg = e?.message || "";
      let maxDepth = 3;
      while (maxDepth > 0) {
        const jsonMatch = msg.match(/\{.*\}/s);
        if (jsonMatch) {
          try {
            const parsed = JSON.parse(jsonMatch[0]);
            if (parsed.error?.message) {
              msg = parsed.error.message;
              maxDepth--;
              continue; // try to parse again in case it's nested stringified JSON
            }
          } catch (innerErr) {
            break; // not a valid JSON, stop trying
          }
        }
        break;
      }
      
      // Clean up the final message if it contains common quota text
      if (typeof msg === 'string' && msg.includes("Quota exceeded")) {
        // Just extract the core issue to avoid huge blocks
        return "لقد استنفدت حصة الاستخدام المجانية (Quota Exceeded). يرجى المحاولة لاحقاً أو التحقق من مفتاح API.";
      }

      return msg || defaultMsg;
    } catch {
      return e?.message || defaultMsg;
    }
  };

  // Gemini Endpoints
  app.post("/api/gemini/generate", async (req, res) => {
    try {
      const { apiKey, model, messages, config } = req.body;
      const finalKey = getFinalKey(apiKey);
      
      if (!finalKey) return res.status(401).json({ error: "Gemini API key is missing" });

      const requestedModel = model || 'gemini-3.5-flash';
      const modelsToTry = [requestedModel];
      const fallbackList = [
        'gemini-3.6-flash',
        'gemini-3.5-flash',
        'gemini-3.5-flash-lite',
        'gemini-3.1-flash-lite',
        'gemini-3-flash-preview',
        'gemini-3.1-pro-preview',
        'gemini-3-pro-preview',
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
        'gemini-2.5-pro',
        'gemini-2.0-flash',
        'gemini-2.0-flash-lite',
        'gemini-flash-latest',
        'gemini-flash-lite-latest',
        'gemini-pro-latest'
      ];

      for (const m of fallbackList) {
        if (!modelsToTry.includes(m)) {
          modelsToTry.push(m);
        }
      }

      let lastError = null;
      for (const currentModel of modelsToTry) {
        const apiVer = 'v1beta';

        let modelSuccess = false;
        try {
            console.log(`[Generate] Attempting with model: ${currentModel} using API version: ${apiVer}`);
            const ai = new GoogleGenAI({ apiKey: finalKey, apiVersion: apiVer });
            const systemInstruction = messages.filter((m: any) => m.role === 'system').map((m: any) => m.content).join('\n\n') || config?.systemInstruction;
            
            const contents = messages.filter((m: any) => m.role !== 'system').map((m: any) => ({
              role: m.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: m.content }]
            }));

            const geminiConfig: any = {
              systemInstruction,
              responseMimeType: config?.responseMimeType,
              temperature: config?.temperature,
              maxOutputTokens: config?.maxOutputTokens
            };

            if (config?.enableWebSearch) geminiConfig.tools = [{ googleSearch: {} }];
            
            // Only apply thinking config if the model supports it and we are on v1beta
            if (config?.enableDeepThinking && apiVer === 'v1beta' && (currentModel.includes('thinking') || currentModel.includes('gemini-2.5-pro') || currentModel.includes('gemini-3.5') || currentModel.includes('gemini-3.1-pro'))) {
              geminiConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
            }

            const response = await ai.models.generateContent({
              model: currentModel,
              contents,
              config: geminiConfig
            });

            if (!response.candidates?.[0]) throw new Error("Gemini returned no results.");
            modelSuccess = true;

            // Extract grounding metadata/sources for Google Search
            const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks
              ?.map((c: any) => ({
                title: c.web?.title || c.web?.uri,
                uri: c.web?.uri
              }))
              .filter((c: any) => c.uri) || [];

            return res.json({ 
              content: response.text || "", 
              model: currentModel,
              groundingChunks 
            });
          } catch (e: any) {
            console.warn(`[Generate] Model ${currentModel} failed with API version ${apiVer}:`, e?.message || e);
            lastError = e;
          }
        
        if (modelSuccess) return; // Already responded
      }

      return res.status(500).json({ error: extractErrorMessage(lastError, "Failed to generate content") });
    } catch (globalError: any) {
      console.error("[Generate Global Error]", globalError);
      return res.status(500).json({ error: globalError?.message || "Internal server error during text generation" });
    }
  });

  app.post("/api/gemini/stream", async (req, res) => {
    try {
      const { apiKey, model, messages, config } = req.body;
      const finalKey = getFinalKey(apiKey);
      if (!finalKey) return res.status(401).json({ error: "Gemini API key is missing" });

      const requestedModel = model || 'gemini-3.5-flash';
      const modelsToTry = [requestedModel];
      const fallbackList = [
        'gemini-3.6-flash',
        'gemini-3.5-flash',
        'gemini-3.5-flash-lite',
        'gemini-3.1-flash-lite',
        'gemini-3-flash-preview',
        'gemini-3.1-pro-preview',
        'gemini-3-pro-preview',
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
        'gemini-2.5-pro',
        'gemini-2.0-flash',
        'gemini-2.0-flash-lite',
        'gemini-flash-latest',
        'gemini-flash-lite-latest',
        'gemini-pro-latest'
      ];
      for (const m of fallbackList) {
        if (!modelsToTry.includes(m)) {
          modelsToTry.push(m);
        }
      }

      let lastError = null;
      for (const currentModel of modelsToTry) {
        const apiVer = 'v1beta';

        let streamSuccess = false;
        try {
            console.log(`[Stream] Attempting with model: ${currentModel} using API version: ${apiVer}`);
            const ai = new GoogleGenAI({ apiKey: finalKey, apiVersion: apiVer });
            const systemInstruction = messages.filter((m: any) => m.role === 'system').map((m: any) => m.content).join('\n\n') || config?.systemInstruction;
            const contents = messages.filter((m: any) => m.role !== 'system').map((m: any) => ({
              role: m.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: m.content }]
            }));

            const geminiConfig: any = {
              systemInstruction,
              responseMimeType: config?.responseMimeType,
              temperature: config?.temperature,
              maxOutputTokens: config?.maxOutputTokens
            };

            if (config?.enableWebSearch) geminiConfig.tools = [{ googleSearch: {} }];
            
            // Only apply thinking config if the model supports it and we are on v1beta
            if (config?.enableDeepThinking && apiVer === 'v1beta' && (currentModel.includes('thinking') || currentModel.includes('gemini-2.5-pro') || currentModel.includes('gemini-3.5') || currentModel.includes('gemini-3.1-pro'))) {
              geminiConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
            }

            const responseStream = await ai.models.generateContentStream({
              model: currentModel,
              contents,
              config: geminiConfig
            });

            res.setHeader('Content-Type', 'text/event-stream');
            for await (const chunk of responseStream) {
              const dataToSend: any = {};
              if (chunk.text) dataToSend.text = chunk.text;

              // Extract grounding metadata/sources from streaming chunk
              const gChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
              if (gChunks) {
                dataToSend.groundingChunks = gChunks
                  .map((c: any) => ({
                    title: c.web?.title || c.web?.uri,
                    uri: c.web?.uri
                  }))
                  .filter((c: any) => c.uri);
              }

              res.write("data: " + JSON.stringify(dataToSend) + "\n\n");
            }
            res.write("data: [DONE]\n\n");
            res.end();
            streamSuccess = true;
            return;
          } catch (e: any) {
            console.warn(`[Stream] Model ${currentModel} failed with API version ${apiVer}:`, e?.message || e);
            lastError = e;
          }
        
        if (streamSuccess) return; // Already responded
      }

      res.write("data: " + JSON.stringify({ error: extractErrorMessage(lastError, "Stream failed") }) + "\n\n");
      res.end();
    } catch (globalError: any) {
      console.error("[Stream Global Error]", globalError);
      try {
        res.write("data: " + JSON.stringify({ error: globalError?.message || "Internal server error during streaming" }) + "\n\n");
        res.end();
      } catch (e) {}
    }
  });

  app.post("/api/gemini/image", async (req, res) => {
    try {
      const { apiKey, model, prompt, config } = req.body;
      const finalKey = getFinalKey(apiKey);
      console.log("Gemini image generation attempt, finalKey present:", !!finalKey, "length:", finalKey?.length);
      if (!finalKey) return res.status(401).json({ error: "Gemini API key is missing" });

      // Build the sequential fallback list of official Gemini image models
      const requestedModel = model || 'gemini-2.5-flash-image';
      const modelsToTry = [requestedModel];
      const fallbackList = [
        'gemini-2.5-flash-image',
        'gemini-3.1-flash-image',
        'gemini-3-pro-image',
        'imagen-3.0-generate-002',
        'imagen-3.0-generate-001'
      ];

      for (const m of fallbackList) {
        if (!modelsToTry.includes(m)) {
          modelsToTry.push(m);
        }
      }

      let lastError = null;
      const ai = new GoogleGenAI({ apiKey: finalKey });

      const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

      for (let i = 0; i < modelsToTry.length; i++) {
        const currentModel = modelsToTry[i];
        try {
          console.log(`[ImageGen] Attempting image generation with model: ${currentModel}`);
          
          let base64Image: string | undefined;
          
          if (currentModel.startsWith('imagen')) {
            const imageResponse = await ai.models.generateImages({
              model: currentModel,
              prompt: prompt,
              config: {
                aspectRatio: config?.aspectRatio || '1:1',
                outputMimeType: 'image/png'
              }
            });
            base64Image = imageResponse.generatedImages?.[0]?.image?.imageBytes;
          } else {
            const response = await ai.models.generateContent({
              model: currentModel,
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              config: {
                responseModalities: [Modality.IMAGE],
                imageConfig: {
                  aspectRatio: config?.aspectRatio || '1:1'
                }
              }
            });
            const part = response.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
            base64Image = part?.inlineData?.data;
          }
          
          if (base64Image) {
            console.log(`[ImageGen] Success with model: ${currentModel}`);
            const buffer = Buffer.from(base64Image, 'base64');
            res.setHeader('Content-Type', 'image/png');
            return res.send(buffer);
          }
          
          throw new Error(`لم يتم استلام بيانات الصورة من ${currentModel}.`);
        } catch (e: any) {
          console.warn(`[ImageGen] Model ${currentModel} failed, trying next fallback:`, e);
          lastError = e;
          
          const errMsg = e?.message || "";
          const isQuotaError = errMsg.includes("429") || errMsg.includes("quota") || errMsg.toLowerCase().includes("exhausted") || (e?.status === 429) || (e?.code === 429);
          if (isQuotaError) {
            console.warn(`[ImageGen] Quota exceeded (429) detected for ${currentModel}. Continuing to check other image fallback models.`);
          }

          // If we have more models to try, sleep before next attempt
          if (i < modelsToTry.length - 1) {
            await sleep(2000); 
          }
        }
      }

      return res.status(500).json({ error: extractErrorMessage(lastError, "فشل توليد الصورة عبر Gemini") });
    } catch (globalError: any) {
      console.error("[ImageGen Global Error]", globalError);
      return res.status(500).json({ error: globalError?.message || "Internal server error during image generation" });
    }
  });

  app.post("/api/gemini/speech", async (req, res) => {
    const { apiKey, model, text, voiceName } = req.body;
    const finalKey = getFinalKey(apiKey);
    if (!finalKey) return res.status(401).json({ error: "Gemini API key is missing" });

    const requestedModel = model || 'gemini-3.1-flash-tts-preview';
    const modelsToTry = [requestedModel];
    const fallbackList = ['gemini-2.0-flash',  'gemini-3.1-flash-tts-preview', 'gemini-3.5-flash', 'gemini-2.5-flash'];
    for (const m of fallbackList) {
      if (!modelsToTry.includes(m)) {
        modelsToTry.push(m);
      }
    }

    let lastError = null;
    for (const currentModel of modelsToTry) {
      const apiVersions = ['v1', 'v1beta'];
      const isPreviewOrNew = currentModel.includes('gemini-3') || currentModel.includes('preview') || currentModel.includes('gemini-2.5') || currentModel.includes('exp');
      if (isPreviewOrNew) {
        apiVersions.reverse(); // Try v1beta first for previews/experimental
      }

      let speechSuccess = false;
      for (const apiVer of apiVersions) {
        try {
          console.log(`[Speech] Attempting with model: ${currentModel} using API version: ${apiVer}`);
          const ai = new GoogleGenAI({ apiKey: finalKey, apiVersion: apiVer });
          const response = await ai.models.generateContent({
            model: currentModel,
            contents: [{ parts: [{ text: text }] }],
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: voiceName as any },
                },
              },
            },
          });

          const part = response.candidates?.[0]?.content?.parts?.[0];
          if (part?.inlineData?.data) {
            res.json({ audioData: part.inlineData.data, mimeType: part.inlineData.mimeType });
            speechSuccess = true;
            return;
          } else {
            throw new Error("No audio data received");
          }
        } catch (e: any) {
          console.warn(`[Speech] Model ${currentModel} failed with API version ${apiVer}:`, e?.message || e);
          lastError = e;

          const errMsg = e?.message || "";
          const isQuotaError = errMsg.includes("429") || errMsg.includes("quota") || errMsg.toLowerCase().includes("exhausted") || (e?.status === 429) || (e?.code === 429);
          if (isQuotaError) {
            console.warn(`[Speech] Quota exceeded (429) detected for ${currentModel}. Skipping other API version.`);
            break; // Skip to next model
          }
        }
      }
      if (speechSuccess) return;
    }

    res.status(500).json({ error: extractErrorMessage(lastError, "Failed to generate speech") });
  });

  app.post("/api/gemini/transcribe", async (req, res) => {
    const { apiKey, base64Audio, mimeType } = req.body;
    const finalKey = getFinalKey(apiKey);
    if (!finalKey) return res.status(401).json({ error: "Gemini API key is missing" });

    const modelsToTry = [
      'gemini-2.0-flash',
      
      
      'gemini-3.5-flash'
    ];

    let lastError = null;
    const contents = {
      parts: [
        {
          inlineData: {
            data: base64Audio,
            mimeType: mimeType,
          },
        },
        {
          text: "قم بتفريغ هذا المقطع الصوتي إلى نص عربي بدقة. أعد النص فقط بدون أي إضافات أو تعليقات.",
        },
      ],
    };

    for (const currentModel of modelsToTry) {
      const apiVersions = ['v1', 'v1beta'];
      const isPreviewOrNew = currentModel.includes('gemini-3') || currentModel.includes('preview') || currentModel.includes('gemini-2.5') || currentModel.includes('exp');
      if (isPreviewOrNew) {
        apiVersions.reverse();
      }

      let transcribeSuccess = false;
      for (const apiVer of apiVersions) {
        try {
          console.log(`[Transcribe] Attempting with model: ${currentModel} using API version: ${apiVer}`);
          const ai = new GoogleGenAI({ apiKey: finalKey, apiVersion: apiVer });
          const response = await ai.models.generateContent({
            model: currentModel,
            contents,
          });
          res.json({ text: response.text || '' });
          transcribeSuccess = true;
          return;
        } catch (err: any) {
          console.warn(`[Transcribe] Model ${currentModel} failed with API version ${apiVer}:`, err?.message || err);
          lastError = err;

          const errMsg = err?.message || "";
          const isQuotaError = errMsg.includes("429") || errMsg.includes("quota") || errMsg.toLowerCase().includes("exhausted") || (err?.status === 429) || (err?.code === 429);
          if (isQuotaError) {
            console.warn(`[Transcribe] Quota exceeded (429) detected for ${currentModel}. Skipping other API version.`);
            break; // Skip to next model
          }
        }
      }
      if (transcribeSuccess) return;
    }

    res.status(500).json({ error: extractErrorMessage(lastError, "Failed to transcribe audio") });
  });

  // Proxy endpoint for fetching images to avoid CORS
  app.get("/api/proxy/image", async (req, res) => {
    const imageUrl = req.query.url as string;
    if (!imageUrl) {
      return res.status(400).send("URL is required");
    }
    try {
      const response = await fetch(imageUrl);
      if (!response.ok) {
        return res.status(response.status).send(`Failed to fetch image: ${response.statusText}`);
      }
      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const contentType = response.headers.get('content-type') || 'image/jpeg';
      
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buffer);
    } catch (error: any) {
      res.status(500).send(error.message || "Failed to fetch image");
    }
  });

  // Proxy endpoint for fetching audio to avoid CORS and network blocks
  app.get("/api/proxy/audio", async (req, res) => {
    const audioUrl = req.query.url as string;
    if (!audioUrl) {
      return res.status(400).send("URL is required");
    }
    try {
      const response = await fetch(audioUrl);
      if (!response.ok) {
        return res.status(response.status).send(`Failed to fetch audio: ${response.statusText}`);
      }
      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const contentType = response.headers.get('content-type') || 'audio/mpeg';
      
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=31536000'); // Cache for up to 1 year since Quran audio is static
      res.send(buffer);
    } catch (error: any) {
      res.status(500).send(error.message || "Failed to fetch audio");
    }
  });

  // Fetch models dynamically from provider source
  app.post("/api/models/:provider", async (req, res) => {
    const { provider } = req.params;
    const { apiKey } = req.body;

    const serverKey = 
      provider === 'groq' ? getEnvKey(process.env.GROQ_API_KEY) :
      provider === 'openrouter' ? getEnvKey(process.env.OPENROUTER_API_KEY) :
      provider === 'mistral' ? getEnvKey(process.env.MISTRAL_API_KEY) :
      provider === 'routeway' ? getEnvKey(process.env.ROUTEWAY_API_KEY) :
      provider === 'deepseek' ? getEnvKey(process.env.DEEPSEEK_API_KEY) : 
      provider === 'gemini' ? (getEnvKey(process.env.API_KEY) || getEnvKey(process.env.GEMINI_API_KEY)) : '';

    const finalKey = getEnvKey(apiKey) || serverKey;

    if (!finalKey && provider !== 'openrouter' && provider !== 'routeway') {
      return res.status(401).json({ error: "مفتاح API غير متوفر لتحديث النماذج" });
    }

    try {
      let models: string[] = [];

      if (provider === 'gemini') {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${finalKey}`;
          const response = await fetch(url);
          if (!response.ok) {
            const errText = await response.text().catch(() => '');
            console.error(`Gemini API returned status ${response.status} with body: ${errText}`);
            throw new Error(`Gemini API returned status ${response.status}: ${errText}`);
          }
          const data: any = await response.json();
          if (data.models) {
            const apiModels = data.models
              .map((m: any) => m.name.replace('models/', ''))
              .filter((name: string) => (name.startsWith('gemini-') || name.startsWith('imagen-')) && !name.includes('embedding') && !name.includes('usecase'));
            models = [
              'gemini-3-flash-preview',
              'gemini-3.5-flash',
              'gemini-2.5-flash-image',
              ...apiModels
            ];
          }
        } catch (fetchError: any) {
          console.warn("Falling back to curated Gemini models list due to error:", fetchError.message || fetchError);
          // Standard high-quality models fallback list to avoid breaking the UI workflow on restricted keys
          models = [
            'gemini-3-flash-preview',
            'gemini-3.5-flash',
            'gemini-2.5-flash',
            'gemini-2.5-flash-lite',
            'gemini-2.5-flash-image',
            'gemini-2.0-flash',
            'gemini-2.0-flash-lite',
            'gemini-2.0-pro-exp-02-05',
            'gemini-2.0-flash-thinking-exp-01-21',
            
            
          ];
        }
      } else if (provider === 'groq') {
        const response = await fetch(`https://api.groq.com/openai/v1/models`, {
          headers: { 'Authorization': `Bearer ${finalKey}` }
        });
        if (!response.ok) {
          throw new Error(`Groq API returned status ${response.status}`);
        }
        const data: any = await response.json();
        if (data.data) {
          models = data.data.map((m: any) => m.id);
        }
      } else if (provider === 'openrouter') {
        const response = await fetch(`https://openrouter.ai/api/v1/models`);
        if (!response.ok) {
          throw new Error(`OpenRouter API returned status ${response.status}`);
        }
        const data: any = await response.json();
        if (data.data) {
          models = data.data.map((m: any) => m.id);
        }
      } else if (provider === 'mistral') {
        const response = await fetch(`https://api.mistral.ai/v1/models`, {
          headers: { 'Authorization': `Bearer ${finalKey}` }
        });
        if (!response.ok) {
          throw new Error(`Mistral API returned status ${response.status}`);
        }
        const data: any = await response.json();
        if (data.data) {
          models = data.data.map((m: any) => m.id);
        }
      } else if (provider === 'deepseek') {
        const response = await fetch(`https://api.deepseek.com/v1/models`, {
          headers: { 'Authorization': `Bearer ${finalKey}` }
        });
        if (!response.ok) {
          throw new Error(`DeepSeek API returned status ${response.status}`);
        }
        const data: any = await response.json();
        if (data.data) {
          models = data.data.map((m: any) => m.id);
        }
      } else if (provider === 'routeway') {
        const response = await fetch(`https://api.routeway.ai/v1/models`, {
          headers: finalKey ? { 'Authorization': `Bearer ${finalKey}` } : {}
        });
        if (!response.ok) {
          const errText = await response.text().catch(() => '');
          throw new Error(`Routeway API returned status ${response.status}: ${errText.substring(0, 100)}`);
        }
        const responseText = await response.text();
        let data;
        try {
          data = JSON.parse(responseText);
        } catch (e) {
          throw new Error(`فشل تحليل استجابة Routeway (Invalid JSON).`);
        }
        if (data.data) {
          models = data.data.map((m: any) => m.id);
        }
      } else {
        return res.status(400).json({ error: "المزود غير مدعوم للتحديث التلقائي" });
      }

      // Filter empty, dedup, and sort
      models = Array.from(new Set(models.filter(m => !!m))).sort();

      if (models.length === 0) {
        throw new Error("لم يتم العثور على أي نماذج نشطة للمزود");
      }

      res.status(200).json({ models });
    } catch (error: any) {
      console.error(`Error fetching models for ${provider}:`, error);
      res.status(500).json({ error: error.message || "فشل جلب النماذج من المصدر" });
    }
  });

  // Proxy endpoint for AI providers (Mistral, Groq, OpenRouter, Routeway, etc.)
  app.post("/api/proxy/:provider", async (req, res) => {
    const { provider } = req.params;
    const { baseURL, apiKey, endpoint, ...body } = req.body;

    const payloadSize = JSON.stringify(req.body).length;
    if (payloadSize > 5 * 1024 * 1024) { // Log if > 5MB
      console.log(`Large payload detected for ${provider}: ${(payloadSize / 1024 / 1024).toFixed(2)} MB`);
    }

    if (!baseURL) {
      return res.status(400).json({ error: "baseURL is required" });
    }

    const serverKey = 
      provider === 'groq' ? getEnvKey(process.env.GROQ_API_KEY) :
      provider === 'openrouter' ? getEnvKey(process.env.OPENROUTER_API_KEY) :
      provider === 'mistral' ? getEnvKey(process.env.MISTRAL_API_KEY) :
      provider === 'routeway' ? getEnvKey(process.env.ROUTEWAY_API_KEY) :
      provider === 'deepseek' ? getEnvKey(process.env.DEEPSEEK_API_KEY) : 
      provider === 'gemini' ? getFinalKey(process.env.GEMINI_API_KEY) : undefined;
    
    const finalKey = provider === 'gemini' ? (getFinalKey(apiKey) || serverKey) : (getEnvKey(apiKey) || serverKey);

    if (!finalKey) {
      console.error(`Missing API key for provider: ${provider}. apiKey from client: ${!!apiKey}, serverKey from env: ${!!serverKey}`);
      return res.status(401).json({ error: { message: `API key for ${provider} not found on server or client.` } });
    }

    try {
      console.log(`Proxying request to ${provider} (${baseURL}) for model ${body.model}`);
      
      // Determine the full URL. If baseURL already contains the endpoint, use it.
      // Otherwise, default to /chat/completions for text models.
      const isImageRequest = !!body.prompt && !body.messages;
      const defaultEndpoint = endpoint || (isImageRequest ? '/images/generations' : '/chat/completions');
      
      const fullURL = baseURL.includes('/images/generations') || baseURL.includes('/chat/completions') || baseURL.includes('/completions') 
        ? baseURL 
        : `${baseURL}${defaultEndpoint}`;

      const response = await fetch(fullURL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${finalKey}`,
          'HTTP-Referer': (req.headers.origin as string) || (req.headers.referer as string) || 'https://ai.studio',
          'X-Title': 'Midad Al Rahman'
        },
        body: JSON.stringify(body)
      });

      const responseText = await response.text();
      let data;
      try {
        data = JSON.parse(responseText);
      } catch (parseError) {
        console.error(`Failed to parse JSON from ${provider}:`, responseText.substring(0, 200));
        return res.status(response.status).json({ 
          error: { message: `استجابة غير صالحة من المزود (Invalid JSON). الحالة: ${response.status}` },
          rawResponse: responseText.substring(0, 500)
        });
      }
      
      res.status(response.status).json(data);
    } catch (error: any) {
      console.error(`Proxy error for ${provider}:`, error);
      res.status(500).json({ error: error.message || "Internal Server Error" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch(err => {
  console.error("Failed to start server:", err);
});
