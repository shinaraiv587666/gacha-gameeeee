import { handleGmResolve } from '../../src/server/gmHandlers.ts';

/**
 * Standard Web Fetch Route Handler (Vercel Serverless & Next.js App Router compatible).
 * Server-only: LLM_BASE_URL, LLM_API_KEY, and LLM_MODEL never reach the browser.
 */
export async function POST(request: Request): Promise<Response> {
  const payload = (await request.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  const result = await handleGmResolve(payload);
  return Response.json(result.body, { status: result.status });
}
