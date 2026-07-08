(function () {
  window.RTS = window.RTS || {};

  const GRID = 40;

  const unitTypes = {
    worker: {
      name: "建造车",
      cost: 80,
      hp: 120,
      radius: 15,
      speed: 90,
      range: 0,
      cooldown: 0,
      damage: 0,
      asset: "worker",
      role: "builder",
      desc: "建造建筑"
    },
    robot: {
      name: "地面机器人",
      cost: 100,
      hp: 140,
      radius: 15,
      speed: 120,
      range: 230,
      cooldown: 0.8,
      damage: 10,
      projectile: "bullet",
      asset: "robot",
      desc: "基础战斗单位"
    },
    drone: {
      name: "无人机",
      cost: 0,
      hp: 50,
      radius: 10,
      speed: 210,
      range: 210,
      cooldown: 0.55,
      damage: 4,
      projectile: "laser",
      flying: true,
      hidden: true,
      asset: "drone",
      desc: "由母舰自动释放"
    },
    artillery: {
      name: "炮兵",
      cost: 180,
      hp: 110,
      radius: 16,
      speed: 75,
      range: 520,
      cooldown: 2.8,
      damage: 35,
      splash: 45,
      splashDamage: 12,
      projectile: "shell",
      asset: "artillery",
      requires: "factory",
      requiresTech: ["electromagneticBallistics"],
      desc: "远程溅射"
    },
    bomber: {
      name: "轰炸机",
      cost: 240,
      hp: 100,
      radius: 18,
      speed: 120,
      range: 30 * GRID,
      cooldown: 0,
      damage: 35,
      splash: 45,
      splashDamage: 12,
      flying: true,
      asset: "bomber",
      requiresTech: ["nearOrbitAviation"],
      desc: "飞到目标上方投弹"
    },
    missileTruck: {
      name: "导弹车",
      cost: 320,
      hp: 200,
      radius: 18,
      speed: 75,
      range: 70 * GRID,
      cooldown: 12,
      damage: 10,
      splash: 26,
      splashDamage: 5,
      projectile: "missile",
      asset: "missileTruck",
      requires: "factory",
      requiresTech: ["smartMunitionProtocol"],
      desc: "一次发射15枚导弹"
    },
    aaTruck: {
      name: "防空车",
      cost: 220,
      hp: 180,
      radius: 17,
      speed: 95,
      range: 20 * GRID,
      cooldown: 5,
      damage: 0,
      projectile: "aa",
      asset: "aaTruck",
      requires: "factory",
      requiresTech: ["pointDefenseNetwork"],
      desc: "激光击落子弹和导弹"
    },
    gunboat: {
      name: "炮艇",
      cost: 180,
      hp: 190,
      radius: 21,
      speed: 115,
      range: 330,
      cooldown: 0.7,
      damage: 9,
      projectile: "bullet",
      naval: true,
      asset: "gunboat",
      requires: "navalYard",
      requiresTech: ["navalMagnetohydrodynamics"],
      desc: "水面高速火力"
    },
    destroyer: {
      name: "驱逐舰",
      cost: 360,
      hp: 340,
      radius: 30,
      speed: 78,
      range: 620,
      cooldown: 2.8,
      damage: 30,
      splash: 42,
      splashDamage: 10,
      projectile: "shell",
      naval: true,
      asset: "destroyer",
      requires: "navalYard",
      requiresTech: ["shipboardRailgun"],
      desc: "远程舰炮压制"
    },
    missileBoat: {
      name: "导弹艇",
      cost: 430,
      hp: 260,
      radius: 24,
      speed: 96,
      range: 760,
      cooldown: 5,
      damage: 14,
      splash: 30,
      splashDamage: 6,
      projectile: "missile",
      naval: true,
      asset: "missileBoat",
      requires: "navalYard",
      requiresTech: ["shipboardSmartMissile"],
      desc: "水面远程导弹"
    },
    mothership: {
      name: "母舰",
      cost: 600,
      hp: 650,
      radius: 32,
      speed: 60,
      range: 10 * GRID,
      cooldown: 0.25,
      damage: 6,
      projectile: "laser",
      flying: true,
      asset: "mothership",
      droneCap: 10,
      droneLaunchEvery: 5,
      requiresTech: ["carrierDroneSwarm"],
      desc: "自动释放小无人机"
    },
    turret: {
      name: "机枪塔",
      cost: 160,
      hp: 260,
      radius: 24,
      speed: 0,
      range: 300,
      cooldown: 0.35,
      damage: 7,
      projectile: "bullet",
      building: true,
      asset: "turret",
      desc: "固定防御"
    },
    missileSilo: {
      name: "导弹井",
      cost: 420,
      hp: 360,
      radius: 28,
      speed: 0,
      range: 800,
      cooldown: 4.5,
      damage: 22,
      splash: 44,
      splashDamage: 8,
      projectile: "missile",
      building: true,
      asset: "missileSilo",
      requiresTech: ["theaterStrategicFire"],
      desc: "远程导弹建筑"
    },
    laserTower: {
      name: "激光塔",
      cost: 260,
      hp: 300,
      radius: 25,
      speed: 0,
      range: 360,
      cooldown: 0.8,
      damage: 18,
      projectile: "laser",
      building: true,
      asset: "laserTower",
      requiresTech: ["directedEnergyDefense"],
      desc: "稳定单体伤害"
    },
    repairStation: {
      name: "维修站",
      cost: 190,
      hp: 280,
      radius: 25,
      speed: 0,
      range: 180,
      cooldown: 0,
      building: true,
      asset: "repair",
      requiresTech: ["nanoMaintenance"],
      desc: "维修附近己方单位"
    },
    miningMachine: {
      name: "采矿机",
      cost: 150,
      hp: 220,
      radius: 23,
      speed: 0,
      range: 0,
      cooldown: 0,
      building: true,
      asset: "miner",
      desc: "靠近矿点产钱"
    },
    factory: {
      name: "建造厂",
      cost: 260,
      hp: 520,
      radius: 34,
      speed: 0,
      range: 0,
      cooldown: 0,
      building: true,
      asset: "factory",
      desc: "重型陆军平台"
    },
    navalYard: {
      name: "海军船坞",
      cost: 300,
      hp: 470,
      radius: 36,
      speed: 0,
      range: 0,
      cooldown: 0,
      building: true,
      shoreBuilding: true,
      asset: "navalYard",
      desc: "靠水生产海军"
    },
    hq: {
      name: "主基地",
      cost: 0,
      hp: 1200,
      radius: 54,
      speed: 0,
      range: 0,
      cooldown: 0,
      building: true,
      hidden: true,
      asset: "turret",
      desc: "核心指挥建筑"
    }
  };

  const techTree = [
    {
      id: "frontierOutpost",
      name: "星际前哨标准装备",
      tier: 0,
      cost: 0,
      researchTime: 0,
      prereq: [],
      unlocks: ["worker", "robot", "factory", "navalYard", "turret", "miningMachine"],
      desc: "开局已掌握的未来前哨标准科技。"
    },
    {
      id: "electromagneticBallistics",
      name: "电磁弹道学",
      tier: 1,
      cost: 320,
      researchTime: 22,
      prereq: ["frontierOutpost"],
      unlocks: ["artillery"],
      desc: "解锁炮兵，开启远程陆战火力。"
    },
    {
      id: "navalMagnetohydrodynamics",
      name: "水面磁流推进",
      tier: 1,
      cost: 300,
      researchTime: 20,
      prereq: ["frontierOutpost"],
      unlocks: ["gunboat"],
      desc: "解锁炮艇，让海军开始控制河道。"
    },
    {
      id: "nearOrbitAviation",
      name: "近轨航空平台",
      tier: 1,
      cost: 340,
      researchTime: 24,
      prereq: ["frontierOutpost"],
      unlocks: ["bomber"],
      desc: "解锁轰炸机，建立近轨空中打击能力。"
    },
    {
      id: "nanoMaintenance",
      name: "纳米维护矩阵",
      tier: 1,
      cost: 260,
      researchTime: 18,
      prereq: ["frontierOutpost"],
      unlocks: ["repairStation"],
      desc: "解锁维修站，提高阵地持续作战能力。"
    },
    {
      id: "smartMunitionProtocol",
      name: "智能弹药协议",
      tier: 2,
      cost: 520,
      researchTime: 32,
      anyPrereq: ["electromagneticBallistics", "nearOrbitAviation"],
      unlocks: ["missileTruck"],
      desc: "解锁导弹车，提供超远程智能弹药齐射。"
    },
    {
      id: "pointDefenseNetwork",
      name: "点防御网络",
      tier: 2,
      cost: 430,
      researchTime: 28,
      prereq: ["electromagneticBallistics"],
      unlocks: ["aaTruck"],
      desc: "解锁防空车，拦截子弹与导弹。"
    },
    {
      id: "directedEnergyDefense",
      name: "定向能防御",
      tier: 2,
      cost: 500,
      researchTime: 30,
      prereq: ["pointDefenseNetwork"],
      unlocks: ["laserTower"],
      desc: "解锁激光塔，提供稳定定向能防御。"
    },
    {
      id: "shipboardRailgun",
      name: "舰载电磁炮",
      tier: 2,
      cost: 520,
      researchTime: 32,
      prereq: ["navalMagnetohydrodynamics"],
      unlocks: ["destroyer"],
      desc: "解锁驱逐舰，获得远程舰炮压制能力。"
    },
    {
      id: "shipboardSmartMissile",
      name: "舰载智能导弹",
      tier: 2,
      cost: 560,
      researchTime: 34,
      prereq: ["navalMagnetohydrodynamics"],
      unlocks: ["missileBoat"],
      desc: "解锁导弹艇，增强水面远程打击。"
    },
    {
      id: "airGroundFirelink",
      name: "空地火控链路",
      tier: 2,
      cost: 520,
      researchTime: 30,
      prereq: ["nearOrbitAviation"],
      unlocks: [],
      desc: "强化轰炸机目标链路，为海空联合科技铺路。"
    },
    {
      id: "theaterStrategicFire",
      name: "战区战略火力",
      tier: 3,
      cost: 800,
      researchTime: 42,
      prereq: ["smartMunitionProtocol"],
      unlocks: ["missileSilo"],
      desc: "解锁导弹井，建立固定战略火力。"
    },
    {
      id: "fleetFireControl",
      name: "舰队火控协同",
      tier: 3,
      cost: 780,
      researchTime: 40,
      anyPrereq: ["shipboardRailgun", "shipboardSmartMissile"],
      unlocks: [],
      desc: "强化舰队协同火控，提升海军战斗效率。"
    },
    {
      id: "airSeaJointCommand",
      name: "海空联合作战",
      tier: 3,
      cost: 820,
      researchTime: 44,
      prereq: ["nearOrbitAviation", "shipboardSmartMissile"],
      unlocks: [],
      desc: "让空军与导弹艇形成联合打击链。"
    },
    {
      id: "carrierDroneSwarm",
      name: "母舰级无人蜂群",
      tier: 3,
      cost: 900,
      researchTime: 46,
      prereq: ["nearOrbitAviation", "smartMunitionProtocol"],
      unlocks: ["mothership"],
      desc: "解锁母舰和自动无人机蜂群；T3 科技但允许中期出现。"
    },
    {
      id: "quantumCommandMesh",
      name: "量子指挥网格",
      tier: 3,
      cost: 900,
      researchTime: 45,
      tierPrereq: { tier: 2, count: 2 },
      unlocks: [],
      desc: "需要任意两个 T2 科技，提升全军指挥响应。"
    }
  ];

  window.RTS.Config = {
    grid: GRID,
    playerFaction: 1,
    enemyFaction: 2,
    world: {
      width: 6400,
      height: 4800,
      riverX: 3000,
      riverW: 600,
      bridgeY: 2320,
      bridgeH: 220,
      waterAreas: [
        {
          id: "centralRiver",
          name: "中央大河",
          x: 3000,
          y: 0,
          w: 600,
          h: 4800,
          bridges: [
            { name: "北桥", x: 2988, y: 980, w: 624, h: 145 },
            { name: "中央桥梁", x: 2988, y: 2320, w: 624, h: 220 },
            { name: "南桥", x: 2988, y: 3560, w: 624, h: 160 }
          ]
        },
        {
          id: "northTributary",
          name: "北部支流",
          x: 1400,
          y: 720,
          w: 4200,
          h: 260,
          bridges: [
            { name: "西北渡口", x: 2280, y: 700, w: 220, h: 300 },
            { name: "东北渡口", x: 4440, y: 700, w: 220, h: 300 }
          ]
        },
        {
          id: "southTributary",
          name: "南部支流",
          x: 900,
          y: 3560,
          w: 4620,
          h: 300,
          bridges: [
            { name: "西南渡口", x: 1640, y: 3540, w: 220, h: 340 },
            { name: "东南渡口", x: 3960, y: 3540, w: 220, h: 340 }
          ]
        },
        {
          id: "westHarbor",
          name: "蓝方港湾",
          x: 420,
          y: 3240,
          w: 860,
          h: 640,
          bridges: []
        },
        {
          id: "eastHarbor",
          name: "红方港湾",
          x: 5120,
          y: 720,
          w: 820,
          h: 640,
          bridges: []
        }
      ]
    },
    economy: {
      startCredits: 900,
      passiveIncome: 4,
      miningIncome: 22
    },
    factions: {
      1: { name: "蓝方", main: "#64a7ff", dark: "#183b74", glow: "rgba(100,167,255,0.55)" },
      2: { name: "红方", main: "#ff6e5f", dark: "#6b1e18", glow: "rgba(255,110,95,0.52)" }
    },
    unitTypes,
    techTree,
    buildMenu: [
      "worker",
      "robot",
      "factory",
      "artillery",
      "missileTruck",
      "aaTruck",
      "navalYard",
      "gunboat",
      "destroyer",
      "missileBoat",
      "bomber",
      "mothership",
      "turret",
      "missileSilo",
      "laserTower",
      "repairStation",
      "miningMachine"
    ],
    buildHotkeys: ["q", "e", "r", "t", "y", "u", "i", "o", "p", "z", "x", "c", "v", "b", "n", "g", "h"],
    visualStyles: [
      { id: "cartoon", name: "卡通图标" },
      { id: "scifi", name: "科幻装甲" },
      { id: "tactical", name: "战术军规" },
      { id: "neon", name: "霓虹线框" },
      { id: "spaceOpera", name: "银河星战" },
      { id: "pixelDreadnought", name: "像素战舰" }
    ],
    soundPresets: [
      { id: "classic", name: "经典战场" },
      { id: "scifi", name: "科幻脉冲" },
      { id: "arcade", name: "街机清脆" }
    ],
    aiDifficulties: {
      easy: {
        name: "简单",
        income: 0.55,
        trainDelay: 4.6,
        buildDelay: 16,
        waveDelay: 34,
        waveMin: 13,
        techSpeed: 0.55,
        attackRange: 0.75
      },
      normal: {
        name: "普通",
        income: 0.85,
        trainDelay: 3.4,
        buildDelay: 11,
        waveDelay: 25,
        waveMin: 10,
        techSpeed: 0.85,
        attackRange: 0.95
      },
      hard: {
        name: "困难",
        income: 1.15,
        trainDelay: 2.55,
        buildDelay: 8.8,
        waveDelay: 20,
        waveMin: 8,
        techSpeed: 1.15,
        attackRange: 1.08
      },
      expert: {
        name: "专家",
        income: 1.45,
        trainDelay: 2.05,
        buildDelay: 7,
        waveDelay: 16,
        waveMin: 7,
        techSpeed: 1.45,
        attackRange: 1.18
      },
      nightmare: {
        name: "噩梦",
        income: 1.85,
        trainDelay: 1.55,
        buildDelay: 5.5,
        waveDelay: 12,
        waveMin: 6,
        techSpeed: 1.8,
        attackRange: 1.35
      },
      death: {
        name: "死亡",
        income: 2.45,
        trainDelay: 1.05,
        buildDelay: 3.9,
        waveDelay: 8,
        waveMin: 4,
        techSpeed: 2.35,
        attackRange: 1.55
      }
    },
    ui: {
      panelW: 238,
      buttonH: 58,
      buttonGap: 8,
      padding: 14
    }
  };
})();
