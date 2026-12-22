// 段階3: LLM（Gemini）を呼んで A2UI メッセージを作る小さなサーバー。
// APIキー（認証情報）をブラウザに置かないために、LLM 呼び出しだけをここに分けている。
// AI まわりの中身は agent.ts。手元で動かすときはこれ、公開（Cloudflare Workers）では worker.ts が同じ役をする。
import {createServer, type IncomingMessage} from 'node:http';
import {MOCK, MODEL, USE_ADC, runTurn, type TurnRequest} from './agent.ts';
import {JEV_MODEL, runJevTurn} from './jevAgent.ts';

// engine: どちらの AI で組み立てるか（省略時 gemini）。jev は akiya カタログ固定
export type Engine = 'gemini' | 'jev';
type Request = TurnRequest & {engine?: Engine};

const PORT = Number(process.env.PORT ?? 8787);

// 画面に出す Gemini のモデル名（モックのときはそう分かるように）
const GEMINI_MODEL_LABEL = MOCK ? `${MODEL} / モック` : MODEL;

// --- 3. HTTP サーバー（POST /api/turn と、モデル名を返す GET /api/info） -------------
async function readJson(req: IncomingMessage): Promise<Request> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/api/info') {
    res.writeHead(200, {'content-type': 'application/json'}).end(JSON.stringify({geminiModel: GEMINI_MODEL_LABEL}));
    return;
  }
  if (req.method !== 'POST' || req.url !== '/api/turn') {
    res.writeHead(404).end();
    return;
  }
  try {
    const body = await readJson(req);
    const engine = body.engine ?? 'gemini';
    const started = performance.now();
    const result = engine === 'jev' ? await runJevTurn(body) : await runTurn(body);
    const elapsedMs = Math.round(performance.now() - started);
    console.log('[turn]', engine, body.action ? 'action' : 'consultation', `${elapsedMs}ms`);
    res.writeHead(200, {'content-type': 'application/json'}).end(JSON.stringify({...result, engine, elapsedMs, model: engine === 'gemini' ? GEMINI_MODEL_LABEL : undefined}));
  } catch (e) {
    console.error(e);
    res
      .writeHead(500, {'content-type': 'application/json'})
      .end(JSON.stringify({error: e instanceof Error ? e.message : String(e)}));
  }
}).listen(PORT, () => {
  if (MOCK) console.log('MOCK_LLM=1: Gemini を呼ばずに固定の返答を返します');
  else if (USE_ADC) console.log(`認証: デフォルト認証（ADC） project=${process.env.GOOGLE_CLOUD_PROJECT} location=${process.env.GOOGLE_CLOUD_LOCATION}`);
  else if (!process.env.GEMINI_API_KEY) console.warn('⚠ 認証情報がありません（server/.env に GEMINI_API_KEY か ADC の設定を書いてください）');
  if (!MOCK && !process.env.TYPESAFE_API_KEY) console.warn('⚠ TYPESAFE_API_KEY がないので Jev 版は動きません（Gemini 版はそのまま使えます）');
  console.log(`agent server: http://localhost:${PORT}  gemini=${MODEL}  jev=${JEV_MODEL}`);
});
