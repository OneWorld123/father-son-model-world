/* ============================================================================
 * js/physik/rallye-physik.js – Reine 4x4 Berg-Rallye-Physik & 2 KI-Gegner
 * WICHTIG: 0 Zugriffe auf AFRAME, THREE oder document (reines JavaScript).
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.rallyePhysik = '1.0.0';

  var WORLD_TO_KMH = 9.0;
  var MAX_KMH = 195.0;
  var BOOST_KMH = 245.0;
  var MAX_V = MAX_KMH / WORLD_TO_KMH;
  var BOOST_V = BOOST_KMH / WORLD_TO_KMH;
  var BODEN_ABSTAND = 0.44;

  function clamp(v, minV, maxV) {
    return v < minV ? minV : (v > maxV ? maxV : v);
  }

  function normWinkel(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function erzeugeAuto(cfg) {
    return {
      id: cfg.id || 'rallye-1',
      name: cfg.name || 'Rallye #1',
      nummer: cfg.nummer || 1,
      istSpieler: Boolean(cfg.istSpieler),
      x: cfg.x || -454,
      y: (cfg.y || 0.55) + BODEN_ABSTAND,
      z: cfg.z || 256,
      yaw: typeof cfg.yaw === 'number' ? cfg.yaw : 0,
      pitch: 0,
      roll: 0,
      v: 0,
      vy: 0,
      kmh: 0,
      lenkWinkel: 0,
      radDrehung: 0,
      boostEnergie: 100,
      boostAktiv: false,
      driftAktiv: false,
      inDerLuft: false,
      untergrund: 'schotter',
      s: cfg.s || 0,
      runde: 1,
      cpIndex: 0,
      cpGesamt: 0,
      zeitSek: 0,
      platz: cfg.platz || 1,
      kiQuer: cfg.quer || 0,
      kiBasisQuer: cfg.quer || 0,
      kiTempoFaktor: cfg.kiTempoFaktor || 0.94
    };
  }

  function erzeugeStartFeld(welt) {
    var slots = welt.startaufstellung();
    var tempo = { 'rallye-1': 1.0, 'rallye-2': 0.96, 'rallye-3': 0.91 };
    return slots.map(function (sl, i) {
      return erzeugeAuto({
        id: sl.id, name: sl.name, nummer: sl.nummer,
        istSpieler: sl.id === 'rallye-1',
        x: sl.x, y: sl.y, z: sl.z, yaw: sl.yaw, s: sl.s,
        quer: sl.quer, platz: i + 1, kiTempoFaktor: tempo[sl.id] || 0.92
      });
    });
  }

  function aktualisiereCheckpoints(auto, welt) {
    var cps = welt.checkpoints;
    if (!cps || !cps.length) return false;
    var zielCp = cps[auto.cpIndex % cps.length];
    var d2 = (auto.x - zielCp.x) * (auto.x - zielCp.x) + (auto.z - zielCp.z) * (auto.z - zielCp.z);
    if (d2 <= (zielCp.radius + 3.0) * (zielCp.radius + 3.0)) {
      auto.cpIndex += 1;
      auto.cpGesamt += 1;
      if (auto.cpIndex >= cps.length) {
        auto.cpIndex = 0;
        auto.runde += 1;
      }
      return true;
    }
    return false;
  }

  function wendeGelaendeUndSteigungAn(auto, welt, step) {
    if (!welt.istAufInsel(auto.x, auto.z)) {
      // Sanfter Küstenschutz auf die sichere Inselmitte
      var pt = welt.sucheNaechstenPunkt(auto.x, auto.z);
      auto.x += (pt.x - auto.x) * 0.25;
      auto.z += (pt.z - auto.z) * 0.25;
      auto.v *= 0.80;
    }

    var bodenY = welt.getTerrainHeight(auto.x, auto.z);
    var zielY = bodenY + BODEN_ABSTAND;

    if (auto.inDerLuft || auto.y > zielY + 0.30) {
      auto.inDerLuft = true;
      auto.vy -= 17.0 * step;
      auto.y += auto.vy * step;
      if (auto.y <= zielY) {
        auto.y = zielY;
        auto.vy = 0;
        auto.inDerLuft = false;
      }
    } else {
      auto.y = zielY;
      auto.vy = 0;
    }

    // Steigung (Pitch) und Querneigung (Roll) aus dem Gelände bestimmen
    var fx = -Math.sin(auto.yaw), fz = -Math.cos(auto.yaw);
    var rx = Math.cos(auto.yaw), rz = -Math.sin(auto.yaw);
    var hVor = welt.getTerrainHeight(auto.x + fx * 1.6, auto.z + fz * 1.6);
    var hRueck = welt.getTerrainHeight(auto.x - fx * 1.6, auto.z - fz * 1.6);
    var hLinks = welt.getTerrainHeight(auto.x - rx * 1.1, auto.z - rz * 1.1);
    var hRechts = welt.getTerrainHeight(auto.x + rx * 1.1, auto.z + rz * 1.1);
    var sollPitch = clamp(Math.atan2(hVor - hRueck, 3.2), -0.55, 0.55);
    var sollRoll = clamp(Math.atan2(hRechts - hLinks, 2.2), -0.40, 0.40);
    auto.pitch += (sollPitch - auto.pitch) * Math.min(1, 10.0 * step);
    auto.roll += (sollRoll - auto.roll) * Math.min(1, 8.0 * step);
  }

  function schrittSpieler(auto, eingabe, dt, welt, alleAutos) {
    if (!auto || !welt) return false;
    var step = clamp(dt || 0.016, 0.001, 0.05);
    var inp = eingabe || {};

    var pInfo = welt.sucheNaechstenPunkt(auto.x, auto.z);
    auto.untergrund = pInfo.untergrund;
    auto.s = pInfo.s;

    var kannBoost = Boolean(inp.boost) && auto.boostEnergie > 2.0 && auto.v > 1.0;
    if (kannBoost) {
      auto.boostAktiv = true;
      auto.boostEnergie = Math.max(0, auto.boostEnergie - 20.0 * step);
    } else {
      auto.boostAktiv = false;
      auto.boostEnergie = Math.min(100, auto.boostEnergie + (inp.bremse ? 14.0 : 7.0) * step);
    }

    var maxV = auto.boostAktiv ? BOOST_V : MAX_V;
    if (pInfo.untergrund === 'gras') maxV *= 0.82;
    var gasKraft = 16.5 * (auto.boostAktiv ? 1.45 : 1.0);

    if (inp.gas) {
      if (auto.v < maxV) auto.v = Math.min(maxV, auto.v + gasKraft * step);
    } else if (inp.bremse) {
      if (auto.v > 0.25) auto.v = Math.max(0, auto.v - 24.0 * step);
      else auto.v = Math.max(-7.5, auto.v - 11.0 * step);
    } else {
      var drag = pInfo.untergrund === 'gras' ? 4.8 : 2.6;
      if (auto.v > 0) auto.v = Math.max(0, auto.v - drag * step);
      else if (auto.v < 0) auto.v = Math.min(0, auto.v + drag * step);
    }

    auto.driftAktiv = Boolean(inp.handbremse) && Math.abs(auto.v) > 4.0;
    if (auto.driftAktiv) auto.v = Math.max(4.0, auto.v - 6.0 * step);

    var lenk = (inp.links ? 1 : 0) - (inp.rechts ? 1 : 0);
    auto.lenkWinkel += (lenk * 0.44 - auto.lenkWinkel) * Math.min(1, 10.0 * step);
    if (Math.abs(auto.v) > 0.2) {
      var fSpd = clamp(Math.abs(auto.v) / 6.0, 0.30, 1.0);
      var dMult = auto.driftAktiv ? 1.42 : 1.0;
      var rate = lenk * 2.45 * fSpd * dMult;
      if (auto.v < 0) rate = -rate;
      auto.yaw = normWinkel(auto.yaw + rate * step);
    }

    auto.x += -Math.sin(auto.yaw) * auto.v * step;
    auto.z += -Math.cos(auto.yaw) * auto.v * step;
    auto.radDrehung += (auto.v * step) / 0.36;

    wendeGelaendeUndSteigungAn(auto, welt, step);

    // Sanfter Fahrzeug-Abstand
    if (alleAutos) {
      for (var i = 0; i < alleAutos.length; i++) {
        var o = alleAutos[i];
        if (!o || o.id === auto.id) continue;
        var dx = auto.x - o.x, dz = auto.z - o.z;
        var d2 = dx * dx + dz * dz;
        if (d2 > 0.001 && d2 < 2.2 * 2.2) {
          var d = Math.sqrt(d2);
          auto.x += (dx / d) * (2.2 - d) * 0.5;
          auto.z += (dz / d) * (2.2 - d) * 0.5;
        }
      }
    }

    auto.s = welt.sucheNaechstenPunkt(auto.x, auto.z).s;
    auto.kmh = Math.round(Math.abs(auto.v) * WORLD_TO_KMH);
    auto.zeitSek += step;
    return aktualisiereCheckpoints(auto, welt);
  }

  function schrittKI(auto, alleAutos, dt, welt) {
    if (!auto || !welt) return;
    var step = clamp(dt || 0.016, 0.001, 0.05);
    var pNah = welt.punktBeiBogenlaenge(auto.s + 8.0);
    var pFern = welt.punktBeiBogenlaenge(auto.s + 16.0);
    var kruem = Math.max(Math.abs(pNah.kruemmung), Math.abs(pFern.kruemmung));

    var zielV = MAX_V * 0.94 * auto.kiTempoFaktor;
    if (kruem > 0.020) {
      zielV = clamp(2.8 / Math.sqrt(kruem), 10.5, MAX_V * 0.90) * auto.kiTempoFaktor;
    }

    var targetQuer = auto.kiBasisQuer;
    if (alleAutos) {
      for (var i = 0; i < alleAutos.length; i++) {
        var o = alleAutos[i];
        if (!o || o.id === auto.id) continue;
        var ds = o.s - auto.s;
        if (ds < 0) ds += welt.laenge;
        if (ds > 0.5 && ds < 9.0) {
          var oInf = welt.sucheNaechstenPunkt(o.x, o.z);
          if (Math.abs(oInf.vorzeichenAbstand - auto.kiQuer) < 2.2) {
            targetQuer = oInf.vorzeichenAbstand >= 0 ? -2.2 : 2.2;
          }
        }
      }
    }
    auto.kiQuer += (targetQuer - auto.kiQuer) * Math.min(1, 3.0 * step);

    if (auto.v < zielV) auto.v = Math.min(zielV, auto.v + 15.0 * step);
    else auto.v = Math.max(zielV, auto.v - 18.0 * step);

    var look = welt.punktBeiBogenlaenge(auto.s + 6.5);
    var zx = look.x + look.nx * auto.kiQuer, zz = look.z + look.nz * auto.kiQuer;
    var diff = normWinkel(Math.atan2(-(zx - auto.x), -(zz - auto.z)) - auto.yaw);
    auto.lenkWinkel = clamp(diff * 0.6, -0.35, 0.35);
    auto.yaw = normWinkel(auto.yaw + clamp(diff * 7.5 * step, -3.5 * step, 3.5 * step));

    auto.x += -Math.sin(auto.yaw) * auto.v * step;
    auto.z += -Math.cos(auto.yaw) * auto.v * step;
    auto.radDrehung += (auto.v * step) / 0.36;

    wendeGelaendeUndSteigungAn(auto, welt, step);
    auto.s = welt.sucheNaechstenPunkt(auto.x, auto.z).s;
    auto.kmh = Math.round(Math.abs(auto.v) * WORLD_TO_KMH);
    auto.zeitSek += step;
    aktualisiereCheckpoints(auto, welt);
  }

  function berechnePlatzierungen(alleAutos, laenge) {
    if (!alleAutos || !alleAutos.length) return [];
    var s = alleAutos.slice().sort(function (a, b) {
      var pa = (a.runde * laenge) + (a.s || 0);
      var pb = (b.runde * laenge) + (b.s || 0);
      return pb - pa;
    });
    for (var i = 0; i < s.length; i++) s[i].platz = i + 1;
    return s;
  }

  EEP.rallyePhysik = {
    WORLD_TO_KMH: WORLD_TO_KMH,
    MAX_KMH: MAX_KMH,
    BOOST_KMH: BOOST_KMH,
    erzeugeStartFeld: erzeugeStartFeld,
    schrittSpieler: schrittSpieler,
    schrittKI: schrittKI,
    berechnePlatzierungen: berechnePlatzierungen
  };
})();
