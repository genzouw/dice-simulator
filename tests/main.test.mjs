import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createContext, runInContext } from "node:vm";

// main.js はブラウザ向けの素のスクリプトのため、Vue と DOM を差し替えて読み込む
function load() {
  let options;
  const context = createContext({
    Vue: {
      createApp: (o) => ((options = o), { mount() {} }),
      // 描画結果を調べられるよう、渡された値をそのまま木にする
      h: (type, props, children) => ({ type, props, children }),
      withDirectives: (vnode) => vnode,
    },
    document: { querySelectorAll: () => [] },
  });
  runInContext(readFileSync(new URL("../main.js", import.meta.url), "utf8"), context);
  return { context, options };
}

const { context, options } = load();

function roll(faces, value) {
  const dice = Array(faces).fill(0);
  context.rollDice(dice, () => value);
  return dice;
}

// render 関数が返した木から、指定した種類の要素をすべて集める
function findAll(node, type) {
  if (Array.isArray(node)) return node.flatMap((child) => findAll(child, type));
  if (node === null || typeof node !== "object") return [];
  return [...(node.type === type ? [node] : []), ...findAll(node.children, type)];
}

test("乱数が指数表記になるほど小さくても、添字は 0 になる", () => {
  assert.deepEqual(roll(6, 1.5e-7), [1, 0, 0, 0, 0, 0]);
});

test("乱数が 1 に近いときは、最後の目になる", () => {
  assert.deepEqual(roll(6, 0.9999999999999999), [0, 0, 0, 0, 0, 1]);
});

test("1 以上の整数だけを受け付ける", () => {
  assert.equal(context.parsePositiveInteger(1), 1);
  assert.equal(context.parsePositiveInteger("6"), 6);
  for (const value of ["", 0, -1, 1.5, "abc"]) {
    assert.equal(context.parsePositiveInteger(value), null, `入力: ${JSON.stringify(value)}`);
  }
});

test("面数か回数が不正なら、理由を表示して実験を始めない", () => {
  for (const [numberOfFaces, totalNumberOfTrials] of [[0, 50], ["", 50], [-1, 50], [6, 0], [6, ""], [6, -1]]) {
    const state = { ...options.data(), numberOfFaces, totalNumberOfTrials };
    options.methods.execute.call(state);
    const label = `面数 ${JSON.stringify(numberOfFaces)} / 回数 ${JSON.stringify(totalNumberOfTrials)}`;
    assert.notEqual(state.errorMessage, "", label);
    assert.equal(state.isRunning, false, label);
    assert.equal(state.dice.length, 0, label);
  }
});

test("正しい入力なら、回数分だけふって実験を終える", () => {
  const { context, options } = load();
  let tick;
  let stopped = false;
  context.setInterval = (fn) => ((tick = fn), 1);
  context.clearInterval = () => (stopped = true);
  // parseInt では添字を誤る、指数表記になる値に固定する
  runInContext("Math.random = () => 1.5e-7", context);

  const state = { ...options.data(), numberOfFaces: 6, totalNumberOfTrials: 3 };
  state.cumulativeNumberOfTrials = options.methods.cumulativeNumberOfTrials;
  options.methods.execute.call(state);
  for (let i = 0; i < 10 && !stopped; i++) tick();

  assert.equal(stopped, true);
  assert.equal(state.isRunning, false);
  // vm 内で作った配列は realm が異なるため、展開してから比べる
  assert.deepEqual([...state.dice], [3, 0, 0, 0, 0, 0]);
});

test("入力途中の不正な面数では、表の行数を 0 にする", () => {
  for (const numberOfFaces of ["", -1, 1.5]) {
    assert.equal(options.computed.faceCount.call({ numberOfFaces }), 0);
  }
  assert.equal(options.computed.faceCount.call({ numberOfFaces: 6 }), 6);
});

// タイマーは回数の入力値を毎回読むため、実行中に書き換えられないことを保証する
test("実行中だけ、面数と回数の入力欄を無効にする", () => {
  for (const isRunning of [true, false]) {
    const state = { ...options.data(), isRunning, faceCount: 6, cumulativeNumberOfTrials: () => 0 };
    const inputs = findAll(options.render.call(state), "input");
    const disabled = Object.fromEntries(inputs.map(({ props }) => [props.id, props.disabled]));
    assert.deepEqual(disabled, { "number-of-faces": isRunning, "total-number-of-trials": isRunning });
  }
});
