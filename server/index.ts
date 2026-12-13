// 段階3: LLM（Gemini）を呼んで A2UI メッセージを作る小さなサーバー。
// APIキー（認証情報）をブラウザに置かないために、LLM 呼び出しだけをここに分けている。
// AI まわりの中身は agent.ts。
import {createServer, type IncomingMessage} from 'node:http';
import {MOCK, MODEL, USE_ADC, runTurn, type TurnRequest} from './agent.ts';

const PORT = Number(process.env.PORT ?? 8787);

// --- 3. HTTP サーバー（POST /api/turn だけ） -----------------------------------------
async function readJson(req: IncomingMessage): Promise<TurnRequest> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/api/turn') {
    res.writeHead(404).end();
    return;
  }
  try {
    const body = await readJson(req);
    console.log('[turn]', body.action ? 'action' : 'consultation');
    const result = await runTurn(body);
    res.writeHead(200, {'content-type': 'application/json'}).end(JSON.stringify(result));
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
  console.log(`agent server: http://localhost:${PORT}  model=${MODEL}`);
});
