(function () {
  const { State, Simulation, Renderer, Input, Assets, Audio } = window.RTS;
  const canvas = document.getElementById("game");
  const state = State.createGameState();
  const renderer = new Renderer(canvas);
  const input = new Input(canvas, state, renderer);

  function bindControls() {
    const visual = document.getElementById("visualStyle");
    const preset = document.getElementById("soundPreset");
    const difficulty = document.getElementById("aiDifficulty");
    const enabled = document.getElementById("soundEnabled");
    const volume = document.getElementById("volume");
    if (!visual || !preset || !difficulty || !enabled || !volume) return;

    visual.value = state.client.visualStyle;
    preset.value = state.client.soundPreset;
    difficulty.value = state.ai.difficulty;
    enabled.checked = state.client.soundEnabled;
    volume.value = String(state.client.volume);

    visual.addEventListener("change", () => {
      state.client.visualStyle = visual.value;
      state.client.message = "图像风格: " + visual.options[visual.selectedIndex].text;
      State.queueSound(state, "select", 0.3);
    });
    preset.addEventListener("change", () => {
      state.client.soundPreset = preset.value;
      state.client.message = "音效风格: " + preset.options[preset.selectedIndex].text;
      if (Audio) Audio.unlock();
      State.queueSound(state, "select", 0.5);
    });
    difficulty.addEventListener("change", () => {
      state.ai.difficulty = difficulty.value;
      const label = difficulty.options[difficulty.selectedIndex].text;
      state.client.message = "AI难度: " + label;
      State.createAlert(state, "AI难度切换为 " + label, label === "死亡" ? "danger" : "info");
      State.queueSound(state, "warning", label === "死亡" ? 0.8 : 0.35);
    });
    enabled.addEventListener("change", () => {
      state.client.soundEnabled = enabled.checked;
      state.client.message = enabled.checked ? "声音已开启" : "声音已关闭";
      if (Audio) Audio.unlock();
      State.queueSound(state, "select", 0.4);
    });
    volume.addEventListener("input", () => {
      state.client.volume = Number(volume.value);
    });
  }

  Assets.load();
  bindControls();
  renderer.resize();
  window.addEventListener("resize", () => renderer.resize());

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.06, (now - last) / 1000);
    last = now;
    input.update(dt);
    Simulation.update(state, dt);
    if (Audio) Audio.playQueued(state);
    renderer.draw(state);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
