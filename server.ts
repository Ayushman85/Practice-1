import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { PlantIdentificationResult } from './src/types/plant.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB decoded limit
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const PLANT_SYSTEM_INSTRUCTION = `You are a meticulous botanist and plant identification specialist.
Analyze the provided photograph carefully and determine whether it contains a recognizable plant (such as a houseplant, tree, shrub, flower, herb, fern, succulent, moss, or crop).

Follow these strict rules:
1. Never invent or guess a plant identification if no plant is visible. If the image shows an inanimate object, animal, person, abstract graphic, or landscape with no identifiable plant subject, set status to "not_a_plant", confidenceLevel to "None", confidenceScore to 0, leave commonName and scientificName as empty strings, otherNames as an empty array, and explain clearly in description that no recognizable plant was found in the photo.
2. If the image is severely blurry, overexposed, too dark, very distant, or shows multiple distinct plant species with no single clear focal subject, communicate this uncertainty honestly:
   - If you cannot reliably tell which plant is the subject or the visual cues are too ambiguous, set status to "uncertain", provide cautious context in description (mentioning possible candidates if helpful), set confidenceLevel to "Low", confidenceScore under 50, and explain the issue clearly in uncertaintyNote (e.g., multiple plants visible, heavy motion blur, or insufficient leaf/flower detail).
   - If one main foreground plant can still be identified with reasonable certainty despite secondary plants in the background or slight blur, set status to "identified", adjust confidenceLevel ("Moderate" or "High") and confidenceScore realistically, and describe the caveat in uncertaintyNote.
3. When a plant is clearly identified (status "identified"):
   - commonName: The most widely recognized everyday English common name.
   - scientificName: The accepted botanical Latin binomial (e.g., "Monstera deliciosa" or "Lavandula angustifolia").
   - otherNames: Up to 5 genuine alternative common or regional names (empty array if none are widely used).
   - description: A clear, concise, accessible 2–4 sentence description covering defining visual traits (leaves, flowers, growth habit) and general origin or growing context.
   - confidenceLevel: "High" (80-100), "Moderate" (50-79), or "Low" (1-49).
   - confidenceScore: Realistic integer between 0 and 100 matching your visual certainty.
   - uncertaintyNote: Empty string unless there is a minor visual caveat worth noting.`;

function normalizeMimeType(mime: unknown): string | null {
  if (typeof mime !== 'string') return null;
  const lowered = mime.trim().toLowerCase();
  if (lowered === 'image/jpg') return 'image/jpeg';
  return ALLOWED_MIME_TYPES.has(lowered) ? lowered : null;
}

function hasValidImageSignature(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function clampScore(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function sanitizeResult(raw: Partial<PlantIdentificationResult>): PlantIdentificationResult {
  const status =
    raw.status === 'identified' || raw.status === 'uncertain' || raw.status === 'not_a_plant'
      ? raw.status
      : 'uncertain';

  const confidenceLevel =
    raw.confidenceLevel === 'High' ||
    raw.confidenceLevel === 'Moderate' ||
    raw.confidenceLevel === 'Low' ||
    raw.confidenceLevel === 'None'
      ? raw.confidenceLevel
      : status === 'not_a_plant'
        ? 'None'
        : 'Low';

  const confidenceScore = status === 'not_a_plant' ? 0 : clampScore(raw.confidenceScore);

  const otherNames = Array.isArray(raw.otherNames)
    ? raw.otherNames
        .filter((name): name is string => typeof name === 'string' && name.trim().length > 0)
        .map((name) => name.trim())
        .slice(0, 6)
    : [];

  return {
    status,
    commonName: typeof raw.commonName === 'string' ? raw.commonName.trim() : '',
    scientificName: typeof raw.scientificName === 'string' ? raw.scientificName.trim() : '',
    otherNames,
    description:
      typeof raw.description === 'string' && raw.description.trim().length > 0
        ? raw.description.trim()
        : 'No description could be generated for this image.',
    confidenceLevel,
    confidenceScore,
    uncertaintyNote: typeof raw.uncertaintyNote === 'string' ? raw.uncertaintyNote.trim() : '',
  };
}

async function callWithRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);
      const isTransient =
        message.includes('503') ||
        message.includes('500') ||
        message.includes('UNAVAILABLE') ||
        message.includes('DEADLINE_EXCEEDED');
      if (!isTransient || attempt === maxRetries) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 750 * (attempt + 1)));
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/identify', async (req: Request, res: Response) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error:
            'The AI identification service is not configured yet. Please ensure GEMINI_API_KEY is set in your environment secrets.',
          code: 'MISSING_API_KEY',
        });
        return;
      }

      const body = req.body as { image?: unknown; mimeType?: unknown } | undefined;
      if (!body || typeof body.image !== 'string') {
        res.status(400).json({
          error: 'Please upload a valid JPG, PNG, or WEBP plant image.',
          code: 'INVALID_REQUEST',
        });
        return;
      }

      let base64Data = body.image.trim();
      let detectedMime = normalizeMimeType(body.mimeType);

      const dataUrlMatch = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(base64Data);
      if (dataUrlMatch) {
        detectedMime = normalizeMimeType(dataUrlMatch[1]) ?? detectedMime;
        base64Data = dataUrlMatch[2];
      }

      if (!detectedMime) {
        res.status(400).json({
          error: 'Unsupported image format. Please upload a JPG, JPEG, PNG, or WEBP photograph.',
          code: 'UNSUPPORTED_MEDIA_TYPE',
        });
        return;
      }

      if (!base64Data || !/^[A-Za-z0-9+/=]+$/.test(base64Data)) {
        res.status(400).json({
          error: 'The uploaded image data appears to be corrupted. Please try another file.',
          code: 'INVALID_IMAGE_DATA',
        });
        return;
      }

      const imageBuffer = Buffer.from(base64Data, 'base64');
      if (imageBuffer.length === 0 || imageBuffer.length > MAX_IMAGE_BYTES) {
        res.status(400).json({
          error: 'Image size must be between 1 byte and 10 MB.',
          code: 'IMAGE_TOO_LARGE',
        });
        return;
      }

      if (!hasValidImageSignature(imageBuffer, detectedMime)) {
        res.status(400).json({
          error:
            'The selected file does not match a valid JPG, PNG, or WEBP image. Please choose a different photo.',
          code: 'INVALID_IMAGE_SIGNATURE',
        });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const generatePlantIdentification = async (modelName: string) => {
        const config: {
          systemInstruction: string;
          responseMimeType: string;
          responseSchema: Record<string, unknown>;
          thinkingConfig?: { thinkingLevel: ThinkingLevel };
        } = {
          systemInstruction: PLANT_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              status: {
                type: Type.STRING,
                description: "One of 'identified', 'uncertain', or 'not_a_plant'.",
              },
              commonName: {
                type: Type.STRING,
                description: 'Common English name of the plant, or empty string if none.',
              },
              scientificName: {
                type: Type.STRING,
                description: 'Botanical Latin binomial name, or empty string if none.',
              },
              otherNames: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Alternative common or regional names.',
              },
              description: {
                type: Type.STRING,
                description:
                  'Short, clear plant description or explanation if no plant is recognized.',
              },
              confidenceLevel: {
                type: Type.STRING,
                description: "One of 'High', 'Moderate', 'Low', or 'None'.",
              },
              confidenceScore: {
                type: Type.INTEGER,
                description: 'Certainty percentage from 0 to 100.',
              },
              uncertaintyNote: {
                type: Type.STRING,
                description:
                  'Note explaining ambiguity, blur, or multiple plants if applicable, else empty string.',
              },
            },
            required: [
              'status',
              'commonName',
              'scientificName',
              'otherNames',
              'description',
              'confidenceLevel',
              'confidenceScore',
              'uncertaintyNote',
            ],
          },
        };

        if (modelName === 'gemini-4-hydrogen') {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
        }

        return ai.models.generateContent({
          model: modelName,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: detectedMime,
                  data: base64Data,
                },
              },
              {
                text: 'Identify the plant in this photograph and return the structured botanical assessment.',
              },
            ],
          },
          config,
        });
      };

      let response;
      try {
        response = await generatePlantIdentification('gemini-4-hydrogen');
      } catch (primaryError) {
        const primaryMsg = primaryError instanceof Error ? primaryError.message : String(primaryError);
        const primaryStatus =
          typeof primaryError === 'object' && primaryError !== null && 'status' in primaryError
            ? Number((primaryError as { status?: unknown }).status)
            : undefined;
        const isTransientOverload =
          primaryStatus === 503 ||
          primaryMsg.includes('503') ||
          primaryMsg.includes('UNAVAILABLE') ||
          primaryMsg.includes('500') ||
          primaryMsg.includes('DEADLINE_EXCEEDED');
        if (!isTransientOverload) {
          throw primaryError;
        }
        response = await callWithRetry(() => generatePlantIdentification('gemini-3.1-flash-lite'), 1);
      }

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'The AI model returned an empty response. Please try again.',
          code: 'EMPTY_MODEL_RESPONSE',
        });
        return;
      }

      let parsed: Partial<PlantIdentificationResult>;
      try {
        parsed = JSON.parse(rawText) as Partial<PlantIdentificationResult>;
      } catch {
        res.status(502).json({
          error: 'Could not parse the identification response. Please try again.',
          code: 'INVALID_MODEL_JSON',
        });
        return;
      }

      const result = sanitizeResult(parsed);
      res.json({ result });
    } catch (error) {
      console.error('Plant identification error:', error);
      const message = error instanceof Error ? error.message : String(error);
      const status =
        typeof error === 'object' && error !== null && 'status' in error
          ? Number((error as { status?: unknown }).status)
          : undefined;

      if (
        status === 403 ||
        message.includes('API_KEY_INVALID') ||
        message.includes('PERMISSION_DENIED') ||
        message.includes('API key')
      ) {
        res.status(403).json({
          error:
            'API authentication failed. Please verify your GEMINI_API_KEY in Settings > Secrets.',
          code: 'API_KEY_INVALID',
        });
        return;
      }

      if (status === 404 || message.includes('NOT_FOUND')) {
        res.status(502).json({
          error: 'The AI vision model could not be reached. Please check the model configuration.',
          code: 'MODEL_NOT_FOUND',
        });
        return;
      }

      if (status === 429 || message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
        res.status(429).json({
          error: 'Too many identification requests right now. Please wait a moment and try again.',
          code: 'RATE_LIMITED',
        });
        return;
      }

      if (status === 400 || message.includes('INVALID_ARGUMENT')) {
        res.status(400).json({
          error: 'The uploaded image could not be processed by the AI vision model. Please try a clearer JPG, PNG, or WEBP photo.',
          code: 'INVALID_IMAGE_ARGUMENT',
        });
        return;
      }

      if (status === 503 || message.includes('UNAVAILABLE')) {
        res.status(503).json({
          error: 'The AI identification service is temporarily busy. Please try again in a few moments.',
          code: 'SERVICE_UNAVAILABLE',
        });
        return;
      }

      res.status(500).json({
        error: 'Unable to analyze the image right now. Please try again in a few moments.',
        code: 'IDENTIFICATION_FAILED',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Plant Identifier AI running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
