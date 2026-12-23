import { runAgent, type ChatTurn } from "@/lib/agent/graph";

export const runtime = "nodejs";

type Body = {
  question: string;
  history?: ChatTurn[];
  model?: string;
  mode: "normal" | "caveman" | "compare";
  isolateVoice?: boolean; // compare only: give Normal the lean context too, so only the voice differs
};

export async function POST(req: Request) {
  // BYOK: key comes from the browser per request; never stored or logged.
  const apiKey = req.headers.get("x-groq-key")?.trim();
  if (!apiKey) return Response.json({ error: "Add your Groq API key first." }, { status: 401 });

  const b = (await req.json()) as Body;
  if (!b.question?.trim()) return Response.json({ error: "Empty question." }, { status: 400 });
  const model = b.model || "llama-3.3-70b-versatile";
  const history = b.history ?? [];

  try {
    const normal = () => runAgent(history, b.question, { apiKey, model, caveman: false, lean: !!b.isolateVoice });
    const caveman = () => runAgent(history, b.question, { apiKey, model, caveman: true, lean: true });
    if (b.mode === "normal") return Response.json({ normal: await normal() });
    if (b.mode === "caveman") return Response.json({ caveman: await caveman() });
    const [n, c] = await Promise.all([normal(), caveman()]);
    return Response.json({ normal: n, caveman: c });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const status = /401|invalid api key/i.test(msg) ? 401 : /429|rate/i.test(msg) ? 429 : 500;
    return Response.json({ error: msg.replace(apiKey, "***") }, { status });
  }
}
