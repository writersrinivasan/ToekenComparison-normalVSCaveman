// Serves the measured headless Claude Code build runs (build-benchmark/*.json).
import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

async function load(name: string) {
  try {
    const j = JSON.parse(await readFile(path.join(process.cwd(), "build-benchmark", `${name}.json`), "utf8"));
    const u = j.usage ?? {};
    const input = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
    return {
      fresh: u.input_tokens ?? 0,
      cacheWrite: u.cache_creation_input_tokens ?? 0,
      cacheRead: u.cache_read_input_tokens ?? 0,
      input,
      output: u.output_tokens ?? 0,
      total: input + (u.output_tokens ?? 0),
      costUsd: j.total_cost_usd ?? 0,
      turns: j.num_turns ?? 0,
      ms: j.duration_ms ?? 0,
      replyWords: String(j.result ?? "").split(/\s+/).filter(Boolean).length,
      reply: String(j.result ?? ""),
    };
  } catch {
    return null;
  }
}

export async function GET() {
  return Response.json({ normal: await load("normal"), caveman: await load("caveman") });
}
