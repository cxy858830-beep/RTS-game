(function () {
  window.RTS = window.RTS || {};

  const base = "https://cdn.jsdelivr.net/gh/hfg-gmuend/openmoji/color/svg/";
  const urls = {
    worker: base + "1F477.svg",
    robot: base + "1F916.svg",
    drone: base + "1F6F8.svg",
    artillery: base + "1F52B.svg",
    bomber: base + "2708.svg",
    missile: base + "1F680.svg",
    missileTruck: base + "1F69A.svg",
    aaTruck: base + "1F6E1.svg",
    gunboat: base + "1F6A4.svg",
    destroyer: base + "1F6A2.svg",
    missileBoat: base + "1F6A4.svg",
    mothership: base + "1F6F8.svg",
    turret: base + "1F3EF.svg",
    missileSilo: base + "1F680.svg",
    laserTower: base + "26A1.svg",
    repair: base + "1F527.svg",
    miner: base + "26CF.svg",
    factory: base + "1F3ED.svg",
    navalYard: base + "2693.svg"
  };

  const images = {};
  let pending = 0;
  let loaded = 0;

  function load() {
    Object.entries(urls).forEach(([key, url]) => {
      pending += 1;
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        loaded += 1;
      };
      img.onerror = () => {
        img.failed = true;
      };
      img.src = url;
      images[key] = img;
    });
  }

  function get(key) {
    const img = images[key];
    if (!img || img.failed || !img.complete || img.naturalWidth === 0) return null;
    return img;
  }

  window.RTS.Assets = {
    load,
    get,
    urls,
    stats: () => ({ loaded, pending })
  };
})();
