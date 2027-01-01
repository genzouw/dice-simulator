// ページをヘッドレス Chrome で開き、ナビの開閉、面数と回数の入力、「実験開始」を押して最後まで進むことを確かめる。
// 例外、console.error、同じオリジンや CDN の読み込み失敗があれば終了コード 1 で終わる。
// 依存を増やさないよう、DevTools Protocol をパイプ (fd 3 / 4) で直接やり取りする。
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";

const root = resolve(process.argv[2] ?? ".");
const chrome = process.env.CHROME_BIN ?? "google-chrome";
const timeoutMs = 60_000;
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".ico": "image/x-icon",
};
// eval を使うコードが入ったら失敗するよう、'unsafe-eval' を許可しない。読み込むホストの制限は検査の対象にしない
const csp = "script-src 'self' 'unsafe-inline' https:";

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  const file = join(root, pathname === "/" ? "index.html" : pathname);
  try {
    if (!file.startsWith(root + sep)) throw new Error("outside root");
    const body = await readFile(file);
    res.writeHead(200, {
      "content-type": types[extname(file)] ?? "application/octet-stream",
      "content-security-policy": csp,
    });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));

const profile = mkdtempSync(join(tmpdir(), "check-page-"));
const browser = spawn(
  chrome,
  ["--headless=new", "--remote-debugging-pipe", `--user-data-dir=${profile}`, "--no-first-run", "about:blank"],
  { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] },
);

const errors = [];
const pending = new Map();
let nextId = 0;
let buffer = "";
let sessionId;

function fail(message) {
  console.error(message);
  browser.kill("SIGKILL");
  process.exit(1);
}
browser.on("error", (e) => fail(`Chrome を起動できません: ${e.message}`));
browser.on("exit", (code) => fail(`Chrome が途中で終了しました (code=${code})`));
setTimeout(() => fail(["時間内に検証が終わりません", ...errors].join("\n")), timeoutMs);

function send(method, params = {}) {
  const id = ++nextId;
  browser.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
  return new Promise((done, reject) => pending.set(id, { done, reject, method }));
}

function onEvent(method, params) {
  if (method === "Runtime.exceptionThrown") {
    const { exception, text } = params.exceptionDetails;
    errors.push(`例外: ${exception?.description ?? text}`);
  } else if (method === "Runtime.consoleAPICalled" && params.type === "error") {
    errors.push(`console.error: ${params.args.map((a) => a.description ?? a.value).join(" ")}`);
  } else if (method === "Log.entryAdded" && params.entry.level === "error") {
    // 下で遮断する解析・広告の読み込み失敗は数えない
    if (!params.entry.text.includes("ERR_BLOCKED_BY_CLIENT")) {
      errors.push(`ブラウザのエラー: ${params.entry.text} ${params.entry.url ?? ""}`);
    }
  }
}

browser.stdio[4].setEncoding("utf8");
browser.stdio[4].on("data", (chunk) => {
  const messages = (buffer + chunk).split("\0");
  buffer = messages.pop();
  for (const message of messages.map((m) => JSON.parse(m))) {
    const call = pending.get(message.id);
    if (!call) onEvent(message.method, message.params);
    else if (message.error) call.reject(new Error(`${call.method}: ${message.error.message}`));
    else call.done(message.result);
  }
});

async function evaluate(expression) {
  const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, returnByValue: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}

async function waitFor(expression, label) {
  const limit = Date.now() + timeoutMs / 3;
  while (!(await evaluate(expression))) {
    if (errors.length > 0) throw new Error(`${label}の前にエラーが出ました`);
    if (Date.now() > limit) throw new Error(`${label}を確認できません`);
    await new Promise((done) => setTimeout(done, 100));
  }
}

const button = `document.querySelector("#app button")`;
const navToggler = `document.querySelector(".navbar-toggler")`;
const facesInput = `document.querySelector("#number-of-faces")`;
const trialsInput = `document.querySelector("#total-number-of-trials")`;
let failure;
try {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  ({ sessionId } = await send("Target.attachToTarget", { targetId, flatten: true }));
  for (const domain of ["Page", "Runtime", "Log", "Network"]) await send(`${domain}.enable`);
  await send("Network.setBlockedURLs", {
    urls: ["*googletagmanager.com*", "*google-analytics.com*", "*googlesyndication.com*"],
  });
  // ナビのボタンは狭い画面でだけ表示されるため、スマートフォン相当の幅にする
  await send("Emulation.setDeviceMetricsOverride", { width: 375, height: 800, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/` });

  // ボタンは Vue が描画するため、文言で Vue の起動を判定できる
  await waitFor(`document.readyState === "complete" && ${button}?.textContent.trim() === "実験開始"`, "ページの起動");
  for (const [display, expanded] of [["block", "true"], ["none", "false"]]) {
    await evaluate(`${navToggler}.click()`);
    await waitFor(
      `getComputedStyle(document.querySelector("#navbarSupportedContent")).display === "${display}" &&
        ${navToggler}.getAttribute("aria-expanded") === "${expanded}"`,
      `ナビの開閉 (aria-expanded=${expanded})`,
    );
  }
  // 入力欄と data の結び付けは render 関数に手で書いているため、画面の入力が表の行数と進み具合の最大値に反映されることを確かめる
  await evaluate(`${facesInput}.value = "8"; ${facesInput}.dispatchEvent(new Event("input", { bubbles: true }))`);
  await waitFor(`document.querySelectorAll("#app tbody tr").length === 8`, "面数の変更");
  await evaluate(`${trialsInput}.value = "50"; ${trialsInput}.dispatchEvent(new Event("input", { bubbles: true }))`);
  await waitFor(`document.querySelector('[role="progressbar"]').getAttribute("aria-valuemax") === "50"`, "回数の変更");
  await evaluate(`${button}.click()`);
  await waitFor(
    `(() => {
      const bar = document.querySelector('[role="progressbar"]');
      const max = Number(bar.getAttribute("aria-valuemax"));
      return max > 0 && Number(bar.getAttribute("aria-valuenow")) === max && ${button}.textContent.trim() === "実験開始";
    })()`,
    "実験の完了",
  );
} catch (e) {
  failure = e.message;
}

browser.removeAllListeners("exit");
const exited = new Promise((done) => browser.once("exit", done));
browser.kill();
await exited;
server.close();
rmSync(profile, { recursive: true, force: true, maxRetries: 5 });

if (failure || errors.length > 0) {
  console.error([failure, ...errors].filter(Boolean).join("\n"));
  process.exit(1);
}
console.log("ページの検証に成功しました");
process.exit(0);
