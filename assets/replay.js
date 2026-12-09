/* Diagramma del replay Skybridge, seed 7, limite 12, direzione EST.
   Le triplette descrivono le altezze delle tre colonne Z per ogni sezione X. */
(() => {
  const panel = document.querySelector("[data-csx-replay]");
  if (!panel) return;

  const shapes = {
    landing: { label: "Pianerottolo", rows: ["212", "111", "212"] },
    span:    { label: "Campata", rows: ["212", "111", "212", "111", "212"] },
    rise:    { label: "Campata in salita", rows: ["212", "111", "323", "222", "323"] },
    cap:     { label: "Testata", rows: ["212"] }
  };
  // Prefab, X minimo, Y minimo. Tutti i moduli hanno Z compresa fra −1 e 1.
  const frames = [
    ["landing", 0, 64], ["span", 3, 64], ["span", 8, 64],
    ["span", 13, 64], ["span", 18, 64], ["rise", 23, 64],
    ["rise", 28, 65], ["span", 33, 66], ["rise", 38, 66],
    ["span", 43, 67], ["rise", 48, 67], ["rise", 53, 68], ["cap", 58, 69]
  ];
  const blocks = frames.flatMap(([kind, minX, minY], module) =>
    shapes[kind].rows.flatMap((heights, dx) =>
      Array.from(heights).flatMap((height, dz) =>
        Array.from({ length: Number(height) }, (_, dy) =>
          ({ x: minX + dx, y: minY + dy, z: -1 + dz, module })))));

  panel.innerHTML = `
    <div class="csxr-stage">
      <figure class="csxr-figure">
        <canvas aria-label="Diagramma tridimensionale del ponte Skybridge">La posizione del modulo corrente è riportata nei dettagli del replay.</canvas>
        <figcaption class="csxr-legend">
          <span><i class="csxr-stone"></i>Ponte</span>
          <span><i class="csxr-current"></i>Ultima posa</span>
          <span class="csxr-socket-key"><i class="csxr-socket"></i>Connettore</span>
        </figcaption>
      </figure>
      <div class="csxr-info">
        <p class="csxr-progress"></p>
        <h3 class="csxr-name"></h3>
        <code class="csxr-id"></code>
        <dl class="csxr-values">
          <div><dt>Fase</dt><dd class="csxr-phase"></dd></div>
          <div><dt>Quota Y</dt><dd class="csxr-elevation"></dd></div>
          <div><dt>Connettori aperti</dt><dd class="csxr-open"></dd></div>
        </dl>
      </div>
    </div>
    <div class="csxr-controls">
      <button type="button" class="csxr-back" aria-label="Modulo precedente"><span aria-hidden="true">←</span></button>
      <input class="csxr-range" type="range" min="1" max="13" step="1" value="6" aria-label="Modulo del replay">
      <button type="button" class="csxr-next" aria-label="Modulo successivo"><span aria-hidden="true">→</span></button>
    </div>
    <span class="csxr-sr" role="status" aria-atomic="true"></span>
  `;
  const select = name => panel.querySelector(".csxr-" + name);
  const canvas = panel.querySelector("canvas");
  const slider = select("range");
  const back = select("back");
  const next = select("next");
  const status = select("sr");
  const ctx = canvas.getContext("2d");
  let step = Number(slider.value);

  function project(x, y, z) {
    return [0.93 * x + 0.65 * z, -0.23 * x - 0.92 * (y - 64) + 0.54 * z];
  }

  function draw() {
    if (!ctx) return;
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const visible = blocks.filter(b => b.module < step);
    const occupied = new Set(visible.map(b => [b.x, b.y, b.z].join(",")));
    const [kind, x, y] = frames[step - 1];
    const end = x + shapes[kind].rows.length;
    const corners = visible.flatMap(b => [
      project(b.x, b.y, b.z), project(b.x + 1, b.y, b.z + 1),
      project(b.x + 1, b.y + 1, b.z), project(b.x, b.y, b.z + 1)
    ]);
    const left = Math.min(...corners.map(p => p[0]));
    const right = Math.max(...corners.map(p => p[0]));
    const top = Math.min(...corners.map(p => p[1]));
    const bottom = Math.max(...corners.map(p => p[1]));
    const scale = Math.min(34, (width - 46) / (right - left), (height - 56) / (bottom - top));
    const offsetX = width / 2 - scale * (left + right) / 2;
    const offsetY = height / 2 - scale * (top + bottom) / 2 + 3;
    function point(x, y, z) {
      const [u, v] = project(x, y, z);
      return [offsetX + scale * u, offsetY + scale * v];
    }
    function line(a, b) {
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.stroke();
    }
    // Ground plane at Y=63 makes changes in elevation visible throughout the replay.
    ctx.strokeStyle = "rgba(133,157,195,0.12)";
    ctx.lineWidth = 0.7;
    const extent = Math.ceil(Math.max(width, height) / scale) + 8;
    for (let k = -extent; k <= end + extent; k += 2) {
      line(point(k, 63, -extent), point(k, 63, extent));
    }
    for (let k = -extent; k <= extent; k += 2) {
      line(point(-extent, 63, k), point(end + extent, 63, k));
    }

    function face(vertices, color) {
      ctx.beginPath();
      ctx.moveTo(...vertices[0]);
      for (let i = 1; i < vertices.length; i++) ctx.lineTo(...vertices[i]);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = "#293144";
      ctx.lineWidth = Math.max(0.35, Math.min(0.9, scale / 22));
      ctx.stroke();
    }
    const depth = b => -b.x + b.y + b.z;
    visible.sort((a, b) => depth(a) - depth(b));
    ctx.lineJoin = "round";
    for (const b of visible) {
      const { x, y, z } = b;
      const active = b.module === step - 1;
      const tint = Math.abs((x * 17 + z * 3 + y) % 4);
      const stone = ["#959db8", "#a4acc4", "#9aa4bf", "#b2b7ce"];
      if (!occupied.has([x - 1, y, z].join(","))) {
        face([point(x,y,z), point(x,y,z+1), point(x,y+1,z+1), point(x,y+1,z)], active ? "#287e78" : "#505975");
      }
      if (!occupied.has([x, y, z + 1].join(","))) {
        face([point(x,y,z+1), point(x+1,y,z+1), point(x+1,y+1,z+1), point(x,y+1,z+1)], active ? "#499f95" : "#68738f");
      }
      if (!occupied.has([x, y + 1, z].join(","))) {
        face([point(x,y+1,z), point(x+1,y+1,z), point(x+1,y+1,z+1), point(x,y+1,z+1)], active ? "#8de1cf" : stone[tint]);
      }
    }
    if (kind !== "cap") {
      const [sx, sy] = point(end - 0.5, y + (kind === "rise" ? 2 : 1), 0.5);
      const stem = Math.max(9, Math.min(scale, 19));
      ctx.strokeStyle = "#ffcf8b";
      ctx.lineWidth = 1.8;
      line([sx, sy], [sx, sy - stem]);
      ctx.fillStyle = "#ffcf8b";
      ctx.beginPath();
      ctx.arc(sx, sy - stem, 3.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function setStep(value, announce) {
    step = Math.max(1, Math.min(frames.length, value));
    const [kind, , y] = frames[step - 1];
    const name = shapes[kind].label;
    const closed = kind === "cap";
    const phase = closed ? "Chiusura" : step === 1 ? "Avvio" : "Espansione";
    const count = closed ? 0 : 1;
    const high = y + (kind === "rise" ? 2 : 1);
    slider.value = String(step);
    slider.style.setProperty("--csxr-fill", (100 * (step - 1) / (frames.length - 1)) + "%");
    slider.setAttribute("aria-valuetext", `Modulo ${step} di ${frames.length}, ${name}`);
    select("progress").textContent = `Modulo ${step} di ${frames.length}`;
    select("name").textContent = name;
    select("id").textContent = kind;
    select("phase").textContent = phase;
    select("elevation").textContent = y + " – " + high;
    select("open").textContent = String(count);
    select("socket-key").hidden = closed;
    back.disabled = step === 1;
    next.disabled = step === frames.length;
    const description = `Modulo ${step} di ${frames.length}. ${name}. ${phase}. Quota da ${y} a ${high}. Connettori aperti: ${count}.`;
    canvas.setAttribute("aria-label", description);
    if (announce) status.textContent = description;
    draw();
  }
  slider.addEventListener("input", () => setStep(Number(slider.value), false));
  back.addEventListener("click", () => setStep(step - 1, true));
  next.addEventListener("click", () => setStep(step + 1, true));
  setStep(step, false);
  if ("ResizeObserver" in window) new ResizeObserver(draw).observe(canvas);
  else window.addEventListener("resize", draw);
})();
