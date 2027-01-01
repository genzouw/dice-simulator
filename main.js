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

// 数値の入力欄 (ラベルと単位つき)。key は入力値を入れる data の項目名。
// h は短い名前で、広告などの外部スクリプトのグローバル変数と衝突しうるため、関数の中で受け取る
function renderNumberField(vm, { key, id, label, placeholder, unit }) {
  const { h, vModelText, withDirectives } = Vue;
  const input = h("input", {
    id,
    type: "number",
    min: "1",
    step: "1",
    placeholder,
    class: "form-control",
    style: { textAlign: "right" },
    disabled: vm.isRunning,
    "onUpdate:modelValue": (value) => (vm[key] = value),
  });

  return h("div", { class: "form-group col-sm-6" }, [
    h("label", { for: id }, label),
    h("div", { class: "input-group" }, [
      // テンプレートの v-model に当たる
      withDirectives(input, [[vModelText, vm[key]]]),
      h("div", { class: "input-group-append" }, [h("span", { class: "input-group-text" }, unit)]),
    ]),
  ]);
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
  // テンプレートで書くとブラウザでのコンパイルに eval が要るため、render 関数で書く
  render() {
    const { h } = Vue;
    const trials = this.cumulativeNumberOfTrials();
    const maxCount = Math.max(1, ...this.dice.slice(0, this.faceCount));

    return [
      h("h2", null, "さいころをころがしてみよう！"),
      h("hr"),

      h("h3", null, "実験の準備"),
      h("div", { class: "row" }, [
        h("div", { class: "col-sm-12 mb-3" }, [
          h("div", { class: "form-row" }, [
            renderNumberField(this, {
              key: "numberOfFaces",
              id: "number-of-faces",
              label: "さいころの面数",
              placeholder: "面のかず",
              unit: "面",
            }),
            renderNumberField(this, {
              key: "totalNumberOfTrials",
              id: "total-number-of-trials",
              label: "さいころをふる回数",
              placeholder: "さいころをふる回数",
              unit: "回",
            }),
          ]),
        ]),
      ]),
      this.errorMessage ? h("div", { class: "alert alert-danger text-center", role: "alert" }, this.errorMessage) : null,
      h("div", { class: "row justify-content-center" }, [
        h("div", { class: "col-auto" }, [
          h(
            "button",
            { class: "btn btn-primary", disabled: this.isRunning, onClick: this.execute },
            this.isRunning ? `実験中 ( ${trials} / ${this.totalNumberOfTrials} )` : "実験開始",
          ),
        ]),
      ]),
      h("hr"),

      h("h3", null, "実験の結果"),
      h("div", { class: "row mb-3" }, [
        h("div", { class: "col-sm-12" }, [
          h("div", { class: "progress" }, [
            h("div", {
              class: "progress-bar bg-info",
              style: { transition: "none", width: `${(100 * trials) / this.totalNumberOfTrials}%` },
              role: "progressbar",
              "aria-label": "実験の進み具合",
              "aria-valuenow": trials,
              "aria-valuemin": "0",
              "aria-valuemax": this.totalNumberOfTrials,
            }),
          ]),
        ]),
      ]),
      h("div", { class: "row" }, [
        h("div", { class: "col-sm-12" }, [
          h("table", { class: "table table-striped table-bordered table-condensed" }, [
            h("colgroup", null, [h("col"), h("col", { style: { width: "10%" } }), h("col", { style: { width: "70%" } })]),
            h("thead", null, [
              h(
                "tr",
                null,
                ["目のかず", "回", ""].map((title) => h("th", { style: { textAlign: "center" } }, title)),
              ),
            ]),
            h(
              "tbody",
              null,
              Array.from({ length: this.faceCount }, (_, index) => {
                const face = index + 1;
                const count = this.dice[index] || 0;
                return h("tr", { key: face }, [
                  h("td", null, [`${face} `, h("span", { "aria-hidden": "true" }, "●".repeat(face))]),
                  h("td", { style: { textAlign: "right" } }, count),
                  h("td", null, [
                    h(
                      "div",
                      { style: { float: "left", backgroundColor: "#44c", width: `${(100 * count) / maxCount}%` } },
                      "\u00a0",
                    ),
                  ]),
                ]);
              }),
            ),
          ]),
        ]),
      ]),
    ];
  },
}).mount("#app");
