import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { env } from "../config.js";

const router = Router();
router.use(requireAuth);

const schema = z.object({
  imageDataUrl: z.string().min(100).max(7_000_000),
  prompt: z.string().min(1).max(1500).default(
    "Analyse this screenshot. Extract visible error messages, identify likely causes, describe broken UI areas, and give safe next steps. Do not invent text that is not visible."
  )
});

function validateImageDataUrl(value: string) {
  const match = value.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw new Error("Only PNG, JPEG or WebP data URLs are accepted.");
  const base64 = match[2];
  if (!base64) throw new Error("Image payload is missing.");
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length > 5 * 1024 * 1024) throw new Error("Image exceeds the 5 MB limit.");
  return { mimeType: match[1], bytes: bytes.length };
}

router.post("/analyse", async (req, res, next) => {
  try {
    const input = schema.parse(req.body);
    const image = validateImageDataUrl(input.imageDataUrl);

    if (env.DEMO_MODE || !env.AI_API_KEY) {
      return res.json({
        success: true,
        mode: "demo",
        analysis: {
          summary: "Image received successfully, but visual interpretation is unavailable in demo mode.",
          visibleText: [],
          detectedErrors: [],
          layoutIssues: [],
          nextSteps: [
            "Configure a vision-capable AI provider in apps/api/.env.",
            "Set DEMO_MODE=false and provide AI_API_KEY.",
            "Set AI_VISION_MODEL to a model that accepts image input."
          ],
          confidence: 0
        },
        image: { mimeType: image.mimeType, bytes: image.bytes },
        limitation: "NEO did not perform OCR or infer screenshot contents in demo mode."
      });
    }

    const response = await fetch(`${env.AI_BASE_URL.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.AI_API_KEY}`
      },
      body: JSON.stringify({
        model: env.AI_VISION_MODEL,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [{
          role: "user",
          content: [
            {
              type: "text",
              text: `${input.prompt}

Return valid JSON with exactly these fields:
{
  "summary": "concise screenshot summary",
  "visibleText": ["important visible text only"],
  "detectedErrors": [{"text":"exact or carefully paraphrased error","likelyCause":"cause","severity":"low|medium|high"}],
  "layoutIssues": [{"area":"location","issue":"problem","suggestion":"fix"}],
  "nextSteps": ["ordered safe actions"],
  "confidence": 0.0
}
Never invent text. Mention uncertainty explicitly.`
            },
            {
              type: "image_url",
              image_url: { url: input.imageDataUrl, detail: "high" }
            }
          ]
        }]
      })
    });

    if (!response.ok) {
      const detail = await response.text();
      return res.status(502).json({
        success: false,
        message: "Vision provider request failed.",
        detail: detail.slice(0, 600)
      });
    }

    const data = await response.json() as any;
    const content = data?.choices?.[0]?.message?.content;
    if (!content) return res.status(502).json({ success: false, message: "Vision provider returned no analysis." });

    let analysis: unknown;
    try {
      analysis = JSON.parse(content);
    } catch {
      analysis = {
        summary: content,
        visibleText: [],
        detectedErrors: [],
        layoutIssues: [],
        nextSteps: [],
        confidence: 0.5
      };
    }

    return res.json({
      success: true,
      mode: "live",
      analysis,
      image: { mimeType: image.mimeType, bytes: image.bytes }
    });
  } catch (error) {
    next(error);
  }
});

export default router;
