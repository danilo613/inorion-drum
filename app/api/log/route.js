import { forward } from '../../../lib/statsRow';

// ページからのアクセス解析の記録を受ける。返事は、いつも「中身なし」（ページの動きに影響させない）
export async function POST(req) {
  const raw = await req.text().catch(() => '');
  await forward({ raw, headers: Object.fromEntries(req.headers), env: process.env, fetchFn: (...a) => fetch(...a) });
  return new Response(null, { status: 204 });
}
