(function () {
  window.RTS = window.RTS || {};

  const { Config, Simulation, State, Audio } = window.RTS;

  function Input(canvas, state, renderer) {
    this.canvas = canvas;
    this.state = state;
    this.renderer = renderer;
    this.keys = new Set();
    this.bind();
  }

  Input.prototype.bind = function () {
    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    this.canvas.addEventListener("mousemove", (e) => this.onMouseMove(e));
    this.canvas.addEventListener("mousedown", (e) => this.onMouseDown(e));
    window.addEventListener("mouseup", (e) => this.onMouseUp(e));
    this.canvas.addEventListener("wheel", (e) => this.onWheel(e), { passive: false });
    window.addEventListener("keydown", (e) => this.onKeyDown(e));
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
  };

  Input.prototype.isEditingControl = function (event) {
    const tag = event.target && event.target.tagName ? event.target.tagName.toLowerCase() : "";
    return tag === "select" || tag === "input" || tag === "button";
  };

  Input.prototype.mousePos = function (event) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  Input.prototype.updateMouseWorld = function (x, y) {
    const c = this.state.client;
    c.mouseX = x;
    c.mouseY = y;
    const w = this.renderer.screenToWorld(this.state, x, y);
    c.worldMouseX = w.x;
    c.worldMouseY = w.y;
  };

  Input.prototype.moveCameraToMinimap = function (x, y) {
    const rect = this.renderer.getMinimapRect();
    const c = this.state.client;
    const worldX = (x - rect.x) / rect.w * Config.world.width;
    const worldY = (y - rect.y) / rect.h * Config.world.height;
    c.cameraX = worldX - (this.canvas.clientWidth - Config.ui.panelW) / c.zoom * 0.5;
    c.cameraY = worldY - this.canvas.clientHeight / c.zoom * 0.5;
    c.cameraX = Simulation.clamp(c.cameraX, 0, Config.world.width - (this.canvas.clientWidth - Config.ui.panelW) / c.zoom);
    c.cameraY = Simulation.clamp(c.cameraY, 0, Config.world.height - this.canvas.clientHeight / c.zoom);
    c.message = "已切换地图区域";
  };

  Input.prototype.isOnMinimap = function (x, y) {
    const rect = this.renderer.getMinimapRect();
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  };

  Input.prototype.findUnitAtScreen = function (x, y, predicate) {
    let best = null;
    let bestD = Infinity;
    for (const unit of this.state.units) {
      if (unit.hp <= 0 || predicate && !predicate(unit)) continue;
      const sp = this.renderer.worldToScreen(this.state, unit.x, unit.y);
      const r = Config.unitTypes[unit.type].radius * this.state.client.zoom + 8;
      const d = Simulation.dist(sp.x, sp.y, x, y);
      if (d <= r && d < bestD) {
        best = unit;
        bestD = d;
      }
    }
    return best;
  };

  Input.prototype.selectIds = function (ids, message) {
    const alive = new Set(this.state.units.filter((u) => u.faction === 1 && u.hp > 0).map((u) => u.id));
    this.state.client.selectedIds = ids.filter((id) => alive.has(id));
    this.state.client.message = message || (this.state.client.selectedIds.length ? "已选择 " + this.state.client.selectedIds.length + " 个单位" : "未选择单位");
    if (this.state.client.selectedIds.length) State.queueSound(this.state, "select", 0.25);
  };

  Input.prototype.selectSameTypeInView = function (unit) {
    const ids = [];
    for (const other of this.state.units) {
      if (other.faction !== 1 || other.type !== unit.type || other.hp <= 0) continue;
      const sp = this.renderer.worldToScreen(this.state, other.x, other.y);
      if (sp.x >= Config.ui.panelW && sp.x <= this.canvas.clientWidth && sp.y >= 0 && sp.y <= this.canvas.clientHeight) {
        ids.push(other.id);
      }
    }
    this.selectIds(ids, "已选择视野内所有 " + Config.unitTypes[unit.type].name);
  };

  Input.prototype.onKeyDown = function (event) {
    const key = event.key.toLowerCase();
    if (Audio) Audio.unlock();
    if (!this.isEditingControl(event)) this.keys.add(key);
    if (this.isEditingControl(event)) return;

    if (key === "escape") {
      if (this.state.client.techOverlayOpen) {
        this.state.client.techOverlayOpen = false;
        event.preventDefault();
        return;
      }
      this.state.client.placementType = null;
      return;
    }

    if (key === "k") {
      this.state.client.techOverlayOpen = !this.state.client.techOverlayOpen;
      this.state.client.placementType = null;
      this.state.client.message = this.state.client.techOverlayOpen ? "科技树已打开" : "科技树已关闭";
      event.preventDefault();
      return;
    }

    if (key === "m") {
      this.state.client.soundEnabled = !this.state.client.soundEnabled;
      this.state.client.message = this.state.client.soundEnabled ? "声音已开启" : "声音已关闭";
      event.preventDefault();
      return;
    }

    if (/^[1-9]$/.test(key)) {
      if (event.ctrlKey || event.metaKey) {
        this.state.client.controlGroups[key] = this.state.client.selectedIds.slice();
        this.state.client.message = "编队 " + key + " 已保存";
        State.queueSound(this.state, "command", 0.2);
      } else {
        const group = this.state.client.controlGroups[key] || [];
        this.selectIds(group, group.length ? "已选择编队 " + key : "编队 " + key + " 为空");
      }
      event.preventDefault();
      return;
    }

    const buildIdx = Config.buildHotkeys.indexOf(key);
    if (buildIdx >= 0 && buildIdx < Config.buildMenu.length && !event.ctrlKey && !event.metaKey) {
      this.onBuildButton(buildIdx);
      event.preventDefault();
    }
  };

  Input.prototype.onMouseMove = function (event) {
    const p = this.mousePos(event);
    this.updateMouseWorld(p.x, p.y);
    if (this.state.client.techOverlayOpen) {
      const node = this.renderer.techNodeAt ? this.renderer.techNodeAt(this.state, p.x, p.y) : null;
      this.state.client.hoverTechId = node ? node.tech.id : null;
      return;
    }
    if (this.state.client.minimapDragging) {
      this.moveCameraToMinimap(p.x, p.y);
      return;
    }
    if (this.state.client.dragging) {
      this.state.client.dragEnd = { x: p.x, y: p.y };
    }
  };

  Input.prototype.buttonAt = function (x, y) {
    if (x > Config.ui.panelW) return -1;
    const listTop = 76;
    const localY = y - listTop + this.state.client.buildScroll;
    const step = Config.ui.buttonH + Config.ui.buttonGap;
    const idx = Math.floor(localY / step);
    const inside = localY >= 0 && idx >= 0 && idx < Config.buildMenu.length &&
      localY - idx * step <= Config.ui.buttonH;
    return inside ? idx : -1;
  };

  Input.prototype.onBuildButton = function (idx) {
    const type = Config.buildMenu[idx];
    const def = Config.unitTypes[type];
    if (!def) return;
    const techStatus = Simulation.unitTechStatus(this.state, 1, type);
    if (!techStatus.ok) {
      this.state.client.message = techStatus.message;
      State.queueSound(this.state, "warning", 0.35);
      return;
    }
    if (def.building) {
      this.state.client.placementType = this.state.client.placementType === type ? null : type;
      this.state.client.message = def.name + "：" + (def.shoreBuilding ? "在建造车附近、靠水岸点击地图放置" : "在建造车附近点击地图放置");
      return;
    }
    if (def.requires && !this.state.units.some((u) => u.faction === 1 && u.type === def.requires && u.hp > 0)) {
      this.state.client.message = "需要先建造 " + Config.unitTypes[def.requires].name + " 才能生产 " + def.name;
      State.queueSound(this.state, "warning", 0.35);
      return;
    }
    this.state.commands.push({ type: "train", faction: 1, unitType: type });
    this.state.client.message = "正在生产 " + def.name;
  };

  Input.prototype.onMouseDown = function (event) {
    const p = this.mousePos(event);
    this.updateMouseWorld(p.x, p.y);
    const c = this.state.client;
    if (Audio) Audio.unlock();

    if (c.techOverlayOpen) {
      if (event.button === 2) {
        c.techOverlayOpen = false;
        return;
      }
      if (event.button !== 0) return;
      const action = this.renderer.techOverlayActionAt ? this.renderer.techOverlayActionAt(this.state, p.x, p.y) : null;
      if (action && action.type === "close") {
        c.techOverlayOpen = false;
        return;
      }
      if (action && action.type === "research") {
        this.state.commands.push({ type: "research", faction: 1, techId: action.tech.id });
        c.message = "尝试研究 " + action.tech.name;
        return;
      }
      return;
    }

    if (event.button === 2) {
      const selected = this.state.units.filter((u) => c.selectedIds.includes(u.id));
      if (event.altKey) {
        this.state.commands.push({ type: "setRally", faction: 1, x: c.worldMouseX, y: c.worldMouseY });
      } else if (selected.length) {
        const enemy = this.findUnitAtScreen(p.x, p.y, (u) => u.faction !== 1);
        if (enemy) {
          this.state.commands.push({
            type: "attack",
            faction: 1,
            unitIds: selected.map((u) => u.id),
            targetId: enemy.id
          });
          c.message = "攻击目标: " + Config.unitTypes[enemy.type].name;
        } else {
        this.state.commands.push({
          type: "move",
          faction: 1,
          unitIds: selected.map((u) => u.id),
          x: c.worldMouseX,
          y: c.worldMouseY
        });
        c.message = "移动命令: " + selected.length + " 个单位";
        }
      }
      c.placementType = null;
      return;
    }

    if (event.button !== 0) return;

    if (this.renderer.isOnTechButton && this.renderer.isOnTechButton(p.x, p.y)) {
      c.techOverlayOpen = true;
      c.placementType = null;
      c.message = "科技树已打开";
      return;
    }

    if (this.isOnMinimap(p.x, p.y)) {
      c.minimapDragging = true;
      this.moveCameraToMinimap(p.x, p.y);
      return;
    }

    const idx = this.buttonAt(p.x, p.y);
    if (idx >= 0) {
      this.onBuildButton(idx);
      return;
    }

    if (c.placementType) {
      this.state.commands.push({
        type: "place",
        faction: 1,
        unitType: c.placementType,
        x: c.worldMouseX,
        y: c.worldMouseY
      });
      c.message = "尝试放置 " + Config.unitTypes[c.placementType].name;
      c.placementType = null;
      return;
    }

    c.dragging = true;
    c.dragStart = { x: p.x, y: p.y };
    c.dragEnd = { x: p.x, y: p.y };
  };

  Input.prototype.onMouseUp = function (event) {
    const c = this.state.client;
    if (c.minimapDragging) {
      const p = this.mousePos(event);
      this.moveCameraToMinimap(p.x, p.y);
      c.minimapDragging = false;
      return;
    }
    if (!c.dragging) return;
    const p = this.mousePos(event);
    c.dragging = false;
    c.dragEnd = { x: p.x, y: p.y };

    const x1 = Math.min(c.dragStart.x, c.dragEnd.x);
    const y1 = Math.min(c.dragStart.y, c.dragEnd.y);
    const x2 = Math.max(c.dragStart.x, c.dragEnd.x);
    const y2 = Math.max(c.dragStart.y, c.dragEnd.y);
    const click = Math.abs(x2 - x1) < 5 && Math.abs(y2 - y1) < 5;
    const selected = [];

    const clickedUnit = click ? this.findUnitAtScreen(p.x, p.y, (u) => u.faction === 1) : null;
    if (clickedUnit) {
      const now = performance.now();
      const last = c.lastClick;
      if (last && last.type === clickedUnit.type && now - last.time < 360) {
        this.selectSameTypeInView(clickedUnit);
      } else {
        this.selectIds([clickedUnit.id], "已选择 " + Config.unitTypes[clickedUnit.type].name);
      }
      c.lastClick = { time: now, type: clickedUnit.type, id: clickedUnit.id };
      c.dragStart = null;
      c.dragEnd = null;
      return;
    }

    for (const unit of this.state.units) {
      if (unit.faction !== 1 || unit.hp <= 0) continue;
      const sp = this.renderer.worldToScreen(this.state, unit.x, unit.y);
      const r = Config.unitTypes[unit.type].radius * c.zoom + 5;
      if (click) {
        if (Simulation.dist(sp.x, sp.y, p.x, p.y) <= r) selected.push(unit.id);
      } else if (sp.x >= x1 && sp.x <= x2 && sp.y >= y1 && sp.y <= y2) {
        selected.push(unit.id);
      }
    }
    this.selectIds(selected);
    c.dragStart = null;
    c.dragEnd = null;
  };

  Input.prototype.onWheel = function (event) {
    const p = this.mousePos(event);
    const c = this.state.client;
    event.preventDefault();
    if (c.techOverlayOpen) return;
    if (p.x <= Config.ui.panelW) {
      const listH = this.canvas.clientHeight - 238;
      const maxScroll = Math.max(0, Config.buildMenu.length * (Config.ui.buttonH + Config.ui.buttonGap) - listH);
      c.buildScroll = Simulation.clamp(c.buildScroll + event.deltaY, 0, maxScroll);
      return;
    }

    const before = this.renderer.screenToWorld(this.state, p.x, p.y);
    const factor = event.deltaY < 0 ? 1.12 : 0.89;
    c.zoom = Simulation.clamp(c.zoom * factor, 0.42, 1.65);
    const after = this.renderer.screenToWorld(this.state, p.x, p.y);
    c.cameraX += before.x - after.x;
    c.cameraY += before.y - after.y;
  };

  Input.prototype.update = function (dt) {
    const c = this.state.client;
    if (c.techOverlayOpen) return;
    const speed = 620 / c.zoom;
    if (this.keys.has("a")) c.cameraX -= speed * dt;
    if (this.keys.has("d")) c.cameraX += speed * dt;
    if (this.keys.has("w")) c.cameraY -= speed * dt;
    if (this.keys.has("s")) c.cameraY += speed * dt;
    if (this.keys.has("escape")) c.placementType = null;
    if (this.keys.has(" ")) this.state.paused = true;
    else this.state.paused = false;
    c.cameraX = Simulation.clamp(c.cameraX, 0, Config.world.width - (this.canvas.clientWidth - Config.ui.panelW) / c.zoom);
    c.cameraY = Simulation.clamp(c.cameraY, 0, Config.world.height - this.canvas.clientHeight / c.zoom);
  };

  window.RTS.Input = Input;
})();
