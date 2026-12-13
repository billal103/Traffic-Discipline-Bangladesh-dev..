"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Sparkles, Square, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/lib/i18n/language-context";
import { cn } from "@/lib/utils";

const MAX_CHARS = 2000;

const COPY = {
  en: {
    speak: "Speak", stop: "Stop", listening: "Listening… speak now", improve: "Improve with AI", undo: "Undo",
    note: "Voice typing uses your browser's speech service; “Improve with AI” sends this text to Google Gemini. Please check the result.",
    unsupported: "Voice typing isn't supported in this browser. Try Chrome or Safari.",
    denied: "Microphone permission was blocked. Allow it from the address bar and try again.",
    micFailed: "Couldn't hear you. Please try again.",
    aiBusy: "AI is busy right now. Please try again in a moment.",
    aiLimit: "Too many tries. Please wait a few minutes.",
  },
  bn: {
    speak: "বলুন", stop: "থামুন", listening: "শুনছি… এখন বলুন", improve: "AI দিয়ে গুছিয়ে দিন", undo: "আগেরটা ফেরান",
    note: "ভয়েস টাইপিং আপনার ব্রাউজারের স্পিচ সার্ভিস ব্যবহার করে; AI বাটন লেখাটি Google Gemini-তে পাঠায়। ফলাফল দেখে নিন।",
    unsupported: "এই ব্রাউজারে ভয়েস টাইপিং নেই। Chrome বা Safari ব্যবহার করুন।",
    denied: "মাইক্রোফোনের অনুমতি বন্ধ আছে। অ্যাড্রেস বার থেকে অনুমতি দিয়ে আবার চেষ্টা করুন।",
    micFailed: "শোনা যায়নি। আবার চেষ্টা করুন।",
    aiBusy: "AI এখন ব্যস্ত। একটু পরে আবার চেষ্টা করুন।",
    aiLimit: "অনেকবার চেষ্টা হয়েছে। কয়েক মিনিট অপেক্ষা করুন।",
  },
};

export function DescriptionField({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const { t, lang } = useLanguage();
  const c = COPY[lang === "bn" ? "bn" : "en"];
  const [voiceLang, setVoiceLang] = useState<"bn-BD" | "en-US">("bn-BD");
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [improving, setImproving] = useState(false);
  const [before, setBefore] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const recognition = useRef<any>(null);
  const latest = useRef(value);
  latest.current = value;

  useEffect(() => () => recognition.current?.abort(), []);

  function toggleVoice() {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const w = window as any;
    const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Recognition) return setMessage(c.unsupported);

    const rec = new Recognition();
    rec.lang = voiceLang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event: any) => {
      let pending = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const said: string = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          const next = `${latest.current.trimEnd()} ${said.trim()}`.trim().slice(0, MAX_CHARS);
          latest.current = next;
          onChange(next);
        } else pending += said;
      }
      setInterim(pending);
    };
    rec.onerror = (event: any) => {
      if (event.error === "aborted") return;
      setMessage(event.error === "not-allowed" || event.error === "service-not-allowed" ? c.denied : c.micFailed);
    };
    rec.onend = () => {
      setListening(false);
      setInterim("");
    };
    recognition.current = rec;
    setMessage(null);
    setBefore(null);
    try {
      rec.start();
      setListening(true);
    } catch {
      setMessage(c.micFailed);
    }
  }

  async function improve() {
    recognition.current?.stop();
    const original = latest.current;
    setImproving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/improve-description", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: original }),
      });
      const data = await res.json();
      if (!res.ok || !data.text) return setMessage(res.status === 429 ? c.aiLimit : c.aiBusy);
      setBefore(original);
      onChange(data.text);
    } catch {
      setMessage(c.aiBusy);
    } finally {
      setImproving(false);
    }
  }

  return (
    <div className="space-y-2">
      <Label htmlFor="description">{t.report.whatHappenedLabel}</Label>
      <Textarea
        id="description"
        rows={6}
        maxLength={MAX_CHARS}
        readOnly={improving}
        placeholder={t.report.descPlaceholder}
        value={value}
        onChange={(e) => {
          setBefore(null);
          onChange(e.target.value);
        }}
      />
      <p className="text-xs text-muted-foreground">{value.length}/{MAX_CHARS}</p>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant={listening ? "default" : "outline"} onClick={toggleVoice} disabled={improving} aria-pressed={listening}>
          {listening ? <Square className="mr-1.5 h-4 w-4" /> : <Mic className="mr-1.5 h-4 w-4" />}
          {listening ? c.stop : c.speak}
        </Button>
        <div role="group" aria-label="Voice language" className="flex overflow-hidden rounded-lg border text-xs">
          {(["bn-BD", "en-US"] as const).map((code) => (
            <button
              key={code}
              type="button"
              disabled={listening}
              aria-pressed={voiceLang === code}
              onClick={() => setVoiceLang(code)}
              className={cn("px-3 py-2 disabled:opacity-60", voiceLang === code ? "bg-foreground text-background" : "bg-background")}
            >
              {code === "bn-BD" ? "বাংলা" : "English"}
            </button>
          ))}
        </div>
        <Button type="button" size="sm" variant="outline" onClick={improve} loading={improving} disabled={value.trim().length < 5}>
          <Sparkles className="mr-1.5 h-4 w-4" /> {c.improve}
        </Button>
        {before !== null && (
          <Button type="button" size="sm" variant="ghost" onClick={() => { onChange(before); setBefore(null); }}>
            <Undo2 className="mr-1.5 h-4 w-4" /> {c.undo}
          </Button>
        )}
      </div>

      {listening && (
        <p role="status" className="flex items-center gap-2 text-sm text-primary">
          <span className="h-2 w-2 animate-pulse rounded-full bg-primary" /> {interim || c.listening}
        </p>
      )}
      {message && <p role="alert" className="text-sm text-primary">{message}</p>}
      <p className="text-xs text-muted-foreground">{c.note}</p>
    </div>
  );
}
