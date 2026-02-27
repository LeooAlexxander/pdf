"use client";

import { useState } from "react";

type ProcessedSegment = {
  speaker: string | null;
  text: string;
};

type ProcessedTranscript = {
  hasSpeakers: boolean;
  title: string;
  segments: ProcessedSegment[];
};

export default function Home() {
  const [transcript, setTranscript] = useState("");
  const [processing, setProcessing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [processed, setProcessed] = useState<ProcessedTranscript | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleProcess() {
    if (!transcript.trim()) return;
    setProcessing(true);
    setError(null);
    setProcessed(null);

    try {
      const res = await fetch("/api/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Processing failed");
      }

      const data = await res.json();
      setProcessed(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setProcessing(false);
    }
  }

  async function handleDownload() {
    if (!processed) return;
    setGenerating(true);
    setError(null);

    try {
      const res = await fetch("/api/generate-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ processed }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "PDF generation failed");
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${processed.title.replace(/\s+/g, "_") || "transcript"}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "PDF generation failed");
    } finally {
      setGenerating(false);
    }
  }

  const wordCount = transcript.trim().split(/\s+/).filter(Boolean).length;
  const uniqueSpeakers = processed
    ? [...new Set(processed.segments.map((s) => s.speaker).filter(Boolean))]
    : [];

  return (
    <main className="min-h-screen bg-gray-950 text-gray-100">
      {/* Header */}
      <div className="border-b border-gray-800 bg-gray-900">
        <div className="max-w-4xl mx-auto px-6 py-5 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
              <polyline points="10 9 9 9 8 9" />
            </svg>
          </div>
          <div>
            <h1 className="text-lg font-semibold text-white">Transcript to PDF</h1>
            <p className="text-xs text-gray-400">Correct grammar · Identify speakers · Export clean PDF</p>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">
        {/* Input Section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-gray-300">
              Paste your transcript
            </label>
            {wordCount > 0 && (
              <span className="text-xs text-gray-500">{wordCount.toLocaleString()} words</span>
            )}
          </div>
          <textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder={`Paste a raw transcript here — YouTube auto-captions, podcast transcripts, etc.\n\nWith speakers:\nJohn: Hey welcome back everyone to the show.\nSarah: Thanks for having me, really excited to be here...\n\nOr plain text without speakers — we handle both.`}
            className="w-full h-64 bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 text-sm text-gray-100 placeholder-gray-600 resize-none focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition font-mono leading-relaxed"
          />
        </div>

        {/* Process Button */}
        <button
          onClick={handleProcess}
          disabled={processing || !transcript.trim()}
          className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-gray-800 disabled:text-gray-500 text-white text-sm font-medium transition flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
        >
          {processing ? (
            <>
              <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
              Processing with Claude...
            </>
          ) : (
            <>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
              </svg>
              Process Transcript
            </>
          )}
        </button>

        {/* Error */}
        {error && (
          <div className="p-4 rounded-xl bg-red-950 border border-red-800 text-red-300 text-sm">
            {error}
          </div>
        )}

        {/* Result Preview */}
        {processed && (
          <div className="space-y-4">
            {/* Result Header */}
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-white">{processed.title}</h2>
                <p className="text-xs text-gray-400">
                  {processed.hasSpeakers
                    ? `${uniqueSpeakers.length} speaker${uniqueSpeakers.length !== 1 ? "s" : ""} detected: ${uniqueSpeakers.join(", ")} · ${processed.segments.length} segments`
                    : `${processed.segments.length} paragraphs · no speakers detected`}
                </p>
              </div>
              <button
                onClick={handleDownload}
                disabled={generating}
                className="shrink-0 flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:bg-gray-800 disabled:text-gray-500 text-white text-sm font-medium transition cursor-pointer disabled:cursor-not-allowed"
              >
                {generating ? (
                  <>
                    <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                    </svg>
                    Generating...
                  </>
                ) : (
                  <>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="7 10 12 15 17 10" />
                      <line x1="12" y1="15" x2="12" y2="3" />
                    </svg>
                    Download PDF
                  </>
                )}
              </button>
            </div>

            {/* Speakers Badge Row */}
            {processed.hasSpeakers && uniqueSpeakers.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {uniqueSpeakers.map((speaker) => (
                  <span
                    key={speaker}
                    className="px-2 py-0.5 rounded-full bg-indigo-950 border border-indigo-800 text-indigo-300 text-xs font-medium"
                  >
                    {speaker}
                  </span>
                ))}
              </div>
            )}

            {/* Transcript Preview */}
            <div className="border border-gray-800 rounded-xl bg-gray-900 p-6 space-y-5 max-h-[500px] overflow-y-auto">
              {processed.segments.map((seg, i) => (
                <div key={i} className={processed.hasSpeakers ? "space-y-1" : ""}>
                  {processed.hasSpeakers && seg.speaker && (
                    <p className="text-xs font-bold tracking-widest uppercase text-indigo-400">
                      {seg.speaker}
                    </p>
                  )}
                  <p className="text-sm text-gray-200 leading-relaxed">{seg.text}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
