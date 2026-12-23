import { getSnapshot } from "@/lib/snapshot";
export const GET = () => Response.json({ kpis: getSnapshot().kpis, inventory: getSnapshot().inventory });
