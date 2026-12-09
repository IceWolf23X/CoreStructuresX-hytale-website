(() => {
  const panel = document.querySelector("[data-csx-replay]");
  if (!panel) return;

  const names = {
    branch_alcove_north: "Alcova nord", branch_alcove_south: "Alcova sud",
    branch_passage_north: "Passaggio nord", branch_passage_south: "Passaggio sud",
    bulkhead: "Paratia", chicane_right: "Doppia curva a destra",
    elbow_left: "Gomito a sinistra", elbow_right: "Gomito a destra",
    gatehouse: "Corpo di guardia", guard_cell: "Stanza di guardia",
    junction_t_north: "Incrocio a T", long_gallery_left: "Galleria lunga a sinistra",
    long_gallery_right: "Galleria lunga a destra", lower_crypt: "Cripta inferiore",
    main_elbow_left: "Curva della via principale", offset_gallery_left: "Galleria sfalsata a sinistra",
    offset_gallery_right: "Galleria sfalsata a destra", overpass: "Cavalcavia",
    reliquary: "Reliquiario", resume_east_from_north: "Rientro verso est",
    return_toward_parent_left: "Curva di rientro a sinistra", return_toward_parent_right: "Curva di rientro a destra",
    return_up: "Risalita", side_ascent: "Scala laterale", side_fork: "Bivio laterale",
    stair_down: "Scala in discesa", transept: "Transetto", vault: "Sala a volta"
  };

  function init(replay, geometry) {
    const {steps} = replay;
    const player = panel.querySelector(".replay-player");
    const poster = panel.querySelector(".replay-poster");
    const canvas = panel.querySelector("canvas");
    const view = window.LabyrinthView.create(canvas, replay, geometry);
    const range = panel.querySelector(".replay-range");
    const prev = panel.querySelector(".replay-prev");
    const next = panel.querySelector(".replay-next");
    const play = panel.querySelector(".replay-play");
    const viewButtons = panel.querySelectorAll("[data-view]");
    const status = panel.querySelector('[role="status"]');
    const onMainRoute = [];
    for (const step of steps) {
      // The pack's first exit continues the main route. Every other exit starts a side branch.
      onMainRoute.push(step.parent < 0 || (onMainRoute[step.parent] && steps[step.parent].children[0].id === step.consumed));
    }

    let mode = "iso";
    let at = 0;
    let timer = null;
    range.max = String(steps.length);

    function showStep(index, announce = false) {
      at = index;
      const step = steps[at];
      const name = names[step.prefab] || step.prefab.replaceAll("_", " ");
      const progress = `Modulo ${at + 1} di ${steps.length}`;
      const phase = step.closing ? "Chiusura" : at === 0 ? "Avvio" : "Espansione";
      panel.querySelector(".replay-progress").textContent = progress;
      panel.querySelector(".replay-name").textContent = name;
      panel.querySelector(".replay-prefab").textContent = step.prefab;
      panel.querySelector('[data-field="phase"]').textContent = phase;
      panel.querySelector('[data-field="route"]').textContent = onMainRoute[at] ? "Principale" : "Laterale";
      panel.querySelector('[data-field="height"]').textContent = `Y ${step.entrance[1]}`;
      panel.querySelector('[data-field="open"]').textContent = String(step.open);
      range.value = String(at + 1);
      range.style.setProperty("--fill", `${100 * at / (steps.length - 1)}%`);
      range.setAttribute("aria-valuetext", `${progress}, ${name}`);
      prev.disabled = at === 0;
      next.disabled = at === steps.length - 1;
      const description = `${progress}. ${name}. ${phase}. Ingresso a quota ${step.entrance[1]}. Uscite aperte: ${step.open}.`;
      canvas.setAttribute("aria-label", `${mode === "iso" ? "Sezione isometrica" : "Pianta XZ"}. ${description}`);
      if (announce) status.textContent = description;
      view.draw(at, mode);
    }

    function updatePlayButton() {
      const label = timer !== null ? "Pausa" : at === steps.length - 1 ? "Rivedi" : "Riproduci";
      play.querySelector(".replay-play-label").textContent = label;
      play.classList.toggle("is-playing", timer !== null);
      play.setAttribute("aria-label", label + " replay");
    }

    function pause() {
      clearInterval(timer);
      timer = null;
      updatePlayButton();
    }

    function selectStep(index, announce) {
      pause();
      showStep(index, announce);
      updatePlayButton();
    }
    prev.addEventListener("click", () => selectStep(at - 1, true));
    next.addEventListener("click", () => selectStep(at + 1, true));
    range.addEventListener("input", () => selectStep(Number(range.value) - 1, false));
    play.addEventListener("click", () => {
      if (timer !== null) { pause(); return; }
      if (at === steps.length - 1) showStep(0);
      timer = setInterval(() => {
        const last = at + 1 === steps.length - 1;
        showStep(at + 1, last);
        if (last) pause();
      }, 750);
      updatePlayButton();
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
    viewButtons.forEach(button => button.addEventListener("click", () => {
      mode = button.dataset.view;
      viewButtons.forEach(item => item.setAttribute("aria-pressed", String(item === button)));
      showStep(at);
    }));

    player.hidden = false;
    try {
      // Start on the second overpass so the first frame already shows branching and two elevations.
      const preview = steps.findIndex((step, index) => index > 1 && step.prefab === "overpass");
      showStep(Math.max(0, preview));
      updatePlayButton();
      poster.hidden = true;
    } catch (error) {
      player.hidden = true;
      throw error;
    }
  }

  async function load(name) {
    const response = await fetch(new URL(`assets/${name}.json`, document.baseURI));
    if (!response.ok) throw new Error(`Replay asset ${response.status}`);
    return response.json();
  }

  Promise.all([load("labyrinth-replay"), load("labyrinth-geometry")])
    .then(([replay, geometry]) => init(replay, geometry))
    .catch(() => { panel.querySelector('[role="status"]').textContent = "È disponibile la pianta completa del dungeon."; });
})();
