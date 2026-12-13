/* ============================================================================
 * js/welt/mexiko-erweiterung.js – Reines Domänenmodul für Erweiterung Mexiko
 * (Wüste/Dünen, Tiefe Schlucht, 3 Brücken, Hafen, Autogarage, Flughafen & F1)
 * WICHTIG: 0 Zugriffe auf AFRAME, THREE oder document (reines JavaScript).
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.mexikoErweiterung = '1.0.0';

  var KONFIG = {
    grenzen: { xMin: 385.0, xMax: 535.0, zMin: 105.0, zMax: 315.0 },
    basisHoehe: 0.35,
    hafen: { x: 422.0, z: 112.0 },
    autogarage: { xMin: 394.0, xMax: 414.0, zMin: 280.0, zMax: 298.0, hoehe: 0.35, tpX: 408.0, tpY: 0.45, tpZ: 286.0 },
    landebahn: { xMin: 458.0, xMax: 472.0, zMin: 140.0, zMax: 248.0, hoehe: 0.35 },
    schluchtBruecke: { xMin: 404.0, xMax: 418.0, zMin: 172.0, zMax: 190.0, hoehe: 0.85 },
    felsenBruecke: { xMin: 416.0, xMax: 430.0, zMin: 120.0, zMax: 138.0, hoehe: 2.20 },
    feld: { xMin: 478.0, xMax: 504.0, zMin: 118.0, zMax: 144.0, hoehe: 0.38 },
    highlights: { cx: 500.0, cz: 224.0 },
    boxengasse: { xMin: 526.0, xMax: 533.0, zMin: 186.0, zMax: 236.0, stopZ: 212.0 }
  };

  // Geschlossene GP-Formel-1-Strecke (Uhrzeigersinn, mit Überführungs-Brücke im SO)
  var WEGPUNKTE = [
    [522.0, 178.0, 0.35],
    [522.0, 232.0, 0.35],
    [520.0, 268.0, 0.65],
    [515.0, 294.0, 3.10],
    [496.0, 301.0, 1.50],
    [483.0, 286.0, 0.35],
    [483.0, 248.0, 0.35],
    [492.0, 224.0, 0.35],
    [483.0, 198.0, 0.35],
    [483.0, 162.0, 0.35],
    [504.0, 152.0, 0.35],
    [520.0, 158.0, 0.35]
  ];

  var f1Punkte = [];
  var laengeGesamt = 0;

  var zustand = {
    initialisiert: false,
    weltRegistriert: false,
    _behaltePos: false
  };

  function catmull(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }

  function istImGebiet(x, z) {
    if (typeof x !== 'number' || typeof z !== 'number') return false;
    var gr = KONFIG.grenzen;
    return x >= gr.xMin && x <= gr.xMax && z >= gr.zMin && z <= gr.zMax;
  }

  function istInRect(x, z, r) {
    return x >= r.xMin && x <= r.xMax && z >= r.zMin && z <= r.zMax;
  }

  function baueF1Strecke() {
    if (f1Punkte.length > 0) return;
    var n = WEGPUNKTE.length, schritte = 10, roh = [];
    for (var i = 0; i < n; i++) {
      var p0 = WEGPUNKTE[(i - 1 + n) % n], p1 = WEGPUNKTE[i];
      var p2 = WEGPUNKTE[(i + 1) % n], p3 = WEGPUNKTE[(i + 2) % n];
      for (var j = 0; j < schritte; j++) {
        var t = j / schritte;
        roh.push({
          x: catmull(p0[0], p1[0], p2[0], p3[0], t),
          z: catmull(p0[1], p1[1], p2[1], p3[1], t),
          y: Math.max(0.35, catmull(p0[2], p1[2], p2[2], p3[2], t))
        });
      }
    }

    var m = roh.length, sLauf = 0;
    for (var k = 0; k < m; k++) {
      var cur = roh[k], prev = roh[(k - 1 + m) % m], next = roh[(k + 1) % m];
      if (k > 0) sLauf += Math.hypot(cur.x - prev.x, cur.z - prev.z);
      var tx = next.x - prev.x, tz = next.z - prev.z;
      var tLen = Math.hypot(tx, tz) || 1;
      tx /= tLen; tz /= tLen;
      var nx = -tz, nz = tx;

      var prev2 = roh[(k - 3 + m) % m], next2 = roh[(k + 3) % m];
      var a1 = Math.atan2(cur.z - prev2.z, cur.x - prev2.x);
      var a2 = Math.atan2(next2.z - cur.z, next2.x - cur.x);
      var da = a2 - a1;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      var segDist = Math.hypot(next2.x - prev2.x, next2.z - prev2.z) || 1;

      f1Punkte.push({
        x: cur.x, y: cur.y, z: cur.z,
        tx: tx, tz: tz, nx: nx, nz: nz,
        yaw: Math.atan2(-tx, -tz),
        s: sLauf,
        kruemmung: da / segDist
      });
    }
    laengeGesamt = sLauf + Math.hypot(roh[0].x - roh[m - 1].x, roh[0].z - roh[m - 1].z);
  }

  function sucheNaechstenPunkt(x, z) {
    baueF1Strecke();
    var bestIdx = 0, bestD2 = Infinity;
    for (var i = 0; i < f1Punkte.length; i++) {
      var p = f1Punkte[i];
      var dx = x - p.x, dz = z - p.z;
      var d2 = dx * dx + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; bestIdx = i; }
    }
    var pt = f1Punkte[bestIdx];
    var quer = (x - pt.x) * pt.nx + (z - pt.z) * pt.nz;
    var abstand = Math.sqrt(bestD2);
    var inBox = istInRect(x, z, KONFIG.boxengasse);
    var inStop = inBox && Math.abs(z - KONFIG.boxengasse.stopZ) < 5.5;
    var untergrund = inBox ? 'boxengasse' : (abstand <= 4.6 ? 'asphalt' : (abstand <= 6.2 ? 'randstein' : 'sand'));
    return {
      index: bestIdx, s: pt.s,
      x: pt.x, y: pt.y, z: pt.z,
      tx: pt.tx, tz: pt.tz, nx: pt.nx, nz: pt.nz, yaw: pt.yaw,
      abstand: abstand, vorzeichenAbstand: quer,
      inBoxengasse: inBox, inBoxenstoppZone: inStop,
      untergrund: untergrund
    };
  }

  function punktBeiBogenlaenge(s) {
    baueF1Strecke();
    var zielS = ((s % laengeGesamt) + laengeGesamt) % laengeGesamt;
    for (var i = 0; i < f1Punkte.length - 1; i++) {
      if (f1Punkte[i + 1].s >= zielS) {
        var a = f1Punkte[i], b = f1Punkte[i + 1];
        var span = Math.max(0.001, b.s - a.s);
        var f = (zielS - a.s) / span;
        return {
          x: a.x + (b.x - a.x) * f,
          y: a.y + (b.y - a.y) * f,
          z: a.z + (b.z - a.z) * f,
          tx: a.tx, tz: a.tz, nx: a.nx, nz: a.nz, yaw: a.yaw, s: zielS, kruemmung: a.kruemmung
        };
      }
    }
    return f1Punkte[f1Punkte.length - 1];
  }

  function getTerrainHeight(x, z) {
    if (!istImGebiet(x, z)) return 0.0;

    // Brücken & flache Zonen zuerst
    if (istInRect(x, z, KONFIG.schluchtBruecke)) return KONFIG.schluchtBruecke.hoehe;
    if (istInRect(x, z, KONFIG.felsenBruecke)) return KONFIG.felsenBruecke.hoehe;
    if (istInRect(x, z, KONFIG.landebahn)) return KONFIG.landebahn.hoehe;
    if (istInRect(x, z, KONFIG.autogarage)) return KONFIG.autogarage.hoehe;
    if (istInRect(x, z, KONFIG.feld)) return KONFIG.feld.hoehe;

    // Tiefe Schlucht (Westrand + Querarm, unter -2,5 m)
    var inSchluchtNord = (x >= 389.0 && x <= 398.0 && z >= 182.0 && z <= 278.0);
    var inSchluchtQuer = (x >= 394.0 && x <= 432.0 && z >= 175.0 && z <= 185.0);
    if (inSchluchtNord || inSchluchtQuer) return -5.2;

    // F1-Strecke inklusive Überführungs-Brücke im Südosten
    var f1Info = sucheNaechstenPunkt(x, z);
    if (f1Info.abstand < 6.0 || istInRect(x, z, KONFIG.boxengasse)) return f1Info.y;

    // Felsen im Nordwesten beim Hafen
    var dFels = Math.hypot(x - 406.0, z - 130.0);
    if (dFels < 14.0) return 0.35 + (1.0 - dFels / 14.0) * 6.2;

    // Steigungen "langsam hoch" und "steil nach oben"
    if (x >= 415.0 && x <= 446.0 && z >= 256.0 && z <= 270.0) {
      return 0.35 + ((x - 415.0) / 31.0) * 3.2;
    }
    if (x >= 436.0 && x <= 450.0 && z >= 142.0 && z <= 172.0) {
      return 0.35 + (1.0 - (z - 142.0) / 30.0) * 6.4;
    }

    // Wüste mit welligen Sanddünen im Westteil
    if (x < 456.0 && z > 136.0 && z < 285.0) {
      var duene = 1.65 + 1.15 * Math.sin(x * 0.14) * Math.cos(z * 0.14);
      return Math.max(0.40, duene);
    }

    return KONFIG.basisHoehe;
  }

  function startaufstellung10() {
    baueF1Strecke();
    var slots = [];
    for (var i = 0; i < 10; i++) {
      var sPos = i * 4.2;
      var quer = (i % 2 === 0) ? -1.8 : 1.8;
      var pt = punktBeiBogenlaenge(sPos);
      slots.push({
        slotIndex: i,
        x: pt.x + pt.nx * quer,
        y: pt.y,
        z: pt.z + pt.nz * quer,
        yaw: pt.yaw,
        s: pt.s,
        quer: quer
      });
    }
    return slots;
  }

  function initialisiere() {
    baueF1Strecke();
    if (!zustand.weltRegistriert && EEP.welt && typeof EEP.welt.registriereZone === 'function') {
      EEP.welt.registriereZone({
        id: 'mexiko-erweiterung',
        name: 'Erweiterung Mexiko (Wüste, Flughafen & 10-Team-F1)',
        xMin: KONFIG.grenzen.xMin, xMax: KONFIG.grenzen.xMax,
        zMin: KONFIG.grenzen.zMin, zMax: KONFIG.grenzen.zMax,
        hoeheFn: function (x, z) { return getTerrainHeight(x, z); }
      });
      zustand.weltRegistriert = true;
    }
    zustand.initialisiert = true;
  }

  EEP.mexikoErweiterung = {
    konfig: KONFIG,
    zustand: zustand,
    get laenge() { baueF1Strecke(); return laengeGesamt; },
    get punkte() { baueF1Strecke(); return f1Punkte; },
    istImGebiet: istImGebiet,
    getTerrainHeight: getTerrainHeight,
    sucheNaechstenPunkt: sucheNaechstenPunkt,
    punktBeiBogenlaenge: punktBeiBogenlaenge,
    startaufstellung10: startaufstellung10,
    initialisiere: initialisiere
  };
})();
