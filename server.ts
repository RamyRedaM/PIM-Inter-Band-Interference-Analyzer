import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
// Gemini model used by the optional AI explanation. Override with GEMINI_MODEL in .env.
const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';
const app = express();

app.use(express.json({ limit: '1mb' }));

// Health and AI capability status endpoint (never exposes API key)
app.get('/api/ai/status', (_req, res) => {
  const key = process.env.GEMINI_API_KEY;
  const available = Boolean(key && key.trim().length > 0 && key !== 'MY_GEMINI_API_KEY');
  res.json({ available });
});

// Optional server-side AI explanation endpoint per section 6.7
app.post('/api/ai/explain', async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim().length === 0 || apiKey === 'MY_GEMINI_API_KEY') {
    res.status(503).json({
      error: 'AI explanation is unavailable because GEMINI_API_KEY is not configured.',
    });
    return;
  }

  const { summary, topHits, siteName } = req.body ?? {};
  if (!summary || !Array.isArray(topHits)) {
    res.status(400).json({ error: 'Invalid payload: summary and topHits array are required.' });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const payload = {
      siteName: siteName || 'Untitled Site',
      summary,
      topHits: topHits.slice(0, 20),
    };

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Analyze this RF site PIM and harmonic interference report JSON and provide a structured engineering explanation:\n\n${JSON.stringify(payload, null, 2)}`,
      config: {
        systemInstruction:
          'You are a senior RF optimisation engineer. Explain the PIM and harmonic risks below in clear engineering language, prioritise by severity, and give practical mitigation steps. Do not change any numbers. Do not use em dashes.',
      },
    });

    const text = (response.text ?? '').replace(/\u2014/g, ' - ');
    res.json({ explanation: text });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to generate AI explanation.';
    console.error('Gemini API error:', message);
    res.status(500).json({ error: message });
  }
});

async function startServer() {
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
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PIM & Inter-Band Interference Analyzer listening on http://localhost:${PORT}`);
  });
}

startServer();
