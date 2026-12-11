import { SchemaType } from '@google/generative-ai';

// The AI names WHAT is joined and HOW. It never writes the stair's coordinates, direction, length or step count:
// the editor computes those from the real floors (stairConnection.js), the same way for a person's confirmed proposal.
export const CONNECTIONS_SCHEMA = {
  type: SchemaType.ARRAY, nullable: true,
  description: '高さの違う床どうしを階段でつなぐ指定。階段の座標・向き・長さ・段数は書かず、接続先と形だけを指定する（エディタが実際の床・地形・玄関の高さから計算し、歩いて確かめる）。道の終点→踊り場→階段→玄関のような接続は、下側(from_id)と上側(to_id)の1組ごとに1項目。不要なら空配列。',
  items: {
    type: SchemaType.OBJECT,
    properties: {
      id: { type: SchemaType.STRING, nullable: true, description: '接続の名前（英数字・_）。省略可' },
      kind: { type: SchemaType.STRING, enum: ['stairs'], description: '現在は階段のみ' },
      from_id: { type: SchemaType.STRING, description: '下側の接続先ID。groundや下の足場のID、起伏地形の道の終点なら __generated_terrain。建物IDを指定するとその建物が立つ床' },
      to_id: { type: SchemaType.STRING, description: '上側の接続先ID（水平な箱形のplatform・ground・corridor等）。玄関・ポーチ・屋上・中2階・高台の平らな床。建物IDも指定できる（その玄関の前の足場、無ければ玄関前の地面が階段の上端になる）' },
      from_point: { type: SchemaType.ARRAY, nullable: true, items: { type: SchemaType.NUMBER }, description: '下側の床へ人が到着する地点[x,z]（道の終点）。階段の入口をこの地点へ向ける。不明なら省略' },
      to_point: { type: SchemaType.ARRAY, nullable: true, items: { type: SchemaType.NUMBER }, description: '上側の床で行きたい地点[x,z]（玄関の前など）。階段を付ける辺と位置の目安。不明なら省略' },
      shape: { type: SchemaType.STRING, enum: ['auto', 'straight', 'switchback'], description: 'autoは高さと敷地から選ぶ。straightはまっすぐ。switchbackは踊り場をはさむ折り返し階段（「折り返し」「踊り場」を頼まれた時、または高低差が大きく直線では長すぎる時）' },
      side: { type: SchemaType.STRING, nullable: true, enum: ['+x', '-x', '+z', '-z'], description: '階段が上側の床から出ていく方向（ワールド軸）。指定がなければ省略（到着点に向く辺を選ぶ）' },
      width: { type: SchemaType.NUMBER, nullable: true, description: '階段の幅m。依頼に幅の指定があるときだけ。省略なら2m' },
      landing_depth: { type: SchemaType.NUMBER, nullable: true, description: '折り返しの踊り場の奥行m。省略可' },
      purpose: { type: SchemaType.STRING, nullable: true, description: '何をつなぐか（例: 登山道の終点から山小屋の玄関へ）' },
    },
    required: ['kind', 'from_id', 'to_id', 'shape'],
  },
};

export const CONNECTION_PROMPT = `【高さの違う床のつなぎ方（connections）】
高さの違う床（道の終点から玄関のポーチ、中2階、高台、屋上）は、階段の座標を自分で計算しない。トップレベルのconnectionsへ「下側のID→上側のID・形」を1組ずつ書く。エディタが実際の床・地形・玄関の高さから、位置・向き・長さ・段数・踊り場を計算して配置し、歩いて確かめる。
・上側(to_id)は水平な箱形の床（platform等）、または建物（玄関の前の地面・足場が階段の上端になる）。玄関へ上る場合は、建物のIDをto_idにしてよい。下側(from_id)は地面や下の足場。起伏地形の道の終点から上るなら __generated_terrain とfrom_point。
・下側(from_id)が休憩の平場などの足場なら、階段はその縁から上側の床の縁まで一続きにつながる（間が離れていても、緩やかな階段になる範囲で）。階段にする高低差は、上側の床が麓側の地面や下側の足場より1m以上高い配置で作る（同じ高さの隣り合う床には階段が要らない）。
・上側(to_id)に __generated_terrain や地形そのものは指定できない（上側は必ずobjectsにある水平な床）。逆向き（上から下）の接続は書かない。同じ高さの床どうしは接続しない。
・休憩の平場・ポーチなどのplatformは、その場所の地形（terrainDesign.padsのheight、道の標高）の高さに合わせ、地形より低くしない（低いと地面に埋まって歩けなくなる）。階段が要る高低差は、platformを地形より高く浮かせるのではなく、別のpadの高さ（低いpadと高いpad）で作る。
・考え方の例（題材に固定しない）: 麓の道の終点から玄関まで登る場面なら、objectsに「道の終点の先の休憩の平場」と「玄関前のポーチ」（麓の地面より1m以上高い水平なplatform）を作り、connectionsに ①from_id=__generated_terrain・from_point=道の終点[x,z]→to_id=休憩の平場 ②from_id=休憩の平場→to_id=ポーチ（高低差が大きければ shape=switchback）と書く。屋内の中2階・屋上・高台でも同じく、下の床→上の床を1組ずつ書く。
・入口で進む方向が伝わるように、登り口は道の終点の延長上に見える位置にし、階段の先に玄関や主役が見えるようにする。踊り場は休む・向きを変える・景色を見せる場所なので、高低差が大きい時は折り返し階段(switchback)を指定する。折り返しや踊り場を頼まれたら必ずswitchback。折り返しは、階段2本分の幅＋0.3m以上の平らな床（平場・地面のパッド）が、上側の床の縁の手前にあるとき成立する。折り返しを頼まれたら、上側の床（玄関のポーチ・ロフト）の前に、その平らな床を用意して並べる（斜面や遠い平場を挟むと、まっすぐな階段になる）。
・connectionsで指定した接続は、objectsに同じ階段(role=climb)を出さない。階段が通る場所に壁・木・建物を置かない。依頼が幅・段数などを指定したら、widthに反映する。`;
