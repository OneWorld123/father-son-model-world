/* ============================================================================
 * js/welt/simpleplanes.js – Domänenlogik für das SimplePlanes-Archipel
 * (Wright Isles, kreuzende USS Tiny, Krakabloa, Yeager, Snowstone, 10 Ringe)
 * WICHTIG: 0 Zugriffe auf AFRAME, THREE oder document (reines JavaScript).
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.simpleplanes = '1.0.0';

  var KONFIG = {
    grenzen: { xMin: -322.0, xMax: -38.0, zMin: 118.0, zMax: 342.0 },
    basisHoehe: 0.30,
    youtubeVideoId: 'zCTJmXrgsFg', // Top Gun Anthem
    musikFadeSekunden: 3.0,
    musikZielLautstaerke: 0.70,
    inseln: [
      { id: 'wright',    name: 'Wright Isles',   cx: -220.0, cz: 212.0, rx: 46.0, rz: 42.0 },
      { id: 'krakabloa', name: 'Krakabloa',      cx:  -95.0, cz: 300.0, rx: 38.0, rz: 34.0 },
      { id: 'yeager',    name: 'Yeager Island',  cx: -285.0, cz: 300.0, rx: 30.0, rz: 28.0 },
      { id: 'snowstone', name: 'Snowstone',      cx: -205.0, cz: 315.0, rx: 22.0, rz: 16.0 },
      { id: 'stunt',     name: 'Stunt Island',   cx: -178.0, cz: 268.0, rx: 34.0, rz: 26.0 }
    ],
    pisten: [
      { id: 'wright-airport', name: 'Wright Airport', xMin: -252, xMax: -184, zMin: 188, zMax: 204, hoehe: 0.30 },
      { id: 'bandit-airport', name: 'Bandit Airport', xMin: -126, xMax:  -86, zMin: 314, zMax: 324, hoehe: 0.30 },
      { id: 'yeager-airport', name: 'Yeager Airport', xMin: -308, xMax: -262, zMin: 294, zMax: 306, hoehe: 0.30 },
      { id: 'snowstone-piste', name: 'Snowstone',     xMin: -220, xMax: -190, zMin: 311, zMax: 319, hoehe: 3.60 }
    ],
    rampe: { xMin: -204.0, xMax: -188.0, zMin: 230.0, zMax: 240.0, maxHoehe: 5.20 },
    vulkan: { cx: -85.0, cz: 295.0, radius: 24.0, hoehe: 37.5, kraterRadius: 4.5 },
    felsbogen: { x: -112.0, y: 11.0, z: 296.0 },
    skyParkBruecke: { x: -239.0, y: 9.5, z: 224.0 },
    leuchtturm: { x: -264.0, z: 282.0 },
    stuntBruecke: { xMin: -194.0, xMax: -182.0, zMin: 240.0, zMax: 254.0, hoehe: 0.35 },
    teleportSimplePlanes: { x: -236.0, y: 0.35, z: 210.0, rotY: -90 }
  };

  var ussTiny = {
    cx: -115.0,
    cz: 205.0,
    rx: 16.0,
    rz: 30.0,
    winkel: 0.0,
    tempoRad: 0.045,
    x: -99.0,
    y: 3.20,
    z: 205.0,
    yaw: Math.PI,
    laenge: 56.0,
    breite: 16.0,
    vx: 0.0,
    vz: 1.35
  };

  var RING_VORLAGEN = [
    { id: 1,  x: -160.0, y:  8.5, z: 196.0, radius: 9.0, yaw: -Math.PI * 0.5 },
    { id: 2,  x: -128.0, y: 12.0, z: 200.0, radius: 9.0, yaw: -Math.PI * 0.5 },
    { id: 3,  x:  -99.0, y: 10.5, z: 215.0, radius: 9.0, yaw:  Math.PI },
    { id: 4,  x: -105.0, y: 13.0, z: 258.0, radius: 9.0, yaw:  Math.PI },
    { id: 5,  x: -112.0, y: 11.0, z: 296.0, radius: 9.0, yaw:  0.25 },
    { id: 6,  x: -152.0, y: 16.0, z: 316.0, radius: 9.0, yaw:  Math.PI * 0.5 },
    { id: 7,  x: -205.0, y: 13.0, z: 315.0, radius: 9.0, yaw:  Math.PI * 0.5 },
    { id: 8,  x: -256.0, y: 12.0, z: 305.0, radius: 9.0, yaw:  Math.PI * 0.72 },
    { id: 9,  x: -270.0, y: 14.0, z: 260.0, radius: 9.0, yaw:  0.0 },
    { id: 10, x: -239.0, y:  9.5, z: 224.0, radius: 9.0, yaw: -0.35 }
  ];

  var ringZustand = {
    ringe: [],
    getroffenAnzahl: 0,
    timerAktiv: false,
    zeitSek: 0.0,
    abgeschlossen: false,
    abschlussZeitSek: null
  };

  var zustand = {
    initialisiert: false,
    weltRegistriert: false,
    kollisionRegistriert: false,
    _behaltePos: false
  };

  var musikZustand = {
    imGebiet: false,
    musikSpielt: false,
    musikLautstaerke: 0.0,
    musikPositionSek: 0.0
  };

  function resetRinge() {
    ringZustand.ringe = [];
    for (var i = 0; i < RING_VORLAGEN.length; i++) {
      var v = RING_VORLAGEN[i];
      ringZustand.ringe.push({ id: v.id, x: v.x, y: v.y, z: v.z, radius: v.radius, yaw: v.yaw, durchflogen: false });
    }
    ringZustand.getroffenAnzahl = 0;
    ringZustand.timerAktiv = false;
    ringZustand.zeitSek = 0.0;
    ringZustand.abgeschlossen = false;
    ringZustand.abschlussZeitSek = null;
  }

  function istInGebiet(x, z) {
    if (typeof x !== 'number' || typeof z !== 'number') return false;
    var gr = KONFIG.grenzen;
    return x >= gr.xMin && x <= gr.xMax && z >= gr.zMin && z <= gr.zMax;
  }

  function findeInselBei(x, z) {
    if (!istInGebiet(x, z)) return null;
    for (var i = 0; i < KONFIG.inseln.length; i++) {
      var ins = KONFIG.inseln[i];
      var dx = (x - ins.cx) / ins.rx;
      var dz = (z - ins.cz) / ins.rz;
      var nd = Math.sqrt(dx * dx + dz * dz);
      if (nd <= 1.0) return { insel: ins, normDist: nd };
    }
    var br = KONFIG.stuntBruecke;
    if (br && x >= br.xMin && x <= br.xMax && z >= br.zMin && z <= br.zMax) {
      return { insel: { id: 'stunt-bruecke', name: 'Stunt-Brücke' }, normDist: 0.5 };
    }
    return null;
  }

  function findePisteBei(x, z) {
    for (var i = 0; i < KONFIG.pisten.length; i++) {
      var p = KONFIG.pisten[i];
      if (x >= p.xMin && x <= p.xMax && z >= p.zMin && z <= p.zMax) return p;
    }
    return null;
  }

  function getTerrainHeight(x, z) {
    var deckInfo = istAufUssTinyDeck(x, ussTiny.y, z);
    if (deckInfo) return ussTiny.y;

    var info = findeInselBei(x, z);
    if (!info) return 0.0;

    var piste = findePisteBei(x, z);
    if (piste) return piste.hoehe;

    var br = KONFIG.stuntBruecke;
    if (br && x >= br.xMin && x <= br.xMax && z >= br.zMin && z <= br.zMax) return br.hoehe;

    var h = KONFIG.basisHoehe;
    if (info.normDist > 0.90) {
      var f = Math.max(0, Math.min(1, (1.0 - info.normDist) / 0.10));
      h = 0.14 + (KONFIG.basisHoehe - 0.14) * f;
    }

    // Mega-Rampe auf Wright Isles (steigt nach Osten an)
    var rm = KONFIG.rampe;
    if (x >= rm.xMin && x <= rm.xMax && z >= rm.zMin && z <= rm.zMax) {
      var rf = (x - rm.xMin) / (rm.xMax - rm.xMin);
      return KONFIG.basisHoehe + (rm.maxHoehe - KONFIG.basisHoehe) * rf;
    }

    // Krakabloa Vulkan-Kegel mit sanfter Kratermulde
    if (info.insel.id === 'krakabloa') {
      var vk = KONFIG.vulkan;
      var dv = Math.sqrt((x - vk.cx) * (x - vk.cx) + (z - vk.cz) * (z - vk.cz));
      if (dv < vk.radius) {
        var hv = KONFIG.basisHoehe + vk.hoehe * (1.0 - dv / vk.radius);
        if (dv < vk.kraterRadius) hv -= (vk.kraterRadius - dv) * 0.85;
        if (hv > h) h = hv;
      }
    }

    // Snowstone leichte Schnee-Anhöhe
    if (info.insel.id === 'snowstone') {
      var hs = KONFIG.basisHoehe + 4.8 * (1.0 - info.normDist);
      if (hs > h) h = hs;
    }

    return h;
  }

  function aktualisiereUssTiny(dt) {
    var step = Math.max(0, Math.min(dt || 0, 0.2));
    ussTiny.winkel = (ussTiny.winkel + ussTiny.tempoRad * step) % (Math.PI * 2);
    ussTiny.x = ussTiny.cx + Math.cos(ussTiny.winkel) * ussTiny.rx;
    ussTiny.z = ussTiny.cz + Math.sin(ussTiny.winkel) * ussTiny.rz;
    ussTiny.vx = -Math.sin(ussTiny.winkel) * ussTiny.rx * ussTiny.tempoRad;
    ussTiny.vz = Math.cos(ussTiny.winkel) * ussTiny.rz * ussTiny.tempoRad;
    ussTiny.yaw = Math.atan2(-ussTiny.vx, -ussTiny.vz);
    return ussTiny;
  }

  function istAufUssTinyDeck(x, y, z) {
    if (typeof x !== 'number' || typeof z !== 'number') return false;
    var dx = x - ussTiny.x;
    var dz = z - ussTiny.z;
    var c = Math.cos(ussTiny.yaw), s = Math.sin(ussTiny.yaw);
    var lokX = dx * c - dz * s;
    var lokZ = -dx * s - dz * c;
    var hoehePasst = typeof y !== 'number' || (y >= ussTiny.y - 1.2 && y <= ussTiny.y + 2.2);
    return Math.abs(lokX) <= (ussTiny.breite * 0.5 + 0.4) &&
      Math.abs(lokZ) <= (ussTiny.laenge * 0.5 + 0.5) &&
      hoehePasst;
  }

  function pruefeRinge(x, y, z, dt) {
    if (ringZustand.timerAktiv && !ringZustand.abgeschlossen && dt > 0) {
      ringZustand.zeitSek += dt;
    }
    var neuGetroffen = null;
    for (var i = 0; i < ringZustand.ringe.length; i++) {
      var rg = ringZustand.ringe[i];
      if (rg.durchflogen) continue;
      var dx = x - rg.x, dy = y - rg.y, dz = z - rg.z;
      if (dx * dx + dy * dy + dz * dz <= rg.radius * rg.radius) {
        rg.durchflogen = true;
        ringZustand.getroffenAnzahl += 1;
        if (!ringZustand.timerAktiv) ringZustand.timerAktiv = true;
        if (ringZustand.getroffenAnzahl >= ringZustand.ringe.length) {
          ringZustand.abgeschlossen = true;
          ringZustand.abschlussZeitSek = ringZustand.zeitSek;
        }
        neuGetroffen = rg;
        break;
      }
    }
    return neuGetroffen;
  }

  function weltAbfrageFn(x, z) {
    if (istAufUssTinyDeck(x, ussTiny.y, z)) {
      return { untergrund: 'strasse', hoehe: ussTiny.y, tiefe: 0, kontinent: 'simpleplanes', spitz: false };
    }
    var info = findeInselBei(x, z);
    if (!info) return null;

    var h = getTerrainHeight(x, z);
    var piste = findePisteBei(x, z);
    var ug = 'gras';
    var spitz = false;
    if (piste) {
      ug = 'strasse';
    } else if (info.normDist > 0.90) {
      ug = 'sand';
    } else if (h >= 3.0) {
      ug = 'fels';
      spitz = info.insel.id === 'krakabloa';
    }
    return { untergrund: ug, hoehe: h, tiefe: 0, kontinent: 'simpleplanes', spitz: spitz };
  }

  function aktualisiereMusik(dt, imGebiet, soundAktiv) {
    var step = Math.max(0, Math.min(dt || 0, 0.2));
    var aktiv = Boolean(imGebiet) && (soundAktiv !== false);
    musikZustand.imGebiet = Boolean(imGebiet);
    var rate = KONFIG.musikZielLautstaerke / KONFIG.musikFadeSekunden;
    if (aktiv) {
      musikZustand.musikSpielt = true;
      musikZustand.musikLautstaerke = Math.min(KONFIG.musikZielLautstaerke, musikZustand.musikLautstaerke + rate * step);
    } else {
      musikZustand.musikLautstaerke = Math.max(0.0, musikZustand.musikLautstaerke - rate * step);
      if (musikZustand.musikLautstaerke <= 0.005) {
        musikZustand.musikLautstaerke = 0.0;
        musikZustand.musikSpielt = false;
      }
    }
    return musikZustand;
  }

  function registriereKollisionen() {
    if (!EEP.kollision || typeof EEP.kollision.registriereHindernis !== 'function') return;
    var reg = EEP.kollision.registriereHindernis;
    reg({ id: 'sp-wright-tower', art: 'gebaeude', form: 'box', x: -206, z: 178, halbBreite: 2.2, halbTiefe: 2.2, yaw: 0, hoehe: 11.0 });
    reg({ id: 'sp-wright-hangar', art: 'gebaeude', form: 'box', x: -230, z: 178, halbBreite: 5.5, halbTiefe: 4.5, yaw: 0, hoehe: 5.5 });
    reg({ id: 'sp-skypark-haus1', art: 'gebaeude', form: 'box', x: -246, z: 224, halbBreite: 2.8, halbTiefe: 2.8, yaw: 0, hoehe: 13.0 });
    reg({ id: 'sp-skypark-haus2', art: 'gebaeude', form: 'box', x: -232, z: 224, halbBreite: 2.8, halbTiefe: 2.8, yaw: 0, hoehe: 15.0 });
    reg({ id: 'sp-yeager-leuchtturm', art: 'gebaeude', form: 'kreis', x: -264, z: 282, radius: 1.8, hoehe: 12.0 });
  }

  function initialisiere() {
    if (!zustand.initialisiert) {
      zustand.initialisiert = true;
      resetRinge();
    }
    if (!zustand.weltRegistriert && EEP.welt && typeof EEP.welt.registriereZone === 'function') {
      zustand.weltRegistriert = true;
      EEP.welt.registriereZone({
        id: 'kontinent-simpleplanes',
        name: 'SimplePlanes-Archipel',
        form: 'hoehenfunktion',
        kontinent: 'simpleplanes',
        untergrund: 'gras',
        prioritaet: 18,
        minX: KONFIG.grenzen.xMin,
        maxX: KONFIG.grenzen.xMax,
        minZ: KONFIG.grenzen.zMin,
        maxZ: KONFIG.grenzen.zMax,
        hoeheFn: getTerrainHeight,
        fn: weltAbfrageFn
      });
    }
    if (!zustand.kollisionRegistriert && EEP.kollision && typeof EEP.kollision.registriereHindernis === 'function') {
      zustand.kollisionRegistriert = true;
      registriereKollisionen();
    }
  }

  EEP.simpleplanes = {
    konfig: KONFIG,
    ussTiny: ussTiny,
    ringZustand: ringZustand,
    zustand: zustand,
    musikZustand: musikZustand,
    istInGebiet: istInGebiet,
    findeInselBei: findeInselBei,
    findePisteBei: findePisteBei,
    getTerrainHeight: getTerrainHeight,
    aktualisiereUssTiny: aktualisiereUssTiny,
    istAufUssTinyDeck: istAufUssTinyDeck,
    pruefeRinge: pruefeRinge,
    resetRinge: resetRinge,
    aktualisiereMusik: aktualisiereMusik,
    initialisiere: initialisiere
  };

  initialisiere();
})();
