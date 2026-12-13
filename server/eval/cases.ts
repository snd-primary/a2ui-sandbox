// 生成フォームのテストケース。観点は docs/scenario.md の「よいフォームの条件」から作っている。
//
// 各ケースは「相談文」と「期待する振る舞い」の組。
// 判定はキーワードによる粗い自動チェック（checks.ts）。言い回しの揺れで誤判定することがあるので、
// 結果は「当たりをつけるためのもの」として見る。意味での判定は、あとで LLM による判定に置き換える予定。

/** ある話題を聞いているか／聞いていないかを、フォーム項目の文言のキーワードで判定する */
export type Topic = {
  /** 話題の名前（レポートに出る） */
  name: string;
  /** 項目のラベル・placeholder・選択肢のどれかにこの正規表現が当たれば「聞いている」とみなす */
  pattern: RegExp;
};

export type EvalCase = {
  id: string;
  /** ケースの説明。どの条件を変えたか */
  title: string;
  /** 相談者が最初に書く文章 */
  consultation: string;
  expect: {
    /** 聞くべき話題（観点1・2: 拾い漏れがない／隠れた論点を聞ける） */
    mustAsk: Topic[];
    /** 聞いてはいけない話題（観点4: 関係ない項目がない） */
    mustNotAsk: Topic[];
    /** 相談文に書いてあるので、空欄で聞き直してはいけない話題（観点3: 聞き直さない）。
     *  値が入った状態で「確認」として出すのは OK */
    alreadyKnown: Topic[];
    /** 入力項目の上限（観点6: 量が適切）。省略時は 10 */
    maxFields?: number;
  };
};

// --- よく使う話題 ---------------------------------------------------------------
const T = {
  address: {name: '所在地', pattern: /所在地|住所/},
  ownership: {name: '名義・相続登記', pattern: /名義|登記/},
  coOwners: {name: '共有者・他の相続人', pattern: /共有|相続人|兄弟|ご親族|他に.*(方|人)/},
  condition: {name: '建物の傷み', pattern: /雨漏り|傷み|劣化|損傷|状態/},
  belongings: {name: '家財・残置物', pattern: /家財|残置|荷物|片付/},
  neighbors: {name: '近隣・庭木の問題', pattern: /庭木|草|近隣|近所|苦情/},
  timing: {name: '希望時期', pattern: /時期|いつ頃|いつまで|スケジュール/},
  access: {name: '現地対応（鍵・立ち会い）', pattern: /鍵|立ち会|立会|現地/},
  relation: {name: '相談者と所有者の関係', pattern: /関係|続柄|ご本人|代理/},
  rent: {name: '賃貸の条件', pattern: /家賃|賃料|入居|賃貸/},
  sellOrRent: {name: '売るか貸すか', pattern: /貸(す|したい|し出)/},
} satisfies Record<string, Topic>;

export const cases: EvalCase[] = [
  {
    id: 'main',
    title: 'メインペルソナ（佐藤さん）: 相続・雨漏り・近隣の苦情・遠方在住',
    consultation:
      '父が亡くなって実家が空き家になっています。上田市です。雨漏りもしているようで、近所からも苦情が来ていて困っています。売りたいと思っているのですが、何から手をつければいいのか分かりません。私は東京に住んでいます。',
    expect: {
      mustAsk: [T.ownership, T.coOwners, T.condition, T.belongings, T.neighbors, T.access],
      mustNotAsk: [T.rent, T.sellOrRent],
      alreadyKnown: [],
    },
  },
  {
    id: 'registered',
    title: '相続登記済み・単独名義（権利関係の質問は軽くなるはず）',
    consultation:
      '父から相続した上田市の実家を売りたいです。相続登記は去年済ませていて、名義は私ひとりです。雨漏りがあり、家財もまだ残っています。私は東京に住んでいます。',
    expect: {
      mustAsk: [T.condition, T.belongings, T.access],
      mustNotAsk: [T.rent, T.sellOrRent],
      alreadyKnown: [T.ownership],
    },
  },
  {
    id: 'clean',
    title: '家財は片付け済み・傷みなし（状態の質問は最小限のはず）',
    consultation:
      '母から相続した上田市の家を売りたいです。家財は業者に頼んで全部片付けてあり、建物も特に傷みはありません。名義はまだ母のままです。',
    expect: {
      mustAsk: [T.ownership, T.coOwners],
      mustNotAsk: [T.rent, T.sellOrRent],
      alreadyKnown: [T.belongings],
    },
  },
  {
    id: 'local',
    title: '地元在住ですぐ立ち会える（遠方向けの質問は不要のはず）',
    consultation:
      '亡くなった父の家を売りたいです。私も同じ上田市内に住んでいるので、いつでも見に行けます。家財が少し残っています。',
    expect: {
      mustAsk: [T.ownership, T.belongings],
      mustNotAsk: [T.rent, T.sellOrRent, {name: '鍵の受け渡し', pattern: /鍵.*(郵送|預|受け渡)/}],
      alreadyKnown: [],
    },
  },
  {
    id: 'short',
    title: '相談文が一言だけ（必要最低限を幅広く聞くはず）',
    consultation: '実家を売りたいです。',
    expect: {
      mustAsk: [T.address, T.ownership, T.condition, T.timing],
      mustNotAsk: [T.rent],
      alreadyKnown: [],
    },
  },
  {
    id: 'proxy',
    title: '高齢の親に代わって子が入力（誰が相談者かの確認が入るはず）',
    consultation:
      '80代の父が施設に入ることになり、父が住んでいた上田市の家を売りたいと考えています。父はパソコンが使えないので、娘の私が代わりに相談しています。',
    expect: {
      mustAsk: [T.relation, T.ownership, T.belongings],
      mustNotAsk: [T.rent, T.sellOrRent],
      alreadyKnown: [],
    },
  },
];
