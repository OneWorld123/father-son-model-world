/* ============================================================================
 * js/welt/bandit-rallye.js – Reine Domänenlogik für Bandit Airport &
 * Bergische Rallye-Insel (0 Zugriffe auf AFRAME, THREE oder document)
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.banditRallye = '1.0.0';

  var KONFIG = {
    grenzen: { xMin: -498.0, xMax: -352.0, zMin: 152.0, zMax: 304.0 },
    zentrum: { x: -425.0, z: 228.0 },
    landebahn: { xMin: -478.0, xMax: -464.0, zMin: 184.0, zMax: 268.0, hoehe: 0.35 },
    gipfel: [
      { cx: -418.0, cz: 194.0, radius: 26.0, hoehe: 25.5 },
      { cx: -392.0, cz: 214.0, radius: 24.0, hoehe: 22.0 },
      { cx: -432.0, cz: 244.0, radius: 22.0, hoehe: 18.5 }
    ],
    bucht: { cx: -368.0, cz: 258.0, rx: 22.0, rz: 17.0 },
    teleportRallye: { x: -454.0, y: 0.50, z: 256.0, rotY: 0 }
  };

  // Geschlossene Bergische Rallye-Piste im Uhrzeigersinn (X, Z, Zielhöhe Y)
  var WEGPUNKTE = [
    [-454.0, 256.0, 0.55],
    [-454.0, 212.0, 0.65],
    [-450.0, 178.0, 2.20],
    [-424.0, 166.0, 6.40],
    [-392.0, 172.0, 8.80],
    [-370.0, 194.0, 7.60],
    [-372.0, 222.0, 4.20],
    [-398.0, 236.0, 8.50],
    [-412.0, 256.0, 7.20],
    [-392.0, 278.0, 3.00],
    [-422.0, 284.0, 5.40],
    [-448.0, 274.0, 1.80]
  ];

  var kursPunkte = [];
  var checkpoints = [];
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

  function istAufInsel(x, z) {
    if (typeof x !== 'number' || typeof z !== 'number') return false;
    var gr = KONFIG.grenzen;
    if (x < gr.xMin || x > gr.xMax || z < gr.zMin || z > gr.zMax) return false;

    // Bucht rechts unten abschneiden (offenes Meer)
    var bk = KONFIG.bucht;
    var bdx = (x - bk.cx) / bk.rx, bdz = (z - bk.cz) / bk.rz;
    if (bdx * bdx + bdz * bdz < 1.0) return false;

    // Landebahn liegt garantiert auf Insel-Land
    var lb = KONFIG.landebahn;
    if (x >= lb.xMin - 6 && x <= lb.xMax + 6 && z >= lb.zMin - 6 && z <= lb.zMax + 6) return true;

    // Organischer Umriss (Hauptinsel + Nordwest-Landzunge)
    var hx = (x + 424.0) / 66.0, hz = (z - 228.0) / 66.0;
    var lzx = (x + 458.0) / 28.0, lzz = (z - 180.0) / 24.0;
    return (hx * hx + hz * hz <= 1.0) || (lzx * lzx + lzz * lzz <= 1.0);
  }

  function baueRallyeKurs() {
    if (kursPunkte.length > 0) return;
    var n = WEGPUNKTE.length, schritteProSeg = 10, roh = [];
    for (var i = 0; i < n; i++) {
      var p0 = WEGPUNKTE[(i - 1 + n) % n];
      var p1 = WEGPUNKTE[i];
      var p2 = WEGPUNKTE[(i + 1) % n];
      var p3 = WEGPUNKTE[(i + 2) % n];
      for (var j = 0; j < schritteProSeg; j++) {
        var t = j / schritteProSeg;
        roh.push({
          x: catmull(p0[0], p1[0], p2[0], p3[0], t),
          z: catmull(p0[1], p1[1], p2[1], p3[1], t),
          y: Math.max(0.45, catmull(p0[2], p1[2], p2[2], p3[2], t))
        });
      }
    }

    var m = roh.length, sLauf = 0;
    for (var k = 0; k < m; k++) {
      var cur = roh[k];
      var prev = roh[(k - 1 + m) % m];
      var next = roh[(k + 1) % m];
      if (k > 0) {
        var ds = Math.hypot(cur.x - prev.x, cur.z - prev.z);
        sLauf += ds;
      }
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

      kursPunkte.push({
        x: cur.x, y: cur.y, z: cur.z,
        tx: tx, tz: tz, nx: nx, nz: nz,
        yaw: Math.atan2(-tx, -tz),
        s: sLauf,
        kruemmung: da / segDist
      });
    }
    laengeGesamt = sLauf + Math.hypot(roh[0].x - roh[m - 1].x, roh[0].z - roh[m - 1].z);

    checkpoints = [];
    for (var c = 0; c < 8; c++) {
      var cpS = ((c + 1) / 8) * laengeGesamt;
      if (cpS >= laengeGesamt - 0.5) cpS = 0.0;
      var pt = punktBeiBogenlaenge(cpS);
      checkpoints.push({
        id: c + 1,
        s: pt.s,
        x: pt.x, y: pt.y, z: pt.z,
        yaw: pt.yaw,
        radius: 6.5
      });
    }
  }

  function sucheNaechstenPunkt(x, z) {
    baueRallyeKurs();
    var bestIdx = 0, bestD2 = Infinity;
    for (var i = 0; i < kursPunkte.length; i++) {
      var p = kursPunkte[i];
      var dx = x - p.x, dz = z - p.z;
      var d2 = dx * dx + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; bestIdx = i; }
    }
    var pt = kursPunkte[bestIdx];
    var vx = x - pt.x, vz = z - pt.z;
    var quer = vx * pt.nx + vz * pt.nz;
    var untergrund = 'gras';
    var lb = KONFIG.landebahn;
    if (x >= lb.xMin && x <= lb.xMax && z >= lb.zMin && z <= lb.zMax) untergrund = 'asphalt';
    else if (Math.abs(quer) <= 4.5) untergrund = 'schotter';
    return {
      index: bestIdx, s: pt.s,
      x: pt.x, y: pt.y, z: pt.z,
      tx: pt.tx, tz: pt.tz, nx: pt.nx, nz: pt.nz, yaw: pt.yaw,
      abstand: Math.sqrt(bestD2),
      vorzeichenAbstand: quer,
      untergrund: untergrund
    };
  }

  function punktBeiBogenlaenge(s) {
    baueRallyeKurs();
    var zielS = ((s % laengeGesamt) + laengeGesamt) % laengeGesamt;
    for (var i = 0; i < kursPunkte.length - 1; i++) {
      if (kursPunkte[i + 1].s >= zielS) {
        var a = kursPunkte[i], b = kursPunkte[i + 1];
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
    return kursPunkte[kursPunkte.length - 1];
  }

  function getTerrainHeight(x, z) {
    if (!istAufInsel(x, z)) return 0.0;

    var lb = KONFIG.landebahn;
    if (x >= lb.xMin && x <= lb.xMax && z >= lb.zMin && z <= lb.zMax) {
      return lb.hoehe;
    }

    var h = 0.45;
    for (var i = 0; i < KONFIG.gipfel.length; i++) {
      var gp = KONFIG.gipfel[i];
      var d = Math.hypot(x - gp.cx, z - gp.cz);
      if (d < gp.radius) {
        var f = 1.0 - d / gp.radius;
        var gh = 0.45 + gp.hoehe * f * f * (3.0 - 2.0 * f);
        if (gh > h) h = gh;
      }
    }

    // Glatter Rallye-Korridor entlang der Bergpiste
    var info = sucheNaechstenPunkt(x, z);
    if (info.abstand < 9.5) {
      var bl = info.abstand <= 4.5 ? 1.0 : (1.0 - (info.abstand - 4.5) / 5.0);
      h = h * (1.0 - bl) + info.y * bl;
    }

    return h;
  }

  function startaufstellung() {
    baueRallyeKurs();
    var auf = [
      { id: 'rallye-1', name: 'Rallye #1 (Lara)', nummer: 1, farbe: '#2563eb', sOff:  0, quer: -1.6 },
      { id: 'rallye-2', name: 'Rallye #2 (Rot)',  nummer: 2, farbe: '#dc2626', sOff: -5, quer:  1.6 },
      { id: 'rallye-3', name: 'Rallye #3 (Grün)', nummer: 3, farbe: '#16a34a', sOff: -9, quer: -1.4 }
    ];
    return auf.map(function (a) {
      var pt = punktBeiBogenlaenge((laengeGesamt - a.sOff) % laengeGesamt);
      return {
        id: a.id, name: a.name, nummer: a.nummer, farbe: a.farbe,
        x: pt.x + pt.nx * a.quer,
        y: pt.y,
        z: pt.z + pt.nz * a.quer,
        yaw: pt.yaw,
        s: pt.s,
        quer: a.quer
      };
    });
  }

  function initialisiere() {
    baueRallyeKurs();
    if (!zustand.weltRegistriert && EEP.welt && typeof EEP.welt.registriereZone === 'function') {
      EEP.welt.registriereZone({
        id: 'bandit-rallye-insel',
        name: 'Bandit Airport & Bergische Rallye-Insel',
        xMin: KONFIG.grenzen.xMin, xMax: KONFIG.grenzen.xMax,
        zMin: KONFIG.grenzen.zMin, zMax: KONFIG.grenzen.zMax,
        hoeheFn: function (x, z) { return getTerrainHeight(x, z); }
      });
      zustand.weltRegistriert = true;
    }
    zustand.initialisiert = true;
  }

  EEP.banditRallye = {
    konfig: KONFIG,
    zustand: zustand,
    get laenge() { baueRallyeKurs(); return laengeGesamt; },
    get punkte() { baueRallyeKurs(); return kursPunkte; },
    get checkpoints() { baueRallyeKurs(); return checkpoints; },
    istAufInsel: istAufInsel,
    getTerrainHeight: getTerrainHeight,
    sucheNaechstenPunkt: sucheNaechstenPunkt,
    punktBeiBogenlaenge: punktBeiBogenlaenge,
    startaufstellung: startaufstellung,
    initialisiere: initialisiere
  };
})();
