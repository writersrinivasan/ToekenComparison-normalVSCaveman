import { stockoutRisks } from "@/lib/snapshot";
export const GET = () => Response.json(stockoutRisks());
