/** @type {import('next').NextConfig} */
const nextConfig = {
  // Load LangChain/LangGraph from node_modules at runtime instead of bundling them.
  serverExternalPackages: ["@langchain/core", "@langchain/langgraph", "@langchain/groq", "langsmith"],
};
export default nextConfig;
