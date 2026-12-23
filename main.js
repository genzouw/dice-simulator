// ナビゲーションの開閉。見た目の切り替えは Bootstrap の CSS (.collapse.show) に任せる。
document.querySelectorAll('[data-toggle="collapse"]').forEach((button) => {
  button.addEventListener("click", () => {
    const target = document.querySelector(button.dataset.target);
    button.setAttribute("aria-expanded", target.classList.toggle("show"));
  });
});

// 1 以上の整数ならその数値を、それ以外 (空欄・0・負の値・小数) は null を返す
function parsePositiveInteger(value) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 ? number : null;
}

// さいころを 1 回ふる。
// parseInt は指数表記の文字列 ("9e-7" など) を誤って解釈するため、Math.floor で添字を求める
function rollDice(dice, random = Math.random) {
  dice[Math.floor(random() * dice.length)]++;
}

const { createApp } = Vue;

createApp({
  data() {
    return {
      numberOfFaces: 6,
      totalNumberOfTrials: 100,
      dice: [],
      isRunning: false,
      speed: 1,
      errorMessage: "",
    };
  },
  computed: {
    // 表の行数。入力途中の不正な値で描画が例外にならないよう 0 にする
    faceCount: function () {
      return parsePositiveInteger(this.numberOfFaces) ?? 0;
    },
  },
  methods: {
    execute: function () {
      const faces = parsePositiveInteger(this.numberOfFaces);
      if (faces === null || parsePositiveInteger(this.totalNumberOfTrials) === null) {
        this.errorMessage = "面数と回数には 1 以上の整数を入力してください。";
        return;
      }
      this.errorMessage = "";
      this.dice = Array(faces).fill(0);

      this.isRunning = true;

      let timer = setInterval(() => {
        if (this.cumulativeNumberOfTrials() >= this.totalNumberOfTrials) {
          clearInterval(timer);
          this.isRunning = false;
          return;
        }

        rollDice(this.dice);
      }, this.speed);
    },
    cumulativeNumberOfTrials: function () {
      return this.dice.reduce((s, i) => {
        return s + i;
      }, 0);
    },
  },
}).mount("#app");
