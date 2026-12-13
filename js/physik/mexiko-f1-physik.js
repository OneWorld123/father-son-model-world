/* ============================================================================
 * js/physik/mexiko-f1-physik.js – Reine 10-Team Formel-1-Physik für Mexiko
 * WICHTIG: 0 Zugriffe auf AFRAME, THREE oder document (reines JavaScript).
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.mexikoF1Physik = '1.0.0';

  var WORLD_TO_KMH = 16.5;
  var MAX_KMH = 340.0;
  var BOOST_KMH = 358.0;
  var PIT_LIMIT_KMH = 80.0;
  var RENN_RUNDEN = 12;

  var MAX_V = MAX_KMH / WORLD_TO_KMH;
  var BOOST_V = BOOST_KMH / WORLD_TO_KMH;
  var PIT_LIMIT_V = PIT_LIMIT_KMH / WORLD_TO_KMH;

  var TEAMS = [
    { id: 'mercedes-12', name: 'Mercedes #12 (Lara)', nummer: 12, haupt: 0xcbd5e1, akzent: 0x06b6d4, tempo: 1.00 },
    { id: 'ferrari-16',  name: 'Ferrari #16',         nummer: 16, haupt: 0xdc2626, akzent: 0x0f172a, tempo: 0.99 },
    { id: 'mclaren-4',   name: 'McLaren #4',          nummer: 4,  haupt: 0xf97316, akzent: 0x0f172a, tempo: 0.98 },
    { id: 'redbull-1',   name: 'Red Bull #1',         nummer: 1,  haupt: 0x1e3a8a, akzent: 0xfacc15, tempo: 0.97 },
    { id: 'aston-14',    name: 'Aston Martin #14',    nummer: 14, haupt: 0x047857, akzent: 0x84cc16, tempo: 0.95 },
    { id: 'alpine-10',   name: 'Alpine #10',          nummer: 10, haupt: 0x2563eb, akzent: 0xec4899, tempo: 0.93 },
    { id: 'williams-23', name: 'Williams #23',        nummer: 23, haupt: 0x0284c7, akzent: 0x0f172a, tempo: 0.92 },
    { id: 'haas-27',     name: 'Haas #27',            nummer: 27, haupt: 0xf8fafc, akzent: 0xdc2626, tempo: 0.91 },
    { id: 'sauber-77',   name: 'Audi/Sauber #77',     nummer: 77, haupt: 0x16a34a, akzent: 0x0f172a, tempo: 0.90 },
    { id: 'rb-22',       name: 'Racing Bulls #22',    nummer: 22, haupt: 0x1d4ed8, akzent: 0xf8fafc, tempo: 0.89 }
  ];

  function clamp(v, minV, maxV) {
    return v < minV ? minV : (v > maxV ? maxV : v);
  }

  function normWinkel(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function erzeugeAuto(team, slot) {
    return {
      id: team.id,
      name: team.name,
      nummer: team.nummer,
      hauptFarbe: team.haupt,
      akzentFarbe: team.akzent,
      istSpieler: team.id === 'mercedes-12',
      x: slot.x,
      y: (slot.y || 0.35) + 0.33,
      z: slot.z,
      yaw: slot.yaw,
      pitch: 0,
      v: 0,
      kmh: 0,
      lenkWinkel: 0,
      radDrehung: 0,
      boostEnergie: 100,
      boostAktiv: false,
      fluegelOffen: false,
      bremsGluehen: 0,
      regenLeuchte: false,
      boxenstoppAktiv: false,
      boxenstoppTimer: 0,
      boxenstoppSperre: 0,
      s: slot.s,
      runde: 1,
      gesamtZeit: 0,
      zielErreicht: false,
      zielZeit: null,
      platz: 10 - slot.slotIndex,
      kiQuer: slot.quer,
      kiBasisQuer: slot.quer,
      kiTempoFaktor: team.tempo
    };
  }

  function erzeugeStartFeld(welt) {
    var slots = welt.startaufstellung10();
    var liste = [];
    for (var i = 0; i < TEAMS.length; i++) {
      liste.push(erzeugeAuto(TEAMS[i], slots[i]));
    }
    return liste;
  }

  function erzeugeStartampel() {
    return { phase: 'frei', roteLichter: 0, timer: 0, goTimer: 0 };
  }

  function starteAmpelSequenz(ampel) {
    if (!ampel) return;
    ampel.phase = 'ampel'; ampel.roteLichter = 1; ampel.timer = 0; ampel.goTimer = 0;
  }

  function aktualisiereStartampel(ampel, dt) {
    if (!ampel) return ampel;
    var step = Math.max(0, dt || 0);
    if (ampel.phase === 'ampel') {
      ampel.timer += step;
      if (ampel.roteLichter < 5) ampel.roteLichter = Math.min(5, 1 + Math.floor(ampel.timer / 0.70));
      else if (ampel.timer >= 3.50) { ampel.phase = 'go'; ampel.roteLichter = 0; ampel.goTimer = 1.8; }
    } else if (ampel.phase === 'go') {
      ampel.goTimer -= step;
      if (ampel.goTimer <= 0) { ampel.phase = 'frei'; ampel.goTimer = 0; }
    }
    return ampel;
  }

  function pruefeRundenFortschritt(auto, prevS, neuS, laenge) {
    if (prevS > laenge * 0.72 && neuS < laenge * 0.28) {
      auto.runde += 1;
      if (!auto.zielErreicht && auto.runde > RENN_RUNDEN) {
        auto.zielErreicht = true;
        auto.zielZeit = auto.gesamtZeit;
      }
      return true;
    }
    return false;
  }

  function schrittSpieler(auto, eingabe, dt, welt, alleAutos, ampel) {
    if (!auto || !welt) return false;
    var step = clamp(dt || 0.016, 0.001, 0.05);
    var inp = eingabe || {};
    var prevS = auto.s;

    var sInfo = welt.sucheNaechstenPunkt(auto.x, auto.z);
    auto.s = sInfo.s;
    if (auto.boxenstoppSperre > 0) auto.boxenstoppSperre = Math.max(0, auto.boxenstoppSperre - step);

    if (sInfo.inBoxenstoppZone && !auto.boxenstoppAktiv && Math.abs(auto.v) < 3.5 && auto.boxenstoppSperre <= 0) {
      auto.boxenstoppAktiv = true; auto.boxenstoppTimer = 2.5; auto.v = 0;
    }
    if (auto.boxenstoppAktiv) {
      auto.v = 0; auto.kmh = 0; auto.regenLeuchte = true;
      auto.boxenstoppTimer -= step;
      if (auto.boxenstoppTimer <= 0) {
        auto.boxenstoppAktiv = false; auto.boxenstoppTimer = 0; auto.boxenstoppSperre = 8.0;
      }
      return false;
    }
    if (ampel && ampel.phase === 'ampel') {
      auto.v = 0; auto.kmh = 0; auto.bremsGluehen = 0.4; auto.regenLeuchte = true;
      return false;
    }

    var kannBoost = Boolean(inp.boost) && auto.v > 2.0 && auto.boostEnergie > 2.0 && !sInfo.inBoxengasse;
    if (kannBoost) {
      auto.boostAktiv = true; auto.fluegelOffen = true;
      auto.boostEnergie = Math.max(0, auto.boostEnergie - 20.0 * step);
    } else {
      auto.boostAktiv = false; auto.fluegelOffen = false;
      auto.boostEnergie = Math.min(100, auto.boostEnergie + (inp.bremse ? 12.0 : 5.0) * step);
    }

    var gasKraft = 13.5 * (auto.boostAktiv ? 1.35 : 1.0);
    var cap = auto.boostAktiv ? BOOST_V : MAX_V;
    if (sInfo.untergrund === 'sand') cap = Math.min(cap, 8.0);
    if (inp.gas && auto.v < cap) auto.v = Math.min(cap, auto.v + gasKraft * step);
    if (inp.bremse) {
      if (auto.v > 0.2) { auto.v = Math.max(0, auto.v - 20.5 * step); auto.bremsGluehen = Math.min(1, auto.bremsGluehen + 4 * step); }
      else auto.v = Math.max(-4.2, auto.v - 5.0 * step);
    } else {
      auto.bremsGluehen = Math.max(0, auto.bremsGluehen - 2.6 * step);
    }
    if (!inp.gas || sInfo.untergrund === 'sand') {
      var drag = sInfo.untergrund === 'sand' ? 4.2 : 1.8;
      if (auto.v > 0) auto.v = Math.max(0, auto.v - drag * step);
      else if (auto.v < 0 && !inp.bremse) auto.v = Math.min(0, auto.v + drag * step);
    }

    if (sInfo.inBoxengasse) {
      auto.regenLeuchte = true;
      if (auto.v > PIT_LIMIT_V) auto.v = Math.max(PIT_LIMIT_V, auto.v - 14.0 * step);
    } else {
      auto.regenLeuchte = auto.boostAktiv;
    }

    var lenk = (inp.links ? 1 : 0) - (inp.rechts ? 1 : 0);
    auto.lenkWinkel += (lenk * 0.42 - auto.lenkWinkel) * Math.min(1, 10.0 * step);
    if (Math.abs(auto.v) > 0.15) {
      var fSpd = clamp(Math.abs(auto.v) / 6.0, 0.25, 1.0);
      var damp = 1.0 - 0.30 * clamp(Math.abs(auto.v) / MAX_V, 0, 1);
      var rate = lenk * 2.25 * fSpd * damp;
      if (auto.v < 0) rate = -rate;
      auto.yaw = normWinkel(auto.yaw + rate * step);
    }

    auto.x += -Math.sin(auto.yaw) * auto.v * step;
    auto.z += -Math.cos(auto.yaw) * auto.v * step;
    auto.radDrehung += (auto.v * step) / 0.34;

    var post = welt.sucheNaechstenPunkt(auto.x, auto.z);
    if (!post.inBoxengasse && post.abstand > 12.0) {
      var sign = post.vorzeichenAbstand >= 0 ? 1 : -1;
      auto.x = post.x + post.nx * sign * 11.8;
      auto.z = post.z + post.nz * sign * 11.8;
      auto.v *= 0.85;
    }

    if (alleAutos) {
      for (var i = 0; i < alleAutos.length; i++) {
        var o = alleAutos[i];
        if (!o || o.id === auto.id) continue;
        var dx = auto.x - o.x, dz = auto.z - o.z, d2 = dx * dx + dz * dz;
        if (d2 > 0.001 && d2 < 2.0 * 2.0) {
          var d = Math.sqrt(d2);
          auto.x += (dx / d) * (2.0 - d) * 0.5; auto.z += (dz / d) * (2.0 - d) * 0.5;
          auto.v *= 0.95;
        }
      }
    }

    var yVor = welt.punktBeiBogenlaenge(post.s + 2.0).y;
    var yRueck = welt.punktBeiBogenlaenge(post.s - 2.0).y;
    auto.pitch = clamp(Math.atan2(yVor - yRueck, 4.0), -0.35, 0.35);
    auto.y = post.y + 0.33;
    auto.s = post.s;
    auto.kmh = Math.round(Math.abs(auto.v) * WORLD_TO_KMH);
    if ((!ampel || ampel.phase !== 'ampel') && !auto.zielErreicht) auto.gesamtZeit += step;
    return pruefeRundenFortschritt(auto, prevS, auto.s, welt.laenge);
  }

  function schrittKI(auto, alleAutos, dt, welt, ampel) {
    if (!auto || !welt) return;
    var step = clamp(dt || 0.016, 0.001, 0.05);
    if (ampel && ampel.phase === 'ampel') { auto.v = 0; auto.kmh = 0; auto.regenLeuchte = true; return; }

    var prevS = auto.s;
    var pNah = welt.punktBeiBogenlaenge(auto.s + 8.5);
    var pFern = welt.punktBeiBogenlaenge(auto.s + 17.0);
    var kruem = Math.max(Math.abs(pNah.kruemmung), Math.abs(pFern.kruemmung));
    var zielV = MAX_V * 0.96 * auto.kiTempoFaktor;
    if (kruem > 0.018) zielV = clamp(3.0 / Math.sqrt(kruem), 10.0, MAX_V * 0.93) * auto.kiTempoFaktor;
    if (auto.zielErreicht) zielV = Math.min(zielV, 7.5);

    var targetQuer = auto.kiBasisQuer;
    if (alleAutos) {
      for (var i = 0; i < alleAutos.length; i++) {
        var o = alleAutos[i];
        if (!o || o.id === auto.id) continue;
        var ds = o.s - auto.s; if (ds < 0) ds += welt.laenge;
        if (ds > 0.5 && ds < 8.0) {
          var oInf = welt.sucheNaechstenPunkt(o.x, o.z);
          if (Math.abs(oInf.vorzeichenAbstand - auto.kiQuer) < 2.1) {
            targetQuer = oInf.vorzeichenAbstand >= 0 ? -2.4 : 2.4;
            if (ds < 4.5) zielV = Math.min(zielV, Math.max(8.5, o.v * 0.96));
          }
        }
      }
    }
    auto.kiQuer += (targetQuer - auto.kiQuer) * Math.min(1, 3.0 * step);

    if (auto.v < zielV) { auto.v = Math.min(zielV, auto.v + 13.5 * step); auto.bremsGluehen = 0; }
    else { auto.v = Math.max(zielV, auto.v - 16.5 * step); auto.bremsGluehen = 0.7; }

    var look = welt.punktBeiBogenlaenge(auto.s + 6.5);
    var zx = look.x + look.nx * auto.kiQuer, zz = look.z + look.nz * auto.kiQuer;
    var diff = normWinkel(Math.atan2(-(zx - auto.x), -(zz - auto.z)) - auto.yaw);
    auto.lenkWinkel = clamp(diff * 0.6, -0.35, 0.35);
    auto.yaw = normWinkel(auto.yaw + clamp(diff * 8.0 * step, -3.8 * step, 3.8 * step));

    auto.x += -Math.sin(auto.yaw) * auto.v * step;
    auto.z += -Math.cos(auto.yaw) * auto.v * step;
    auto.radDrehung += (auto.v * step) / 0.34;

    var cur = welt.sucheNaechstenPunkt(auto.x, auto.z);
    var cVor = welt.punktBeiBogenlaenge(cur.s + 2.0).y;
    var cRueck = welt.punktBeiBogenlaenge(cur.s - 2.0).y;
    auto.pitch = clamp(Math.atan2(cVor - cRueck, 4.0), -0.35, 0.35);
    auto.y = cur.y + 0.33;
    auto.s = cur.s;
    auto.kmh = Math.round(Math.abs(auto.v) * WORLD_TO_KMH);
    auto.regenLeuchte = false;
    if (!auto.zielErreicht) auto.gesamtZeit += step;
    pruefeRundenFortschritt(auto, prevS, auto.s, welt.laenge);
  }

  function berechnePlatzierungen(alleAutos, laenge) {
    if (!alleAutos || !alleAutos.length) return [];
    var s = alleAutos.slice().sort(function (a, b) {
      if (a.zielErreicht && b.zielErreicht) return (a.zielZeit || 0) - (b.zielZeit || 0);
      if (a.zielErreicht !== b.zielErreicht) return a.zielErreicht ? -1 : 1;
      return ((b.runde * laenge) + (b.s || 0)) - ((a.runde * laenge) + (a.s || 0));
    });
    for (var i = 0; i < s.length; i++) s[i].platz = i + 1;
    return s;
  }

  EEP.mexikoF1Physik = {
    WORLD_TO_KMH: WORLD_TO_KMH, MAX_KMH: MAX_KMH, BOOST_KMH: BOOST_KMH,
    RENN_RUNDEN: RENN_RUNDEN, TEAMS: TEAMS,
    erzeugeStartFeld: erzeugeStartFeld,
    erzeugeStartampel: erzeugeStartampel,
    starteAmpelSequenz: starteAmpelSequenz,
    aktualisiereStartampel: aktualisiereStartampel,
    schrittSpieler: schrittSpieler,
    schrittKI: schrittKI,
    berechnePlatzierungen: berechnePlatzierungen
  };
})();
