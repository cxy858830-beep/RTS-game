(function () {
  window.RTS = window.RTS || {};

  const { Config, State } = window.RTS;

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function dist(a, b, c, d) {
    return Math.hypot(a - c, b - d);
  }

  function norm(dx, dy) {
    const d = Math.hypot(dx, dy);
    if (d < 0.001) return { x: 0, y: 0, d: 0 };
    return { x: dx / d, y: dy / d, d };
  }

  function defOf(unit) {
    return Config.unitTypes[unit.type];
  }

  function waterAreas() {
    if (Config.world.waterAreas && Config.world.waterAreas.length) return Config.world.waterAreas;
    return [{
      x: Config.world.riverX,
      y: 0,
      w: Config.world.riverW,
      h: Config.world.height,
      bridges: [{ x: Config.world.riverX - 12, y: Config.world.bridgeY, w: Config.world.riverW + 24, h: Config.world.bridgeH }]
    }];
  }

  function pointInRect(rect, x, y, pad) {
    const p = pad || 0;
    return x >= rect.x - p && x <= rect.x + rect.w + p &&
      y >= rect.y - p && y <= rect.y + rect.h + p;
  }

  function isEnemy(a, b) {
    return a && b && a.faction !== b.faction && a.hp > 0 && b.hp > 0;
  }

  function isWaterAt(x, y) {
    return waterAreas().some((area) => pointInRect(area, x, y));
  }

  function isBridgeAt(x, y) {
    return waterAreas().some((area) => pointInRect(area, x, y) &&
      (area.bridges || []).some((bridge) => pointInRect(bridge, x, y)));
  }

  function isInRiver(x, y) {
    return isWaterAt(x, y) && !isBridgeAt(x, y);
  }

  function isNearWater(x, y, distance) {
    const d = distance || 300;
    for (const area of waterAreas()) {
      const dx = Math.max(area.x - x, 0, x - (area.x + area.w));
      const dy = Math.max(area.y - y, 0, y - (area.y + area.h));
      if (Math.hypot(dx, dy) <= d) return true;
    }
    return false;
  }

  function canMoveTo(unit, x, y) {
    const def = defOf(unit);
    if (x < 20 || y < 20 || x > Config.world.width - 20 || y > Config.world.height - 20) return false;
    if (def.flying || def.building) return true;
    if (def.naval) return isWaterAt(x, y);
    return !isInRiver(x, y);
  }

  function techById(techId) {
    return (Config.techTree || []).find((tech) => tech.id === techId) || null;
  }

  function techName(techId) {
    const tech = techById(techId);
    return tech ? tech.name : techId;
  }

  function techState(state, faction) {
    if (!state.tech) state.tech = {};
    if (!state.tech[faction]) state.tech[faction] = { researched: ["frontierOutpost"], currentResearch: null };
    if (!Array.isArray(state.tech[faction].researched)) state.tech[faction].researched = ["frontierOutpost"];
    return state.tech[faction];
  }

  function hasTech(state, faction, techId) {
    return techState(state, faction).researched.includes(techId);
  }

  function countResearchedTier(state, faction, tier) {
    return (Config.techTree || []).filter((tech) => tech.tier === tier && hasTech(state, faction, tech.id)).length;
  }

  function techPrereqsMet(state, faction, tech) {
    const prereq = tech.prereq || [];
    if (prereq.some((id) => !hasTech(state, faction, id))) return false;
    const anyPrereq = tech.anyPrereq || [];
    if (anyPrereq.length && !anyPrereq.some((id) => hasTech(state, faction, id))) return false;
    if (tech.tierPrereq && countResearchedTier(state, faction, tech.tierPrereq.tier) < tech.tierPrereq.count) return false;
    return true;
  }

  function techLockReason(state, faction, tech) {
    const missing = (tech.prereq || []).filter((id) => !hasTech(state, faction, id));
    if (missing.length) return "需要先研究 " + missing.map(techName).join("、");
    const anyPrereq = tech.anyPrereq || [];
    if (anyPrereq.length && !anyPrereq.some((id) => hasTech(state, faction, id))) {
      return "需要先研究其中之一：" + anyPrereq.map(techName).join(" / ");
    }
    if (tech.tierPrereq) {
      const count = countResearchedTier(state, faction, tech.tierPrereq.tier);
      if (count < tech.tierPrereq.count) {
        return "需要先完成 " + tech.tierPrereq.count + " 个 T" + tech.tierPrereq.tier + " 科技";
      }
    }
    return "";
  }

  function researchStatus(state, faction, techId) {
    const tech = techById(techId);
    if (!tech) return { ok: false, state: "missing", message: "未知科技" };
    const ts = techState(state, faction);
    if (hasTech(state, faction, techId)) return { ok: false, state: "done", message: "已研究" };
    if (ts.currentResearch) return { ok: false, state: "busy", message: "正在研究 " + techName(ts.currentResearch.techId) };
    if (!techPrereqsMet(state, faction, tech)) return { ok: false, state: "locked", message: techLockReason(state, faction, tech) };
    if (state.credits[faction] < tech.cost) return { ok: false, state: "noCredits", message: "资金不足，无法研究 " + tech.name };
    return { ok: true, state: "available", message: "可以研究", tech };
  }

  function unitTechStatus(state, faction, unitType) {
    const def = Config.unitTypes[unitType];
    if (!def) return { ok: false, message: "未知单位或建筑" };
    const missing = (def.requiresTech || []).filter((id) => !hasTech(state, faction, id));
    if (missing.length) {
      return { ok: false, missing, message: "需要先研究 " + missing.map(techName).join("、") + " 才能使用 " + def.name };
    }
    return { ok: true, missing: [], message: "" };
  }

  function effectiveSpeed(state, unit) {
    const def = defOf(unit);
    let speed = def.speed || 0;
    if (def.naval && hasTech(state, unit.faction, "navalMagnetohydrodynamics")) speed *= 1.08;
    if (!def.building && hasTech(state, unit.faction, "quantumCommandMesh")) speed *= 1.05;
    return speed;
  }

  function effectiveRange(state, unit) {
    const def = defOf(unit);
    let range = def.range || 0;
    if (unit.type === "missileTruck" && hasTech(state, unit.faction, "smartMunitionProtocol")) range *= 1.05;
    if (unit.type === "destroyer" && hasTech(state, unit.faction, "shipboardRailgun")) range *= 1.08;
    if (unit.type === "aaTruck" && hasTech(state, unit.faction, "pointDefenseNetwork")) range *= 1.08;
    if (unit.type === "laserTower" && hasTech(state, unit.faction, "directedEnergyDefense")) range *= 1.05;
    if (def.naval && hasTech(state, unit.faction, "fleetFireControl")) range *= 1.07;
    if (unit.type === "bomber" && hasTech(state, unit.faction, "nearOrbitAviation")) range *= 1.05;
    if (unit.type === "bomber" && hasTech(state, unit.faction, "airGroundFirelink")) range *= 1.1;
    return range;
  }

  function effectiveCooldown(state, unit) {
    const def = defOf(unit);
    let cooldown = def.cooldown || 0;
    if (cooldown > 0 && hasTech(state, unit.faction, "quantumCommandMesh")) cooldown *= 0.95;
    return cooldown;
  }

  function effectiveDamage(state, unit, target) {
    const def = defOf(unit);
    let damage = def.damage || 0;
    if (unit.type === "bomber" && target && defOf(target).building && hasTech(state, unit.faction, "airGroundFirelink")) damage *= 1.1;
    if (unit.type === "bomber" && target && defOf(target).naval && hasTech(state, unit.faction, "airSeaJointCommand")) damage *= 1.15;
    if (unit.type === "missileBoat" && target && defOf(target).building && hasTech(state, unit.faction, "airSeaJointCommand")) damage *= 1.12;
    return damage;
  }

  function effectiveSplashRadius(state, unit, base) {
    let splash = base || 0;
    if ((unit.type === "missileTruck" || unit.type === "missileBoat" || unit.type === "missileSilo") &&
      hasTech(state, unit.faction, "theaterStrategicFire")) {
      splash *= 1.08;
    }
    return splash;
  }

  function canTrainUnit(state, faction, unitType) {
    return unitTechStatus(state, faction, unitType).ok && !!findProducer(state, faction, unitType);
  }

  function placementStatus(state, unitType, faction, x, y, options) {
    const def = Config.unitTypes[unitType];
    const opts = options || {};
    if (!def || !def.building) return { ok: false, message: "不是可建造建筑" };
    const techStatus = unitTechStatus(state, faction, unitType);
    if (!techStatus.ok) return techStatus;
    if (x < def.radius || y < def.radius || x > Config.world.width - def.radius || y > Config.world.height - def.radius) {
      return { ok: false, message: "建造位置超出地图边界" };
    }
    if (isWaterAt(x, y)) return { ok: false, message: "不能在水面建造" };
    if (def.shoreBuilding && !isNearWater(x, y, 320)) {
      return { ok: false, message: def.name + " 必须靠近河岸或港湾" };
    }
    if (opts.checkCredits !== false && state.credits[faction] < def.cost) {
      return { ok: false, message: "资金不足，无法建造 " + def.name };
    }
    if (opts.requireWorker !== false) {
      const nearOwnWorker = state.units.some((u) => u.faction === faction && u.type === "worker" && u.hp > 0 && dist(u.x, u.y, x, y) < 260);
      if (!nearOwnWorker) return { ok: false, message: "建筑必须放在建造车附近" };
    }
    for (const u of state.units) {
      if (u.hp <= 0) continue;
      if (dist(u.x, u.y, x, y) < def.radius + defOf(u).radius + 8) {
        return { ok: false, message: "这里太靠近其他单位或建筑" };
      }
    }
    return { ok: true, message: "" };
  }

  function findProducer(state, faction, unitType) {
    const def = Config.unitTypes[unitType];
    if (!def) return null;
    const required = def.requires;
    if (!required) {
      const base = state.bases[faction];
      if (!base) return null;
      const hq = State.findUnit(state, base.hqId);
      return hq && hq.hp > 0 ? hq : null;
    }
    return state.units.find((u) => u.faction === faction && u.type === required && u.hp > 0) || null;
  }

  function hasProducer(state, faction, unitType) {
    return !!findProducer(state, faction, unitType);
  }

  function clearSpawnPoint(state, x, y, radius, naval) {
    if (x < radius || y < radius || x > Config.world.width - radius || y > Config.world.height - radius) return false;
    if (naval ? !isWaterAt(x, y) : isInRiver(x, y)) return false;
    for (const u of state.units) {
      if (u.hp <= 0) continue;
      if (dist(u.x, u.y, x, y) < radius + defOf(u).radius + 8) return false;
    }
    return true;
  }

  function findSpawnPoint(state, producer, def) {
    const naval = !!def.naval;
    const radius = def.radius || 16;
    for (let ring = 65; ring <= 520; ring += 32) {
      for (let i = 0; i < 28; i += 1) {
        const angle = (i / 28) * Math.PI * 2 + ring * 0.017;
        const x = producer.x + Math.cos(angle) * ring;
        const y = producer.y + Math.sin(angle) * ring;
        if (clearSpawnPoint(state, x, y, radius, naval)) return { x, y };
      }
    }
    return null;
  }

  function canTarget(attacker, target) {
    if (!isEnemy(attacker, target)) return false;
    if (attacker.type === "bomber" && target.type === "drone") return false;
    return true;
  }

  function closestEnemy(state, unit, range, options) {
    let best = null;
    let bestD = Infinity;
    for (const other of state.units) {
      if (!canTarget(unit, other)) continue;
      if (options && options.noFlying && Config.unitTypes[other.type].flying) continue;
      const d = dist(unit.x, unit.y, other.x, other.y);
      if (d <= range && d < bestD) {
        best = other;
        bestD = d;
      }
    }
    return best;
  }

  function closestAllies(state, unit, range) {
    return state.units.filter((u) => u.faction === unit.faction && u.id !== unit.id && u.hp > 0)
      .map((u) => ({ unit: u, d: dist(unit.x, unit.y, u.x, u.y) }))
      .filter((entry) => entry.d <= range)
      .sort((a, b) => a.d - b.d)
      .map((entry) => entry.unit);
  }

  function alert(state, text, level) {
    State.createAlert(state, text, level);
    state.client.message = text;
  }

  function sound(state, type, intensity) {
    State.queueSound(state, type, intensity || 1);
  }

  function applyDamage(state, target, amount, sourceType) {
    if (!target || target.hp <= 0) return;
    if (target.type === "bomber" && sourceType !== "artillery" && sourceType !== "drone") return;
    const wasFull = target.hp === target.maxHp;
    target.hp -= amount;
    target.flash = 0.18;
    if (target.faction === 1 && target.type === "hq" && wasFull) {
      alert(state, "主基地遭到攻击", "danger");
      sound(state, "warning", 0.8);
    }
    if (target.hp <= 0) {
      target.hp = 0;
      State.createExplosion(state, target.x, target.y, Math.max(28, defOf(target).radius * 1.8), "rgba(255,95,70,0.9)");
      sound(state, "explosion", 0.9);
    }
  }

  function splashDamage(state, p, primary) {
    if (!p.splash) return;
    for (const u of state.units) {
      if (u.hp <= 0 || u.faction === p.faction) continue;
      const d = dist(p.x, p.y, u.x, u.y);
      if (d <= p.splash + defOf(u).radius) {
        const dmg = primary && primary.id === u.id ? p.damage : p.splashDamage;
        applyDamage(state, u, dmg, p.ownerType);
      }
    }
  }

  function spawnLinearProjectile(state, unit, target, kind) {
    const def = defOf(unit);
    const n = norm(target.x - unit.x, target.y - unit.y);
    const color = unit.faction === 1 ? "rgba(120,210,255,0.95)" : "rgba(255,130,95,0.95)";
    if (kind === "laser") {
      State.createLaser(state, unit.x, unit.y, target.x, target.y, color, unit.type === "mothership" ? 2 : 3);
      applyDamage(state, target, effectiveDamage(state, unit, target), unit.type);
      sound(state, "laser", unit.faction === 1 ? 0.4 : 0.25);
      return;
    }
    State.createProjectile(state, {
      x: unit.x,
      y: unit.y,
      vx: n.x * 520,
      vy: n.y * 520,
      faction: unit.faction,
      ownerId: unit.id,
      ownerType: unit.type,
      targetId: target.id,
      type: "bullet",
      damage: effectiveDamage(state, unit, target),
      radius: 3,
      maxAge: 2.2
    });
    sound(state, "fire", unit.faction === 1 ? 0.35 : 0.2);
  }

  function spawnShell(state, unit, target, offsetX, offsetY) {
    const def = defOf(unit);
    const sx = unit.x + (offsetX || 0);
    const sy = unit.y + (offsetY || 0);
    const n = norm(target.x - sx, target.y - sy);
    const speed = unit.type === "artillery" && hasTech(state, unit.faction, "electromagneticBallistics") ? 363 : 330;
    State.createProjectile(state, {
      x: sx,
      y: sy,
      vx: n.x * speed,
      vy: n.y * speed,
      faction: unit.faction,
      ownerId: unit.id,
      ownerType: unit.type,
      targetId: target.id,
      targetX: target.x,
      targetY: target.y,
      type: "shell",
      damage: effectiveDamage(state, unit, target),
      splash: def.splash || 42,
      splashDamage: def.splashDamage || 10,
      radius: 5,
      maxAge: 4
    });
    sound(state, "shell", unit.faction === 1 ? 0.5 : 0.28);
  }

  function missileTargetsFor(state, unit, limit) {
    const range = effectiveRange(state, unit);
    return state.units
      .filter((u) => canTarget(unit, u) && dist(unit.x, unit.y, u.x, u.y) <= range)
      .sort((a, b) => dist(unit.x, unit.y, a.x, a.y) - dist(unit.x, unit.y, b.x, b.y))
      .slice(0, limit || 20);
  }

  function spawnMissile(state, unit, target, side, launchIndex) {
    const def = defOf(unit);
    const n = norm(target.x - unit.x, target.y - unit.y);
    const px = -n.y;
    const py = n.x;
    const sideOffset = side * (def.radius + 8);
    const backOffset = -18 - (launchIndex % 3) * 4;
    const sx = unit.x + px * sideOffset + n.x * backOffset;
    const sy = unit.y + py * sideOffset + n.y * backOffset;
    State.createProjectile(state, {
      x: sx,
      y: sy,
      vx: n.x * 280,
      vy: n.y * 280,
      faction: unit.faction,
      ownerId: unit.id,
      ownerType: unit.type,
      targetId: target.id,
      targetX: target.x,
      targetY: target.y,
      type: "missile",
      damage: effectiveDamage(state, unit, target),
      splash: effectiveSplashRadius(state, unit, def.splash || 26),
      splashDamage: def.splashDamage || 5,
      radius: 6,
      maxAge: 15,
      launchX: sx,
      launchY: sy,
      maxDistance: 60 * Config.grid
    });
    sound(state, "missile", unit.faction === 1 ? 0.22 : 0.12);
  }

  function fireWeapon(state, unit, target) {
    const def = defOf(unit);
    if (!target) return;
    if (unit.type === "missileTruck" || unit.type === "missileBoat") {
      const targets = missileTargetsFor(state, unit, 20);
      if (targets.length === 0) return;
      const volley = unit.type === "missileBoat" ? (hasTech(state, unit.faction, "shipboardSmartMissile") ? 6 : 5) : 15;
      for (let i = 0; i < volley; i += 1) {
        spawnMissile(state, unit, targets[i % targets.length], i % 2 === 0 ? -1 : 1, i);
      }
      return;
    }
    if (unit.type === "missileSilo") {
      for (let i = 0; i < 3; i += 1) spawnMissile(state, unit, target, i - 1, i);
      return;
    }
    if (def.projectile === "shell") {
      spawnShell(state, unit, target, 0, 0);
      return;
    }
    spawnLinearProjectile(state, unit, target, def.projectile);
  }

  function updateMovement(state, unit, dt, units) {
    const def = defOf(unit);
    if (def.building || unit.hp <= 0) return;
    const n = norm(unit.tx - unit.x, unit.ty - unit.y);
    if (n.d < 4) {
      unit.vx = 0;
      unit.vy = 0;
      return;
    }

    let sepX = 0;
    let sepY = 0;
    for (const other of units) {
      if (other === unit || other.hp <= 0) continue;
      if (defOf(other).building) continue;
      const minD = def.radius + defOf(other).radius + 6;
      const d = dist(unit.x, unit.y, other.x, other.y);
      if (d > 0.01 && d < minD) {
        sepX += (unit.x - other.x) / d * (minD - d);
        sepY += (unit.y - other.y) / d * (minD - d);
      }
    }

    const moveX = n.x + sepX * 0.025;
    const moveY = n.y + sepY * 0.025;
    const m = norm(moveX, moveY);
    const speed = effectiveSpeed(state, unit);
    const nx = unit.x + m.x * speed * dt;
    const ny = unit.y + m.y * speed * dt;
    if (canMoveTo(unit, nx, ny)) {
      unit.x = clamp(nx, def.radius, Config.world.width - def.radius);
      unit.y = clamp(ny, def.radius, Config.world.height - def.radius);
      unit.vx = m.x * speed;
      unit.vy = m.y * speed;
    } else {
      unit.tx = unit.x;
      unit.ty = unit.y;
      unit.vx = 0;
      unit.vy = 0;
    }
  }

  function updateBomber(state, unit, dt) {
    if (unit.mode === "idle" || unit.mode === "return") {
      const target = closestEnemy(state, unit, effectiveRange(state, unit), { noFlying: true });
      if (target) {
        unit.mode = "bombing";
        unit.targetId = target.id;
        unit.tx = target.x;
        unit.ty = target.y;
        unit.carriedBombs = 3;
      } else if (unit.mode === "return") {
        unit.tx = unit.homeX;
        unit.ty = unit.homeY;
        if (dist(unit.x, unit.y, unit.homeX, unit.homeY) < 28) unit.mode = "idle";
      }
    }

    if (unit.mode === "bombing") {
      const target = State.findUnit(state, unit.targetId);
      if (!target || target.hp <= 0 || Config.unitTypes[target.type].flying) {
        unit.mode = "return";
        unit.tx = unit.homeX;
        unit.ty = unit.homeY;
      } else {
        unit.tx = target.x;
        unit.ty = target.y;
        if (dist(unit.x, unit.y, target.x, target.y) < 40 && unit.carriedBombs > 0 && unit.cooldown <= 0) {
          spawnShell(state, unit, target, (2 - unit.carriedBombs) * 8 - 8, -10);
          unit.carriedBombs -= 1;
          unit.cooldown = 0.35;
          if (unit.carriedBombs <= 0) {
            unit.mode = "return";
            unit.tx = unit.homeX;
            unit.ty = unit.homeY;
          }
        }
      }
    }

    updateMovement(state, unit, dt, state.units);
  }

  function updateDrone(state, unit, dt) {
    const parent = State.findUnit(state, unit.parentId);
    if (!parent || parent.hp <= 0) {
      unit.parentId = null;
      return;
    }
    unit.sortieTimer += dt;
    const sortie = unit.sortieTimer >= 5 && unit.sortieTimer <= 10;
    if (unit.sortieTimer > 10) unit.sortieTimer = 0;

    if (sortie) {
      const target = closestEnemy(state, parent, 30 * Config.grid);
      if (target) {
        unit.targetId = target.id;
        unit.tx = target.x;
        unit.ty = target.y;
      }
    } else {
      const angle = (unit.id * 1.7 + state.time * 1.2) % (Math.PI * 2);
      unit.targetId = null;
      unit.tx = parent.x + Math.cos(angle) * 70;
      unit.ty = parent.y + Math.sin(angle) * 70;
    }
    updateMovement(state, unit, dt, state.units);
  }

  function updateAaTruck(state, unit) {
    if (unit.cooldown > 0) return false;
    const range = effectiveRange(state, unit);
    let removed = 0;
    for (const p of state.projectiles) {
      if (removed >= 50) break;
      if (p.faction === unit.faction || p.type === "shell") continue;
      if (dist(unit.x, unit.y, p.x, p.y) <= range) {
        p.dead = true;
        removed += 1;
        State.createLaser(state, unit.x, unit.y, p.x, p.y, "rgba(130,230,255,0.95)", 2);
      }
    }
    if (removed > 0) {
      unit.cooldown = effectiveCooldown(state, unit);
      return true;
    }
    return false;
  }

  function updateRepairStation(state, unit, dt) {
    const def = defOf(unit);
    const allies = closestAllies(state, unit, def.range);
    const repairPerSecond = hasTech(state, unit.faction, "nanoMaintenance") ? 27.6 : 24;
    for (const ally of allies.slice(0, 3)) {
      if (ally.hp < ally.maxHp) {
        ally.hp = Math.min(ally.maxHp, ally.hp + repairPerSecond * dt);
        State.createLaser(state, unit.x, unit.y, ally.x, ally.y, "rgba(120,255,170,0.35)", 1);
      }
    }
  }

  function updateMining(state, unit, dt) {
    if (unit.type !== "miningMachine") return;
    const nearOre = state.oreNodes.some((ore) => ore.amount > 0 && dist(unit.x, unit.y, ore.x, ore.y) < 150);
    if (!nearOre) return;
    unit.mineTimer += dt;
    if (unit.mineTimer >= 1) {
      unit.mineTimer = 0;
      state.credits[unit.faction] += Config.economy.miningIncome;
    }
  }

  function updateMothership(state, unit, dt) {
    const def = defOf(unit);
    unit.droneLaunchTimer += dt;
    const drones = state.units.filter((u) => u.type === "drone" && u.parentId === unit.id && u.hp > 0);
    if (drones.length < def.droneCap && unit.droneLaunchTimer >= def.droneLaunchEvery) {
      unit.droneLaunchTimer = 0;
      const angle = drones.length * 0.7;
      State.createUnit(state, "drone", unit.faction, unit.x + Math.cos(angle) * 46, unit.y + Math.sin(angle) * 46, {
        parentId: unit.id,
        sortieTimer: Math.random() * 4
      });
    }
  }

  function updateUnitCombat(state, unit, dt) {
    const def = defOf(unit);
    if (unit.hp <= 0 || unit.type === "bomber" || unit.type === "drone") return;
    if (unit.type === "aaTruck") {
      if (updateAaTruck(state, unit)) return;
    }
    if (unit.type === "repairStation") {
      updateRepairStation(state, unit, dt);
      return;
    }
    const range = effectiveRange(state, unit);
    if (!range || !def.damage && unit.type !== "missileTruck" && unit.type !== "missileBoat") return;

    let target = State.findUnit(state, unit.targetId);
    const manualAttack = unit.order === "attack";
    if (manualAttack && target && canTarget(unit, target)) {
      const d = dist(unit.x, unit.y, target.x, target.y);
      if (d > range && !def.building) {
        unit.tx = target.x;
        unit.ty = target.y;
        return;
      }
    } else if (!target || !canTarget(unit, target) || dist(unit.x, unit.y, target.x, target.y) > range) {
      target = closestEnemy(state, unit, range);
      unit.targetId = target ? target.id : null;
      if (!target && manualAttack) unit.order = "idle";
    }

    if (target && unit.cooldown <= 0) {
      fireWeapon(state, unit, target);
      unit.cooldown = effectiveCooldown(state, unit);
    }
  }

  function updateDroneCombat(state, unit) {
    const target = State.findUnit(state, unit.targetId);
    if (!target || !canTarget(unit, target)) return;
    const def = defOf(unit);
    if (dist(unit.x, unit.y, target.x, target.y) <= effectiveRange(state, unit) && unit.cooldown <= 0) {
      fireWeapon(state, unit, target);
      unit.cooldown = effectiveCooldown(state, unit);
    }
  }

  function updateProjectiles(state, dt) {
    for (const p of state.projectiles) {
      if (p.dead) continue;
      p.age += dt;

      if (p.type === "missile") {
        const target = State.findUnit(state, p.targetId);
        if (target && target.hp > 0) {
          const n = norm(target.x - p.x, target.y - p.y);
          const speed = 280;
          p.vx = p.vx * 0.86 + n.x * speed * 0.14;
          p.vy = p.vy * 0.86 + n.y * speed * 0.14;
          p.targetX = target.x;
          p.targetY = target.y;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        const maxed = p.age >= p.maxAge || dist(p.x, p.y, p.launchX, p.launchY) >= p.maxDistance;
        const hit = target && target.hp > 0 && dist(p.x, p.y, target.x, target.y) < defOf(target).radius + 9;
        if (maxed || hit) {
          if (hit) splashDamage(state, p, target);
          else splashDamage(state, p, null);
          State.createExplosion(state, p.x, p.y, p.splash || 28);
          sound(state, "explosion", 0.5);
          p.dead = true;
        }
        continue;
      }

      if (p.type === "shell") {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const hitPoint = dist(p.x, p.y, p.targetX, p.targetY) < 12;
        if (p.age >= p.maxAge || hitPoint) {
          const target = State.findUnit(state, p.targetId);
          splashDamage(state, p, target);
          State.createExplosion(state, p.x, p.y, p.splash || 42);
          sound(state, "explosion", 0.6);
          p.dead = true;
        }
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const target = State.findUnit(state, p.targetId);
      if (target && target.hp > 0 && dist(p.x, p.y, target.x, target.y) < defOf(target).radius + p.radius) {
        applyDamage(state, target, p.damage, p.ownerType);
        sound(state, "hit", 0.18);
        p.dead = true;
      }
      if (p.age >= p.maxAge) p.dead = true;
    }
    state.projectiles = state.projectiles.filter((p) => !p.dead);
  }

  function applyCommand(state, cmd) {
    if (!cmd || !cmd.type) return;
    if (cmd.type === "move") {
      let moved = 0;
      for (const id of cmd.unitIds) {
        const u = State.findUnit(state, id);
        if (!u || u.faction !== cmd.faction || u.hp <= 0 || defOf(u).building) continue;
        if (!canMoveTo(u, cmd.x, cmd.y)) continue;
        u.tx = cmd.x;
        u.ty = cmd.y;
        u.targetId = null;
        u.order = "move";
        moved += 1;
      }
      if (moved > 0) sound(state, cmd.faction === 1 ? "command" : "none", 0.25);
      else if (cmd.faction === 1) alert(state, "目标地形不可通行：陆军走陆地，海军走水面", "warn");
      return;
    }

    if (cmd.type === "attack") {
      const target = State.findUnit(state, cmd.targetId);
      if (!target || target.faction === cmd.faction || target.hp <= 0) return;
      for (const id of cmd.unitIds) {
        const u = State.findUnit(state, id);
        if (!u || u.faction !== cmd.faction || u.hp <= 0 || defOf(u).building) continue;
        u.targetId = target.id;
        u.order = "attack";
        u.tx = target.x;
        u.ty = target.y;
      }
      sound(state, cmd.faction === 1 ? "command" : "none", 0.28);
      return;
    }

    if (cmd.type === "setRally") {
      const base = state.bases[cmd.faction];
      if (!base) return;
      base.rallyX = clamp(cmd.x, 0, Config.world.width);
      base.rallyY = clamp(cmd.y, 0, Config.world.height);
      if (cmd.faction === 1) alert(state, "集结点已设置", "info");
      sound(state, cmd.faction === 1 ? "command" : "none", 0.2);
      return;
    }

    if (cmd.type === "research") {
      const status = researchStatus(state, cmd.faction, cmd.techId);
      if (!status.ok) {
        if (cmd.faction === 1) {
          alert(state, status.message, "warn");
          if (status.state === "noCredits" || status.state === "locked" || status.state === "busy") sound(state, "warning", 0.45);
        }
        return;
      }
      const tech = status.tech;
      state.credits[cmd.faction] -= tech.cost;
      techState(state, cmd.faction).currentResearch = {
        techId: tech.id,
        remaining: tech.researchTime,
        total: tech.researchTime
      };
      if (cmd.faction === 1) {
        alert(state, "开始研究：" + tech.name, "info");
        sound(state, "build", 0.35);
      }
      return;
    }

    if (cmd.type === "train") {
      const def = Config.unitTypes[cmd.unitType];
      if (!def || def.hidden || def.building) return;
      const techStatus = unitTechStatus(state, cmd.faction, cmd.unitType);
      if (!techStatus.ok) {
        if (cmd.faction === 1) {
          alert(state, techStatus.message, "warn");
          sound(state, "warning", 0.45);
        }
        return;
      }
      const producer = findProducer(state, cmd.faction, cmd.unitType);
      if (!producer) {
        if (cmd.faction === 1) {
          const required = def.requires && Config.unitTypes[def.requires];
          alert(state, "需要先建造 " + (required ? required.name : "主基地") + " 才能生产 " + def.name, "warn");
          sound(state, "warning", 0.45);
        }
        return;
      }
      if (state.credits[cmd.faction] < def.cost) {
        if (cmd.faction === 1) {
          alert(state, "资金不足，无法生产 " + def.name, "warn");
          sound(state, "warning", 0.45);
        }
        return;
      }
      const spawn = findSpawnPoint(state, producer, def);
      if (!spawn) {
        if (cmd.faction === 1) alert(state, "没有可用出兵位置", "warn");
        return;
      }
      state.credits[cmd.faction] -= def.cost;
      const base = state.bases[cmd.faction];
      const u = State.createUnit(state, cmd.unitType, cmd.faction, spawn.x, spawn.y);
      if (def.naval) {
        const rallyIsWater = base && isWaterAt(base.rallyX || 0, base.rallyY || 0);
        u.tx = rallyIsWater ? base.rallyX : spawn.x;
        u.ty = rallyIsWater ? base.rallyY : spawn.y;
      } else {
        u.tx = base.rallyX || producer.x;
        u.ty = base.rallyY || producer.y;
      }
      u.order = "move";
      if (cmd.faction === 1) sound(state, "train", 0.45);
      return;
    }

    if (cmd.type === "place") {
      const def = Config.unitTypes[cmd.unitType];
      if (!def || !def.building) return;
      const status = placementStatus(state, cmd.unitType, cmd.faction, cmd.x, cmd.y);
      if (!status.ok) {
        if (cmd.faction === 1) {
          alert(state, status.message, "warn");
          if (status.message.indexOf("资金不足") >= 0) sound(state, "warning", 0.45);
        }
        return;
      }
      state.credits[cmd.faction] -= def.cost;
      State.createUnit(state, cmd.unitType, cmd.faction, cmd.x, cmd.y);
      if (cmd.faction === 1) {
        alert(state, def.name + " 已建造", "info");
        sound(state, "build", 0.45);
      }
    }
  }

  function updateAlerts(state, dt) {
    for (const a of state.alerts) a.age += dt;
    state.alerts = state.alerts.filter((a) => a.age < a.maxAge);
  }

  function updateResearch(state, dt) {
    for (const faction of [1, 2]) {
      const ts = techState(state, faction);
      const current = ts.currentResearch;
      if (!current) continue;
      current.remaining -= dt;
      if (current.remaining > 0) continue;
      const tech = techById(current.techId);
      if (tech && !ts.researched.includes(tech.id)) ts.researched.push(tech.id);
      ts.currentResearch = null;
      if (faction === 1 && tech) {
        alert(state, "科技完成：" + tech.name, "success");
        sound(state, "train", 0.55);
      }
    }
  }

  function updateAdvisor(state, dt) {
    const c = state.client;
    c.advisorTimer -= dt;
    if (c.advisorTimer > 0 || state.gameOver) return;
    c.advisorTimer = 8;
    const own = state.units.filter((u) => u.faction === 1 && u.hp > 0);
    const enemy = state.units.filter((u) => u.faction === 2 && u.hp > 0);
    const ownAa = own.filter((u) => u.type === "aaTruck").length;
    const enemyAir = enemy.filter((u) => Config.unitTypes[u.type].flying).length;
    const enemyShips = enemy.filter((u) => Config.unitTypes[u.type].naval).length;
    const ownShips = own.filter((u) => Config.unitTypes[u.type].naval).length;
    const ownMiners = own.filter((u) => u.type === "miningMachine").length;
    const ownMissiles = own.filter((u) => u.type === "missileTruck").length;
    const ownFactory = own.filter((u) => u.type === "factory").length;
    const ownNavalYard = own.filter((u) => u.type === "navalYard").length;
    const currentTech = techState(state, 1).currentResearch;
    if (currentTech) c.advisorText = "AI助手：正在研究 " + techName(currentTech.techId) + "，剩余 " + Math.ceil(currentTech.remaining) + " 秒。";
    else if (!hasTech(state, 1, "electromagneticBallistics")) c.advisorText = "AI助手：按 K 打开科技树，优先研究电磁弹道学或水面磁流推进。";
    else if (ownFactory === 0) c.advisorText = "AI助手：先建造建造厂，才能生产重型陆军。";
    else if (ownNavalYard === 0 && state.credits[1] > 450) c.advisorText = "AI助手：靠河岸放一个海军船坞，可以用舰艇控制河道。";
    else if (enemyShips > ownShips + 1) c.advisorText = "AI助手：敌方海军变多，建议补炮艇或导弹艇争夺河道。";
    else if (state.credits[1] > 700) c.advisorText = "AI助手：资金较多，可以连续生产导弹车、舰艇或母舰。";
    else if (enemyAir > ownAa) c.advisorText = "AI助手：敌方空中单位变多，建议补防空车。";
    else if (ownMiners < 2) c.advisorText = "AI助手：采矿机偏少，优先占住附近矿点。";
    else if (ownMissiles === 0) c.advisorText = "AI助手：可以造导弹车，用防空车保护推进。";
    else c.advisorText = "AI助手：陆军压桥，海军控河，逐步压制资源点。";
  }

  function updateWinLoss(state) {
    if (state.gameOver) return;
    const blueAlive = state.units.some((u) => u.faction === 1 && u.hp > 0);
    const redAlive = state.units.some((u) => u.faction === 2 && u.hp > 0);
    if (!redAlive && blueAlive) {
      state.gameOver = true;
      state.winner = 1;
      alert(state, "胜利：敌方单位已全部被击杀", "success");
      sound(state, "victory", 1);
    } else if (!blueAlive && redAlive) {
      state.gameOver = true;
      state.winner = 2;
      alert(state, "失败：我方单位已全部被击杀", "danger");
      sound(state, "defeat", 1);
    } else if (!blueAlive && !redAlive) {
      state.gameOver = true;
      state.winner = 0;
      alert(state, "平局：双方单位全部被击杀", "warn");
      sound(state, "defeat", 0.7);
    }
  }

  function unitsOf(state, faction) {
    return state.units.filter((u) => u.faction === faction && u.hp > 0);
  }

  function countType(list, type) {
    return list.filter((u) => u.type === type).length;
  }

  function enemyCanPlaceAt(state, unitType, x, y) {
    return placementStatus(state, unitType, 2, x, y, {
      requireWorker: false,
      checkCredits: false
    }).ok;
  }

  function aiPlaceNear(state, unitType, points) {
    const def = Config.unitTypes[unitType];
    if (!def || state.credits[2] < def.cost) return false;
    for (const p of points) {
      if (!enemyCanPlaceAt(state, unitType, p.x, p.y)) continue;
      state.credits[2] -= def.cost;
      State.createUnit(state, unitType, 2, p.x, p.y);
      return true;
    }
    return false;
  }

  function aiPreferredUnit(state) {
    const own = unitsOf(state, 2);
    const player = unitsOf(state, 1);
    const difficulty = Config.aiDifficulties[state.ai.difficulty] || Config.aiDifficulties.normal;
    const playerAir = player.filter((u) => Config.unitTypes[u.type].flying).length;
    const playerMissile = countType(player, "missileTruck") + countType(player, "missileSilo");
    const playerBuildings = player.filter((u) => Config.unitTypes[u.type].building).length;
    const ownAa = countType(own, "aaTruck");
    const ownArtillery = countType(own, "artillery");
    const ownMissile = countType(own, "missileTruck");
    const ownBombers = countType(own, "bomber");
    const ownMothers = countType(own, "mothership");
    const ownGunboats = countType(own, "gunboat");
    const ownDestroyers = countType(own, "destroyer");
    const ownMissileBoats = countType(own, "missileBoat");
    const t = state.time * difficulty.techSpeed;
    const can = (type) => canTrainUnit(state, 2, type) && state.credits[2] >= Config.unitTypes[type].cost;

    if (playerAir > ownAa && can("aaTruck")) return "aaTruck";
    if (playerMissile > ownAa + 1 && can("aaTruck")) return "aaTruck";
    if (playerBuildings >= 5 && ownArtillery < 4 && can("artillery")) return "artillery";
    if (t > 95 && ownDestroyers < 3 && can("destroyer")) return "destroyer";
    if (t > 75 && ownMissileBoats < 3 && can("missileBoat")) return "missileBoat";
    if (t > 45 && ownGunboats < 4 && can("gunboat")) return "gunboat";
    if (t > 80 && ownMothers < 2 && can("mothership")) return "mothership";
    if (t > 45 && ownMissile < 5 && can("missileTruck")) return "missileTruck";
    if (t > 35 && ownBombers < 3 && can("bomber")) return "bomber";
    if (ownArtillery < 3 && t > 25 && can("artillery")) return "artillery";
    if (Math.random() < 0.42) {
      if (can("missileTruck")) return "missileTruck";
      if (can("aaTruck")) return "aaTruck";
    }
    if (can("gunboat") && Math.random() < 0.25) return "gunboat";
    return "robot";
  }

  function aiHighValueTarget(state, attacker) {
    const candidates = unitsOf(state, 1);
    const scored = candidates.map((u) => {
      let score = 0;
      if (u.type === "hq") score += 1200;
      if (u.type === "mothership") score += 700;
      if (u.type === "destroyer" || u.type === "missileBoat") score += 520;
      if (u.type === "factory" || u.type === "navalYard") score += 470;
      if (u.type === "missileTruck" || u.type === "missileSilo") score += 420;
      if (u.type === "turret" || u.type === "laserTower") score += 260;
      if (u.type === "miningMachine") score += 230;
      if (Config.unitTypes[u.type].flying && attacker.type === "aaTruck") score += 500;
      score -= dist(attacker.x, attacker.y, u.x, u.y) * 0.12;
      return { unit: u, score };
    }).sort((a, b) => b.score - a.score);
    return scored.length ? scored[0].unit : null;
  }

  function aiPreferredResearch(state) {
    const player = unitsOf(state, 1);
    const playerAir = player.filter((u) => Config.unitTypes[u.type].flying).length;
    const playerShips = player.filter((u) => Config.unitTypes[u.type].naval).length;
    const playerBuildings = player.filter((u) => Config.unitTypes[u.type].building).length;
    const basePlan = [
      "electromagneticBallistics",
      "navalMagnetohydrodynamics",
      "nearOrbitAviation",
      "nanoMaintenance",
      "smartMunitionProtocol",
      "pointDefenseNetwork",
      "shipboardSmartMissile",
      "shipboardRailgun",
      "directedEnergyDefense",
      "airGroundFirelink",
      "carrierDroneSwarm",
      "theaterStrategicFire",
      "fleetFireControl",
      "airSeaJointCommand",
      "quantumCommandMesh"
    ];
    const reactive = [];
    if (playerShips > 0) reactive.push("navalMagnetohydrodynamics", "shipboardSmartMissile", "shipboardRailgun");
    if (playerAir > 0) reactive.push("electromagneticBallistics", "pointDefenseNetwork", "directedEnergyDefense");
    if (playerBuildings >= 4) reactive.push("electromagneticBallistics", "smartMunitionProtocol", "theaterStrategicFire");
    const plan = reactive.concat(basePlan);
    const seen = new Set();
    for (const techId of plan) {
      if (seen.has(techId)) continue;
      seen.add(techId);
      if (researchStatus(state, 2, techId).ok) return techId;
    }
    return null;
  }

  function updateAi(state, dt) {
    const ai = state.ai;
    const difficulty = Config.aiDifficulties[ai.difficulty] || Config.aiDifficulties.normal;
    ai.trainTimer -= dt;
    ai.orderTimer -= dt;
    ai.buildTimer -= dt;
    ai.rallyTimer -= dt;
    ai.attackWaveTimer -= dt;
    ai.scoutTimer -= dt;
    ai.researchTimer -= dt;

    const own = unitsOf(state, 2);
    const combat = own.filter((u) => !defOf(u).building && u.type !== "worker" && u.type !== "drone");
    const base = state.bases[2];
    const playerBase = state.bases[1];
    const pressure = Math.min(2.8, 1 + state.time / 180 * difficulty.techSpeed);

    if (ai.researchTimer <= 0) {
      ai.researchTimer = Math.max(4, 13 - difficulty.techSpeed * 2.2);
      const techId = aiPreferredResearch(state);
      if (techId) applyCommand(state, { type: "research", faction: 2, techId });
    }

    if (ai.trainTimer <= 0) {
      ai.trainTimer = Math.max(0.55, difficulty.trainDelay - state.time / 260 * difficulty.techSpeed);
      state.credits[2] += Math.round(32 * pressure * difficulty.income);
      const miners = countType(own, "miningMachine");
      const workers = countType(own, "worker");
      if (workers < 3 && state.credits[2] >= Config.unitTypes.worker.cost) {
        applyCommand(state, { type: "train", faction: 2, unitType: "worker" });
      } else if (miners < 3 && state.credits[2] >= Config.unitTypes.miningMachine.cost + 60) {
        ai.buildTimer = Math.min(ai.buildTimer, 0.2);
      } else {
        applyCommand(state, { type: "train", faction: 2, unitType: aiPreferredUnit(state) });
      }
    }

    if (ai.buildTimer <= 0) {
      ai.buildTimer = Math.max(2.4, difficulty.buildDelay - state.time / 180 * difficulty.techSpeed);
      const miners = own.filter((u) => u.type === "miningMachine");
      const nearbyEnemyOre = state.oreNodes
        .filter((ore) => ore.x > Config.world.width * 0.48)
        .sort((a, b) => dist(base.x, base.y, a.x, a.y) - dist(base.x, base.y, b.x, b.y));
      const factoryPoints = [
        { x: base.x - 220, y: base.y + 360 },
        { x: base.x - 320, y: base.y - 360 },
        { x: base.x - 520, y: base.y + 340 }
      ];
      const navalPoints = [
        { x: 3860, y: 2860 },
        { x: 3880, y: 3280 },
        { x: 4860, y: 1240 },
        { x: 4860, y: 1540 }
      ];
      if (countType(own, "factory") < 1 && aiPlaceNear(state, "factory", factoryPoints)) return;
      if (countType(own, "navalYard") < 1 && aiPlaceNear(state, "navalYard", navalPoints)) return;
      if (miners.length < 4) {
        const points = nearbyEnemyOre.map((ore) => ({ x: ore.x + 48, y: ore.y + 40 }));
        aiPlaceNear(state, "miningMachine", points);
      } else {
        const towerPoints = [
          { x: base.x - 180, y: base.y - 260 },
          { x: base.x - 240, y: base.y + 260 },
          { x: base.x - 520, y: base.y - 120 },
          { x: base.x - 520, y: base.y + 120 },
          { x: 3720, y: 2260 },
          { x: 3720, y: 2580 },
          { x: 4320, y: 2100 },
          { x: 4320, y: 2720 }
        ];
        const ownSilos = countType(own, "missileSilo");
        const ownLasers = countType(own, "laserTower");
        if (state.time * difficulty.techSpeed > 70 && ownSilos < Math.ceil(3 * difficulty.income)) aiPlaceNear(state, "missileSilo", towerPoints);
        else if (ownLasers < Math.ceil(5 * difficulty.income)) aiPlaceNear(state, "laserTower", towerPoints);
        else aiPlaceNear(state, "turret", towerPoints);
      }
    }

    if (ai.rallyTimer <= 0) {
      ai.rallyTimer = 4;
      const stageX = state.time < 60 ? 4840 : (state.time < 130 ? 3900 : 3120);
      base.rallyX = stageX;
      base.rallyY = 2400 + Math.sin(state.time * 0.08) * 260;
    }

    if (ai.scoutTimer <= 0) {
      ai.scoutTimer = 7.5;
      for (const u of combat) {
        const target = aiHighValueTarget(state, u);
        if (target && (u.type === "bomber" || u.type === "missileTruck" || u.type === "artillery" || u.type === "destroyer" || u.type === "missileBoat")) {
          u.targetId = target.id;
          u.order = "attack";
          u.tx = target.x;
          u.ty = target.y;
        }
      }
    }

    if (ai.orderTimer <= 0) {
      ai.orderTimer = 1.35;
      for (const u of combat) {
        const def = defOf(u);
        const close = closestEnemy(state, u, Math.max(def.range || 260, 360) * difficulty.attackRange);
        if (close) {
          u.targetId = close.id;
          u.order = "attack";
          if (!def.building && dist(u.x, u.y, close.x, close.y) > (def.range || 220) * 0.8 * difficulty.attackRange) {
            u.tx = close.x;
            u.ty = close.y;
          }
        } else if (dist(u.x, u.y, base.rallyX, base.rallyY) > 180) {
          u.tx = base.rallyX + (Math.random() - 0.5) * 180;
          u.ty = base.rallyY + (Math.random() - 0.5) * 180;
          u.order = "move";
        }
      }
    }

    const waveMin = state.time < 70 ? difficulty.waveMin : Math.max(3, difficulty.waveMin - 1);
    if (ai.attackWaveTimer <= 0 && combat.length >= waveMin) {
      ai.attackWaveTimer = Math.max(4, difficulty.waveDelay - state.time / 50 * difficulty.techSpeed);
      ai.lastAttackCount = combat.length;
      const primary = aiHighValueTarget(state, { x: base.x, y: base.y, type: "robot", faction: 2, hp: 1 });
      const targetX = primary ? primary.x : playerBase.x;
      const targetY = primary ? primary.y : playerBase.y;
      let sent = 0;
      for (const u of combat) {
        if (state.time < 50 / difficulty.techSpeed && dist(u.x, u.y, base.x, base.y) > 1200 * difficulty.attackRange) continue;
        u.tx = targetX + (Math.random() - 0.5) * 360;
        u.ty = targetY + (Math.random() - 0.5) * 360;
        if (primary) u.targetId = primary.id;
        u.order = "attack";
        sent += 1;
      }
      if (sent > 0 && state.time > 35) alert(state, "敌方发起一波进攻", "danger");
    }
  }

  function update(state, dt) {
    if (state.paused) return;
    dt = Math.min(dt, 0.05);
    state.time += dt;
    updateAlerts(state, dt);
    if (state.gameOver) return;

    const incomeTick = Math.floor(state.time) !== Math.floor(state.time - dt);
    if (incomeTick) {
      state.credits[1] += Config.economy.passiveIncome;
      state.credits[2] += Config.economy.passiveIncome;
    }

    while (state.commands.length) applyCommand(state, state.commands.shift());
    updateResearch(state, dt);
    updateAi(state, dt);

    for (const unit of [...state.units]) {
      if (unit.hp <= 0) continue;
      if (unit.cooldown > 0) unit.cooldown -= dt;
      if (unit.flash > 0) unit.flash -= dt;
      if (unit.type === "mothership") updateMothership(state, unit, dt);
      if (unit.type === "bomber") {
        updateBomber(state, unit, dt);
      } else if (unit.type === "drone") {
        updateDrone(state, unit, dt);
        updateDroneCombat(state, unit);
      } else {
        updateMovement(state, unit, dt, state.units);
        updateUnitCombat(state, unit, dt);
      }
      updateMining(state, unit, dt);
      if (unit.type === "mothership" && unit.hp < unit.maxHp) {
        unit.hp = Math.min(unit.maxHp, unit.hp + 3 * dt);
      }
    }

    updateProjectiles(state, dt);

    for (const effect of state.explosions) effect.age += dt;
    for (const beam of state.lasers) beam.age += dt;
    state.explosions = state.explosions.filter((e) => e.age < e.maxAge);
    state.lasers = state.lasers.filter((l) => l.age < l.maxAge);
    state.units = state.units.filter((u) => u.hp > 0);

    const selected = new Set(state.client.selectedIds);
    state.client.selectedIds = state.units.filter((u) => selected.has(u.id)).map((u) => u.id);
    updateAdvisor(state, dt);
    updateWinLoss(state);
  }

  window.RTS.Simulation = {
    update,
    isInRiver,
    isWaterAt,
    isNearWater,
    placementStatus,
    hasTech,
    techById,
    techName,
    researchStatus,
    unitTechStatus,
    canTrainUnit,
    canPlaceBuildingAt: (state, unitType, faction, x, y) => placementStatus(state, unitType, faction, x, y).ok,
    dist,
    clamp
  };
})();
