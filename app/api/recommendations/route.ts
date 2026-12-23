import { getSnapshot } from "@/lib/snapshot";
export const GET = () => Response.json(getSnapshot().recommendations);
