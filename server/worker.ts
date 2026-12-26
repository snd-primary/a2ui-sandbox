/// <reference types="@cloudflare/workers-types" />
// 公開用の入口（Cloudflare Workers）。画面（../dist）の配信は Workers の静的アセットに任せ、ここは /api だけを受ける。
// 手元の Node サーバー（index.ts）と同じ API に、誰でも触れることへの備えを足している:
//   - 1人が続けて使える回数（wrangler.jsonc の PER_IP）
//   - 1日に AI を呼ぶ回数の合計（wrangler.jsonc の DAILY_LIMIT_*）。有料の API なので、費用の上限になる
//   - 送れる文章の長さ
import {DurableObject} from 'cloudflare:workers';
import {MOCK, MODEL, runTurn, type TurnRequest} from './agent.ts';
import {runJevTurn} from './jevAgent.ts';

type Engine = 'gemini' | 'jev';
type Env = {
  PER_IP: RateLimit;
  USAGE: DurableObjectNamespace<Usage>;
  DAILY_LIMIT_GEMINI: number;
  DAILY_LIMIT_JEV: number;
};

const MAX_BODY = 20_000; // 文字
const MAX_CONSULTATION = 2_000;

/** 今日 AI を呼んだ回数。Worker は複数の場所で動くので、数だけは1か所（Durable Object）で数える */
export class Usage extends DurableObject {
  async take(engine: Engine, limit: number): Promise<boolean> {
    const today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10); // 日本時間の日付
    const saved = await this.ctx.storage.get<{day: string; count: number}>(engine);
    const count = saved?.day === today ? saved.count : 0;
    if (count >= limit) return false;
    await this.ctx.storage.put(engine, {day: today, count: count + 1});
    return true;
  }
}

const fail = (status: number, error: string) => Response.json({error}, {status});

async function turn(request: Request, env: Env): Promise<Response> {
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (!(await env.PER_IP.limit({key: ip})).success) return fail(429, '短い時間に続けて送られています。1分ほど待ってください');

  const text = await request.text();
  if (text.length > MAX_BODY) return fail(413, '送られた内容が長すぎます');
  let body: TurnRequest & {engine?: Engine};
  try {
    body = JSON.parse(text);
  } catch {
    return fail(400, '送られた内容を読み取れません');
  }
  const {consultation, action, interactionId, catalog = 'akiya', engine = 'gemini'} = body ?? {};
  if (
    (engine !== 'gemini' && engine !== 'jev') ||
    (catalog !== 'akiya' && catalog !== 'basic') ||
    (interactionId !== undefined && typeof interactionId !== 'string') ||
    (!action && (typeof consultation !== 'string' || !consultation.trim()))
  )
    return fail(400, '送られた内容を読み取れません');
  if (!action && consultation!.length > MAX_CONSULTATION) return fail(413, `相談文は${MAX_CONSULTATION}文字までです`);

  // Jev 版の送信後の画面はテンプレートだけで作る（AI を呼ばない）ので数えない
  if (!(engine === 'jev' && action)) {
    const limit = engine === 'jev' ? env.DAILY_LIMIT_JEV : env.DAILY_LIMIT_GEMINI;
    const ok = await env.USAGE.get(env.USAGE.idFromName('all')).take(engine, limit);
    if (!ok) return fail(429, `${engine === 'jev' ? 'Jev' : 'Gemini'} 版は、今日の利用回数の上限に達しました。明日またお試しください`);
  }

  const started = Date.now();
  try {
    const req: TurnRequest = {consultation, action, interactionId, catalog};
    const result = engine === 'jev' ? await runJevTurn(req) : await runTurn(req);
    return Response.json({...result, engine, elapsedMs: Date.now() - started, model: engine === 'gemini' ? modelLabel : undefined});
  } catch (e) {
    // 詳しい内容はログ（wrangler tail）にだけ出す
    console.error('[turn]', engine, e);
    return fail(500, 'AI の返答を受け取れませんでした。時間をおいてもう一度お試しください');
  }
}

const modelLabel = MOCK ? `${MODEL} / モック` : MODEL;

export default {
  async fetch(request, env) {
    const {pathname} = new URL(request.url);
    if (request.method === 'GET' && pathname === '/api/info') return Response.json({geminiModel: modelLabel});
    if (request.method === 'POST' && pathname === '/api/turn') return turn(request, env);
    return new Response(null, {status: 404});
  },
} satisfies ExportedHandler<Env>;
