import { NextResponse } from 'next/server'
import { generateWithFallback, languageInstruction } from '@/lib/llm'

type ConversationMessage = { from?: string; role?: string; text?: string; content?: string }

type IntakeSummary = {
  chief_complaint: string
  timeline_and_duration: string
  symptom_severity: string
  relevant_context: string[]
  recommended_specialty: string
  extracted_location: string | null
  questions_for_doctor: string[]
}

const schemaInstruction = `You are a medical intake summarizer. Analyze the provided conversation history between a patient and an AI assistant.

Extract only relevant health context and respond ONLY with a valid JSON object matching this exact schema:
{
  "chief_complaint": "Primary issue reported by the patient",
  "timeline_and_duration": "How long symptoms have persisted",
  "symptom_severity": "Reported severity or discomfort level (e.g., Mild, Moderate, 7/10)",
  "relevant_context": ["List of triggers, past history, or medications mentioned"],
  "recommended_specialty": "Exact medical specialty required (e.g., Orthopedics, ENT, Cardiology)",
  "extracted_location": "City, postal code, or area if mentioned; otherwise null",
  "questions_for_doctor": ["2-3 specific, relevant questions the patient should ask the doctor"]
}

Rules:
- Return JSON only. Do not wrap it in markdown fences and do not add commentary.
- Never invent symptoms, duration, severity, medications, history, location, or a specialty that is not supported by the conversation.
- Use "Not reported" for missing string details, [] for no relevant context, and null when no location is mentioned.
- If the conversation does not support a specific specialty, use "General physician".
- Include exactly 2 or 3 useful questions; if there is not enough information, ask about the missing details rather than inventing them.
- This is an intake summary, not a diagnosis.`

function parseJson(text: string): unknown {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '')
  return JSON.parse(cleaned)
}

function isValidSummary(value: unknown): value is IntakeSummary {
  if (!value || typeof value !== 'object') return false
  const summary = value as Record<string, unknown>
  return typeof summary.chief_complaint === 'string'
    && typeof summary.timeline_and_duration === 'string'
    && typeof summary.symptom_severity === 'string'
    && Array.isArray(summary.relevant_context) && summary.relevant_context.every((item) => typeof item === 'string')
    && typeof summary.recommended_specialty === 'string'
    && (summary.extracted_location === null || typeof summary.extracted_location === 'string')
    && Array.isArray(summary.questions_for_doctor)
    && summary.questions_for_doctor.length >= 2
    && summary.questions_for_doctor.length <= 3
    && summary.questions_for_doctor.every((item) => typeof item === 'string')
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { messages?: ConversationMessage[] }
    if (!Array.isArray(body.messages) || body.messages.length === 0) {
      return NextResponse.json({ error: 'Conversation history is required.' }, { status: 400 })
    }

    const conversation = body.messages
      .filter((message) => typeof message.text === 'string' || typeof message.content === 'string')
      .map((message) => `${message.from === 'ai' || message.role === 'assistant' ? 'Assistant' : 'Patient'}: ${message.text ?? message.content}`)
      .join('\n\n')

    if (!conversation.trim()) return NextResponse.json({ error: 'Conversation history is empty.' }, { status: 400 })

    const language = request.headers.get('cookie')?.match(/(?:^|;\s*)carewise-language=([^;]+)/)?.[1]
    const result = await generateWithFallback({
      systemInstruction: `${schemaInstruction}\n\n${languageInstruction(language)} Keep all JSON property names exactly in English as specified.`,
      parts: [{ text: `Conversation History:\n${conversation}` }],
      temperature: 0,
      maxOutputTokens: 900,
    })

    let summary: unknown
    try {
      summary = parseJson(result.text)
    } catch {
      return NextResponse.json({ error: 'The AI returned an invalid intake summary. Please try again.' }, { status: 502 })
    }

    if (!isValidSummary(summary)) {
      return NextResponse.json({ error: 'The AI returned an incomplete intake summary. Please try again.' }, { status: 502 })
    }

    return NextResponse.json({ summary, provider: result.provider })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to create an intake summary.' }, { status: 502 })
  }
}
