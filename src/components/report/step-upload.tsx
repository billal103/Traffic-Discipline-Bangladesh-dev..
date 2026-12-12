"use client";

import { useEffect, useRef, useState } from "react";
import { UploadCloud, X, FileVideo, ImageIcon, Camera } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n/language-context";

const MAX_FILES = 5;
const MAX_SIZE_MB = 50;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime", "video/webm"];

function fmtSize(b: number) {
  return b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
}

export function StepUpload({
  files,
  onChange,
}: {
  files: File[];
  onChange: (files: File[]) => void;
}) {
  const { t, lang } = useLanguage();
  const bn = lang === "bn";
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);

  // One object URL per file, revoked when the file goes away (no leaks, no flicker).
  const [previews, setPreviews] = useState<(string | null)[]>([]);
  useEffect(() => {
    const urls = files.map((f) => (f.type.startsWith("image/") ? URL.createObjectURL(f) : null));
    setPreviews(urls);
    return () => urls.forEach((u) => u && URL.revokeObjectURL(u));
  }, [files]);

  function addFiles(list: FileList | null) {
    if (!list) return;
    setError(null);
    const incoming = Array.from(list);
    const accepted: File[] = [];

    for (const f of incoming) {
      if (!ACCEPTED.includes(f.type)) {
        setError(`${f.name}: unsupported file type.`);
        continue;
      }
      if (f.size > MAX_SIZE_MB * 1024 * 1024) {
        setError(`${f.name}: exceeds ${MAX_SIZE_MB}MB limit.`);
        continue;
      }
      accepted.push(f);
    }

    const combined = [...files, ...accepted].slice(0, MAX_FILES);
    if (files.length + accepted.length > MAX_FILES) {
      setError(`You can attach up to ${MAX_FILES} files.`);
    }
    onChange(combined);
  }

  function removeFile(idx: number) {
    setRemoving(idx);
    setTimeout(() => {
      onChange(files.filter((_, i) => i !== idx));
      setRemoving(null);
    }, 180);
  }

  const full = files.length >= MAX_FILES;

  return (
    <div className="space-y-4">
      <div
        role="button"
        tabIndex={0}
        aria-label={t.report.uploadDragText}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inputRef.current?.click(); } }}
        onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => { e.preventDefault(); setDragActive(false); addFiles(e.dataTransfer.files); }}
        onClick={() => !full && inputRef.current?.click()}
        className={cn(
          "press flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-9 text-center outline-none transition-all duration-200 focus-visible:ring-2 focus-visible:ring-primary/40",
          full ? "cursor-not-allowed opacity-60" : "cursor-pointer",
          dragActive ? "scale-[1.015] border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-primary/[0.02]"
        )}
      >
        <span className={cn("flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary", dragActive ? "anim-float" : "")}>
          <UploadCloud className="h-7 w-7" />
        </span>
        <p className="mt-3 text-sm font-semibold">{dragActive ? (bn ? "এখানে ছেড়ে দিন" : "Drop to add") : t.report.uploadDragText}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          JPG, PNG, WEBP, MP4, MOV, WEBM — {t.report.uploadHint.replace("{size}", String(MAX_SIZE_MB)).replace("{count}", String(MAX_FILES))}
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPTED.join(",")}
          className="hidden"
          onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }}
        />
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={full}
          onClick={() => cameraRef.current?.click()}
          className="press flex items-center gap-2 rounded-xl border bg-card px-3.5 py-2 text-sm font-semibold transition-colors hover:border-primary/50 hover:bg-primary/5 disabled:opacity-50 sm:hidden"
        >
          <Camera className="h-4 w-4 text-primary" /> {bn ? "ক্যামেরা খুলুন" : "Take a photo"}
        </button>
        <div className="ml-auto flex items-center gap-2 text-xs font-medium text-muted-foreground" aria-live="polite">
          <span className="flex gap-1" aria-hidden="true">
            {Array.from({ length: MAX_FILES }).map((_, i) => (
              <span key={i} className={cn("h-1.5 w-5 rounded-full transition-colors duration-300", i < files.length ? "bg-primary" : "bg-foreground/10")} />
            ))}
          </span>
          {files.length}/{MAX_FILES}
        </div>
      </div>

      {error && <p role="alert" key={error} className="anim-shake text-sm text-destructive">{error}</p>}

      {files.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {files.map((f, idx) => (
            <div
              key={`${f.name}-${f.size}-${idx}`}
              className={cn(
                "group relative overflow-hidden rounded-xl border bg-muted transition-all duration-200",
                removing === idx ? "scale-90 opacity-0" : "animate-scale-in"
              )}
            >
              {previews[idx] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previews[idx]!} alt={f.name} className="h-28 w-full object-cover transition-transform duration-300 group-hover:scale-105" />
              ) : (
                <div className="flex h-28 w-full flex-col items-center justify-center gap-1 text-muted-foreground">
                  <FileVideo className="h-6 w-6" />
                  <span className="max-w-full truncate px-2 text-[10px]">{f.name}</span>
                </div>
              )}
              <span className="absolute bottom-1 left-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-white">{fmtSize(f.size)}</span>
              <button
                type="button"
                onClick={() => removeFile(idx)}
                className="press absolute right-1 top-1 rounded-full bg-background/95 p-1.5 shadow transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                aria-label={`Remove ${f.name}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <ImageIcon className="h-3.5 w-3.5" /> {t.report.uploadNote}
      </p>
    </div>
  );
}
