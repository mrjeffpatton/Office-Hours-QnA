import { Check, Copy } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import type { Drawing } from "@/types";

import { Button, type ButtonProps } from "./button";

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("eyebrow", className)}>{children}</p>;
}

const TONES = {
  sense: "bg-sense",
  focus: "bg-focus",
  discover: "bg-discover",
  deliver: "bg-deliver",
  plain: "bg-muted",
} as const;

export function Tag({ tone = "plain", children, className }: { tone?: keyof typeof TONES; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold text-foreground", TONES[tone], className)}>
      {children}
    </span>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6", className)}>{children}</div>;
}

export async function copyText(text: string, message = "Copied") {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(message);
  } catch {
    toast.error("Couldn't copy. Select the text and copy it by hand.");
  }
}

export function CopyButton({
  text,
  label = "Copy",
  copiedMessage,
  ...props
}: { text: string; label?: string; copiedMessage?: string } & ButtonProps) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="outline"
      {...props}
      onClick={() => {
        void copyText(text, copiedMessage).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        });
      }}
    >
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      {copied ? "Copied" : label}
    </Button>
  );
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("inline-flex flex-wrap rounded-lg border border-input bg-card p-0.5", className)}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "min-h-10 cursor-pointer rounded-md px-3 text-sm font-semibold transition-colors",
              active ? "bg-foreground text-background" : "text-ink-soft hover:bg-accent hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function formatWhen(ts: number): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(ts);
}

export function formatDay(ts: number): string {
  return new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(ts);
}

export const safeHttps = (url: string) => (/^https:\/\//i.test(url.trim()) ? url.trim() : "");

export function DrawingCard({ drawing, className }: { drawing: Drawing; className?: string }) {
  return (
    <figure className={cn("overflow-hidden rounded-xl border border-border bg-card", className)}>
      <a href={drawing.dataUrl} target="_blank" rel="noreferrer" title="Open full size">
        <img src={drawing.dataUrl} alt={`Drawing: ${drawing.title}`} loading="lazy" className="block aspect-[8/5] w-full object-contain" />
      </a>
      <figcaption className="border-t border-border px-4 py-2">
        <span className="font-hand text-xl leading-tight text-foreground">{drawing.title}</span>
      </figcaption>
    </figure>
  );
}

export function Field({ label, hint, children, id }: { label: string; hint?: string; id: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-foreground">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}
