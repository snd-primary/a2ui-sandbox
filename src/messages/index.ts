// 段階1: 「売りたい」相談を受けたエージェントが返したつもりの A2UI 1.0 メッセージ。
// 1. createSurface    … 描画する領域（surface）を作る
// 2. updateComponents … 部品を並べる。部品同士は id で参照し合うフラットなリスト
// 3. updateDataModel  … 入力値や初期値を置くデータ。部品からは @path で参照する

const SURFACE_ID = 'sell-inquiry';

export const messages: unknown[] = [
  {
    version: '1.0',
    createSurface: {
      surfaceId: SURFACE_ID,
      catalogId: 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json',
      // ボタンのアクションと一緒に、データモデル全体をエージェントへ送り返す
      sendDataModel: true,
    },
  },
  {
    version: '1.0',
    updateComponents: {
      surfaceId: SURFACE_ID,
      components: [
        // id: 'root' が surface の起点になる
        {id: 'root', component: 'Card', child: 'form'},
        {
          id: 'form',
          component: 'Column',
          children: [
            'title',
            'lead',
            'address',
            'buildingType',
            'age',
            'lastUsed',
            'concerns',
            'timing',
            'email',
            'submit',
          ],
        },

        // Text には見出し用の variant がないので、Markdown の見出しで書く
        {id: 'title', component: 'Text', text: '## 空き家の売却相談'},
        {
          id: 'lead',
          component: 'Text',
          variant: 'caption',
          text: 'わかる範囲で大丈夫です。担当者から折り返しご連絡します。',
        },

        {
          id: 'address',
          component: 'TextField',
          label: '物件の所在地（市区町村まで）',
          placeholder: '例: 長野県上田市',
          value: {'@path': '/form/address'},
          '@checks': [
            {
              condition: {'@call': 'required', args: {value: {'@path': '/form/address'}}},
              message: '所在地を入力してください',
            },
          ],
        },

        // ChoicePicker の value は「選ばれた値の配列」。単一選択でも配列になる
        {
          id: 'buildingType',
          component: 'ChoicePicker',
          label: '建物の種類',
          variant: 'mutuallyExclusive',
          displayStyle: 'chips',
          options: [
            {label: '戸建て', value: 'detached'},
            {label: '長屋', value: 'rowhouse'},
            {label: 'その他', value: 'other'},
          ],
          value: {'@path': '/form/buildingType'},
        },
        {
          id: 'age',
          component: 'ChoicePicker',
          label: '築年数のめやす',
          variant: 'mutuallyExclusive',
          displayStyle: 'chips',
          options: [
            {label: '20年未満', value: 'under20'},
            {label: '20〜40年', value: '20to40'},
            {label: '40年以上', value: 'over40'},
            {label: 'わからない', value: 'unknown'},
          ],
          value: {'@path': '/form/age'},
        },

        {
          id: 'lastUsed',
          component: 'DateTimeInput',
          label: '最後に住んでいた・使っていた時期（だいたいで可）',
          enableDate: true,
          value: {'@path': '/form/lastUsed'},
        },

        {
          id: 'concerns',
          component: 'ChoicePicker',
          label: '気になっていること（いくつでも）',
          variant: 'multipleSelection',
          options: [
            {label: '雨漏り・傷み', value: 'damage'},
            {label: '家財が残っている', value: 'belongings'},
            {label: '相続登記が済んでいない', value: 'inheritance'},
            {label: '庭木・草が伸びている', value: 'garden'},
            {label: '特にない', value: 'none'},
          ],
          value: {'@path': '/form/concerns'},
        },

        {
          id: 'timing',
          component: 'ChoicePicker',
          label: '売却の希望時期',
          variant: 'mutuallyExclusive',
          displayStyle: 'chips',
          options: [
            {label: 'すぐにでも', value: 'asap'},
            {label: '半年以内', value: 'within6m'},
            {label: 'まだ決めていない', value: 'undecided'},
          ],
          value: {'@path': '/form/timing'},
        },

        {
          id: 'email',
          component: 'TextField',
          label: '連絡先メールアドレス',
          value: {'@path': '/form/email'},
          '@checks': [
            {
              condition: {'@call': 'email', args: {value: {'@path': '/form/email'}}},
              message: 'メールアドレスの形式で入力してください',
            },
          ],
        },

        // Button は文字を直接持たず、子の Text を id で指す
        {id: 'submitLabel', component: 'Text', text: 'この内容で相談する'},
        {
          id: 'submit',
          component: 'Button',
          variant: 'primary',
          child: 'submitLabel',
          // 必須項目がそろうまで押せない
          '@checks': [
            {
              condition: {
                '@call': 'and',
                args: {
                  values: [
                    {'@call': 'required', args: {value: {'@path': '/form/address'}}},
                    {'@call': 'email', args: {value: {'@path': '/form/email'}}},
                  ],
                },
              },
              message: '所在地とメールアドレスを入力してください',
            },
          ],
          // 押されたらエージェントに返すイベント。段階1では console に出るだけ
          action: {
            event: {
              name: 'submitSellInquiry',
              context: {form: {'@path': '/form'}},
            },
          },
        },
      ],
    },
  },
  {
    version: '1.0',
    updateDataModel: {
      surfaceId: SURFACE_ID,
      path: '/',
      value: {
        form: {
          address: '',
          buildingType: [],
          age: [],
          lastUsed: '',
          concerns: [],
          timing: [],
          email: '',
        },
      },
    },
  },
];
