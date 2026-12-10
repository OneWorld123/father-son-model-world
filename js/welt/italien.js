/* ============================================================================
 * js/welt/italien.js – Reine Domänenlogik für die Italien-Insel im Atlantik
 * WICHTIG: 0 Zugriffe auf AFRAME, THREE oder document (reines JavaScript).
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.italien = '1.0.0';

  // Geschlossenes Küstenpolygon (19 Punkte nach der Kinderzeichnung: West-Lobe & Venedig-Zipfel SO)
  var KUESTE_POLYGON = [
    [-72, -124], [-84, -152], [-80, -186], [-58, -210], [-26, -220],
    [16, -222],  [56, -216],  [78, -196],  [85, -166],  [82, -134],
    [72, -112],  [76, -92],   [56, -82],   [32, -88],   [12, -88],
    [-14, -88],  [-38, -88],  [-56, -98],  [-62, -112]
  ];

  var KONFIG = {
    grenzen: { xMin: -86.0, xMax: 88.0, zMin: -225.0, zMax: -74.0 },
    basisHoehe: 0.30,
    strandBreite: 4.0,
    hafenMole: { xMin: -5.5, xMax: 5.5, zMin: -89.0, zMax: -76.0, hoehe: 0.65 },
    youtubeVideoId: '6jWsIpAbo-8', // Domenico Modugno - Volare (Nel blu dipinto di blu)
    musikFadeSekunden: 3.0,
    musikZielLautstaerke: 0.72,
    wahrzeichen: {
      kolosseum: { name: 'Kolosseum', x: -6.0, z: -158.0, rx: 14.5, rz: 11.0, innenRx: 9.2, innenRz: 6.5 },
      dreiZinnen: { name: 'Drei Zinnen', x: -67.0, z: -158.0 },
      almhuette: { name: 'Almhütte', x: -64.0, z: -136.0 },
      pisa: { name: 'Pisa', x: 18.0, z: -162.0 },
      venedig: { name: 'Venedig', x: 58.0, z: -94.0 },
      vesuv: { name: 'Vesuv', x: 64.0, z: -196.0 },
      amalfi: { name: 'Amalfi', x: 76.5, z: -148.0 },
      trevi: { name: 'Trevi-Brunnen', x: -24.0, z: -138.0 },
      gelateria: { name: 'Gelateria', x: -14.0, z: -136.0 },
      tribuene: { name: 'Haupttribüne', x: 0.0, z: -127.5 },
      hafen: { name: 'Porto Italia', x: 0.0, z: -82.0 }
    },
    teleportItalien: { x: -22.0, y: 0.35, z: -96.0, rotY: 180 }
  };

  var DOLOMITEN_KEGEL = [
    { x: -72.0, z: -165.0, r: 10.0, h: 25.5 },
    { x: -67.0, z: -158.0, r: 11.2, h: 28.7 },
    { x: -64.0, z: -170.0, r: 9.5,  h: 23.8 }
  ];

  var zustand = {
    initialisiert: false,
    weltRegistriert: false,
    kollisionRegistriert: false,
    _behaltePos: false
  };

  var musikZustand = {
    aufInsel: false,
    musikSpielt: false,
    musikLautstaerke: 0.0,
    musikPositionSek: 0.0
  };

  function istInPolygon(x, z) {
    if (typeof x !== 'number' || typeof z !== 'number') return false;
    var gB = KONFIG.grenzen;
    if (x < gB.xMin || x > gB.xMax || z < gB.zMin || z > gB.zMax) return false;

    var innen = false;
    var n = KUESTE_POLYGON.length;
    for (var i = 0, j = n - 1; i < n; j = i++) {
      var xi = KUESTE_POLYGON[i][0], zi = KUESTE_POLYGON[i][1];
      var xj = KUESTE_POLYGON[j][0], zj = KUESTE_POLYGON[j][1];
      var schneidet = ((zi > z) !== (zj > z)) &&
        (x < ((xj - xi) * (z - zi)) / ((zj - zi) || 1e-9) + xi);
      if (schneidet) innen = !innen;
    }
    return innen;
  }

  function istAufMole(x, z) {
    var m = KONFIG.hafenMole;
    return x >= m.xMin && x <= m.xMax && z >= m.zMin && z <= m.zMax;
  }

  function istAufInsel(x, z) {
    return istInPolygon(x, z) || istAufMole(x, z);
  }

  function abstandPunktSegment(px, pz, ax, az, bx, bz) {
    var vx = bx - ax, vz = bz - az;
    var wx = px - ax, wz = pz - az;
    var c1 = wx * vx + wz * vz;
    var t = 0;
    if (c1 > 0) {
      var c2 = vx * vx + vz * vz;
      t = c1 >= c2 ? 1 : c1 / c2;
    }
    var dx = px - (ax + t * vx);
    var dz = pz - (az + t * vz);
    return Math.sqrt(dx * dx + dz * dz);
  }

  function abstandZurKueste(x, z) {
    var minD = Infinity;
    var n = KUESTE_POLYGON.length;
    for (var i = 0; i < n; i++) {
      var a = KUESTE_POLYGON[i];
      var b = KUESTE_POLYGON[(i + 1) % n];
      var d = abstandPunktSegment(x, z, a[0], a[1], b[0], b[1]);
      if (d < minD) minD = d;
    }
    return istInPolygon(x, z) ? minD : -minD;
  }

  function getTerrainHeight(x, z) {
    if (istAufMole(x, z)) return KONFIG.hafenMole.hoehe;
    if (!istInPolygon(x, z)) return 0.0;

    // Rennstrecke & Boxengasse immer exakt eben halten
    if (EEP.rennstrecke && typeof EEP.rennstrecke.sucheNaechstenPunkt === 'function') {
      var sInfo = EEP.rennstrecke.sucheNaechstenPunkt(x, z);
      if (sInfo.inBoxengasse || sInfo.querAbstand <= 13.5) {
        return KONFIG.basisHoehe;
      }
    }

    var h = KONFIG.basisHoehe;

    // Sanfter Sandstrand innerhalb 4 m zur Küste
    var kDist = abstandZurKueste(x, z);
    if (kDist < KONFIG.strandBreite) {
      var fStrand = Math.max(0, Math.min(1, kDist / KONFIG.strandBreite));
      h = 0.14 + (KONFIG.basisHoehe - 0.14) * fStrand;
    }

    // Südtirol / Dolomiten (3 Kegelgipfel der Drei Zinnen)
    for (var i = 0; i < DOLOMITEN_KEGEL.length; i++) {
      var k = DOLOMITEN_KEGEL[i];
      var dk = Math.sqrt((x - k.x) * (x - k.x) + (z - k.z) * (z - k.z));
      if (dk < k.r) {
        var hk = KONFIG.basisHoehe + k.h * Math.pow(1 - dk / k.r, 1.15);
        if (hk > h) h = hk;
      }
    }

    // Vesuv im Nordosten (mit sanftem Krater auf 20 m+)
    var vx = x - KONFIG.wahrzeichen.vesuv.x;
    var vz = z - KONFIG.wahrzeichen.vesuv.z;
    var dv = Math.sqrt(vx * vx + vz * vz);
    if (dv < 12.0) {
      var hv = KONFIG.basisHoehe + 22.0 * (1 - dv / 12.0);
      if (dv < 2.6) {
        hv -= (2.6 - dv) * 0.9;
      }
      if (hv > h) h = hv;
    }

    // Leichte Amalfi-Terrasse an der Ostküste
    var ax = x - KONFIG.wahrzeichen.amalfi.x;
    var az = z - KONFIG.wahrzeichen.amalfi.z;
    var da = Math.sqrt(ax * ax + az * az);
    if (da < 8.5) {
      var ha = KONFIG.basisHoehe + 2.4 * (1 - da / 8.5);
      if (ha > h) h = ha;
    }

    return h;
  }

  function weltAbfrageFn(x, z) {
    if (!istAufInsel(x, z)) return null;
    if (istAufMole(x, z)) {
      return {
        untergrund: 'strasse',
        hoehe: KONFIG.hafenMole.hoehe,
        tiefe: 0,
        kontinent: 'italien',
        spitz: false
      };
    }

    var h = getTerrainHeight(x, z);
    var ug = 'gras';
    var spitz = false;

    if (EEP.rennstrecke && typeof EEP.rennstrecke.sucheNaechstenPunkt === 'function') {
      var sInfo = EEP.rennstrecke.sucheNaechstenPunkt(x, z);
      if (sInfo.inBoxengasse || sInfo.untergrund === 'asphalt' || sInfo.untergrund === 'randstein') {
        ug = 'strasse';
      } else if (sInfo.untergrund === 'kies') {
        ug = 'sand';
      }
    }

    if (ug === 'gras') {
      if (h >= 2.2) {
        ug = 'fels';
        spitz = true;
      } else if (abstandZurKueste(x, z) <= KONFIG.strandBreite) {
        ug = 'sand';
      }
    }

    // Straße zwischen Hafen (0, -88) und Boxen-Fahrerlager (0, -98) sowie Schnellreise (-22, -96)
    if (ug === 'gras' && x >= -3.0 && x <= 3.0 && z >= -98.0 && z <= -87.0) {
      ug = 'strasse';
    }
    if (ug === 'gras' && x >= -24.0 && x <= 2.0 && z >= -98.0 && z <= -93.0) {
      ug = 'strasse';
    }

    return {
      untergrund: ug,
      hoehe: h,
      tiefe: 0,
      kontinent: 'italien',
      spitz: spitz
    };
  }

  function aktualisiereMusik(dt, aufInsel, soundAktiv) {
    var step = Math.max(0, Math.min(dt || 0, 0.2));
    var aktiv = Boolean(aufInsel) && (soundAktiv !== false);
    musikZustand.aufInsel = Boolean(aufInsel);
    var ziel = aktiv ? KONFIG.musikZielLautstaerke : 0.0;
    var rate = KONFIG.musikZielLautstaerke / KONFIG.musikFadeSekunden;

    if (aktiv) {
      musikZustand.musikSpielt = true;
      musikZustand.musikLautstaerke = Math.min(ziel, musikZustand.musikLautstaerke + rate * step);
    } else {
      musikZustand.musikLautstaerke = Math.max(0.0, musikZustand.musikLautstaerke - rate * step);
      if (musikZustand.musikLautstaerke <= 0.005) {
        musikZustand.musikLautstaerke = 0.0;
        musikZustand.musikSpielt = false;
      }
    }
    return musikZustand;
  }

  function resetMusik() {
    musikZustand.aufInsel = false;
    musikZustand.musikSpielt = false;
    musikZustand.musikLautstaerke = 0.0;
    musikZustand.musikPositionSek = 0.0;
  }

  function registriereKollisionen() {
    if (!EEP.kollision || typeof EEP.kollision.registriereHindernis !== 'function') return;
    var reg = EEP.kollision.registriereHindernis;

    // 1. Kolosseum-Außenring (16 Segmente entlang Ellipse; Ost-Tor i=0 & West-Tor i=8 bleiben offen!)
    var kol = KONFIG.wahrzeichen.kolosseum;
    var rx = 13.2, rz = 9.8;
    for (var i = 0; i < 16; i++) {
      if (i === 0 || i === 8) continue;
      var ang = (i / 16) * Math.PI * 2;
      var kx = kol.x + Math.cos(ang) * rx;
      var kz = kol.z + Math.sin(ang) * rz;
      var tx = -Math.sin(ang) * rx;
      var tz = Math.cos(ang) * rz;
      reg({
        id: 'italien-kolosseum-wand-' + i,
        art: 'mauer',
        form: 'box',
        x: kx,
        z: kz,
        halbBreite: 2.35,
        halbTiefe: 1.45,
        yaw: -Math.atan2(tz, tx),
        hoehe: 8.5
      });
    }

    // 2. Schiefer Turm von Pisa
    reg({
      id: 'italien-pisa-turm',
      art: 'gebaeude',
      form: 'kreis',
      x: KONFIG.wahrzeichen.pisa.x,
      z: KONFIG.wahrzeichen.pisa.z,
      radius: 2.8,
      hoehe: 14.0
    });

    // 3. Haupttribüne nördlich der Start-Ziel-Geraden
    reg({
      id: 'italien-haupttribuene',
      art: 'gebaeude',
      form: 'box',
      x: 0.0,
      z: -127.5,
      halbBreite: 13.0,
      halbTiefe: 3.2,
      yaw: 0,
      hoehe: 6.5
    });

    // 4. Drei Boxen-Garagen südlich der Boxengasse
    var garagenX = [-12.0, 0.0, 12.0];
    for (var gIdx = 0; gIdx < garagenX.length; gIdx++) {
      reg({
        id: 'italien-box-garage-' + gIdx,
        art: 'gebaeude',
        form: 'box',
        x: garagenX[gIdx],
        z: -96.5,
        halbBreite: 4.5,
        halbTiefe: 2.4,
        yaw: 0,
        hoehe: 3.8
      });
    }

    // 5. Südtirol Almhütte & Venedig Campanile
    reg({
      id: 'italien-suedtirol-almhuette',
      art: 'gebaeude',
      form: 'box',
      x: KONFIG.wahrzeichen.almhuette.x,
      z: KONFIG.wahrzeichen.almhuette.z,
      halbBreite: 3.2,
      halbTiefe: 2.6,
      yaw: 0.25,
      hoehe: 4.2
    });

    reg({
      id: 'italien-venedig-campanile',
      art: 'gebaeude',
      form: 'box',
      x: 62.0,
      z: -92.0,
      halbBreite: 2.1,
      halbTiefe: 2.1,
      yaw: 0,
      hoehe: 14.0
    });
  }

  function initialisiere() {
    zustand.initialisiert = true;

    if (!zustand.weltRegistriert && EEP.welt && typeof EEP.welt.registriereZone === 'function') {
      zustand.weltRegistriert = true;
      EEP.welt.registriereZone({
        id: 'kontinent-italien',
        name: 'Italien-Insel',
        form: 'hoehenfunktion',
        kontinent: 'italien',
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

  EEP.italien = {
    konfig: KONFIG,
    kuestePolygon: KUESTE_POLYGON,
    zustand: zustand,
    musikZustand: musikZustand,
    istInPolygon: istInPolygon,
    istAufMole: istAufMole,
    istAufInsel: istAufInsel,
    abstandZurKueste: abstandZurKueste,
    getTerrainHeight: getTerrainHeight,
    weltAbfrageFn: weltAbfrageFn,
    aktualisiereMusik: aktualisiereMusik,
    resetMusik: resetMusik,
    initialisiere: initialisiere
  };

  initialisiere();
})();
