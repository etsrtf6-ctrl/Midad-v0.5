export const getSurahDisplayName = (name: string) => {
  if (!name || typeof name !== 'string') return '';
  return name.includes('سورة') || name.includes('سُورَة') ? name : `سورة ${name}`;
};

export const safeLocalStorageGet = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    console.error("Failed to read from localStorage:", e);
    return null;
  }
};

export const safeLocalStorageSet = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch (e) {
    console.error("Failed to save to localStorage:", e);
    if ((e as any).name === 'QuotaExceededError') {
      // Try to clear some space
      localStorage.clear();
      localStorage.setItem(key, value);
    }
  }
};

export const parseAIJson = <T>(text: string, defaultValue: T): T => {
  if (!text) return defaultValue;
  try {
    // Attempt direct parse
    return JSON.parse(text) as T;
  } catch (e) {
    try {
      // Clean up markdown block wrappers and leading/trailing spaces
      let cleanText = text.replace(/```json/gi, '').replace(/```/g, '').trim();
      
      // Sometimes LLMs output additional conversational text before or after the JSON block.
      // Use regex to find the first '{' and the last '}' or first '[' and last ']'
      const objMatch = cleanText.match(/\{[\s\S]*\}/);
      const arrMatch = cleanText.match(/\[[\s\S]*\]/);
      
      if (objMatch && arrMatch) {
         // Determine which one encompasses the other or comes first
         if (objMatch[0].length > arrMatch[0].length) {
            cleanText = objMatch[0];
         } else {
            cleanText = arrMatch[0];
         }
      } else if (objMatch) {
        cleanText = objMatch[0];
      } else if (arrMatch) {
        cleanText = arrMatch[0];
      }

      return JSON.parse(cleanText) as T;
    } catch (innerError) {
      console.warn("Failed to parse AI JSON output:", innerError, "Text was:", text.substring(0, 100));
      return defaultValue;
    }
  }
};
