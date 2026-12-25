import { summarize } from "@/lib/server/summarize";

export const maxDuration = 180;
export function POST(request: Request) {
  return summarize(request);
}
