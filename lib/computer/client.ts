import "server-only";

/**
 * CloudHike.dev Cloud Computer API (https://cloudhike.dev/docs/md/computers). Server-only:
 * COMPUTERS_API_KEY never reaches the browser — the browser only ever gets preview URLs.
 *
 * Each user gets ONE computer (userId = our users.id), so Chrome sign-ins persist between runs.
 */

export const SCREEN = { width: 1280, height: 800 } as const;

export type ComputerState = "creating" | "running" | "stopping" | "stopped" | "archived" | "error" | (string & {});
export type ComputerInfo = { id: string; state: ComputerState };
export type ScreenshotResult = { image: string; mime: string };

export type ComputerAction =
  | { type: "screenshot" }
  | { type: "click"; x: number; y: number; button?: "left" | "right" | "middle"; double?: boolean }
  | { type: "move"; x: number; y: number }
  | { type: "scroll"; x: number; y: number; direction: "up" | "down" | "left" | "right"; amount: number }
  | { type: "type"; text: string }
  | { type: "key"; key: string; modifiers?: string[] }
  | { type: "hotkey"; keys: string }
  | { type: "exec"; command: string; timeout?: number };

export class ComputerError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** Safe to show to the user. */
    readonly userMessage: string
  ) {
    super(message);
  }
  /** Out of credits / cap / allowance / computer limit — retrying won't help. */
  get isQuota() {
    return this.status === 402 || this.status === 403;
  }
}

export function computersConfigured() {
  return !!(process.env.COMPUTERS_API_URL && process.env.COMPUTERS_API_KEY);
}

function config() {
  const url = process.env.COMPUTERS_API_URL;
  const key = process.env.COMPUTERS_API_KEY;
  if (!url || !key) {
    throw new ComputerError("COMPUTERS_API_URL / COMPUTERS_API_KEY missing", 500, "The cloud computer service is not configured.");
  }
  return { url: url.replace(/\/+$/, ""), key };
}

function userMessageFor(status: number, detail: string) {
  if (status === 402)
    return "Your cloud computer couldn't start: the account is out of credits, at its spend cap, or past this month's computer allowance.";
  if (status === 403) return "Your cloud computer couldn't start: the project already has as many computers as its plan allows.";
  if (status === 404) return "Your cloud computer was not found. Please try again.";
  if (status === 401) return "The cloud computer service rejected the API key.";
  if (status >= 500 || status === 0) return "The cloud computer service is unavailable right now. Please try again in a minute.";
  return detail ? `Cloud computer: ${detail}` : "The cloud computer request failed.";
}

async function api<T>(path: string, body?: unknown, timeoutMs = 60_000): Promise<T> {
  const { url, key } = config();
  let res: Response;
  try {
    res = await fetch(`${url}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new ComputerError(`Network error on ${path}: ${(err as Error).message}`, 0, userMessageFor(0, ""));
  }
  const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } } & Record<string, unknown>;
  if (!res.ok) {
    const detail = String(data?.error?.message ?? "").slice(0, 200);
    throw new ComputerError(`CloudHike ${path} → ${res.status} ${detail}`, res.status, userMessageFor(res.status, detail));
  }
  return data as T;
}

/** Accepts `{ id, state }` or `{ computer: { id, state } }`. */
function toInfo(data: Record<string, unknown>): ComputerInfo {
  const c = (data.computer && typeof data.computer === "object" ? data.computer : data) as { id?: unknown; state?: unknown; status?: unknown };
  if (!c.id) throw new ComputerError("CloudHike returned no computer id", 502, userMessageFor(502, ""));
  return { id: String(c.id), state: String(c.state ?? c.status ?? "creating") };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ---------- Lifecycle ---------- */

export async function getState(id: string): Promise<ComputerState> {
  return toInfo(await api<Record<string, unknown>>(`/computers/${enc(id)}`, undefined, 15_000)).state;
}

/**
 * Creates and starts this user's computer, or starts the one they already have (same userId →
 * same computer, so Chrome sign-ins persist). Waits until it is running.
 */
export async function getOrStartComputer(userId: number | string, { waitMs = 120_000 } = {}): Promise<ComputerInfo> {
  const info = toInfo(await api<Record<string, unknown>>("/computers", { userId: String(userId), size: "basic" }, 90_000));
  const deadline = Date.now() + waitMs;
  let state = info.state;
  while (state !== "running" && Date.now() < deadline) {
    if (state === "error") throw new ComputerError("Computer is in error state", 500, "Your cloud computer failed to start. Please try again.");
    if (state === "stopped" || state === "archived") {
      await api(`/computers/${enc(info.id)}/start`, {}, 60_000).catch(() => {});
    }
    await sleep(2_000);
    state = await getState(info.id).catch(() => state);
  }
  if (state !== "running") throw new ComputerError("Computer did not start in time", 504, "Your cloud computer is taking too long to start. Please try again.");
  return { id: info.id, state };
}

export async function stop(id: string) {
  forgetPreviews(id);
  await disconnect(id).catch(() => {});
  await api(`/computers/${enc(id)}/stop`, {});
}

/** Ends every live view (iframe) of the screen. The computer keeps running. */
export async function disconnect(id: string) {
  forgetPreviews(id);
  await api(`/computers/${enc(id)}/disconnect`, {});
}

/* ---------- Live preview (cached ~50 min; links work for an hour) ---------- */

const PREVIEW_TTL_MS = 50 * 60_000;
const previewCache = new Map<string, { url: string; expires: number }>();

function forgetPreviews(id: string) {
  previewCache.delete(`${id}:true`);
  previewCache.delete(`${id}:false`);
}

export async function getPreviewUrl(id: string, viewOnly: boolean, { fresh = false } = {}) {
  const key = `${id}:${viewOnly}`;
  const hit = previewCache.get(key);
  if (!fresh && hit && hit.expires > Date.now()) return hit.url;
  const { url } = await api<{ url: string }>(`/computers/${enc(id)}/preview`, { viewOnly }, 30_000);
  if (!url) throw new ComputerError("No preview url", 502, userMessageFor(502, ""));
  previewCache.set(key, { url, expires: Date.now() + PREVIEW_TTL_MS });
  return url;
}

/* ---------- Actions ---------- */

export function act<T = Record<string, unknown>>(id: string, action: ComputerAction): Promise<T> {
  const timeout = action.type === "exec" ? ((action.timeout ?? 30) + 15) * 1000 : 45_000;
  return api<T>(`/computers/${enc(id)}/actions`, action, timeout);
}

export async function screenshot(id: string): Promise<ScreenshotResult> {
  const r = await act<{ image?: string; mime?: string }>(id, { type: "screenshot" });
  if (!r.image) throw new ComputerError("Screenshot returned no image", 502, userMessageFor(502, ""));
  return { image: r.image, mime: r.mime || "image/png" };
}

/** Runs a shell command on the computer (as the desktop user, with the display set). */
export async function exec(id: string, command: string, timeout = 20) {
  const r = await act<{ exitCode?: number; output?: string }>(id, {
    type: "exec",
    command: `export DISPLAY=\${DISPLAY:-:0}; ${command}`,
    timeout,
  });
  return { exitCode: r.exitCode ?? 0, output: String(r.output ?? "") };
}

/* ---------- Browser helpers ---------- */

const CDP_PORT = 9222;
const SCRIPT = "$HOME/.scout/page-v3.py";
const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/**
 * Runs in the page (read-only): URL, title, visible text, every link (href + text), LinkedIn post
 * URNs, and structured posts/comments ("items") with their exact URL, author, profile URL and
 * timestamp for X (tweet articles) and Reddit (old.reddit results/comments; new Reddit fallback).
 * Tested live against x.com search + status pages and old.reddit.com search + thread pages.
 */
const PAGE_EXPR = String.raw`(()=>{const seen0=new Set(),links=[];const add=(h,t)=>{if(!h||!/^https?:/.test(h)||seen0.has(h)||links.length>=300)return;seen0.add(h);links.push([h,(t||'').trim().replace(/\s+/g,' ').slice(0,100)])};
for(const el of document.querySelectorAll('[data-urn*="urn:li:activity:"],[data-id*="urn:li:activity:"]')){const m=(el.getAttribute('data-urn')||el.getAttribute('data-id')||'').match(/urn:li:activity:[0-9]+/);if(m)add('https://www.linkedin.com/feed/update/'+m[0]+'/',(el.innerText||'').slice(0,100))}
for(const a of document.querySelectorAll('a[href]'))add(a.href,a.innerText||a.getAttribute('aria-label'));
const out=[],seen=new Set();const abs=(h)=>{try{return new URL(h,location.href).href}catch(e){return null}};const clean=(s,n)=>(s||'').replace(/\s+/g,' ').trim().slice(0,n);
const push=(o)=>{if(!o.url||seen.has(o.url)||out.length>=80)return;seen.add(o.url);out.push(o)};
for(const a of document.querySelectorAll('article[data-testid="tweet"]')){const t=a.querySelector('a[href*="/status/"] time');const link=t&&t.closest('a');const un=a.querySelector('[data-testid="User-Name"]');const prof=un&&un.querySelector('a[href^="/"]');const handle=prof?prof.getAttribute('href').replace(/^\//,''):null;push({kind:'post',url:link?abs(link.getAttribute('href')):null,author:handle?'@'+handle:null,authorUrl:handle?abs('/'+handle):null,name:un?clean(un.innerText.split('\n')[0],80):null,time:t?t.getAttribute('datetime'):null,text:clean((a.querySelector('[data-testid="tweetText"]')||{}).innerText,700)})}
for(const p of document.querySelectorAll('shreddit-post')){const pl=p.getAttribute('permalink');const au=p.getAttribute('author');push({kind:'post',url:pl?abs(pl):null,author:au?'u/'+au:null,authorUrl:au?abs('/user/'+au+'/'):null,name:au,time:p.getAttribute('created-timestamp'),text:clean((p.getAttribute('post-title')||'')+' — '+((p.querySelector('[slot="text-body"]')||{}).innerText||''),700)})}
for(const c of document.querySelectorAll('shreddit-comment')){const au=c.getAttribute('author');const pl=c.getAttribute('permalink');const ts=c.querySelector('faceplate-timeago[ts],time[datetime]');const body=c.querySelector('[slot="comment"]');push({kind:'comment',url:pl?abs(pl):null,author:au?'u/'+au:null,authorUrl:au&&au!=='[deleted]'?abs('/user/'+au+'/'):null,name:au,time:ts?(ts.getAttribute('ts')||ts.getAttribute('datetime')):null,text:clean(body?body.innerText:'',700)})}
for(const r of document.querySelectorAll('[data-testid="search-post-unit"], search-telemetry-tracker[data-testid="search-sdui-post"], div[data-testid="search-sdui-post"]')){const a=r.querySelector('a[href*="/comments/"]');const au=[...r.querySelectorAll('a[href^="/user/"]')].find(x=>/^\/user\/[^/]+\/?$/.test(x.getAttribute('href')));const ts=r.querySelector('faceplate-timeago[ts],time[datetime]');push({kind:'post',url:a?abs(a.getAttribute('href')):null,author:au?'u/'+au.getAttribute('href').split('/')[2]:null,authorUrl:au?abs(au.getAttribute('href')):null,name:null,time:ts?(ts.getAttribute('ts')||ts.getAttribute('datetime')):null,text:clean(r.innerText,700)})}
for(const r of document.querySelectorAll('.search-result-link')){const a=r.querySelector('a.search-title');const au=r.querySelector('a.author');const t=r.querySelector('time[datetime]');const c=r.querySelector('a.search-comments');push({kind:'post',url:a?abs(a.getAttribute('href')):null,author:au?'u/'+au.innerText:null,authorUrl:au?abs(au.getAttribute('href')):null,name:au?au.innerText:null,time:t?t.getAttribute('datetime'):null,text:clean((a?a.innerText:'')+' — '+((r.querySelector('.search-result-body')||{}).innerText||'')+(c?' ['+c.innerText+']':''),700)})}
for(const r of document.querySelectorAll('.thing.link, .thing.comment')){const isC=r.classList.contains('comment');const au=r.querySelector(':scope > .entry a.author');const t=r.querySelector(':scope > .entry time[datetime]');const pl=r.getAttribute('data-permalink');const body=r.querySelector(':scope > .entry .usertext-body')||r.querySelector(':scope > .entry a.title');push({kind:isC?'comment':'post',url:pl?abs(pl):null,author:au?'u/'+au.innerText:null,authorUrl:au?abs(au.getAttribute('href')):null,name:au?au.innerText:null,time:t?t.getAttribute('datetime'):null,text:clean((isC?'':((r.querySelector(':scope > .entry a.title')||{}).innerText||'')+' — ')+(body?body.innerText:''),700)})}
return JSON.stringify({url:location.href,title:document.title,text:((document.body&&document.body.innerText)||'').replace(/\n{3,}/g,'\n\n').slice(0,20000),links,items:out})})()`;

/**
 * Tiny stdlib-only Python helper talking to Chrome's local DevTools port:
 *   url              → the active tab's URL and title
 *   eval  <b64 JS>   → evaluates a read-only expression in the page and prints its (JSON) value
 *   click <b64 JS>   → the expression finds ONE allowed element and returns its centre {x, y};
 *                      Chrome then gets a real left click exactly there (Input.dispatchMouseEvent).
 */
const PAGE_SCRIPT = String.raw`import json,os,socket,base64,struct,sys,urllib.request
P=${CDP_PORT}
mode=sys.argv[1] if len(sys.argv)>1 else "url"
try:
  tabs=json.load(urllib.request.urlopen("http://127.0.0.1:%d/json/list"%P,timeout=3))
except Exception as e:
  print(json.dumps({"error":"devtools unavailable"}));sys.exit()
pages=[t for t in tabs if t.get("type")=="page" and not t.get("url","").startswith("devtools")]
if not pages: print(json.dumps({"error":"no tab"}));sys.exit()
t=pages[0]
if mode=="url":
  print(json.dumps({"url":t.get("url"),"title":t.get("title")}));sys.exit()
s=socket.create_connection(("127.0.0.1",P),timeout=8)
path=t["webSocketDebuggerUrl"].split(":%d"%P,1)[1]
k=base64.b64encode(os.urandom(16)).decode()
s.sendall(("GET %s HTTP/1.1\r\nHost: 127.0.0.1:%d\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: %s\r\nSec-WebSocket-Version: 13\r\n\r\n"%(path,P,k)).encode())
buf=b""
while b"\r\n\r\n" not in buf:
  c=s.recv(4096)
  if not c: sys.exit()
  buf+=c
rest=buf.split(b"\r\n\r\n",1)[1]
def need(n):
  global rest
  while len(rest)<n:
    c=s.recv(65536)
    if not c: raise EOFError
    rest+=c
  o=rest[:n];rest=rest[n:];return o
def send(o):
  d=json.dumps(o).encode();m=os.urandom(4);h=bytearray([0x81]);n=len(d)
  if n<126: h.append(0x80|n)
  elif n<65536: h.append(0xFE);h+=struct.pack(">H",n)
  else: h.append(0xFF);h+=struct.pack(">Q",n)
  s.sendall(bytes(h)+m+bytes(b^m[i%4] for i,b in enumerate(d)))
def recv():
  msg=b""
  while True:
    a,b=need(2);n=b&0x7f;op=a&0x0f
    if n==126: n=struct.unpack(">H",need(2))[0]
    elif n==127: n=struct.unpack(">Q",need(8))[0]
    if b&0x80: need(4)
    p=need(n)
    if op>=8: continue
    msg+=p
    if a&0x80: return msg
def call(i,method,params):
  send({"id":i,"method":method,"params":params})
  while True:
    r=json.loads(recv())
    if r.get("id")==i: return r
expr=base64.b64decode(sys.argv[2]).decode()
v=call(1,"Runtime.evaluate",{"expression":expr,"returnByValue":True}).get("result",{}).get("result",{}).get("value")
if mode=="eval":
  print(v if v else json.dumps({"error":"no value"}));sys.exit()
try:
  d=json.loads(v) if v else None
except Exception:
  d=None
if not d or "x" not in d:
  print(json.dumps({"clicked":False}));sys.exit()
x=d["x"];y=d["y"]
call(2,"Input.dispatchMouseEvent",{"type":"mouseMoved","x":x,"y":y})
call(3,"Input.dispatchMouseEvent",{"type":"mousePressed","x":x,"y":y,"button":"left","clickCount":1})
call(4,"Input.dispatchMouseEvent",{"type":"mouseReleased","x":x,"y":y,"button":"left","clickCount":1})
d["clicked"]=True
print(json.dumps(d))
`;

/**
 * Makes sure Chrome is open (launching it with a dedicated, persistent profile and a local-only
 * DevTools port on the first start) and that the read_page helper is installed.
 */
export async function ensureBrowser(id: string, startUrl = "about:blank") {
  const install = `mkdir -p "$HOME/.scout" && [ -f "${SCRIPT}" ] || cat > "${SCRIPT}" <<'SCOUT_EOF'\n${PAGE_SCRIPT}SCOUT_EOF`;
  // Match process names exactly (pgrep -f would also match this shell's own command line).
  const check = `(pgrep -x chrome || pgrep -x chromium || pgrep -x chromium-browser) >/dev/null && echo SCOUT_BROWSER_OPEN || echo SCOUT_BROWSER_CLOSED`;
  const { output } = await exec(id, `${install}\n${check}`);
  if (output.includes("SCOUT_BROWSER_OPEN")) return false;
  await exec(
    id,
    `nohup google-chrome --no-first-run --no-default-browser-check --start-maximized --remote-debugging-port=${CDP_PORT} --user-data-dir="$HOME/.config/scout-chrome" ${q(startUrl)} >/dev/null 2>&1 &`
  );
  await sleep(4_000);
  return true;
}

/** Brings the Chrome window to the front (best effort). */
async function focusBrowser(id: string) {
  await exec(id, `command -v xdotool >/dev/null && xdotool search --onlyvisible --class "google-chrome|chromium" windowactivate 2>/dev/null; true`, 10).catch(() => {});
}

/** Opens a URL in the current tab: ctrl+l, type it, enter. Launches Chrome first if needed. */
export async function openUrl(id: string, url: string) {
  const launched = await ensureBrowser(id, url);
  if (launched) return;
  await focusBrowser(id);
  await act(id, { type: "hotkey", keys: "ctrl+l" });
  await act(id, { type: "type", text: url });
  await act(id, { type: "key", key: "enter" });
}

/** Short pause for the page to settle, then a fresh screenshot. */
export async function waitForLoad(id: string, ms = 2_000) {
  await sleep(ms);
  return screenshot(id);
}

export type PageLink = { url: string; text: string };
/** A post or comment read straight from the page's DOM (X / Reddit). */
export type PageItem = {
  kind: "post" | "comment";
  url: string;
  author: string | null;
  authorUrl: string | null;
  name: string | null;
  /** ISO timestamp from the page. */
  time: string | null;
  text: string;
};
export type PageText = { url: string | null; title: string | null; text: string; links: PageLink[]; items: PageItem[] };

/**
 * Visible text of the current page. Uses Chrome's local DevTools port; falls back to
 * select-all + copy + reading the clipboard if that isn't available.
 */
export async function readPage(id: string, { clipboardFallback = true } = {}): Promise<PageText | null> {
  try {
    const expr = Buffer.from(PAGE_EXPR).toString("base64");
    const { output } = await exec(id, `python3 "${SCRIPT}" eval ${expr} 2>/dev/null`, 20);
    const parsed = JSON.parse(output.trim().split("\n").pop() || "{}") as {
      url?: string;
      title?: string;
      text?: string;
      links?: [string, string][];
      items?: PageItem[];
      error?: string;
    };
    if (!parsed.error && typeof parsed.text === "string") {
      return {
        url: parsed.url ?? null,
        title: parsed.title ?? null,
        text: parsed.text,
        links: (parsed.links ?? []).map(([url, text]) => ({ url, text: text ?? "" })),
        items: (parsed.items ?? []).filter((i) => i && typeof i.url === "string" && /^https?:/.test(i.url)),
      };
    }
  } catch {}
  if (!clipboardFallback) return null;
  try {
    await act(id, { type: "hotkey", keys: "ctrl+a" });
    await act(id, { type: "hotkey", keys: "ctrl+c" });
    const { output } = await exec(id, `xclip -o -selection clipboard 2>/dev/null || xsel --clipboard --output 2>/dev/null`, 10);
    await act(id, { type: "key", key: "escape" });
    if (output.trim()) return { url: null, title: null, text: output.slice(0, 20_000), links: [], items: [] };
  } catch {}
  return null;
}

/** URL of the active tab (no focus change), or null if unknown. */
export async function currentUrl(id: string): Promise<string | null> {
  try {
    const { output } = await exec(id, `python3 "${SCRIPT}" url 2>/dev/null`, 10);
    const parsed = JSON.parse(output.trim().split("\n").pop() || "{}") as { url?: string };
    return parsed.url ?? null;
  } catch {
    return null;
  }
}

/* ---------- Safe clicking (only "show more"-type controls and post text) ---------- */

/** Controls the agent may click: they only reveal more replies/comments/text. */
const EXPAND_ALLOW = String.raw`^(show( more| additional)? repl(y|ies)|show probable spam|show more( repl(y|ies)| comments)?|see more|(…|\.\.\.) ?(see )?more|load more( comments| replies)?|view more( comments| replies)?|view( all)? [0-9]+ (more )?repl(y|ies)|[0-9]+ more repl(y|ies)|more repl(y|ies)|see (more|all|previous) (comments|replies)|show (all|more|previous) comments|view all comments|view (previous|more) comments|load previous (comments|replies)|view all [0-9]+ comments)$`;
/** Never clicked, whatever else matches: anything that acts on behalf of the user. */
const CLICK_DENY = String.raw`follow|like|repost|retweet|quote|bookmark|connect|message|subscribe|join|send|block|report|mute|delete|share|post your|reply to|sign ?in|sign ?up|log ?in|premium|verified|promot|sponsor|buy|upgrade`;
/** Parts of the page that are never clicked (navigation, sidebars, composers). */
const CLICK_SKIP = "aside,nav,header,[data-testid=sidebarColumn],[role=complementary],[role=navigation],[role=banner],[contenteditable=true],textarea,input,form,[role=textbox],[data-testid=tweetButton],[data-testid=tweetTextarea_0]";

/** Shared JS: scroll an element into view and return its exact centre if it isn't covered. */
const CENTER_JS = `const centre=(el)=>{el.scrollIntoView({block:'center',behavior:'instant'});const b=el.getBoundingClientRect();if(b.width<4||b.height<4)return null;const x=Math.round(b.left+Math.min(b.width/2,60)),y=Math.round(b.top+b.height/2);const top=document.elementFromPoint(x,y);if(!top||!(el===top||el.contains(top)||top.contains(el)))return null;return {x,y,sx:Math.round(window.screenX+(window.outerWidth-window.innerWidth)/2+x),sy:Math.round(window.screenY+(window.outerHeight-window.innerHeight)+y)}};`;

function expandExpr() {
  return `(()=>{const ALLOW=new RegExp(${JSON.stringify(EXPAND_ALLOW)},'i'),DENY=new RegExp(${JSON.stringify(CLICK_DENY)},'i');${CENTER_JS}
for(const el of document.querySelectorAll('button,[role=button],a,span')){const owner=el.closest('button,[role=button],a')||el;if(owner.dataset.scoutClicked)continue;if(el.closest(${JSON.stringify(CLICK_SKIP)}))continue;const t=(el.innerText||el.getAttribute('aria-label')||'').trim().replace(/\\s+/g,' ');if(!t||t.length>40||!ALLOW.test(t)||DENY.test(t))continue;const href=owner.getAttribute&&owner.getAttribute('href')||'';if(/(messages?|compose|settings|login|signup|i\\/flow)/i.test(href))continue;const c=centre(owner);if(!c)continue;owner.dataset.scoutClicked='1';return JSON.stringify({...c,label:t})}return null})()`;
}

function clickTextExpr(snippet: string) {
  return `(()=>{const want=${JSON.stringify(snippet)}.toLowerCase().replace(/\\s+/g,' ').trim();if(want.length<12)return null;const DENY=new RegExp(${JSON.stringify(CLICK_DENY)},'i');${CENTER_JS}
const root=document.querySelector('[role=main],main')||document.body;let best=null;for(const el of root.querySelectorAll('div,span,p')){if(el.closest(${JSON.stringify(CLICK_SKIP)}))continue;const t=(el.innerText||'').toLowerCase().replace(/\\s+/g,' ');if(t.length>4000||!t.includes(want))continue;if(!best||best.contains(el))best=el}
if(!best)return null;const btn=best.closest('button,[role=button]');if(btn&&DENY.test(btn.innerText||btn.getAttribute('aria-label')||''))return null;const a=best.closest('a');if(a&&/(messages?|compose|settings|login|signup|i\\/flow)/i.test(a.getAttribute('href')||''))return null;const c=centre(best);return c?JSON.stringify({...c,label:want.slice(0,60)}):null})()`;
}

async function cdpClick(id: string, expr: string): Promise<{ label: string } | null> {
  try {
    const { output } = await exec(id, `python3 "${SCRIPT}" click ${Buffer.from(expr).toString("base64")} 2>/dev/null`, 20);
    const r = JSON.parse(output.trim().split("\n").pop() || "{}") as { clicked?: boolean; label?: string; sx?: number; sy?: number };
    if (!r.clicked) return null;
    // Show the mouse where the click happened in the live view (cosmetic, best effort).
    if (typeof r.sx === "number" && typeof r.sy === "number" && r.sx >= 0 && r.sy >= 0 && r.sx < SCREEN.width && r.sy < SCREEN.height) {
      act(id, { type: "move", x: r.sx, y: r.sy }).catch(() => {});
    }
    return { label: r.label ?? "" };
  } catch {
    return null;
  }
}

/** Clicks the next "Show more replies" / "Load more comments" / "…see more" control. Returns its label. */
export async function clickExpander(id: string) {
  return (await cdpClick(id, expandExpr()))?.label ?? null;
}

/** Clicks a post on a results page by (a verbatim piece of) its text, to open or expand it. */
export async function clickPostText(id: string, snippet: string) {
  return !!(await cdpClick(id, clickTextExpr(snippet.replace(/\s+/g, " ").trim().slice(0, 60))));
}

/** Browser Back (to return to the results list after opening a post). */
export async function goBack(id: string) {
  await act(id, { type: "hotkey", keys: "alt+Left" });
}

function enc(id: string) {
  return encodeURIComponent(id);
}
