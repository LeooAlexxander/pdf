import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

const SYSTEM_PROMPT = `You are a professional transcript editor. Your job is to:
1. Correct grammar, punctuation, and spelling errors in transcripts
2. Detect if the transcript has multiple speakers (e.g. podcast, interview, panel discussion)
3. If speakers exist, identify and label them consistently
4. Clean up filler words (um, uh, like, you know) while preserving natural speech
5. Break text into logical paragraphs

Return ONLY valid JSON in this exact structure:
{
  "hasSpeakers": boolean,
  "title": "A short descriptive title for this transcript (5-8 words)",
  "segments": [
    {
      "speaker": "Speaker Name or null",
      "text": "The corrected text for this segment"
    }
  ]
}

Rules:
- If hasSpeakers is false, set speaker to null for all segments
- If hasSpeakers is true, always set a speaker name (infer from context if not labeled)
- Keep segments as complete thoughts/paragraphs, not individual sentences
- Do not add any text outside the JSON object`;

export async function POST(req: NextRequest) {
  try {
    const { transcript } = await req.json();

    if (!transcript || typeof transcript !== "string") {
      return NextResponse.json({ error: "transcript is required" }, { status: 400 });
    }

    if (transcript.length > 100_000) {
      return NextResponse.json({ error: "Transcript too long (max ~80,000 characters)" }, { status: 400 });
    }

    const message = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 8096,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: `Process this transcript:\n\n${transcript}`,
        },
      ],
    });

    const content = message.content[0];
    if (content.type !== "text") {
      return NextResponse.json({ error: "Unexpected response from Claude" }, { status: 500 });
    }

    // Extract JSON — Claude may occasionally wrap in markdown code fences
    const raw = content.text.trim();
    const jsonMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, raw];
    const jsonStr = jsonMatch[1] ?? raw;

    const parsed = JSON.parse(jsonStr);

    // Basic validation
    if (
      typeof parsed.hasSpeakers !== "boolean" ||
      typeof parsed.title !== "string" ||
      !Array.isArray(parsed.segments)
    ) {
      return NextResponse.json({ error: "Invalid response structure from Claude" }, { status: 500 });
    }

    return NextResponse.json(parsed);
  } catch (err) {
    console.error("Process error:", err);
    const message = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
