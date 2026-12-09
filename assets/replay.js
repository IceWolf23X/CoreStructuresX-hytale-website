(() => {
  const panel = document.querySelector("[data-csx-replay]");
  if (!panel) return;

  const names = {
    artery_cross: "Crocevia laterale",
    branch_alcove_north: "Alcova nord", branch_alcove_south: "Alcova sud",
    branch_passage_north: "Passaggio nord", branch_passage_south: "Passaggio sud",
    bulkhead: "Paratia", chicane_right: "Doppia curva a destra", chicane_left: "Doppia curva a sinistra",
    deep_balcony: "Balconata", deep_chapterhouse: "Sala capitolare", deep_court: "Corte interna",
    deep_dogleg: "Corridoio a gomito", deep_sanctum: "Santuario", deep_stair: "Scalinata", deep_viaduct: "Viadotto",
    escape_ramp_down: "Rampa discendente", escape_ramp_up: "Rampa ascendente",
    elbow_left: "Gomito a sinistra", elbow_right: "Gomito a destra",
    gatehouse: "Corpo di guardia", guard_cell: "Stanza di guardia", hall: "Salone",
    junction_t_north: "Incrocio a T", junction_t_south: "Incrocio a T", junction_x: "Incrocio della dorsale",
    long_gallery_left: "Galleria lunga a sinistra",
    long_gallery_right: "Galleria lunga a destra", lower_crypt: "Cripta inferiore",
    main_elbow_left: "Curva a sinistra della dorsale", main_elbow_right: "Curva a destra della dorsale",
    offset_gallery_left: "Galleria sfalsata a sinistra",
    offset_gallery_right: "Galleria sfalsata a destra", overpass: "Cavalcavia",
    reliquary: "Reliquiario",
    return_toward_parent_left: "Curva di rientro a sinistra", return_toward_parent_right: "Curva di rientro a destra",
    return_up: "Risalita", return_down: "Scala di rientro", side_ascent: "Scala laterale", side_fork: "Bivio laterale",
    side_barracks: "Caserma", side_cloister: "Chiostro", side_portico: "Portico",
    side_processional: "Galleria processionale", side_watch_hall: "Sala di vedetta",
    stair_down: "Scala in discesa", stair_up: "Scala in salita", upper_gallery: "Galleria superiore",
    tight_turn_left: "Curva stretta a sinistra", tight_turn_right: "Curva stretta a destra",
    transept: "Transetto", vault: "Sala a volta", wing_ambulatory: "Deambulatorio", wing_colonnade: "Colonnato",
    wing_corner: "Galleria a gomito", wing_cross: "Crocevia ottagonale", wing_crypt: "Cripta a nicchie",
    wing_dais: "Sala della tribuna", wing_oratory: "Oratorio", wing_scriptorium: "Scriptorium",
    wing_stair: "Scala dell’ala laterale"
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
    const zoom = panel.querySelector(".replay-zoom");
    const startButton = panel.querySelector(".replay-start");
    const jump = panel.querySelector(".replay-junction");
    const spineButton = panel.querySelector(".replay-spine");
    const viewButtons = panel.querySelectorAll("[data-view]");
    const status = panel.querySelector('[role="status"]');
    const onMainRoute = [];
    const junctions = [];
    const opposite = {EAST: "WEST", WEST: "EAST", NORTH: "SOUTH", SOUTH: "NORTH"};
    const directions = {EAST: "est", WEST: "ovest", NORTH: "nord", SOUTH: "sud", UP: "l’alto", DOWN: "il basso"};
    const list = new Intl.ListFormat("it");
    const rootDoors = new Set(steps[0].children.map(socket => socket.facing));
    const firstRooms = steps.filter(step => step.parent === 0 && !step.closing);
    const fourArms = firstRooms.length === 4 && Object.keys(opposite).every(face => rootDoors.has(face));
    const armsStep = firstRooms.at(-1)?.index;
    startButton.hidden = !fourArms;
    const arrival = [];
    for (const step of steps) {
      const exits = steps[step.parent]?.children;
      const heading = exits?.find(socket => socket.id === step.consumed)?.facing;
      arrival.push(heading);
      // Labyrinth lists the continuation of its main route first.
      const main = !exits || (onMainRoute[step.parent] && exits[0].id === step.consumed);
      onMainRoute.push(main);
      if (main || step.children.length !== 3) continue;
      const sides = new Set([opposite[heading], ...step.children.map(socket => socket.facing)]);
      if (Object.keys(opposite).every(face => sides.has(face))) junctions.push(step.index);
    }
    const built = new Set(steps.filter(step => !step.closing).map(step => step.consumed));
    const straight = steps.filter(step => onMainRoute[step.index] && step.children.length
      && arrival[step.index] === step.children[0].facing && built.has(step.children[0].id));
    const spine = ["WEST", "NORTH", "SOUTH"].map(face => straight.find(step => arrival[step.index] === face)).find(Boolean);
    if (spine) {
      spineButton.hidden = false;
      spineButton.textContent = `Dorsale verso ${directions[arrival[spine.index]]}`;
      spineButton.setAttribute("aria-label", `${spineButton.textContent}, vai al modulo ${spine.index + 1}`);
    }

    let mode = "iso";
    let at = 0;
    let timer = null;
    range.max = String(steps.length);

    function nextCrossing() {
      return junctions.find(index => index > at) ?? junctions[0];
    }

    function showStep(index, announce = false) {
      at = index;
      const step = steps[at];
      const name = at === 0 && fourArms ? "Ingresso a croce" : names[step.prefab] || step.prefab.replaceAll("_", " ");
      const progress = `Modulo ${at + 1} di ${steps.length}`;
      const phase = step.closing ? "Chiusura" : at === 0 ? "Avvio" : "Espansione";
      const from = opposite[arrival[at]];
      const entrance = from ? `Ingresso da ${directions[from]}. ` : "";
      const exits = step.children.map(socket => directions[socket.facing]
        + (socket.position[1] === step.entrance[1] ? "" : ` a Y ${socket.position[1]}`));
      const ending = step.group === "caps" ? "La paratia sigilla il passaggio." : "Questo modulo termina il percorso.";
      const doors = entrance + (exits.length ? `${exits.length === 1 ? "Uscita" : "Uscite"} verso ${list.format(exits)}.` : ending);
      panel.querySelector(".replay-progress").textContent = progress;
      panel.querySelector(".replay-name").textContent = name;
      panel.querySelector(".replay-prefab").textContent = step.prefab;
      panel.querySelector(".replay-doors").textContent = doors;
      panel.querySelector('[data-field="phase"]').textContent = phase;
      panel.querySelector('[data-field="route"]').textContent = at === 0 ? "Origine comune" : onMainRoute[at] ? "Principale" : "Laterale";
      panel.querySelector('[data-field="height"]').textContent = `Y ${step.entrance[1]}`;
      panel.querySelector('[data-field="open"]').textContent = String(step.open);
      range.value = String(at + 1);
      range.style.setProperty("--fill", `${100 * at / (steps.length - 1)}%`);
      range.setAttribute("aria-valuetext", `${progress}, ${name}`);
      prev.disabled = at === 0;
      next.disabled = at === steps.length - 1;
      zoom.hidden = at === 0;
      if (fourArms) {
        startButton.textContent = at === 0 ? "Segui i quattro bracci" : "Ingresso a croce";
        startButton.setAttribute("aria-label", `${startButton.textContent}, vai al modulo ${at === 0 ? armsStep + 1 : 1}`);
      }
      jump.hidden = !junctions.length;
      jump.disabled = junctions.length === 1 && at === junctions[0];
      if (junctions.length) jump.setAttribute("aria-label", `Incrocio laterale, vai al modulo ${nextCrossing() + 1}`);
      spineButton.disabled = at === spine?.index;
      const description = `${progress}. ${name}. ${phase}. ${doors} Ingresso a quota ${step.entrance[1]}. Uscite aperte nel dungeon: ${step.open}.`;
      player.dataset.projection = mode;
      canvas.setAttribute("aria-label", `${mode === "iso" ? "Sezione isometrica, nord in alto a destra" : "Pianta XZ, nord in alto"}. ${description}`);
      if (announce) status.textContent = description;
      view.draw(at, mode, zoom.getAttribute("aria-pressed") === "true");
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
    startButton.addEventListener("click", () => selectStep(at === 0 ? armsStep : 0, true));
    jump.addEventListener("click", () => selectStep(nextCrossing(), true));
    if (spine) spineButton.addEventListener("click", () => selectStep(spine.index, true));
    range.addEventListener("input", () => selectStep(Number(range.value) - 1, false));
    zoom.addEventListener("click", () => {
      zoom.setAttribute("aria-pressed", String(zoom.getAttribute("aria-pressed") !== "true"));
      showStep(at);
    });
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
      showStep(0);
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
