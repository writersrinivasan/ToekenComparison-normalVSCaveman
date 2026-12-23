"use client";
// Browser-side storage: BYOK key, model, and measured token runs (feeds the infographic).

export type Usage = { input: number; output: number; total: number; llmCalls: number; toolCalls: number };
export type RunResult = { answer: string; usage: Usage; ms: number };
export type TokenRun = {
  ts: number;
  question: string;
  source: "chat" | "benchmark";
  isolateVoice: boolean;
  normal?: Usage;
  caveman?: Usage;
};

const K = { key: "iopt.groqKey", model: "iopt.model", runs: "iopt.runs" };

export const MODELS = ["llama-3.3-70b-versatile", "openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.1-8b-instant"];

export const getKey = () => (typeof window === "undefined" ? "" : localStorage.getItem(K.key) ?? "");
export const setKey = (v: string) => (v ? localStorage.setItem(K.key, v) : localStorage.removeItem(K.key));
export const getModel = () => (typeof window === "undefined" ? MODELS[0] : localStorage.getItem(K.model) ?? MODELS[0]);
export const setModel = (v: string) => localStorage.setItem(K.model, v);

export function getRuns(): TokenRun[] {
  try {
    return JSON.parse(localStorage.getItem(K.runs) ?? "[]");
  } catch {
    return [];
  }
}
export function addRun(r: TokenRun) {
  localStorage.setItem(K.runs, JSON.stringify([...getRuns(), r].slice(-200)));
  window.dispatchEvent(new Event("iopt-runs"));
}
export function clearRuns() {
  localStorage.removeItem(K.runs);
  window.dispatchEvent(new Event("iopt-runs"));
}

export async function ask(params: {
  question: string;
  history: { role: "user" | "assistant"; content: string }[];
  mode: "normal" | "caveman" | "compare";
  isolateVoice: boolean;
}): Promise<{ normal?: RunResult; caveman?: RunResult }> {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json", "x-groq-key": getKey() },
    body: JSON.stringify({ ...params, model: getModel() }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}

export const fmt = (n: number) => n.toLocaleString("en-US");
export const pct = (a: number, b: number) => (a > 0 ? Math.round(((a - b) / a) * 100) : 0);
