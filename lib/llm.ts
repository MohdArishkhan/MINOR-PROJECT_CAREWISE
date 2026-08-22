type LlmPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } }

type LlmRequest = {
  systemInstruction: string
  parts: LlmPart[]
  temperature: number
  maxOutputTokens: number
}

type LlmResult = { text: string; provider: 'Gemini' | 'OpenRouter' }

const languageNames: Record<string, string> = {
  en: 'English',
  hi: 'Hindi',
  es: 'Spanish',
  bn: 'Bengali',
  ar: 'Arabic',
}

export function languageInstruction(language?: string) {
  const name = languageNames[language ?? 'en'] ?? 'English'
  return `Respond in ${name}. Keep medicine names, dosage values, units, measurements, and direct quotations exactly as written. If a medical term has no clear translation, include the original term in parentheses.`
}

const geminiModel = 'gemini-2.5-flash'
const openRouterModel = 'openai/gpt-4o-mini'

function extractText(data: { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }) {
  return data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('').trim() ?? ''
}

async function callGemini(request: LlmRequest, apiKey: string) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: request.systemInstruction }] },
        contents: [{ role: 'user', parts: request.parts }],
        generationConfig: { temperature: request.temperature, maxOutputTokens: request.maxOutputTokens },
      }),
    },
  )
  const data = (await response.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; error?: { message?: string } }
  if (!response.ok) throw new Error(data.error?.message ?? 'Gemini is unavailable.')
  const text = extractText(data)
  if (!text) throw new Error('Gemini returned an empty response.')
  return { text, provider: 'Gemini' as const }
}

async function callOpenRouter(request: LlmRequest, apiKey: string) {
  const parts = request.parts.map((part) => 'text' in part
    ? { type: 'text', text: part.text }
    : { type: 'image_url', image_url: { url: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}` } })
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'HTTP-Referer': 'http://localhost:3000',
      'X-Title': 'Carewise medical assistant',
    },
    body: JSON.stringify({
      model: openRouterModel,
      messages: [{ role: 'system', content: request.systemInstruction }, { role: 'user', content: parts }],
      temperature: request.temperature,
      max_tokens: request.maxOutputTokens,
    }),
  })
  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } }
  if (!response.ok) throw new Error(data.error?.message ?? 'OpenRouter is unavailable.')
  const text = data.choices?.[0]?.message?.content?.trim() ?? ''
  if (!text) throw new Error('OpenRouter returned an empty response.')
  return { text, provider: 'OpenRouter' as const }
}

export async function generateWithFallback(request: LlmRequest): Promise<LlmResult> {
  const geminiKey = process.env.GEMINI_API_KEY
  const openRouterKey = process.env.OPENROUTER_API_KEY
  let geminiError: unknown

  if (geminiKey) {
    try {
      return await callGemini(request, geminiKey)
    } catch (error) {
      geminiError = error
    }
  }

  if (openRouterKey) return callOpenRouter(request, openRouterKey)
  if (geminiError instanceof Error) throw geminiError
  throw new Error('No AI provider is configured.')
}
