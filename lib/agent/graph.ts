// LangGraph agent: agent node <-> tool node loop, with per-run token accounting.
// BYOK: the Groq key arrives per request and is only held in memory for that run.
import { ChatGroq } from "@langchain/groq";
import { AIMessage, HumanMessage, SystemMessage, type BaseMessage } from "@langchain/core/messages";
import { Annotation, END, MessagesAnnotation, START, StateGraph } from "@langchain/langgraph";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { CAVEMAN_PROMPT, NORMAL_PROMPT } from "./prompts";
import { buildTools } from "./tools";

export type RunOptions = {
  apiKey: string;
  model: string;
  caveman: boolean; // output voice from the Caveman repo
  lean: boolean; // compact tool payloads + trimmed history
};

export type ChatTurn = { role: "user" | "assistant"; content: string };

export type Usage = { input: number; output: number; total: number; llmCalls: number; toolCalls: number };

const State = Annotation.Root({
  ...MessagesAnnotation.spec,
  usage: Annotation<Usage>({
    reducer: (a, b) => ({
      input: a.input + b.input,
      output: a.output + b.output,
      total: a.total + b.total,
      llmCalls: a.llmCalls + b.llmCalls,
      toolCalls: a.toolCalls + b.toolCalls,
    }),
    default: () => ({ input: 0, output: 0, total: 0, llmCalls: 0, toolCalls: 0 }),
  }),
});

const LEAN_HISTORY_TURNS = 4;

export async function runAgent(history: ChatTurn[], question: string, opt: RunOptions) {
  const tools = buildTools(opt.lean);
  const llm = new ChatGroq({ apiKey: opt.apiKey, model: opt.model, temperature: 0 }).bindTools(tools);
  const system = new SystemMessage(opt.caveman ? CAVEMAN_PROMPT : NORMAL_PROMPT);

  const agent = async (state: typeof State.State) => {
    const res = (await llm.invoke([system, ...state.messages])) as AIMessage;
    const u = res.usage_metadata;
    return {
      messages: [res],
      usage: {
        input: u?.input_tokens ?? 0,
        output: u?.output_tokens ?? 0,
        total: u?.total_tokens ?? 0,
        llmCalls: 1,
        toolCalls: res.tool_calls?.length ?? 0,
      },
    };
  };

  const route = (state: typeof State.State) => {
    const last = state.messages[state.messages.length - 1] as AIMessage;
    return last.tool_calls?.length ? "tools" : END;
  };

  const graph = new StateGraph(State)
    .addNode("agent", agent)
    .addNode("tools", new ToolNode(tools))
    .addEdge(START, "agent")
    .addConditionalEdges("agent", route, ["tools", END])
    .addEdge("tools", "agent")
    .compile();

  // Lean context: send only the last few turns, not the whole conversation.
  const past = opt.lean ? history.slice(-LEAN_HISTORY_TURNS) : history;
  const messages: BaseMessage[] = [
    ...past.map((t) => (t.role === "user" ? new HumanMessage(t.content) : new AIMessage(t.content))),
    new HumanMessage(question),
  ];

  const t0 = Date.now();
  const out = await graph.invoke({ messages }, { recursionLimit: 12 });
  const final = out.messages[out.messages.length - 1];
  return {
    answer: typeof final.content === "string" ? final.content : JSON.stringify(final.content),
    usage: out.usage,
    ms: Date.now() - t0,
  };
}
