import { NextResponse } from 'next/server'
import { generateWithFallback, languageInstruction } from '@/lib/llm'

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { topic?: string; question?: string; value?: string }
    if (!body.topic && !body.question && !body.value) return NextResponse.json({ error: 'Enter a topic or question.' }, { status: 400 })

    const language = request.headers.get('cookie')?.match(/(?:^|;\s*)carewise-language=([^;]+)/)?.[1]
    const result = await generateWithFallback({
      systemInstruction: `You are Carewise, a patient health education assistant. Explain health topics in plain language without diagnosing. For blood sugar, explain that interpretation depends on whether the test was fasting, random, or after a meal, the units, the person, and the laboratory range. Do not diagnose diabetes or recommend changing medicine. Use headings: What it means, Useful context, When to follow up, and Questions for your clinician. Mention urgent care only for appropriate emergency symptoms. Keep answers concise and practical.\n\n${languageInstruction(language)}`,
      parts: [{ text: `Patient knowledge request. Topic: ${body.topic ?? 'General health'}. Blood sugar value if provided: ${body.value ?? 'Not provided'}. Question: ${body.question ?? 'Give a useful overview.'}` }],
      temperature: 0.3,
      maxOutputTokens: 900,
    })
    return NextResponse.json({ text: result.text, provider: result.provider })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to reach an AI provider right now.' }, { status: 502 })
  }
}
