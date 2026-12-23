import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createContext, runInContext } from "node:vm";

// main.js はブラウザ向けの素のスクリプトのため、Vue と DOM を差し替えて読み込む
function load() {
  let options;
  const context = createContext({
    Vue: { createApp: (o) => ((options = o), { mount() {} }) },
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

test("入力途中の不正な面数では、表の行数を 0 にする", () => {
  for (const numberOfFaces of ["", -1, 1.5]) {
    assert.equal(options.computed.faceCount.call({ numberOfFaces }), 0);
  }
  assert.equal(options.computed.faceCount.call({ numberOfFaces: 6 }), 6);
});
