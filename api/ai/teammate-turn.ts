import { handleAiTeammateTurn } from '../../src/server/gmHandlers.ts';

/**
 * Standard Web Fetch Route Handler (Vercel Serverless & Next.js App Router compatible).
 */
export async function POST(request: Request): Promise<Response> {
  const payload = (await request.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  const result = await handleAiTeammateTurn(payload);
  return Response.json(result.body, { status: result.status });
}
