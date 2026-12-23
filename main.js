// ナビゲーションの開閉。見た目の切り替えは Bootstrap の CSS (.collapse.show) に任せる。
document.querySelectorAll('[data-toggle="collapse"]').forEach((button) => {
  button.addEventListener("click", () => {
    const target = document.querySelector(button.dataset.target);
    button.setAttribute("aria-expanded", target.classList.toggle("show"));
  });
});

const { createApp } = Vue;

createApp({
  el: "#app",
  data() {
    return {
      numberOfFaces: 6,
      totalNumberOfTrials: 100,
      dice: [],
      isRunning: false,
      speed: 1,
    };
  },
  methods: {
    execute: function () {
      this.dice = Array(parseInt(this.numberOfFaces)).fill(0);

      this.isRunning = true;

      let timer = setInterval(() => {
        if (this.cumulativeNumberOfTrials() >= this.totalNumberOfTrials) {
          clearInterval(timer);
          this.isRunning = false;
          return;
        }

        this.dice[parseInt(Math.random() * this.dice.length)]++;

        app.$forceUpdate();
      }, this.speed);
    },
    cumulativeNumberOfTrials: function () {
      return this.dice.reduce((s, i) => {
        return s + i;
      }, 0);
    },
  },
}).mount("#app");
