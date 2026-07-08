(function () {
  window.RTS = window.RTS || {};

  const { Config, Assets, Simulation } = window.RTS;

  function Renderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.dpr = Math.max(1, window.devicePixelRatio || 1);
  }

  Renderer.prototype.resize = function () {
    const w = Math.max(900, window.innerWidth);
    const h = Math.max(620, window.innerHeight);
    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
    this.canvas.style.width = w + "px";
    this.canvas.style.height = h + "px";
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  };

  Renderer.prototype.screenToWorld = function (state, sx, sy) {
    const c = state.client;
    return {
      x: (sx - Config.ui.panelW) / c.zoom + c.cameraX,
      y: sy / c.zoom + c.cameraY
    };
  };

  Renderer.prototype.worldToScreen = function (state, wx, wy) {
    const c = state.client;
    return {
      x: (wx - c.cameraX) * c.zoom + Config.ui.panelW,
      y: (wy - c.cameraY) * c.zoom
    };
  };

  Renderer.prototype.getMinimapRect = function () {
    const w = 210;
    const h = 158;
    return {
      x: this.canvas.clientWidth - w - 18,
      y: this.canvas.clientHeight - h - 18,
      w,
      h
    };
  };

  Renderer.prototype.getTechButtonRect = function () {
    return { x: 126, y: 34, w: 98, h: 28 };
  };

  Renderer.prototype.isOnTechButton = function (x, y) {
    const rect = this.getTechButtonRect();
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  };

  Renderer.prototype.getTechOverlayLayout = function () {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const margin = 32;
    const titleH = 86;
    const colGap = 14;
    const colW = (w - margin * 2 - colGap * 3) / 4;
    const nodeW = Math.max(150, colW - 10);
    const nodeH = Math.max(58, Math.min(72, (h - titleH - 92) / 6));
    const rowGap = 10;
    const nodes = [];
    const tiers = [0, 1, 2, 3];
    for (let ti = 0; ti < tiers.length; ti += 1) {
      const tier = tiers[ti];
      const techs = Config.techTree.filter((tech) => tech.tier === tier);
      const x = margin + ti * (colW + colGap) + 5;
      for (let i = 0; i < techs.length; i += 1) {
        const y = titleH + 54 + i * (nodeH + rowGap);
        nodes.push({ tech: techs[i], x, y, w: nodeW, h: nodeH });
      }
    }
    return {
      x: margin,
      y: 28,
      w: w - margin * 2,
      h: h - 56,
      close: { x: w - margin - 44, y: 42, w: 30, h: 30 },
      nodes,
      titleH,
      colW,
      colGap
    };
  };

  Renderer.prototype.techNodeAt = function (state, x, y) {
    const layout = this.getTechOverlayLayout(state);
    return layout.nodes.find((node) => x >= node.x && x <= node.x + node.w && y >= node.y && y <= node.y + node.h) || null;
  };

  Renderer.prototype.techOverlayActionAt = function (state, x, y) {
    const layout = this.getTechOverlayLayout(state);
    const close = layout.close;
    if (x >= close.x && x <= close.x + close.w && y >= close.y && y <= close.y + close.h) return { type: "close" };
    const node = this.techNodeAt(state, x, y);
    if (node) return { type: "research", tech: node.tech };
    return null;
  };

  Renderer.prototype.regionNameFor = function (x, y) {
    const world = Config.world;
    if (x < world.width * 0.28) {
      if (y < world.height * 0.35) return "西北矿区";
      if (y > world.height * 0.68) return "西南矿区";
      return "蓝方主基地";
    }
    if (x > world.width * 0.72) {
      if (y < world.height * 0.35) return "东北矿区";
      if (y > world.height * 0.68) return "东南矿区";
      return "红方主基地";
    }
    if (y >= world.bridgeY - 220 && y <= world.bridgeY + world.bridgeH + 220) return "中央桥梁";
    if (Simulation.isWaterAt && Simulation.isWaterAt(x, y)) return "河道 / 港湾";
    if (y < world.height * 0.5) return "北部战区";
    return "南部战区";
  };

  Renderer.prototype.waterAreas = function () {
    const world = Config.world;
    if (world.waterAreas && world.waterAreas.length) return world.waterAreas;
    return [{
      x: world.riverX,
      y: 0,
      w: world.riverW,
      h: world.height,
      bridges: [{ x: world.riverX - 12, y: world.bridgeY, w: world.riverW + 24, h: world.bridgeH }]
    }];
  };

  Renderer.prototype.drawWaterAreas = function (pixelStyle) {
    const ctx = this.ctx;
    const waterFill = pixelStyle ? "#1d2a32" : "#397ca8";
    const waterStroke = pixelStyle ? "rgba(175,215,235,0.22)" : "rgba(156,231,255,0.28)";
    const wave = pixelStyle ? "rgba(190,230,245,0.22)" : "rgba(255,255,255,0.15)";
    const bridgeFill = pixelStyle ? "#444b50" : "#7b6a4d";
    const bridgeStroke = pixelStyle ? "rgba(210,225,232,0.22)" : "rgba(45,35,25,0.32)";
    const areas = this.waterAreas();

    for (const area of areas) {
      ctx.fillStyle = waterFill;
      ctx.fillRect(area.x, area.y, area.w, area.h);
      ctx.strokeStyle = waterStroke;
      ctx.lineWidth = 3;
      ctx.strokeRect(area.x, area.y, area.w, area.h);
      ctx.fillStyle = wave;
      if (area.h >= area.w) {
        for (let y = area.y + 24; y < area.y + area.h; y += 92) {
          ctx.fillRect(area.x + 18, y, Math.max(12, area.w - 36), 6);
        }
      } else {
        for (let x = area.x + 24; x < area.x + area.w; x += 112) {
          ctx.fillRect(x, area.y + 18, 64, 6);
          ctx.fillRect(x + 36, area.y + area.h - 28, 64, 5);
        }
      }
    }

    for (const area of areas) {
      for (const bridge of area.bridges || []) {
        ctx.fillStyle = bridgeFill;
        ctx.fillRect(bridge.x, bridge.y, bridge.w, bridge.h);
        ctx.strokeStyle = bridgeStroke;
        ctx.lineWidth = 4;
        ctx.strokeRect(bridge.x, bridge.y, bridge.w, bridge.h);
        ctx.strokeStyle = "rgba(255,255,255,0.12)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (bridge.w >= bridge.h) {
          ctx.moveTo(bridge.x + 18, bridge.y + bridge.h * 0.5);
          ctx.lineTo(bridge.x + bridge.w - 18, bridge.y + bridge.h * 0.5);
        } else {
          ctx.moveTo(bridge.x + bridge.w * 0.5, bridge.y + 18);
          ctx.lineTo(bridge.x + bridge.w * 0.5, bridge.y + bridge.h - 18);
        }
        ctx.stroke();
      }
    }
  };

  Renderer.prototype.applyWorldTransform = function (state) {
    const c = state.client;
    this.ctx.setTransform(this.dpr * c.zoom, 0, 0, this.dpr * c.zoom,
      this.dpr * (Config.ui.panelW - c.cameraX * c.zoom),
      this.dpr * (-c.cameraY * c.zoom));
  };

  Renderer.prototype.resetTransform = function () {
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  };

  Renderer.prototype.draw = function (state) {
    const ctx = this.ctx;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.resetTransform();
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#101417";
    ctx.fillRect(0, 0, w, h);

    this.applyWorldTransform(state);
    this.drawMap(state);
    this.drawProjectiles(state);
    this.drawUnits(state);
    this.drawEffects(state);
    this.drawPlacement(state);
    this.drawSelectionRect(state);

    this.resetTransform();
    this.drawPanel(state);
    this.drawHud(state);
    this.drawMinimap(state);
    this.drawTechOverlay(state);
    this.drawGameOver(state);
  };

  Renderer.prototype.drawMap = function (state) {
    const ctx = this.ctx;
    const world = Config.world;
    const pixelStyle = state.client.visualStyle === "pixelDreadnought";
    ctx.fillStyle = pixelStyle ? "#30373b" : "#2d7b46";
    ctx.fillRect(0, 0, world.width, world.height);

    ctx.strokeStyle = pixelStyle ? "rgba(170,190,200,0.28)" : "rgba(255,255,255,0.055)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= world.width; x += Config.grid) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, world.height);
      ctx.stroke();
    }
    for (let y = 0; y <= world.height; y += Config.grid) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(world.width, y);
      ctx.stroke();
    }
    if (pixelStyle) {
      ctx.strokeStyle = "rgba(10,14,18,0.65)";
      ctx.lineWidth = 3;
      for (let x = 0; x <= world.width; x += Config.grid * 4) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, world.height);
        ctx.stroke();
      }
      for (let y = 0; y <= world.height; y += Config.grid * 4) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(world.width, y);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(190,210,220,0.32)";
      ctx.lineWidth = 4;
      for (let x = Config.grid * 2; x <= world.width; x += Config.grid * 4) {
        for (let y = Config.grid * 2; y <= world.height; y += Config.grid * 4) {
          ctx.strokeRect(x - 18, y - 18, 36, 36);
          ctx.strokeRect(x - 8, y - 8, 16, 16);
        }
      }
    }

    this.drawWaterAreas(pixelStyle);

    for (const ore of state.oreNodes) {
      ctx.beginPath();
      ctx.fillStyle = "#f2c94c";
      ctx.strokeStyle = "#8a6b16";
      ctx.lineWidth = 3;
      ctx.arc(ore.x, ore.y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.arc(ore.x - 6, ore.y - 6, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const fid of [1, 2]) {
      const base = state.bases[fid];
      ctx.fillStyle = Config.factions[fid].dark;
      ctx.strokeStyle = Config.factions[fid].main;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.rect(base.x - 58, base.y - 58, 116, 116);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fillRect(base.x - 28, base.y - 72, 56, 144);
      if (base.rallyX && base.rallyY) {
        ctx.strokeStyle = Config.factions[fid].main;
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.moveTo(base.x, base.y);
        ctx.lineTo(base.rallyX, base.rallyY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(base.rallyX, base.rallyY, 15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(base.rallyX - 22, base.rallyY);
        ctx.lineTo(base.rallyX + 22, base.rallyY);
        ctx.moveTo(base.rallyX, base.rallyY - 22);
        ctx.lineTo(base.rallyX, base.rallyY + 22);
        ctx.stroke();
      }
    }
  };

  Renderer.prototype.drawImageRotated = function (img, x, y, size, angle) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    ctx.restore();
  };

  Renderer.prototype.drawFallbackUnit = function (unit, def, factionColor, style) {
    const ctx = this.ctx;
    const angle = Math.atan2(unit.vy || unit.ty - unit.y, unit.vx || unit.tx - unit.x);
    ctx.save();
    ctx.translate(unit.x, unit.y);
    ctx.rotate(Number.isFinite(angle) ? angle : 0);
    if (style === "pixelDreadnought") {
      const r = Math.round(def.radius);
      const side = unit.faction === 1 ? "#50e06a" : "#ff2d2d";
      const red = "#ff2028";
      const glow = unit.faction === 1 ? "rgba(55,255,120,0.6)" : "rgba(255,45,45,0.72)";
      const hull = unit.faction === 1 ? "#76818c" : "#5b626d";
      const hull2 = unit.faction === 1 ? "#a9b4bd" : "#858b93";
      const dark = "#07090c";
      const panel = "#2d333b";
      const glass = "#cfd8df";
      const px = (v) => Math.round(v);

      function poly(points, fill, stroke, width) {
        ctx.beginPath();
        ctx.moveTo(px(points[0][0]), px(points[0][1]));
        for (let i = 1; i < points.length; i += 1) ctx.lineTo(px(points[i][0]), px(points[i][1]));
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.strokeStyle = stroke || dark;
        ctx.lineWidth = width || 4;
        ctx.fill();
        ctx.stroke();
      }

      function rect(x, y, w, h, fill, stroke, width) {
        ctx.fillStyle = fill;
        ctx.strokeStyle = stroke || dark;
        ctx.lineWidth = width || 4;
        ctx.fillRect(px(x), px(y), px(w), px(h));
        ctx.strokeRect(px(x), px(y), px(w), px(h));
      }

      function light(x, y, w, h, color) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 9;
        rect(x, y, w, h, color, dark, 2);
        ctx.shadowBlur = 0;
      }

      ctx.imageSmoothingEnabled = false;
      ctx.shadowColor = "rgba(0,0,0,0.55)";
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(0,0,0,0.42)";
      ctx.fillRect(px(-r * 1.1 + 8), px(-r * 0.72 + 8), px(r * 2.45), px(r * 1.55));

      if (def.building) {
        const big = unit.type === "hq";
        rect(-r * 0.9, -r * 0.78, r * 1.8, r * 1.56, panel, dark, 5);
        rect(-r * 0.58, -r * 0.98, r * 1.16, r * 0.32, hull2, dark, 4);
        rect(-r * 0.58, r * 0.66, r * 1.16, r * 0.32, hull2, dark, 4);
        rect(-r * 0.22, -r * 0.54, r * 0.44, r * 1.08, big ? "#5d2028" : "#39424b", dark, 4);
        light(-r * 0.12, -r * 0.38, r * 0.24, r * 0.76, red);
        rect(r * 0.32, -r * 0.18, r * 0.84, r * 0.36, hull2, dark, 4);
        rect(r * 0.96, -r * 0.27, r * 0.28, r * 0.54, glass, dark, 4);
        rect(-r * 1.18, -r * 0.24, r * 0.34, r * 0.48, hull, dark, 4);
        light(r * 0.52, -r * 0.06, r * 0.28, r * 0.12, side);
      } else if (def.naval) {
        poly([
          [r * 1.55, 0],
          [r * 0.92, -r * 0.66],
          [-r * 0.82, -r * 0.82],
          [-r * 1.28, -r * 0.32],
          [-r * 1.08, r * 0.48],
          [r * 0.92, r * 0.66]
        ], hull, dark, 5);
        rect(-r * 0.45, -r * 0.42, r * 0.9, r * 0.84, panel, dark, 4);
        rect(r * 0.18, -r * 0.14, r * 1.1, r * 0.28, glass, dark, 3);
        light(-r * 0.82, -r * 0.22, r * 0.22, r * 0.44, side);
        if (unit.type === "destroyer" || unit.type === "missileBoat") {
          rect(-r * 0.1, -r * 0.96, r * 0.28, r * 0.64, hull2, dark, 3);
          rect(r * 0.02, -r * 1.36, r * 0.22, r * 0.58, glass, dark, 3);
        }
      } else if (def.flying) {
        const heavy = unit.type === "mothership" || unit.type === "bomber";
        poly([
          [r * 1.45, 0],
          [r * 0.68, -r * 0.58],
          [-r * 0.9, -r * (heavy ? 0.92 : 0.72)],
          [-r * 0.62, -r * 0.22],
          [-r * 1.24, 0],
          [-r * 0.62, r * 0.22],
          [-r * 0.9, r * (heavy ? 0.92 : 0.72)],
          [r * 0.68, r * 0.58]
        ], hull, dark, 5);
        rect(-r * 0.56, -r * 0.36, r * 1.14, r * 0.72, panel, dark, 4);
        rect(r * 0.02, -r * 0.22, r * 0.58, r * 0.44, hull2, dark, 3);
        light(-r * 0.38, -r * 0.18, r * 0.2, r * 0.36, red);
        rect(-r * 1.08, -r * 0.58, r * 0.22, r * 0.38, glass, dark, 3);
        rect(-r * 1.08, r * 0.2, r * 0.22, r * 0.38, glass, dark, 3);
        light(-r * 1.23, -r * 0.42, r * 0.16, r * 0.18, side);
        light(-r * 1.23, r * 0.24, r * 0.16, r * 0.18, side);
        rect(r * 0.42, -r * 0.08, r * 0.92, r * 0.16, hull2, dark, 3);
        if (heavy) {
          rect(-r * 0.08, -r * 1.05, r * 0.32, r * 0.78, hull, dark, 4);
          rect(-r * 0.08, r * 0.27, r * 0.32, r * 0.78, hull, dark, 4);
        }
      } else {
        poly([
          [r * 1.35, -r * 0.24],
          [r * 0.82, -r * 0.72],
          [-r * 1.02, -r * 0.7],
          [-r * 1.24, -r * 0.32],
          [-r * 1.24, r * 0.32],
          [-r * 1.02, r * 0.7],
          [r * 0.82, r * 0.72],
          [r * 1.35, r * 0.24]
        ], hull, dark, 5);
        rect(-r * 0.78, -r * 0.43, r * 1.12, r * 0.86, panel, dark, 4);
        rect(r * 0.16, -r * 0.28, r * 0.52, r * 0.56, hull2, dark, 3);
        rect(r * 0.58, -r * 0.11, r * 0.98, r * 0.22, glass, dark, 3);
        light(-r * 0.34, -r * 0.26, r * 0.22, r * 0.52, red);
        rect(-r * 1.18, -r * 0.62, r * 0.28, r * 0.3, hull2, dark, 3);
        rect(-r * 1.18, r * 0.32, r * 0.28, r * 0.3, hull2, dark, 3);
        light(-r * 1.28, -r * 0.52, r * 0.14, r * 0.14, side);
        light(-r * 1.28, r * 0.38, r * 0.14, r * 0.14, side);
        if (unit.type === "artillery" || unit.type === "missileTruck" || unit.type === "aaTruck") {
          rect(-r * 0.12, -r * 0.96, r * 0.32, r * 0.62, hull2, dark, 3);
          rect(r * 0.06, -r * 1.42, r * 0.24, r * 0.72, glass, dark, 3);
        }
      }
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px(-r * 0.65), px(-r * 0.5));
      ctx.lineTo(px(r * 0.42), px(-r * 0.5));
      ctx.moveTo(px(-r * 0.42), px(r * 0.5));
      ctx.lineTo(px(r * 0.28), px(r * 0.5));
      ctx.stroke();
      ctx.shadowColor = glow;
      ctx.shadowBlur = 12;
      ctx.fillStyle = red;
      ctx.fillRect(px(-r * 0.06), px(-r * 0.08), px(r * 0.42), px(r * 0.16));
      ctx.shadowBlur = 0;
      ctx.restore();
      return;
    }
    if (style === "spaceOpera") {
      const accent = unit.faction === 1 ? "#54d7ff" : "#ff4f55";
      const engine = unit.faction === 1 ? "#9be8ff" : "#ffb071";
      const hull = unit.faction === 1 ? "#d8e2e8" : "#272b31";
      const panel = unit.faction === 1 ? "#eff6fb" : "#3a2025";
      const dark = unit.faction === 1 ? "#18222a" : "#111418";
      ctx.shadowColor = accent;
      ctx.shadowBlur = 10;
      ctx.lineWidth = 3;
      ctx.strokeStyle = dark;
      ctx.fillStyle = hull;

      if (def.building) {
        ctx.beginPath();
        if (unit.type === "hq") {
          ctx.moveTo(0, -def.radius * 1.18);
          ctx.lineTo(def.radius * 0.9, -def.radius * 0.4);
          ctx.lineTo(def.radius * 0.72, def.radius * 0.72);
          ctx.lineTo(0, def.radius * 1.05);
          ctx.lineTo(-def.radius * 0.72, def.radius * 0.72);
          ctx.lineTo(-def.radius * 0.9, -def.radius * 0.4);
        } else {
          ctx.moveTo(-def.radius, -def.radius * 0.55);
          ctx.lineTo(-def.radius * 0.45, -def.radius);
          ctx.lineTo(def.radius * 0.45, -def.radius);
          ctx.lineTo(def.radius, -def.radius * 0.55);
          ctx.lineTo(def.radius * 0.78, def.radius * 0.78);
          ctx.lineTo(0, def.radius);
          ctx.lineTo(-def.radius * 0.78, def.radius * 0.78);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = panel;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(7, def.radius * 0.38), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -def.radius * 1.25);
        ctx.lineTo(0, -def.radius * 0.3);
        ctx.moveTo(-def.radius * 0.42, def.radius * 0.18);
        ctx.lineTo(def.radius * 0.42, def.radius * 0.18);
        ctx.stroke();
        ctx.fillStyle = engine;
        ctx.beginPath();
        ctx.arc(0, -def.radius * 1.28, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (def.naval) {
        ctx.beginPath();
        ctx.moveTo(def.radius * 1.48, 0);
        ctx.lineTo(def.radius * 0.74, -def.radius * 0.72);
        ctx.lineTo(-def.radius * 0.88, -def.radius * 0.58);
        ctx.lineTo(-def.radius * 1.2, 0);
        ctx.lineTo(-def.radius * 0.78, def.radius * 0.62);
        ctx.lineTo(def.radius * 0.82, def.radius * 0.64);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = panel;
        ctx.fillRect(-def.radius * 0.4, -def.radius * 0.36, def.radius * 0.78, def.radius * 0.72);
        ctx.strokeRect(-def.radius * 0.4, -def.radius * 0.36, def.radius * 0.78, def.radius * 0.72);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-def.radius * 0.78, 0);
        ctx.lineTo(def.radius * 1.24, 0);
        ctx.stroke();
        ctx.fillStyle = engine;
        ctx.fillRect(-def.radius * 1.12, -def.radius * 0.24, 5, 8);
        ctx.fillRect(-def.radius * 1.12, def.radius * 0.16, 5, 8);
      } else if (def.flying) {
        ctx.beginPath();
        if (unit.type === "mothership") {
          ctx.moveTo(def.radius * 1.55, 0);
          ctx.lineTo(def.radius * 0.15, -def.radius * 0.88);
          ctx.lineTo(-def.radius * 1.15, -def.radius * 0.48);
          ctx.lineTo(-def.radius * 0.72, 0);
          ctx.lineTo(-def.radius * 1.15, def.radius * 0.48);
          ctx.lineTo(def.radius * 0.15, def.radius * 0.88);
        } else {
          ctx.moveTo(def.radius * 1.35, 0);
          ctx.lineTo(-def.radius * 0.2, -def.radius * 0.28);
          ctx.lineTo(-def.radius * 1.05, -def.radius * 0.9);
          ctx.lineTo(-def.radius * 0.62, 0);
          ctx.lineTo(-def.radius * 1.05, def.radius * 0.9);
          ctx.lineTo(-def.radius * 0.2, def.radius * 0.28);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-def.radius * 0.48, 0);
        ctx.lineTo(def.radius * 0.88, 0);
        ctx.moveTo(-def.radius * 0.18, -def.radius * 0.42);
        ctx.lineTo(def.radius * 0.26, 0);
        ctx.lineTo(-def.radius * 0.18, def.radius * 0.42);
        ctx.stroke();
        ctx.fillStyle = engine;
        ctx.beginPath();
        ctx.arc(-def.radius * 0.95, -def.radius * 0.36, 3.5, 0, Math.PI * 2);
        ctx.arc(-def.radius * 0.95, def.radius * 0.36, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        if (unit.type === "worker") {
          ctx.moveTo(def.radius * 1.15, 0);
          ctx.lineTo(def.radius * 0.3, -def.radius * 0.85);
          ctx.lineTo(-def.radius * 1.0, -def.radius * 0.62);
          ctx.lineTo(-def.radius * 0.78, def.radius * 0.62);
          ctx.lineTo(def.radius * 0.3, def.radius * 0.85);
        } else {
          ctx.moveTo(def.radius * 1.25, -def.radius * 0.2);
          ctx.lineTo(def.radius * 0.75, -def.radius * 0.82);
          ctx.lineTo(-def.radius * 0.95, -def.radius * 0.72);
          ctx.lineTo(-def.radius * 1.18, def.radius * 0.05);
          ctx.lineTo(-def.radius * 0.72, def.radius * 0.78);
          ctx.lineTo(def.radius * 0.88, def.radius * 0.58);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-def.radius * 0.5, -def.radius * 0.1);
        ctx.lineTo(def.radius * 1.25, -def.radius * 0.1);
        ctx.stroke();
        ctx.fillStyle = engine;
        ctx.fillRect(-def.radius * 1.18, -def.radius * 0.46, 5, 7);
        ctx.fillRect(-def.radius * 1.18, def.radius * 0.24, 5, 7);
      }
      ctx.shadowBlur = 0;
      ctx.restore();
      return;
    }
    ctx.fillStyle = factionColor.dark;
    ctx.strokeStyle = factionColor.main;
    ctx.lineWidth = style === "neon" ? 2 : 3;
    if (style === "scifi") {
      ctx.shadowColor = factionColor.main;
      ctx.shadowBlur = 12;
      ctx.fillStyle = "#182027";
      ctx.strokeStyle = factionColor.main;
    } else if (style === "tactical") {
      ctx.fillStyle = unit.faction === 1 ? "#3f5563" : "#674642";
      ctx.strokeStyle = "#d8e1e6";
    } else if (style === "neon") {
      ctx.fillStyle = "rgba(0,0,0,0.08)";
      ctx.strokeStyle = factionColor.main;
      ctx.shadowColor = factionColor.main;
      ctx.shadowBlur = 16;
    }
    if (def.building) {
      ctx.beginPath();
      if (style === "scifi") {
        ctx.moveTo(-def.radius, -def.radius * 0.65);
        ctx.lineTo(-def.radius * 0.55, -def.radius);
        ctx.lineTo(def.radius * 0.55, -def.radius);
        ctx.lineTo(def.radius, -def.radius * 0.65);
        ctx.lineTo(def.radius, def.radius * 0.65);
        ctx.lineTo(def.radius * 0.55, def.radius);
        ctx.lineTo(-def.radius * 0.55, def.radius);
        ctx.lineTo(-def.radius, def.radius * 0.65);
        ctx.closePath();
      } else {
        ctx.rect(-def.radius, -def.radius, def.radius * 2, def.radius * 2);
      }
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = factionColor.main;
      ctx.fillRect(-5, -def.radius - 12, 10, 24);
    } else if (def.naval) {
      ctx.beginPath();
      ctx.moveTo(def.radius * 1.45, 0);
      ctx.lineTo(def.radius * 0.72, -def.radius * 0.72);
      ctx.lineTo(-def.radius * 0.82, -def.radius * 0.66);
      ctx.lineTo(-def.radius * 1.18, -def.radius * 0.12);
      ctx.lineTo(-def.radius * 0.9, def.radius * 0.62);
      ctx.lineTo(def.radius * 0.86, def.radius * 0.58);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = factionColor.main;
      ctx.fillRect(-def.radius * 0.32, -def.radius * 0.26, def.radius * 0.62, def.radius * 0.52);
      if (style === "scifi" || style === "neon") {
        ctx.beginPath();
        ctx.moveTo(-def.radius * 0.72, 0);
        ctx.lineTo(def.radius * 1.14, 0);
        ctx.stroke();
      }
    } else if (def.flying) {
      ctx.beginPath();
      ctx.moveTo(def.radius * 1.25, 0);
      ctx.lineTo(-def.radius * 0.65, -def.radius * 0.82);
      ctx.lineTo(-def.radius * 0.32, 0);
      ctx.lineTo(-def.radius * 0.65, def.radius * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (style === "scifi" || style === "neon") {
        ctx.beginPath();
        ctx.moveTo(-def.radius * 0.2, 0);
        ctx.lineTo(def.radius * 0.72, 0);
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      if (style === "scifi") {
        ctx.moveTo(-def.radius * 1.25, -def.radius * 0.45);
        ctx.lineTo(-def.radius * 0.7, -def.radius * 0.8);
        ctx.lineTo(def.radius * 0.75, -def.radius * 0.8);
        ctx.lineTo(def.radius * 1.25, -def.radius * 0.25);
        ctx.lineTo(def.radius * 1.05, def.radius * 0.65);
        ctx.lineTo(-def.radius * 0.85, def.radius * 0.65);
        ctx.closePath();
      } else {
        ctx.roundRect(-def.radius * 1.2, -def.radius * 0.75, def.radius * 2.4, def.radius * 1.5, 5);
      }
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = factionColor.main;
      ctx.fillRect(2, -4, def.radius * 1.25, 8);
      if (style === "tactical") {
        ctx.fillStyle = "#1b2227";
        ctx.fillRect(-def.radius * 0.85, def.radius * 0.55, def.radius * 0.42, 5);
        ctx.fillRect(def.radius * 0.35, def.radius * 0.55, def.radius * 0.42, 5);
      }
    }
    ctx.shadowBlur = 0;
    ctx.restore();
  };

  Renderer.prototype.drawUnits = function (state) {
    const ctx = this.ctx;
    const selected = new Set(state.client.selectedIds);
    const style = state.client.visualStyle || "cartoon";
    for (const unit of state.units) {
      const def = Config.unitTypes[unit.type];
      const factionColor = Config.factions[unit.faction];
      const r = def.radius;

      if (unit.faction === 2) {
        ctx.beginPath();
        ctx.strokeStyle = "rgba(255, 35, 35, 0.95)";
        ctx.lineWidth = 3;
        ctx.arc(unit.x, unit.y, r + 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.strokeStyle = "rgba(255, 35, 35, 0.28)";
        ctx.lineWidth = 7;
        ctx.arc(unit.x, unit.y, r + 10, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (selected.has(unit.id)) {
        ctx.beginPath();
        ctx.strokeStyle = "#ffe66d";
        ctx.lineWidth = 3;
        ctx.arc(unit.x, unit.y, r + 9, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (unit.targetId) {
        const t = state.units.find((u) => u.id === unit.targetId);
        if (t) {
          ctx.strokeStyle = unit.faction === 1 ? "rgba(120,210,255,0.18)" : "rgba(255,140,90,0.18)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(unit.x, unit.y);
          ctx.lineTo(t.x, t.y);
          ctx.stroke();
        }
      }

      ctx.shadowColor = factionColor.glow;
      ctx.shadowBlur = def.flying ? 15 : (def.naval ? 11 : 7);
      const img = style === "cartoon" ? Assets.get(def.asset) : null;
      const angle = Math.atan2(unit.vy || unit.ty - unit.y, unit.vx || unit.tx - unit.x);
      if (img) {
        this.drawImageRotated(img, unit.x, unit.y, r * 2.8, Number.isFinite(angle) ? angle : 0);
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.strokeStyle = factionColor.main;
        ctx.lineWidth = 2;
        ctx.arc(unit.x, unit.y, r + 3, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        this.drawFallbackUnit(unit, def, factionColor, style);
      }
      ctx.shadowBlur = 0;
      if (unit.flash > 0) {
        ctx.beginPath();
        ctx.fillStyle = "rgba(255,70,60," + Math.min(0.45, unit.flash * 2.2) + ")";
        ctx.arc(unit.x, unit.y, r + 5, 0, Math.PI * 2);
        ctx.fill();
      }

      const pct = unit.hp / unit.maxHp;
      const bw = r * 2.25;
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(unit.x - bw / 2, unit.y - r - 17, bw, 5);
      ctx.fillStyle = pct > 0.55 ? "#62e083" : pct > 0.25 ? "#f2c94c" : "#ff665f";
      ctx.fillRect(unit.x - bw / 2, unit.y - r - 17, bw * pct, 5);
    }
  };

  Renderer.prototype.drawProjectiles = function (state) {
    const ctx = this.ctx;
    for (const p of state.projectiles) {
      if (p.type === "missile") {
        const img = Assets.get("missile");
        const angle = Math.atan2(p.vy, p.vx);
        if (img) {
          this.drawImageRotated(img, p.x, p.y, 28, angle);
        } else {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(angle);
          ctx.fillStyle = "#ffd166";
          ctx.fillRect(-9, -3, 18, 6);
          ctx.fillStyle = "#ff595e";
          ctx.fillRect(-12, -5, 5, 10);
          ctx.restore();
        }
      } else if (p.type === "shell") {
        ctx.fillStyle = "#1f1f1f";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#f2c94c";
        ctx.stroke();
      } else {
        ctx.fillStyle = p.faction === 1 ? "#9ce7ff" : "#ff9c72";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius || 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  Renderer.prototype.drawEffects = function (state) {
    const ctx = this.ctx;
    for (const l of state.lasers) {
      const a = 1 - l.age / l.maxAge;
      ctx.strokeStyle = l.color.replace("0.95", String(0.95 * a)).replace("0.9", String(0.9 * a));
      ctx.lineWidth = l.width;
      ctx.beginPath();
      ctx.moveTo(l.x1, l.y1);
      ctx.lineTo(l.x2, l.y2);
      ctx.stroke();
    }
    for (const e of state.explosions) {
      const t = e.age / e.maxAge;
      ctx.beginPath();
      ctx.fillStyle = e.color.replace("0.9", String(0.45 * (1 - t)));
      ctx.arc(e.x, e.y, e.radius * (0.4 + t), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,240,180," + (0.7 * (1 - t)) + ")";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  };

  Renderer.prototype.drawSelectionRect = function (state) {
    const c = state.client;
    if (!c.dragging || !c.dragStart || !c.dragEnd) return;
    const a = c.dragStart;
    const b = c.dragEnd;
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    const w = Math.abs(a.x - b.x);
    const h = Math.abs(a.y - b.y);
    const ctx = this.ctx;
    ctx.save();
    this.resetTransform();
    ctx.fillStyle = "rgba(100,167,255,0.16)";
    ctx.strokeStyle = "#9ce7ff";
    ctx.lineWidth = 1.5;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
    this.applyWorldTransform(state);
  };

  Renderer.prototype.drawPlacement = function (state) {
    const type = state.client.placementType;
    if (!type) return;
    const def = Config.unitTypes[type];
    const x = state.client.worldMouseX;
    const y = state.client.worldMouseY;
    const ok = Simulation.placementStatus(state, type, 1, x, y).ok;
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.fillStyle = ok ? "rgba(100,255,150,0.22)" : "rgba(255,90,80,0.22)";
    ctx.strokeStyle = ok ? "#62e083" : "#ff665f";
    ctx.lineWidth = 3;
    ctx.rect(x - def.radius, y - def.radius, def.radius * 2, def.radius * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.strokeStyle = "rgba(255,255,255,0.17)";
    ctx.arc(x, y, 260, 0, Math.PI * 2);
    ctx.stroke();
    if (def.shoreBuilding) {
      ctx.beginPath();
      ctx.strokeStyle = "rgba(156,231,255,0.28)";
      ctx.arc(x, y, 320, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  Renderer.prototype.drawPanel = function (state) {
    const ctx = this.ctx;
    const ui = Config.ui;
    const h = this.canvas.clientHeight;
    ctx.fillStyle = "rgba(20,25,29,0.96)";
    ctx.fillRect(0, 0, ui.panelW, h);
    ctx.strokeStyle = "rgba(255,255,255,0.11)";
    ctx.beginPath();
    ctx.moveTo(ui.panelW - 0.5, 0);
    ctx.lineTo(ui.panelW - 0.5, h);
    ctx.stroke();

    ctx.fillStyle = "#eef3f6";
    ctx.font = "700 18px sans-serif";
    ctx.fillText("RTS WEB", 14, 28);
    ctx.font = "13px sans-serif";
    ctx.fillStyle = "#f2c94c";
    ctx.fillText("资金: " + Math.floor(state.credits[1]), 14, 52);

    const techButton = this.getTechButtonRect();
    ctx.fillStyle = state.client.techOverlayOpen ? "#315f7e" : "#243640";
    ctx.strokeStyle = state.client.techOverlayOpen ? "#9ce7ff" : "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(techButton.x, techButton.y, techButton.w, techButton.h, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#dff6ff";
    ctx.font = "700 12px sans-serif";
    ctx.fillText("科技树 K", techButton.x + 16, techButton.y + 18);

    const menu = Config.buildMenu;
    const listTop = 76;
    const visibleH = h - 238;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, listTop, ui.panelW, visibleH);
    ctx.clip();

    state.client.hoverButton = -1;
    for (let i = 0; i < menu.length; i += 1) {
      const type = menu[i];
      const def = Config.unitTypes[type];
      const y = listTop + i * (ui.buttonH + ui.buttonGap) - state.client.buildScroll;
      if (y + ui.buttonH < listTop || y > listTop + visibleH) continue;
      const affordable = state.credits[1] >= def.cost;
      const techStatus = Simulation.unitTechStatus(state, 1, type);
      const techLocked = !techStatus.ok;
      const required = def.requires ? Config.unitTypes[def.requires] : null;
      const locked = required && !state.units.some((u) => u.faction === 1 && u.type === def.requires && u.hp > 0);
      const hovered = state.client.mouseX < ui.panelW &&
        state.client.mouseY >= y && state.client.mouseY <= y + ui.buttonH;
      if (hovered) state.client.hoverButton = i;

      ctx.fillStyle = hovered ? "#28526d" : "#243640";
      if (!affordable || locked || techLocked) ctx.fillStyle = "#2b2f33";
      ctx.strokeStyle = state.client.placementType === type ? "#62e083" : "rgba(255,255,255,0.12)";
      ctx.lineWidth = state.client.placementType === type ? 2 : 1;
      ctx.beginPath();
      ctx.roundRect(10, y, ui.panelW - 20, ui.buttonH, 7);
      ctx.fill();
      ctx.stroke();

      const img = Assets.get(def.asset);
      if (img) ctx.drawImage(img, 18, y + 9, 38, 38);
      else {
        ctx.fillStyle = Config.factions[1].main;
        ctx.beginPath();
        ctx.arc(37, y + 29, 17, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = affordable && !locked && !techLocked ? "#eef3f6" : "#9ca6ad";
      ctx.font = "700 14px sans-serif";
      ctx.fillText(def.name, 64, y + 23);
      ctx.font = "700 11px sans-serif";
      ctx.fillStyle = "#9ce7ff";
      ctx.fillText((Config.buildHotkeys[i] || "").toUpperCase(), ui.panelW - 34, y + 20);
      ctx.font = "12px sans-serif";
      ctx.fillStyle = affordable && !locked && !techLocked ? "#d9e1e5" : "#828b91";
      const lockText = techLocked ? "需科技 " + techStatus.missing.map(Simulation.techName).join("/") :
        (locked ? "需要 " + required.name : def.cost + "  " + def.desc);
      ctx.fillText(lockText, 64, y + 43);
    }
    ctx.restore();

    const maxScroll = Math.max(0, menu.length * (ui.buttonH + ui.buttonGap) - visibleH);
    if (maxScroll > 0) {
      const trackH = visibleH;
      const thumbH = Math.max(34, trackH * visibleH / (visibleH + maxScroll));
      const thumbY = listTop + (trackH - thumbH) * (state.client.buildScroll / maxScroll);
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fillRect(ui.panelW - 8, listTop, 4, trackH);
      ctx.fillStyle = "rgba(255,255,255,0.38)";
      ctx.fillRect(ui.panelW - 8, thumbY, 4, thumbH);
    }

    const selectedUnits = state.units.filter((u) => state.client.selectedIds.includes(u.id));
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fillRect(10, h - 150, ui.panelW - 20, 96);
    ctx.fillStyle = "#eef3f6";
    ctx.font = "700 13px sans-serif";
    ctx.fillText("已选: " + selectedUnits.length, 20, h - 124);
    ctx.font = "12px sans-serif";
    if (selectedUnits[0]) {
      const def = Config.unitTypes[selectedUnits[0].type];
      ctx.fillText(def.name + "  HP " + Math.ceil(selectedUnits[0].hp) + "/" + selectedUnits[0].maxHp, 20, h - 100);
      ctx.fillStyle = "#aeb9bf";
      ctx.fillText("右键移动/攻击，Ctrl+数字编队", 20, h - 78);
    } else {
      ctx.fillStyle = "#aeb9bf";
      ctx.fillText("框选或点选蓝方单位", 20, h - 100);
    }
  };

  Renderer.prototype.drawHud = function (state) {
    const ctx = this.ctx;
    const stats = Assets.stats();
    const centerX = state.client.cameraX + (this.canvas.clientWidth - Config.ui.panelW) / state.client.zoom * 0.5;
    const centerY = state.client.cameraY + this.canvas.clientHeight / state.client.zoom * 0.5;
    const region = this.regionNameFor(centerX, centerY);
    ctx.fillStyle = "rgba(14,18,22,0.76)";
    ctx.fillRect(Config.ui.panelW + 14, 12, 560, 82);
    ctx.fillStyle = "#eef3f6";
    ctx.font = "13px sans-serif";
    ctx.fillText(state.client.message, Config.ui.panelW + 28, 34);
    ctx.fillStyle = "#9ce7ff";
    ctx.fillText("当前区域: " + region + "  |  可点击/拖动小地图切换区域", Config.ui.panelW + 28, 56);
    ctx.fillStyle = "#d8e1e6";
    ctx.fillText(state.client.advisorText || "", Config.ui.panelW + 28, 78);
    let ay = 112;
    for (const alert of state.alerts.slice(-3).reverse()) {
      const alpha = Math.max(0, Math.min(1, 1 - alert.age / alert.maxAge));
      ctx.fillStyle = alert.level === "danger" ? "rgba(255,90,80," + alpha + ")" :
        alert.level === "warn" ? "rgba(255,210,100," + alpha + ")" :
        alert.level === "success" ? "rgba(120,255,170," + alpha + ")" :
        "rgba(220,235,245," + alpha + ")";
      ctx.fillText(alert.text, Config.ui.panelW + 28, ay);
      ay += 20;
    }
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText("素材 " + stats.loaded + "/" + stats.pending, this.canvas.clientWidth - 102, 26);
  };

  Renderer.prototype.drawMinimap = function (state) {
    const ctx = this.ctx;
    const rect = this.getMinimapRect();
    const w = rect.w;
    const h = rect.h;
    const x = rect.x;
    const y = rect.y;
    ctx.fillStyle = "rgba(10,12,14,0.78)";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.strokeRect(x, y, w, h);
    const sx = w / Config.world.width;
    const sy = h / Config.world.height;
    ctx.fillStyle = "rgba(80,150,210,0.55)";
    for (const area of this.waterAreas()) {
      ctx.fillStyle = "rgba(80,150,210,0.55)";
      ctx.fillRect(x + area.x * sx, y + area.y * sy, area.w * sx, area.h * sy);
      ctx.fillStyle = "rgba(140,120,85,0.68)";
      for (const bridge of area.bridges || []) {
        ctx.fillRect(x + bridge.x * sx, y + bridge.y * sy, bridge.w * sx, bridge.h * sy);
      }
    }
    for (const ore of state.oreNodes) {
      ctx.fillStyle = "#f2c94c";
      ctx.fillRect(x + ore.x * sx - 1.5, y + ore.y * sy - 1.5, 3, 3);
    }
    for (const u of state.units) {
      ctx.fillStyle = Config.factions[u.faction].main;
      const r = Config.unitTypes[u.type].building ? 3 : 2;
      ctx.fillRect(x + u.x * sx - r / 2, y + u.y * sy - r / 2, r, r);
    }
    const c = state.client;
    const centerX = c.cameraX + (this.canvas.clientWidth - Config.ui.panelW) / c.zoom * 0.5;
    const centerY = c.cameraY + this.canvas.clientHeight / c.zoom * 0.5;
    ctx.fillStyle = "rgba(156,231,255,0.2)";
    ctx.beginPath();
    ctx.arc(x + centerX * sx, y + centerY * sy, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#9ce7ff";
    ctx.lineWidth = 2;
    ctx.strokeRect(x + c.cameraX * sx, y + c.cameraY * sy,
      (this.canvas.clientWidth - Config.ui.panelW) / c.zoom * sx,
      this.canvas.clientHeight / c.zoom * sy);
    ctx.fillStyle = "#eef3f6";
    ctx.font = "11px sans-serif";
    ctx.fillText(this.regionNameFor(centerX, centerY), x + 8, y + 16);
  };

  Renderer.prototype.drawTechOverlay = function (state) {
    if (!state.client.techOverlayOpen) return;
    const ctx = this.ctx;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const layout = this.getTechOverlayLayout(state);
    const techState = state.tech && state.tech[1] ? state.tech[1] : { researched: ["frontierOutpost"], currentResearch: null };
    const current = techState.currentResearch;

    ctx.save();
    this.resetTransform();
    ctx.fillStyle = "rgba(2,6,12,0.82)";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(13,20,30,0.96)";
    ctx.strokeStyle = "rgba(156,231,255,0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(layout.x, layout.y, layout.w, layout.h, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#eef8ff";
    ctx.font = "700 26px sans-serif";
    ctx.fillText("科技树：未来星际前哨", layout.x + 24, layout.y + 42);
    ctx.font = "13px sans-serif";
    ctx.fillStyle = "#a8c3d3";
    ctx.fillText("点击节点开始研究；每个阵营同一时间只能研究一个科技。按 K 或 Esc 关闭。", layout.x + 24, layout.y + 68);

    const close = layout.close;
    ctx.fillStyle = "#2c3d4a";
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.beginPath();
    ctx.roundRect(close.x, close.y, close.w, close.h, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 18px sans-serif";
    ctx.fillText("×", close.x + 10, close.y + 21);

    const tierNames = ["T0 前哨标准", "T1 行星整备", "T2 轨道战术", "T3 主力舰队"];
    for (let tier = 0; tier <= 3; tier += 1) {
      const first = layout.nodes.find((node) => node.tech.tier === tier);
      if (!first) continue;
      ctx.fillStyle = "#9ce7ff";
      ctx.font = "700 15px sans-serif";
      ctx.fillText(tierNames[tier], first.x, layout.titleH + 32);
    }

    for (const node of layout.nodes) {
      const tech = node.tech;
      const researched = Simulation.hasTech(state, 1, tech.id);
      const researching = current && current.techId === tech.id;
      const status = Simulation.researchStatus(state, 1, tech.id);
      const hovered = state.client.hoverTechId === tech.id;
      let fill = "#22313b";
      let stroke = "rgba(255,255,255,0.16)";
      let label = "锁定";
      let labelColor = "#a9b4bd";
      if (researched) {
        fill = "#173929";
        stroke = "#62e083";
        label = "已完成";
        labelColor = "#9fffc5";
      } else if (researching) {
        fill = "#17334b";
        stroke = "#9ce7ff";
        label = "研究中 " + Math.ceil(current.remaining) + "s";
        labelColor = "#9ce7ff";
      } else if (status.ok) {
        fill = "#3d3218";
        stroke = "#f2c94c";
        label = "可研究";
        labelColor = "#ffe08a";
      } else if (status.state === "noCredits") {
        fill = "#332a22";
        stroke = "#b87942";
        label = "资金不足";
        labelColor = "#ffc48a";
      } else if (status.state === "busy") {
        fill = "#26313a";
        stroke = "rgba(156,231,255,0.22)";
        label = "等待中";
        labelColor = "#a9c8da";
      }
      if (hovered) stroke = "#ffffff";

      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = hovered ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.roundRect(node.x, node.y, node.w, node.h, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#eef3f6";
      ctx.font = "700 13px sans-serif";
      ctx.fillText(tech.name, node.x + 10, node.y + 20);
      ctx.fillStyle = labelColor;
      ctx.font = "12px sans-serif";
      ctx.fillText(label + (tech.cost ? "  " + tech.cost : ""), node.x + 10, node.y + 39);

      const unlocks = (tech.unlocks || []).map((type) => Config.unitTypes[type] ? Config.unitTypes[type].name : type).join("、");
      ctx.fillStyle = "#aeb9bf";
      ctx.font = "11px sans-serif";
      ctx.fillText(unlocks ? "解锁: " + unlocks : "增强: " + tech.desc.slice(0, 14), node.x + 10, node.y + 56);

      if (researching && current.total > 0) {
        const pct = Math.max(0, Math.min(1, 1 - current.remaining / current.total));
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(node.x + 10, node.y + node.h - 9, node.w - 20, 5);
        ctx.fillStyle = "#9ce7ff";
        ctx.fillRect(node.x + 10, node.y + node.h - 9, (node.w - 20) * pct, 5);
      }
    }

    if (current) {
      const tech = Simulation.techById(current.techId);
      const text = tech ? "当前研究：" + tech.name + "，剩余 " + Math.ceil(current.remaining) + " 秒" : "";
      ctx.fillStyle = "rgba(156,231,255,0.12)";
      ctx.fillRect(layout.x + 24, layout.y + layout.h - 44, layout.w - 48, 26);
      ctx.fillStyle = "#dff6ff";
      ctx.font = "13px sans-serif";
      ctx.fillText(text, layout.x + 36, layout.y + layout.h - 26);
    }
    ctx.restore();
  };

  Renderer.prototype.drawGameOver = function (state) {
    if (!state.gameOver) return;
    const ctx = this.ctx;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    ctx.fillStyle = "rgba(0,0,0,0.58)";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = state.winner === 1 ? "#9fffc5" : (state.winner === 0 ? "#ffe08a" : "#ff9a8f");
    ctx.font = "700 54px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(state.winner === 1 ? "胜利" : (state.winner === 0 ? "平局" : "失败"), w / 2, h / 2 - 12);
    ctx.font = "18px sans-serif";
    ctx.fillStyle = "#eef3f6";
    ctx.fillText(state.winner === 1 ? "敌方单位已全部被击杀" :
      (state.winner === 0 ? "双方单位全部被击杀" : "我方单位已全部被击杀"), w / 2, h / 2 + 28);
    ctx.textAlign = "left";
  };

  window.RTS.Renderer = Renderer;
})();
