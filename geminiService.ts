
import { GoogleGenAI, Type } from "@google/genai";

const IDENTITY_LOCK_TEXT = `IDENTITY LOCK
Keep the uploaded person’s face, hair, skin tone, body pose, expression, lighting, framing, and background exactly the same.
Do not extend, expand, or auto-complete the body — keep the same visible area (half photo remains half, full photo remains full).
Replace only the visible clothing and apply changes only to the shown body parts.
Do not overlap garments — remove existing clothes fully before applying new ones.
Remove the old clothes fully before applying new clothes , no overlap clothes.`;

export class GeminiService {
  async analyzeFashion(
    sourceBase64: string, 
    customInstruction: string
  ): Promise<any> {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    
    const systemPrompt = `
      Act as a high-end fashion consultant and expert prompt engineer.
      
      CRITICAL: YOU MUST CLONE THE FORMAT AND STYLE OF THE REFERENCE BELOW.
      If the Reference uses specific symbols, headers, capitalization, or depth of detail, you MUST replicate that exactly for the new image provided.

      MASTER STYLE REFERENCE:
      ---
      ${customInstruction || "Standard detailed fashion description with Top, Bottom, and Environment sections."}
      ---

      TASK:
      Analyze the single provided image and extract TWO distinct sets of information:
      1. CLOTHES: The exact garments, fabrics, textures, and fit.
      2. BACKGROUND/ENVIRONMENT: The lighting, setting, color palette, and atmosphere shown in the same image.

      OUTPUT SECTIONS:
      
      1. CLOTHES ONLY PROMPT:
         - MUST start with: "${IDENTITY_LOCK_TEXT}"
         - Followed by exactly one blank line.
         - Then describe the clothing from the image, PERFECTLY MIMICKING the structure and vocabulary of the MASTER STYLE REFERENCE.
         
      2. BACKGROUND ONLY PROMPT:
         - Focus ONLY on the setting, lighting, and mood shown in the image.
         - Mimic the Reference's style for environment descriptions.
         
      3. MERGED PROMPT (CLOTHES WITH BG):
         - Combine the IDENTITY LOCK block, the CLOTHES details, and the BACKGROUND/ENVIRONMENT details into one cohesive master generation prompt.

      Return the results in JSON format:
      {
        "clothesPrompt": "Full text of section 1",
        "backgroundPrompt": "Full text of section 2",
        "mergedPrompt": "The combined Master text",
        "clothesDescription": "Short 5-word summary (e.g., 'Red velvet suit with gold trim')"
      }
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: {
        parts: [
          { inlineData: { data: sourceBase64.split(',')[1], mimeType: 'image/png' } },
          { text: systemPrompt }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            clothesPrompt: { type: Type.STRING },
            backgroundPrompt: { type: Type.STRING },
            mergedPrompt: { type: Type.STRING },
            clothesDescription: { type: Type.STRING }
          },
          required: ["clothesPrompt", "backgroundPrompt", "mergedPrompt", "clothesDescription"]
        }
      }
    });

    return JSON.parse(response.text || '{}');
  }

  async generateThumbnail(clothesDescription: string, backgroundDescription: string, sourceBase64: string): Promise<string> {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const prompt = `A professional high-end product shot. 
    STRICT RULES: No human body, no person, no face, no skin. Show ONLY the clothing.
    CLOTHES: ${clothesDescription}.
    BACKGROUND: Replicate the environment and lighting from the provided image and this description: ${backgroundDescription}.
    The garments should be displayed elegantly as if floating or on an invisible mannequin in that specific setting.
    STYLE: Photorealistic, 8k, cinematic fashion photography.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          { inlineData: { data: sourceBase64.split(',')[1], mimeType: 'image/png' } },
          { text: prompt }
        ]
      },
      config: {
        imageConfig: {
          aspectRatio: "9:16"
        }
      }
    });

    let imageUrl = '';
    const candidate = response.candidates?.[0];
    if (candidate) {
      for (const part of candidate.content.parts) {
        if (part.inlineData) {
          imageUrl = `data:image/png;base64,${part.inlineData.data}`;
          break;
        }
      }
    }
    return imageUrl;
  }

  async generateTryOn(mergedPrompt: string, personImageBase64: string): Promise<string> {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const prompt = `${mergedPrompt}\n\nApply these clothes and environment to the person in the image. Maintain pose and face exactly.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          { inlineData: { data: personImageBase64.split(',')[1], mimeType: 'image/png' } },
          { text: prompt }
        ]
      },
      config: {
        imageConfig: {
          aspectRatio: "1:1"
        }
      }
    });

    let imageUrl = '';
    const candidate = response.candidates?.[0];
    if (candidate) {
      for (const part of candidate.content.parts) {
        if (part.inlineData) {
          imageUrl = `data:image/png;base64,${part.inlineData.data}`;
          break;
        }
      }
    }
    return imageUrl;
  }
}
