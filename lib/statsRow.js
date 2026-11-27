// アクセス解析の中継の中身。ページからの記録に、国・地域・市・端末などを付けて、受け口（GAS）へ送る。
// 受け口のURLと合言葉は、Vercelの環境変数（GAS_STATS_URL / STATS_SECRET）。IPアドレスや端末の文字列は、送らない。
// AIR GUDADRUM の api/log.js と同じ形。
const ALLOWED_HOSTS = ["inorion-drum.vercel.app"];
const EVENTS = { access: "アクセス", start: "スタート", firsthit: "初打", online: "オンライン", end: "終了" };
const SCALES = { arcane: "響ノ音", equinox: "光ノ音", enigma: "秘ノ音", tonus: "風ノ音" };
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|pingdom|uptime|curl|wget|python-/i;
const PREF = "北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県".split(" ");

const own = (map, key) => (Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined);

function isPadAsMac(ua, touch) { return /Macintosh/.test(ua) && !!touch; }
function deviceOf(ua, touch) {
  if (/iPad/.test(ua) || isPadAsMac(ua, touch) || (/Android/.test(ua) && !/Mobile/.test(ua))) return "タブレット";
  return /iPhone|iPod|Android|Mobile/.test(ua) ? "スマホ" : "パソコン";
}
function osOf(ua, touch) {
  if (/iPhone|iPad|iPod/.test(ua) || isPadAsMac(ua, touch)) return "iOS";
  if (/Android/.test(ua)) return "Android";
  if (/Windows/.test(ua)) return "Windows";
  if (/Macintosh/.test(ua)) return "Mac";
  return "その他";
}
// アプリ内ブラウザを先に見分ける（カメラが使えないことがあるため）
const BROWSERS = [["Instagram", /Instagram/], ["LINE", /\bLine\//i], ["Facebook", /FBAN|FBAV|FB_IAB/], ["TikTok", /TikTok|musical_ly|BytedanceWebview/i],
  ["X（Twitter）", /Twitter/], ["Edge", /Edg(A|iOS)?\//], ["Samsung", /SamsungBrowser/], ["Firefox", /Firefox|FxiOS/], ["アプリ内（その他）", /; wv\)/],
  ["Chrome", /Chrome|CriOS/], ["Safari", /Version\/[\d.]+.*Safari/], ["アプリ内（その他）", /AppleWebKit.*Mobile\/\w+$/]];
function browserOf(ua) { const hit = BROWSERS.find(([, re]) => re.test(ua)); return hit ? hit[0] : "その他"; }

function count(v, max) { return Math.min(max, Math.max(0, Math.round(Number(v) || 0))); }
function cityOf(v) { try { return decodeURIComponent(v || "").slice(0, 60); } catch (e) { return ""; } }

function toRow(body, headers) {
  const event = own(EVENTS, body.e);
  if (!event) return null;
  const ua = String(headers["user-agent"] || "");
  const country = String(headers["x-vercel-ip-country"] || "").slice(0, 2);
  const code = String(headers["x-vercel-ip-country-region"] || "").slice(0, 3);
  const region = country === "JP" && PREF[Number(code) - 1] ? PREF[Number(code) - 1] : code;
  const source = String(body.src || "").toLowerCase().replace(/[^a-z0-9_.-]/g, "").slice(0, 60) || "不明";
  return {
    event,
    visit: String(body.v || "").replace(/[^a-z0-9]/gi, "").slice(0, 24),
    day: body.day ? "はじめて" : "2回目以降",
    ret: body.ret ? "再訪" : "初回",
    country, region, city: cityOf(headers["x-vercel-ip-city"]),
    device: deviceOf(ua, body.touch), os: osOf(ua, body.touch), browser: browserOf(ua),
    source, scale: own(SCALES, body.sc) || "", detail: "",
    first: body.first ? 1 : 0,
    sec: body.e === "end" ? count(body.sec, 86400) : "",
    hits: body.e === "end" ? count(body.hits, 100000) : "",
    rec: "",
  };
}

export function fromThisPage(headers) {
  try { const host = new URL(headers.origin).host; return host === headers.host && ALLOWED_HOSTS.includes(host); } catch (e) { return false; }
}

// 1件の記録を受け取って、受け口へ送る。何があっても、例外は外へ出さない
export async function forward({ raw, headers, env, fetchFn }) {
  try {
    if (!fromThisPage(headers) || BOT.test(String(headers["user-agent"] || "")) || !env.GAS_STATS_URL || !env.STATS_SECRET || raw.length > 2000) return;
    const body = JSON.parse(raw);
    const row = body && toRow(body, headers);
    if (row) await fetchFn(env.GAS_STATS_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ secret: env.STATS_SECRET, row }), signal: AbortSignal.timeout(8000) });
  } catch (e) { console.warn("記録を送れませんでした:", e && e.name); }
}
