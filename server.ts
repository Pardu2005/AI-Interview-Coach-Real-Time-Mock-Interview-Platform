import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import OpenAI from 'openai';
import dotenv from 'dotenv';

dotenv.config();

// Works in both ESM (dev) and CJS (bundled production)
let __filename: string;
let __dirname: string;
try {
  __filename = fileURLToPath(import.meta.url);
  __dirname = dirname(__filename);
} catch {
  // In CJS bundle, __dirname/__filename are globals
  __filename = (typeof __filename !== "undefined" ? __filename : "");
  __dirname = (typeof __dirname !== "undefined" ? __dirname : "");
}

// Optional local gitignored configuration file support (config_local.json)
let configLocal: Record<string, string> = {};
try {
  const localConfigPath = path.join(process.cwd(), 'config_local.json');
  if (fs.existsSync(localConfigPath)) {
    configLocal = JSON.parse(fs.readFileSync(localConfigPath, 'utf-8'));
  }
} catch (e) {
  // config_local.json is optional; defaults to process.env
}

// Configurable model name with default fallback
const LLM_MODEL =
  process.env.NVIDIA_MODEL ||
  configLocal.NVIDIA_MODEL ||
  'nvidia/nemotron-3-ultra-550b-a55b';

// Helper to format LLM and decommissioned model errors with clear actionable instructions
function formatLlmError(err: any, modelName: string): string {
  const errMsg = err?.message || String(err);
  const status = err?.status || err?.statusCode;
  const errCode = err?.code || err?.error?.code;

  if (
    status === 404 ||
    errCode === 'model_not_found' ||
    errCode === 'model_decommissioned' ||
    errMsg.includes('decommissioned') ||
    errMsg.includes('not found') ||
    errMsg.includes('retired') ||
    errMsg.includes('does not exist')
  ) {
    return `Model '${modelName}' is unavailable. Please update NVIDIA_MODEL in your .env or config_local file (recommended: nvidia/nemotron-3-ultra-550b-a55b). Detailed error: ${errMsg}`;
  }

  if (status === 401 || errMsg.includes('Invalid API Key') || errMsg.includes('invalid_api_key')) {
    return `NVIDIA authentication failed: Invalid or expired API key. Please generate a new key at https://build.nvidia.com/settings/api-keys and paste it into your local .env or config_local file.`;
  }

  return errMsg;
}

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  app.use(express.json({ limit: '10mb' }));

  // Retrieve NVIDIA API Key safely with user-friendly validation
  const getNvidiaApiKey = (): string => {
    const apiKey = configLocal.NVIDIA_API_KEY || process.env.NVIDIA_API_KEY;
    if (
      !apiKey ||
      apiKey.trim() === '' ||
      apiKey === 'PASTE_YOUR_NVIDIA_KEY_HERE' ||
      apiKey === 'MY_NVIDIA_API_KEY'
    ) {
      throw new Error(
        'NVIDIA_API_KEY is not configured. Please paste your valid NVIDIA API key into .env or config_local.json. Get your key at https://build.nvidia.com/settings/api-keys'
      );
    }
    return apiKey.trim();
  };

  // Initialize NVIDIA OpenAI-compatible client
  const getLLM = () => {
    const apiKey = getNvidiaApiKey();
    return new OpenAI({
      apiKey,
      baseURL: 'https://integrate.api.nvidia.com/v1',
    });
  };

  // API Route: Generate Questions from Resume using NVIDIA
  app.post('/api/generate-questions', async (req, res) => {
    try {
      const { resumeText, candidateName } = req.body;
      if (!resumeText) {
        return res.status(400).json({ error: 'Resume text is required.' });
      }

      console.log('==================================================');
      console.log('=== [Server] EXACT RESUME TEXT PASSED TO PROMPT ===');
      console.log(`Candidate Name: ${candidateName || 'Candidate'}`);
      console.log(`Model in use: ${LLM_MODEL}`);
      console.log(`Length: ${resumeText.length} characters`);
      console.log('--- BEGIN EXTRACTED RESUME TEXT ---');
      console.log(resumeText.slice(0, 4000));
      console.log('--- END EXTRACTED RESUME TEXT ---');
      console.log('==================================================');

      const llm = getLLM();
      const prompt = `
You are a technical interviewer conducting a mock interview for a fresher/junior candidate.
Analyze the candidate's extracted resume text below and generate exactly 15 technical and project-focused entry-level interview questions.

Candidate Name: ${candidateName || 'Candidate'}

EXTRACTED RESUME TEXT:
"""
${resumeText.slice(0, 4000)}
"""

STRICT GROUNDING & ANTI-HALLUCINATION CONSTRAINTS:
1. NO FABRICATED OR INVENTED PROJECTS:
   - Generate questions ONLY about projects, skills, tools, and experiences that are LITERALLY present in the resume text above.
   - Do NOT invent, assume, infer, or hallucinate project names (e.g., do NOT invent "E-commerce app", "Weather app", "Chatbot", or any project if those specific words do NOT appear in the resume text).
   - If specific projects ARE explicitly named in the resume text, ask direct questions about those EXACT named projects (e.g. "Explain your [Exact Project Name] project and your individual role in it").
   - If NO specific project names appear in the resume text, DO NOT invent project names. Instead, ask about general project experience using the candidate's explicitly listed skills (e.g. "What projects have you built using [Listed Skill]?").

2. FRESHER FUNDAMENTAL CONCEPT QUESTIONS:
   - For skills or languages explicitly listed in the resume (e.g. JavaScript, HTML, CSS, Python, React, Java, SQL), ask fundamental, entry-level conceptual questions (e.g., if JavaScript is listed, ask "What is a variable in JavaScript?" or "Explain functions in JavaScript"; if HTML is listed, ask "What is an HTML tag?").
   - Do NOT ask questions about any framework, tool, or library that is NOT explicitly mentioned in the resume text.
   - Keep difficulty strictly at a fresher/entry level (no senior architecture, system design, or lead-level questions).

3. NO HR OR BEHAVIORAL QUESTIONS:
   - Do NOT include questions like "Tell me about yourself", "Why this role", "Motivation", "Strengths/Weaknesses", or any HR/behavioral questions. All 15 questions must be technical, project-focused, or skill-focused.

4. SECTIONS & OUTPUT SCHEMA:
   - Divide the 15 questions into 3-4 logical technical sections (e.g., "Projects & Practical Experience", "Core Language Concepts", "Web & Framework Fundamentals", "Tools & Technologies").
   - Output ONLY a valid JSON object matching the exact schema below. No markdown fences, no preambles, no commentary.

REQUIRED JSON SCHEMA:
{
  "extractedCandidateName": "Candidate Full Name if found in resume, otherwise use provided candidate name",
  "questions": [
    {
      "id": 1,
      "section": "Technical Section Name",
      "questionText": "Text of the interview question"
    }
  ]
}
`;

      const completion = await llm.chat.completions.create({
        model: LLM_MODEL,
        messages: [
          {
            role: 'system',
            content: 'You are a strictly JSON-only technical interviewer. You MUST ground all questions strictly in the provided resume text. NEVER invent or hallucinate project names, skills, or experiences that are absent from the resume text. Return ONLY a valid JSON object matching the requested schema without markdown code fences or commentary.',
          },
          { role: 'user', content: prompt },
        ],
        reasoning_effort: 'none' as any,
        temperature: 0.1,
        max_tokens: 4096,
      });

      const responseText = completion.choices[0]?.message?.content || '{}';
      let parsed: any = {};
      try {
        parsed = JSON.parse(responseText);
      } catch (pErr) {
        console.error('Failed to parse NVIDIA response JSON:', responseText.slice(0, 300));
        throw new Error('NVIDIA returned malformed JSON response.');
      }

      return res.json({
        candidateName: parsed.extractedCandidateName || candidateName || 'Candidate',
        questions: parsed.questions || [],
      });
    } catch (err: any) {
      console.error('Error generating questions via NVIDIA:', err);
      const formattedError = formatLlmError(err, LLM_MODEL);
      return res.status(500).json({ error: formattedError });
    }
  });

  // API Route: Evaluate Individual Question Answer using NVIDIA
  app.post('/api/evaluate-answer', async (req, res) => {
    try {
      const { questionText, userAnswer, section } = req.body;
      const llm = getLLM();

      const prompt = `
You are evaluating a candidate's spoken response during a mock interview.

Question (${section}): "${questionText}"
Candidate's Spoken Answer: "${userAnswer || '[Candidate remained silent or provided minimal answer]'}"

Evaluate the answer objectively:
1. Provide a rating: "Good", "OK", or "Bad".
   - "Good": Relevant, well-structured, clear explanation or correct logic.
   - "OK": Partially correct, incomplete details, or hesitant response.
   - "Bad": Off-topic, incorrect, refusal to answer, or empty/near-empty response.
2. Provide concise, encouraging feedback (1-2 sentences) highlighting what was right or what key element was missing.
3. Assign a score from 1 to 10.

Respond strictly in JSON matching this schema:
{
  "rating": "Good" | "OK" | "Bad",
  "feedback": "string",
  "scoreOutOf10": number
}
`;

      const completion = await llm.chat.completions.create({
        model: LLM_MODEL,
        messages: [
          { role: 'system', content: 'You are an expert interview evaluator. Always return valid JSON only.' },
          { role: 'user', content: prompt },
        ],
        reasoning_effort: 'none' as any,
        temperature: 0.3,
        max_tokens: 2000,
      });

      const result = JSON.parse(completion.choices[0]?.message?.content || '{}');
      return res.json({
        rating: result.rating || 'OK',
        feedback: result.feedback || 'Answer recorded. Keep going with confidence!',
        scoreOutOf10: typeof result.scoreOutOf10 === 'number' ? result.scoreOutOf10 : 6,
      });
    } catch (err: any) {
      console.error('Error evaluating answer via NVIDIA:', err);
      const formattedError = formatLlmError(err, LLM_MODEL);
      return res.status(500).json({
        error: formattedError,
        rating: 'OK',
        feedback: 'Evaluation error: ' + formattedError,
        scoreOutOf10: 6,
      });
    }
  });

  // API Route: Text-to-Speech (Client uses browser Web Speech API natively)
  app.post('/api/tts', (_req, res) => {
    return res.json({ audioBase64: null, useFallback: true });
  });

  // API Route: Generate Final Evaluation Report using NVIDIA
  app.post('/api/generate-report', async (req, res) => {
    try {
      const { candidateName, resumeText, records, totalTimeSeconds, misalignmentCount } = req.body;
      const llm = getLLM();

      const qaSummary = records && records.length > 0
        ? records.map((r: any, idx: number) => `Q${idx + 1} [${r.section}]: "${r.questionText}"\nAnswer: "${r.userAnswer}"\nRating: ${r.rating}, Score: ${r.scoreOutOf10}/10, Feedback: ${r.feedback}`).join('\n\n')
        : 'No questions answered.';

      const prompt = `
Generate a comprehensive Final Interview Evaluation Report for candidate "${candidateName || 'Candidate'}".

Candidate Resume Context:
${(resumeText || '').slice(0, 1500)}

Session Performance Data:
Total Questions Asked: ${records?.length || 0}
Total Time Spent: ${Math.round((totalTimeSeconds || 0) / 60)} minutes
Face Misalignment Warnings: ${misalignmentCount || 0}

Questions & Answers Log:
${qaSummary}

Instructions for Report Generation:
1. Summarize the key skills assessed (e.g. "ReactJS, Node.js Architecture, Problem Solving, Communication").
2. Calculate a fair Weighted Overall Score out of 10 (1 decimal place, e.g. 7.7) reflecting performance across all questions.
3. Group performance by unique sections covered in the interview. For each section:
   - Provide the section name.
   - Calculate section score out of 10.
   - Specify weightage tag (e.g. "25%", "30%", or "N/A").
   - List 2-3 specific **Key Competencies** demonstrated by the candidate based on their actual answers.
   - List 2-3 specific **Areas of Improvement** pointing out gaps or inaccuracies in their actual answers, accompanied by concrete next-step recommendations for what to review or practice.

Output strictly valid JSON matching this schema:
{
  "skillsAssessed": "string",
  "overallScore": number,
  "totalTimeMinutes": number,
  "totalQuestionsAsked": number,
  "sectionRatings": [
    {
      "sectionName": "string",
      "scoreOutOf10": number,
      "questionsCount": number
    }
  ],
  "detailedFeedback": [
    {
      "sectionName": "string",
      "weightage": "string",
      "scoreOutOf10": number,
      "keyCompetencies": ["string"],
      "areasOfImprovement": ["string"]
    }
  ]
}
`;

      const completion = await llm.chat.completions.create({
        model: LLM_MODEL,
        messages: [
          { role: 'system', content: 'You are an expert HR and technical interviewer. Always return valid JSON only.' },
          { role: 'user', content: prompt },
        ],
        reasoning_effort: 'medium',
        temperature: 0.4,
        max_tokens: 4096,
      });

      const reportData = JSON.parse(completion.choices[0]?.message?.content || '{}');
      
      const fullReport = {
        candidateName: candidateName || 'Candidate',
        skillsAssessed: reportData.skillsAssessed || 'Technical and Professional Communication',
        overallScore: typeof reportData.overallScore === 'number' ? reportData.overallScore : 7.5,
        totalTimeMinutes: reportData.totalTimeMinutes || Math.round((totalTimeSeconds || 0) / 60),
        totalQuestionsAsked: reportData.totalQuestionsAsked || records?.length || 0,
        sectionRatings: reportData.sectionRatings || [],
        detailedFeedback: reportData.detailedFeedback || [],
        generatedAt: new Date().toISOString(),
      };

      return res.json(fullReport);
    } catch (err: any) {
      console.error('Error generating report via NVIDIA:', err);
      const formattedError = formatLlmError(err, LLM_MODEL);
      return res.status(500).json({ error: formattedError });
    }
  });

  // Vite development vs production setup
  // Resolve dist path: on Render, cwd is /opt/render/project/src but dist is at /opt/render/project/dist
  const cwdDist = path.join(process.cwd(), 'dist');
  const parentDist = path.join(process.cwd(), '..', 'dist');
  const distPath = fs.existsSync(path.join(parentDist, 'index.html')) ? parentDist : cwdDist;
  const hasDist = fs.existsSync(path.join(distPath, 'index.html'));
  const isDev = process.env.NODE_ENV === 'development' || (process.env.NODE_ENV !== 'production' && !hasDist);

  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
