// 相談文から市区町村名を拾う。AI は使わず、全国の一覧との文字の照合だけで行う。
//
// cities.json は「都道府県 → 市区町村名」の一覧（政令指定都市は「札幌市中央区」の形の区も含む）。
// 出典: 総務省「都道府県コード及び市区町村コード」（令和6年1月1日更新）を加工して作成
// https://www.soumu.go.jp/denshijiti/code.html
import cities from './cities.json' with {type: 'json'};

const CITIES: Record<string, string[]> = cities;

// 「茅ヶ崎市」と「茅ケ崎市」のような書き方の違いをそろえる
const normalize = (s: string) => s.replaceAll('ヶ', 'ケ');

// 全国の名前を長い順に並べた正規表現。先に長い名前が当たるので、
// 「大津市」の中の「津市」や「東大阪市」の中の「大阪市」を拾い間違えない
const ALL_NAMES = new RegExp(
  [...new Set(Object.values(CITIES).flat().map(normalize))].sort((a, b) => b.length - a.length).join('|'),
  'g',
);

/** 相談文に出てくる、その都道府県の市区町村名。1つに決まらなければ空文字 */
export function findCity(consultation: string, prefecture: string): string {
  // 全国の名前で探してから、Jev が答えた都道府県のものだけに絞る（unknown なら必ず空になる）
  const mentioned = new Set(normalize(consultation).match(ALL_NAMES));
  const found = (CITIES[prefecture] ?? []).filter(c => mentioned.has(normalize(c)));
  // 「札幌市」と「札幌市中央区」が両方出てきたら、同じ場所なので詳しいほうだけ残す
  const candidates = found.filter(c => !found.some(other => other !== c && other.startsWith(c)));
  return candidates.length === 1 ? candidates[0] : '';
}
