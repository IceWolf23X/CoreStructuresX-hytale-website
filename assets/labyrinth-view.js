/* Native prefab vertices use block boundaries. Unit-cell rotations have a different pivot. */
(() => {
  "use strict";

  const turns = {NONE: 0, CLOCKWISE_90: 1, CLOCKWISE_180: 2, COUNTERCLOCKWISE_90: 3};
  const faces = {EAST: [1, 0, 0], WEST: [-1, 0, 0], SOUTH: [0, 0, 1], NORTH: [0, 0, -1],
    UP: [0, 1, 0], DOWN: [0, -1, 0]};
  const sinYaw = 0.48;
  const cosYaw = Math.sqrt(1 - sinYaw * sinYaw);
  const sinPitch = 0.56;
  const cosPitch = Math.sqrt(1 - sinPitch * sinPitch);

  function project(x, y, z, plan) {
    if (plan) return [x, z, y];
    const front = sinYaw * x + cosYaw * z;
    return [cosYaw * x - sinYaw * z, sinPitch * front - cosPitch * y, cosPitch * front + sinPitch * y];
  }

  function vertex(x, y, z, size, rotation) {
    switch (rotation) {
      case 0: return [x, y, z];
      case 1: return [size[2] - z, y, x];
      case 2: return [size[0] - x, y, size[2] - z];
      case 3: return [z, y, size[0] - x];
      default: throw new Error("Unknown prefab rotation");
    }
  }

  function rotatedNormal(normal, rotation) {
    const horizontal = [1, 3, -1, -3];
    return Math.abs(normal) === 2 ? normal : horizontal[(horizontal.indexOf(normal) + rotation) % 4];
  }

  function mesh(template, rotation, plan) {
    const result = [];
    for (const [kind, localNormal, x0, y0, z0, x1, y1, z1] of template.quads) {
      const normal = rotatedNormal(localNormal, rotation);
      if (plan ? normal !== 2 : normal < 0) continue;
      const axis = Math.abs(localNormal);
      const points = [
        [x0, y0, z0],
        axis === 1 ? [x0, y1, z0] : [x1, y0, z0],
        axis === 3 ? [x0, y1, z0] : [x0, y0, z1],
      ].map(p => vertex(...p, template.size, rotation));
      const [p, a, b] = points.map(v => project(...v, plan));
      const du = a.map((n, i) => n - p[i]);
      const dv = b.map((n, i) => n - p[i]);
      result.push({p, du, dv, kind, normal, width: axis === 1 ? y1 - y0 : x1 - x0,
        height: axis === 3 ? y1 - y0 : z1 - z0, startU: axis === 1 ? y0 : x0,
        startV: axis === 3 ? y0 : z0, points});
    }
    return result;
  }

  function prepare(replay, atlas, plan) {
    const cache = new Map(), open = new Map();
    const [ox, oy, oz] = replay.origin;
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity, floor = Infinity;
    return replay.steps.map(step => {
      const key = step.prefab + "/" + step.rotation;
      if (!cache.has(key)) {
        const template = atlas.templates[step.prefab];
        if (!template || !Object.hasOwn(turns, step.rotation)) throw new Error("Missing replay geometry: " + key);
        cache.set(key, mesh(template, turns[step.rotation], plan));
      }
      const quads = cache.get(key);
      const [x, y, z] = step.pasteMin;
      const pos = [x - ox, y - oy, z - oz];
      const origin = project(...pos, plan);
      let nearLeft = Infinity, nearRight = -Infinity, nearTop = Infinity, nearBottom = -Infinity;
      for (const q of quads) {
        const u = origin[0] + q.p[0], v = origin[1] + q.p[1];
        nearLeft = Math.min(nearLeft, u + Math.min(0, q.du[0]) + Math.min(0, q.dv[0]));
        nearRight = Math.max(nearRight, u + Math.max(0, q.du[0]) + Math.max(0, q.dv[0]));
        nearTop = Math.min(nearTop, v + Math.min(0, q.du[1]) + Math.min(0, q.dv[1]));
        nearBottom = Math.max(nearBottom, v + Math.max(0, q.du[1]) + Math.max(0, q.dv[1]));
        for (const vtx of q.points) floor = Math.min(floor, pos[1] + vtx[1]);
      }
      left = Math.min(left, nearLeft); right = Math.max(right, nearRight);
      top = Math.min(top, nearTop); bottom = Math.max(bottom, nearBottom);
      open.delete(step.consumed);
      for (const socket of step.children) open.set(socket.id, socket);
      const local = {left: Math.max(left, nearLeft - 16), right: Math.min(right, nearRight + 16),
        top: Math.max(top, nearTop - 12), bottom: Math.min(bottom, nearBottom + 12), floor};
      return {quads, origin, pos, extents: {left, top, right, bottom, floor}, local, sockets: Array.from(open.values())};
    });
  }

  // Consistent lighting on the entire model; highlight hue is independent of prefab orientation.
  function material(current, wall, normal, variation) {
    let c;
    if (current) {
      c = normal === 2 ? (wall ? [170, 239, 209] : [94, 195, 164])
        : normal === 1 ? [81, 152, 136] : [55, 121, 112];
    } else {
      c = normal === 2 ? (wall ? [176, 191, 207] : [124, 145, 169])
        : normal === 1 ? [108, 128, 153] : [77, 99, 125];
    }
    const colors = [];
    for (let shade = -22; shade <= 10; shade++) {
      colors.push(c.map(value => Math.max(0, Math.min(255, value + shade + variation))));
    }
    return colors;
  }

  const palettes = new Map();
  function palette(current, q, index) {
    const variation = current ? 0 : (index * 7 % 11) - 5;
    const key = [current, q.kind, q.normal, variation].join("/");
    if (!palettes.has(key)) palettes.set(key, material(current, q.kind, q.normal, variation));
    return palettes.get(key);
  }

  function raster(pixels, depths, w, h, tile, node, scale, tx, ty, colors) {
    const x = (tile.p[0] + node.origin[0]) * scale + tx;
    const y = (tile.p[1] + node.origin[1]) * scale + ty;
    const z = tile.p[2] + node.origin[2];
    const ax = tile.du[0] * scale, ay = tile.du[1] * scale;
    const bx = tile.dv[0] * scale, by = tile.dv[1] * scale;
    const det = ax * by - ay * bx;
    if (Math.abs(det) < 1e-8) return;
    const minX = Math.max(0, Math.floor(x + Math.min(ax, 0) + Math.min(bx, 0)));
    const minY = Math.max(0, Math.floor(y + Math.min(ay, 0) + Math.min(by, 0)));
    const maxX = Math.min(w, Math.ceil(x + Math.max(ax, 0) + Math.max(bx, 0)));
    const maxY = Math.min(h, Math.ceil(y + Math.max(ay, 0) + Math.max(by, 0)));
    const ux = by / det, vx = -ay / det, uy = -bx / det, vy = ax / det;
    const grid = scale >= 4 && tile.normal === 2;
    const seam = Math.min(0.13, 0.7 / scale);
    for (let py = minY; py < maxY; py++) {
      const dx = minX + 0.5 - x, dy = py + 0.5 - y;
      let u = ux * dx + uy * dy, v = vx * dx + vy * dy;
      for (let px = minX, i = py * w + minX; px < maxX; px++, i++, u += ux, v += vx) {
        if (u < -1e-8 || u >= 1 + 1e-8 || v < -1e-8 || v >= 1 + 1e-8) continue;
        const depth = z + u * tile.du[2] + v * tile.dv[2];
        if (depth < depths[i]) continue;
        depths[i] = depth;
        let shade = 0;
        if (grid) {
          const s = tile.startU + u * tile.width, t = tile.startV + v * tile.height;
          const si = Math.floor(s), ti = Math.floor(t);
          shade = ((si * 31 + ti * 13 + si * ti * 3) & 7) - 3;
          if (s - si < seam || t - ti < seam) shade -= 13;
        }
        const color = colors[shade + 22], off = i * 4;
        pixels[off] = color[0]; pixels[off + 1] = color[1]; pixels[off + 2] = color[2]; pixels[off + 3] = 255;
      }
    }
  }

  function backdrop(ctx, width, height, cam, plan) {
    const {scale, tx, ty, floor} = cam;
    const haze = ctx.createRadialGradient(width * 0.54, height * 0.42, 0, width * 0.5, height * 0.52, width * 0.72);
    haze.addColorStop(0, "#263447"); haze.addColorStop(0.65, "#172333"); haze.addColorStop(1, "#101926");
    ctx.fillStyle = haze; ctx.fillRect(0, 0, width, height);

    function groundPoint(x, z) {
      const [u, v] = project(x, floor, z, plan);
      return [u * scale + tx, v * scale + ty];
    }
    function unproject(x, y) {
      const u = (x - tx) / scale, v = (y - ty) / scale;
      if (plan) return [u, v];
      const front = (v + cosPitch * floor) / sinPitch;
      return [cosYaw * u + sinYaw * front, -sinYaw * u + cosYaw * front];
    }
    const corners = [[0, 0], [width, 0], [width, height], [0, height]].map(p => unproject(...p));
    const xs = corners.map(p => p[0]), zs = corners.map(p => p[1]);
    const spacing = 2 ** Math.ceil(Math.log2(18 / scale));
    const x1 = Math.min(...xs), x2 = Math.max(...xs), z1 = Math.min(...zs), z2 = Math.max(...zs);
    ctx.strokeStyle = "rgba(161,187,209,0.10)"; ctx.lineWidth = 0.7; ctx.beginPath();
    for (let x = Math.ceil(x1 / spacing) * spacing; x <= x2; x += spacing) {
      ctx.moveTo(...groundPoint(x, z1)); ctx.lineTo(...groundPoint(x, z2));
    }
    for (let z = Math.ceil(z1 / spacing) * spacing; z <= z2; z += spacing) {
      ctx.moveTo(...groundPoint(x1, z)); ctx.lineTo(...groundPoint(x2, z));
    }
    ctx.stroke();
  }

  function shadows(ctx, nodes, index, cam) {
    ctx.beginPath();
    for (let i = 0; i <= index; i++) {
      const node = nodes[i];
      for (const q of node.quads) {
        if (q.normal !== 2) continue;
        const p = q.points.map(point => {
          const lift = node.pos[1] + point[1] - cam.floor;
          const [u, v] = project(node.pos[0] + point[0] + lift * 0.32, cam.floor,
            node.pos[2] + point[2] + lift * 0.18, false);
          return [u * cam.scale + cam.tx, v * cam.scale + cam.ty];
        });
        ctx.moveTo(...p[0]); ctx.lineTo(...p[1]); ctx.lineTo(p[1][0] + p[2][0] - p[0][0], p[1][1] + p[2][1] - p[0][1]);
        ctx.lineTo(...p[2]); ctx.closePath();
      }
    }
    ctx.fillStyle = "rgba(4,11,18,0.38)"; ctx.fill();
  }

  function markers(ctx, sockets, replayOrigin, cam, plan, labelDoors) {
    const radius = Math.max(2.6, Math.min(5.5, cam.scale * 0.4));
    for (const socket of sockets) {
      const p = socket.position, d = faces[socket.facing];
      const [u, v] = project(p[0] - replayOrigin[0] + 0.5 + 0.55 * d[0],
        p[1] - replayOrigin[1] + 1.15 + 0.55 * d[1], p[2] - replayOrigin[2] + 0.5 + 0.55 * d[2], plan);
      const x = u * cam.scale + cam.tx, y = v * cam.scale + cam.ty;
      ctx.fillStyle = "rgba(252,186,99,.24)";
      ctx.beginPath(); ctx.arc(x, y, radius + 3.2, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = "#ffca7b"; ctx.strokeStyle = "#5f411e"; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x, y - radius); ctx.lineTo(x + radius, y);
      ctx.lineTo(x, y + radius); ctx.lineTo(x - radius, y); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (labelDoors) {
        const [uDir, vDir] = project(...d, plan);
        const margin = (radius + 9) / Math.hypot(uDir, vDir);
        const label = {NORTH: "N", SOUTH: "S", EAST: "E", WEST: "O"}[socket.facing];
        const tx = x + uDir * margin, ty = y + vDir * margin;
        ctx.font = "600 12px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.lineWidth = 3; ctx.strokeStyle = "#172333"; ctx.strokeText(label, tx, ty);
        ctx.fillStyle = "#ffe1aa"; ctx.fillText(label, tx, ty);
      }
    }
  }

  function create(canvas, replay, atlas) {
    const ctx = canvas.getContext("2d", {alpha: false});
    if (!ctx || !replay.steps.length || atlas.version !== 1) throw new Error("Unsupported replay");
    const buffer = document.createElement("canvas"), layer = buffer.getContext("2d");
    let frame, depths, step = 0, mode = "iso", zoom = false, scheduled = 0;
    const nodes = {};

    function draw(stepIndex, viewMode, zoomToStep = false) {
      step = Math.max(0, Math.min(replay.steps.length - 1, Math.trunc(stepIndex)));
      mode = viewMode === "plan" ? "plan" : "iso";
      zoom = zoomToStep;
      const bounds = canvas.getBoundingClientRect();
      if (bounds.width <= 0 || bounds.height <= 0) return;
      const plan = mode === "plan";
      if (!nodes[mode]) nodes[mode] = prepare(replay, atlas, plan);
      const list = nodes[mode], e = zoom ? list[step].local : list[step].extents;
      const width = bounds.width, height = bounds.height;
      const ratio = Math.min(2, Math.max(1.25, window.devicePixelRatio || 1), Math.sqrt(2000000 / (width * height)));
      const w = Math.max(1, Math.round(width * ratio)), h = Math.max(1, Math.round(height * ratio));
      if (!frame || frame.width !== w || frame.height !== h) {
        canvas.width = buffer.width = w; canvas.height = buffer.height = h;
        frame = layer.createImageData(w, h); depths = new Float32Array(w * h);
      }
      const padX = Math.min(46, Math.max(17, width * 0.055));
      const padY = Math.min(44, Math.max(22, height * 0.12));
      const scale = Math.min(Math.max(1, width - 2 * padX) / Math.max(1, e.right - e.left),
        Math.max(1, height - 2 * padY) / Math.max(1, e.bottom - e.top));
      const cam = {scale, tx: (width - (e.left + e.right) * scale) / 2,
        ty: (height - (e.top + e.bottom) * scale) / 2, floor: e.floor - 1.4};
      ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
      backdrop(ctx, width, height, cam, plan);
      if (!plan) shadows(ctx, list, step, cam);
      depths.fill(-Infinity); frame.data.fill(0);
      for (let i = 0; i <= step; i++) {
        const node = list[i];
        for (const q of node.quads) raster(frame.data, depths, w, h, q, node, cam.scale * ratio, cam.tx * ratio,
          cam.ty * ratio, palette(i === step, q, i));
      }
      layer.putImageData(frame, 0, 0);
      ctx.drawImage(buffer, 0, 0, width, height);
      markers(ctx, list[step].sockets, replay.origin, cam, plan, step === 0);
    }

    function redraw() {
      if (scheduled) return;
      scheduled = requestAnimationFrame(() => { scheduled = 0; if (canvas.isConnected) draw(step, mode, zoom); });
    }
    const observer = window.ResizeObserver && new ResizeObserver(redraw);
    if (observer) observer.observe(canvas);
    else window.addEventListener("resize", redraw, {passive: true});
    function destroy() {
      if (observer) observer.disconnect();
      else window.removeEventListener("resize", redraw);
      if (scheduled) cancelAnimationFrame(scheduled);
    }
    return {draw, destroy};
  }

  window.LabyrinthView = {create};
})();
