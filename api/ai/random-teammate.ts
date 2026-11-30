import { handleAiRandomTeammate } from '../../src/server/gmHandlers.ts';

export async function POST(request: Request): Promise<Response> {
  const payload = (await request.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  const result = await handleAiRandomTeammate(payload);
  return Response.json(result.body, { status: result.status });
}
