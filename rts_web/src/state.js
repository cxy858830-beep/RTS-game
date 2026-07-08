(function () {
  window.RTS = window.RTS || {};

  const { Config } = window.RTS;

  function makeId(state) {
    state.nextId += 1;
    return state.nextId;
  }

  function createUnit(state, type, faction, x, y, extra) {
    const def = Config.unitTypes[type];
    const unit = Object.assign({
      id: makeId(state),
      type,
      faction,
      x,
      y,
      tx: x,
      ty: y,
      vx: 0,
      vy: 0,
      hp: def.hp,
      maxHp: def.hp,
      cooldown: Math.random() * Math.max(0.1, def.cooldown || 0.1),
      targetId: null,
      order: "idle",
      selected: false,
      aiTimer: 0,
      mode: "idle",
      homeX: x,
      homeY: y,
      carriedBombs: 3,
      parentId: null,
      sortieTimer: 0,
      droneLaunchTimer: 0,
      mineTimer: 0,
      flash: 0
    }, extra || {});
    state.units.push(unit);
    return unit;
  }

  function createProjectile(state, data) {
    const p = Object.assign({
      id: makeId(state),
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      faction: 1,
      ownerId: null,
      ownerType: "",
      targetId: null,
      targetX: 0,
      targetY: 0,
      type: "bullet",
      damage: 1,
      splash: 0,
      splashDamage: 0,
      age: 0,
      maxAge: 8,
      launchX: 0,
      launchY: 0,
      maxDistance: 0,
      radius: 4
    }, data);
    state.projectiles.push(p);
    return p;
  }

  function createExplosion(state, x, y, radius, color) {
    state.explosions.push({
      id: makeId(state),
      x,
      y,
      radius,
      age: 0,
      maxAge: 0.55,
      color: color || "rgba(255,180,60,0.9)"
    });
  }

  function createLaser(state, x1, y1, x2, y2, color, width) {
    state.lasers.push({
      id: makeId(state),
      x1,
      y1,
      x2,
      y2,
      color: color || "rgba(120,220,255,0.9)",
      width: width || 2,
      age: 0,
      maxAge: 0.16
    });
  }

  function findUnit(state, id) {
    return state.units.find((u) => u.id === id) || null;
  }

  function createAlert(state, text, level) {
    state.alerts.push({
      id: makeId(state),
      text,
      level: level || "info",
      age: 0,
      maxAge: 3.8
    });
  }

  function queueSound(state, type, intensity) {
    state.sounds.push({ type, intensity: intensity || 1 });
  }

  function createGameState() {
    const state = {
      nextId: 0,
      time: 0,
      paused: false,
      units: [],
      projectiles: [],
      explosions: [],
      lasers: [],
      alerts: [],
      sounds: [],
      commands: [],
      oreNodes: [],
      gameOver: false,
      winner: null,
      credits: {
        1: Config.economy.startCredits,
        2: Config.economy.startCredits
      },
      tech: {
        1: { researched: ["frontierOutpost"], currentResearch: null },
        2: { researched: ["frontierOutpost"], currentResearch: null }
      },
      bases: {
        1: { x: 800, y: 2400, rallyX: 1120, rallyY: 2400, hqId: null },
        2: { x: 5600, y: 2400, rallyX: 5280, rallyY: 2400, hqId: null }
      },
      ai: {
        difficulty: "normal",
        trainTimer: 2,
        orderTimer: 1,
        buildTimer: 4,
        rallyTimer: 2,
        attackWaveTimer: 10,
        scoutTimer: 6,
        researchTimer: 4,
        lastAttackCount: 0
      },
      client: {
        selectedIds: [],
        cameraX: 120,
        cameraY: 1880,
        zoom: 0.72,
        dragging: false,
        minimapDragging: false,
        dragStart: null,
        dragEnd: null,
        buildScroll: 0,
        placementType: null,
        techOverlayOpen: false,
        hoverTechId: null,
        controlGroups: {},
        lastClick: { time: 0, type: null, id: null },
        visualStyle: "pixelDreadnought",
        soundPreset: "classic",
        soundEnabled: true,
        volume: 0.55,
        advisorText: "AI助手：先占住矿点，再用导弹车和防空车推进。",
        advisorTimer: 0,
        mouseX: 0,
        mouseY: 0,
        worldMouseX: 0,
        worldMouseY: 0,
        hoverButton: -1,
        message: "左键框选，右键移动。点击左侧按钮生产或建造，K 打开科技树。"
      }
    };

    state.oreNodes.push(
      { x: 1200, y: 800, amount: 9999 },
      { x: 1600, y: 1400, amount: 9999 },
      { x: 600, y: 3200, amount: 9999 },
      { x: 1800, y: 3340, amount: 9999 },
      { x: 2900, y: 2200, amount: 9999 },
      { x: 3700, y: 2620, amount: 9999 },
      { x: 4800, y: 1120, amount: 9999 },
      { x: 5200, y: 1400, amount: 9999 },
      { x: 5000, y: 3400, amount: 9999 },
      { x: 5800, y: 4200, amount: 9999 },
      { x: 4000, y: 4000, amount: 9999 },
      { x: 2200, y: 4200, amount: 9999 }
    );

    state.bases[1].hqId = createUnit(state, "hq", 1, state.bases[1].x, state.bases[1].y).id;
    state.bases[2].hqId = createUnit(state, "hq", 2, state.bases[2].x, state.bases[2].y).id;

    createUnit(state, "worker", 1, 720, 2320);
    createUnit(state, "worker", 1, 740, 2480);
    createUnit(state, "robot", 1, 930, 2350);
    createUnit(state, "robot", 1, 1030, 2520);
    createUnit(state, "turret", 1, 740, 2160);
    createUnit(state, "miningMachine", 1, 1180, 820);
    createUnit(state, "factory", 1, 960, 2670);
    createUnit(state, "navalYard", 1, 2700, 2920);

    createUnit(state, "worker", 2, 5680, 2320);
    createUnit(state, "worker", 2, 5660, 2480);
    createUnit(state, "robot", 2, 5480, 2350);
    createUnit(state, "robot", 2, 5380, 2520);
    createUnit(state, "turret", 2, 5660, 2160);
    createUnit(state, "miningMachine", 2, 5200, 3400);
    createUnit(state, "factory", 2, 5440, 2670);
    createUnit(state, "navalYard", 2, 3900, 2920);

    return state;
  }

  window.RTS.State = {
    createGameState,
    createUnit,
    createProjectile,
    createExplosion,
    createLaser,
    createAlert,
    queueSound,
    findUnit
  };
})();
