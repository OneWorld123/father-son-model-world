/* ============================================================================
 * js/welt/rennstrecke.js – Domänenlogik für die Formel-Rennstrecke auf Italien
 * WICHTIG: 0 Zugriffe auf AFRAME, THREE oder document (reines JavaScript).
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.rennstrecke = '1.0.0';

  // 18 Stützpunkte im Uhrzeigersinn (X rechts/Ost, Z unten/Süd, Start/Ziel bei (0, -114) Richtung -X)
  var STRECKE_PUNKTE = [
    { x:   0, z: -114 },
    { x: -28, z: -114 },
    { x: -45, z: -124 },
    { x: -50, z: -148 },
    { x: -48, z: -176 },
    { x: -35, z: -198 },
    { x: -12, z: -206 },
    { x:  18, z: -206 },
    { x:  40, z: -202 },
    { x:  46, z: -186 },
    { x:  32, z: -174 },
    { x:  52, z: -164 },
    { x:  60, z: -150 },
    { x:  42, z: -142 },
    { x:  48, z: -126 },
    { x:  56, z: -112 },
    { x:  36, z: -112 },
    { x:  18, z: -114 }
  ];

  // Boxengasse parallel zur Start-Ziel-Geraden (Tempolimit 80 km/h)
  var BOXENGASSE_PUNKTE = [
    { x:  32, z: -113.5 },
    { x:  23, z: -104.0 },
    { x:  10, z: -104.0 },
    { x:   0, z: -104.0 },
    { x: -12, z: -104.0 },
    { x: -23, z: -104.0 },
    { x: -32, z: -113.5 }
  ];

  var STRECKE_BREITE = 10.0;
  var STRECKE_HALB = STRECKE_BREITE * 0.5;
  var RANDSTEIN_MAX = 6.2;
  var KIES_MAX = 13.0;
  var BOX_HALB = 2.8;

  // Zentripetaler Catmull-Rom-Punkt (alpha = 0.5)
  function catmullRomCentripetal(p0, p1, p2, p3, u) {
    function delta(a, b) {
      var dx = b.x - a.x;
      var dz = b.z - a.z;
      return Math.pow(Math.max(Math.sqrt(dx * dx + dz * dz), 1e-4), 0.5);
    }
    var dt0 = delta(p0, p1);
    var dt1 = delta(p1, p2);
    var dt2 = delta(p2, p3);
    function interp(k0, k1, k2, k3) {
      var t1 = ((k1 - k0) / dt0 - (k2 - k0) / (dt0 + dt1) + (k2 - k1) / dt1) * dt1;
      var t2 = ((k2 - k1) / dt1 - (k3 - k1) / (dt1 + dt2) + (k3 - k2) / dt2) * dt1;
      var c2 = -3 * k1 + 3 * k2 - 2 * t1 - t2;
      var c3 = 2 * k1 - 2 * k2 + t1 + t2;
      return k1 + t1 * u + c2 * u * u + c3 * u * u * u;
    }
    return {
      x: interp(p0.x, p1.x, p2.x, p3.x),
      z: interp(p0.z, p1.z, p2.z, p3.z)
    };
  }

  function baueAbtastung() {
    var roh = [];
    var n = STRECKE_PUNKTE.length;
    for (var i = 0; i < n; i++) {
      var p0 = STRECKE_PUNKTE[(i - 1 + n) % n];
      var p1 = STRECKE_PUNKTE[i];
      var p2 = STRECKE_PUNKTE[(i + 1) % n];
      var p3 = STRECKE_PUNKTE[(i + 2) % n];
      var segDist = Math.sqrt((p2.x - p1.x) * (p2.x - p1.x) + (p2.z - p1.z) * (p2.z - p1.z));
      var steps = Math.max(12, Math.ceil(segDist * 1.1));
      for (var s = 0; s < steps; s++) {
        roh.push(catmullRomCentripetal(p0, p1, p2, p3, s / steps));
      }
    }

    // Auf möglichst gleichmäßige Bogenlänge (~1 m Schrittweite) resamplen
    var kumS = [0];
    var total = 0;
    for (var k = 0; k < roh.length; k++) {
      var a = roh[k];
      var b = roh[(k + 1) % roh.length];
      total += Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.z - a.z) * (b.z - a.z));
      kumS.push(total);
    }

    var anzahl = Math.max(200, Math.round(total));
    var schritt = total / anzahl;
    var punkte = [];
    var idx = 0;
    for (var m = 0; m < anzahl; m++) {
      var zielS = m * schritt;
      while (idx < roh.length - 1 && kumS[idx + 1] < zielS) idx++;
      var s0 = kumS[idx];
      var s1 = kumS[idx + 1];
      var frac = (s1 - s0) > 1e-6 ? (zielS - s0) / (s1 - s0) : 0;
      var pa = roh[idx];
      var pb = roh[(idx + 1) % roh.length];
      punkte.push({
        x: pa.x + (pb.x - pa.x) * frac,
        z: pa.z + (pb.z - pa.z) * frac,
        s: zielS,
        tx: 0, tz: 0, nx: 0, nz: 0, kruemmung: 0
      });
    }

    // Tangenten, Normalen (rechts/außen bzw. links) und Krümmung berechnen
    for (var j = 0; j < anzahl; j++) {
      var prev = punkte[(j - 1 + anzahl) % anzahl];
      var cur = punkte[j];
      var next = punkte[(j + 1) % anzahl];
      var dx = next.x - prev.x;
      var dz = next.z - prev.z;
      var len = Math.max(Math.sqrt(dx * dx + dz * dz), 1e-5);
      cur.tx = dx / len;
      cur.tz = dz / len;
      // Rechtsnormale in Fahrtrichtung (+90° bei X rechts, Z unten): (-tz, tx)
      cur.nx = -cur.tz;
      cur.nz = cur.tx;
      var ax = cur.x - prev.x, az = cur.z - prev.z;
      var bx = next.x - cur.x, bz = next.z - cur.z;
      var la = Math.max(Math.sqrt(ax * ax + az * az), 1e-4);
      var lb = Math.max(Math.sqrt(bx * bx + bz * bz), 1e-4);
      var cross = (ax * bz - az * bx) / (la * lb);
      cur.kruemmung = cross / Math.max(schritt, 0.2);
    }

    return { punkte: punkte, laenge: total, schritt: schritt };
  }

  var abgetastet = baueAbtastung();
  var PUNKTE = abgetastet.punkte;
  var LAENGE = abgetastet.laenge;
  var SCHRITT = abgetastet.schritt;

  function berechneUmlaufsinn() {
    var flaeche = 0;
    for (var i = 0; i < PUNKTE.length; i++) {
      var a = PUNKTE[i];
      var b = PUNKTE[(i + 1) % PUNKTE.length];
      flaeche += (a.x * b.z - b.x * a.z);
    }
    return 0.5 * flaeche;
  }

  var UMLAUF_FLAECHE = berechneUmlaufsinn();

  function punktBeiBogenlaenge(s) {
    var normS = ((s % LAENGE) + LAENGE) % LAENGE;
    var fIdx = normS / SCHRITT;
    var i0 = Math.floor(fIdx) % PUNKTE.length;
    var i1 = (i0 + 1) % PUNKTE.length;
    var t = fIdx - Math.floor(fIdx);
    var p0 = PUNKTE[i0];
    var p1 = PUNKTE[i1];
    var tx = p0.tx + (p1.tx - p0.tx) * t;
    var tz = p0.tz + (p1.tz - p0.tz) * t;
    var tLen = Math.max(Math.sqrt(tx * tx + tz * tz), 1e-5);
    tx /= tLen;
    tz /= tLen;
    return {
      x: p0.x + (p1.x - p0.x) * t,
      z: p0.z + (p1.z - p0.z) * t,
      s: normS,
      tx: tx,
      tz: tz,
      nx: -tz,
      nz: tx,
      kruemmung: p0.kruemmung + (p1.kruemmung - p0.kruemmung) * t,
      yaw: Math.atan2(-tx, -tz)
    };
  }

  function abstandZuSegment(px, pz, ax, az, bx, bz) {
    var vx = bx - ax, vz = bz - az;
    var wx = px - ax, wz = pz - az;
    var c1 = wx * vx + wz * vz;
    var frac = 0;
    if (c1 > 0) {
      var c2 = vx * vx + vz * vz;
      frac = c1 >= c2 ? 1 : c1 / c2;
    }
    var qx = ax + frac * vx;
    var qz = az + frac * vz;
    var dx = px - qx;
    var dz = pz - qz;
    return { d2: dx * dx + dz * dz, qx: qx, qz: qz };
  }

  function pruefeBoxengasse(x, z) {
    var minD2 = Infinity;
    for (var i = 0; i < BOXENGASSE_PUNKTE.length - 1; i++) {
      var a = BOXENGASSE_PUNKTE[i];
      var b = BOXENGASSE_PUNKTE[i + 1];
      var res = abstandZuSegment(x, z, a.x, a.z, b.x, b.z);
      if (res.d2 < minD2) minD2 = res.d2;
    }
    var inBoxengasse = minD2 <= BOX_HALB * BOX_HALB;
    var inBoxenstoppZone = (x >= -5.0 && x <= 5.0 && z >= -106.8 && z <= -101.2);
    return { inBoxengasse: inBoxengasse, inBoxenstoppZone: inBoxenstoppZone, dist: Math.sqrt(minD2) };
  }

  function sucheNaechstenPunkt(x, z) {
    var besteIdx = 0;
    var minD2 = Infinity;
    for (var i = 0; i < PUNKTE.length; i++) {
      var p = PUNKTE[i];
      var dx = x - p.x;
      var dz = z - p.z;
      var d2 = dx * dx + dz * dz;
      if (d2 < minD2) {
        minD2 = d2;
        besteIdx = i;
      }
    }

    var pPrev = PUNKTE[(besteIdx - 1 + PUNKTE.length) % PUNKTE.length];
    var pNext = PUNKTE[(besteIdx + 1) % PUNKTE.length];
    var s1 = abstandZuSegment(x, z, pPrev.x, pPrev.z, PUNKTE[besteIdx].x, PUNKTE[besteIdx].z);
    var s2 = abstandZuSegment(x, z, PUNKTE[besteIdx].x, PUNKTE[besteIdx].z, pNext.x, pNext.z);

    var useNext = s2.d2 < s1.d2;
    var qx = useNext ? s2.qx : s1.qx;
    var qz = useNext ? s2.qz : s1.qz;
    var dist = Math.sqrt(useNext ? s2.d2 : s1.d2);

    var ref = PUNKTE[besteIdx];
    var signed = (x - qx) * ref.nx + (z - qz) * ref.nz;
    var sVal = ref.s;
    if (useNext) {
      var dN = Math.sqrt((qx - ref.x) * (qx - ref.x) + (qz - ref.z) * (qz - ref.z));
      sVal = (ref.s + dN) % LAENGE;
    } else {
      var dP = Math.sqrt((ref.x - qx) * (ref.x - qx) + (ref.z - qz) * (ref.z - qz));
      sVal = (ref.s - dP + LAENGE) % LAENGE;
    }

    var box = pruefeBoxengasse(x, z);
    var untergrund = 'gras';
    if (box.inBoxengasse) {
      untergrund = 'boxengasse';
    } else if (dist <= STRECKE_HALB) {
      untergrund = 'asphalt';
    } else if (dist <= RANDSTEIN_MAX) {
      untergrund = 'randstein';
    } else if (dist <= KIES_MAX) {
      untergrund = 'kies';
    }

    return {
      s: sVal,
      u: sVal / LAENGE,
      querAbstand: dist,
      vorzeichenAbstand: signed,
      x: qx,
      z: qz,
      tx: ref.tx,
      tz: ref.tz,
      nx: ref.nx,
      nz: ref.nz,
      kruemmung: ref.kruemmung,
      inBoxengasse: box.inBoxengasse,
      inBoxenstoppZone: box.inBoxenstoppZone,
      untergrund: untergrund
    };
  }

  function sektorFuerBogenlaenge(s) {
    var normS = ((s % LAENGE) + LAENGE) % LAENGE;
    if (normS < LAENGE / 3) return 1;
    if (normS < (2 * LAENGE) / 3) return 2;
    return 3;
  }

  function startaufstellung() {
    var slots = [
      { id: 'ferrari-16', name: 'Charles Leclerc', nummer: 16, team: 'Ferrari', s: LAENGE - 6, quer: 2.0 },
      { id: 'mercedes-12', name: 'Kimi Antonelli (Lara)', nummer: 12, team: 'Mercedes', s: LAENGE - 11, quer: -2.0 },
      { id: 'mclaren-4', name: 'Lando Norris', nummer: 4, team: 'McLaren', s: LAENGE - 16, quer: 2.0 },
      { id: 'aston-14', name: 'Fernando Alonso', nummer: 14, team: 'Aston Martin', s: LAENGE - 21, quer: -2.0 }
    ];
    var ergebnis = [];
    for (var i = 0; i < slots.length; i++) {
      var sl = slots[i];
      var pt = punktBeiBogenlaenge(sl.s);
      ergebnis.push({
        id: sl.id,
        name: sl.name,
        nummer: sl.nummer,
        team: sl.team,
        s: sl.s,
        quer: sl.quer,
        x: pt.x + pt.nx * sl.quer,
        z: pt.z + pt.nz * sl.quer,
        yaw: pt.yaw
      });
    }
    return ergebnis;
  }

  function erzeugeRundenZustand() {
    return {
      runde: 1,
      aktuellerSektor: 1,
      sektorStartZeit: 0,
      aktuelleRundeZeit: 0,
      letzteRundeZeit: null,
      besteRundeZeit: null,
      sektorZeiten: [null, null, null],
      besteSektoren: [null, null, null],
      sektorFarben: ['neutral', 'neutral', 'neutral'],
      zielUeberquert: false
    };
  }

  function aktualisiereRundenZustand(z, prevS, curS, dt, globaleBesteSektoren) {
    if (!z) return;
    if (dt > 0) z.aktuelleRundeZeit += dt;

    var neuerSektor = sektorFuerBogenlaenge(curS);
    if (neuerSektor !== z.aktuellerSektor) {
      var abgeschlossener = z.aktuellerSektor - 1;
      if (abgeschlossener >= 0 && abgeschlossener < 3) {
        var sekZeit = z.aktuelleRundeZeit - z.sektorStartZeit;
        if (sekZeit > 1.0) {
          z.sektorZeiten[abgeschlossener] = sekZeit;
          var best = z.besteSektoren[abgeschlossener];
          var globalBest = globaleBesteSektoren ? globaleBesteSektoren[abgeschlossener] : null;
          if (globalBest === null || sekZeit < globalBest) {
            z.sektorFarben[abgeschlossener] = 'lila';
            if (globaleBesteSektoren) globaleBesteSektoren[abgeschlossener] = sekZeit;
          } else if (best === null || sekZeit < best) {
            z.sektorFarben[abgeschlossener] = 'gruen';
          } else {
            z.sektorFarben[abgeschlossener] = 'gelb';
          }
          if (best === null || sekZeit < best) {
            z.besteSektoren[abgeschlossener] = sekZeit;
          }
        }
      }
      z.aktuellerSektor = neuerSektor;
      z.sektorStartZeit = z.aktuelleRundeZeit;
    }

    // Überfahrt Start/Ziel im Uhrzeigersinn (von Ende des Rundkurses über 0)
    if (prevS > LAENGE * 0.75 && curS < LAENGE * 0.25) {
      if (z.aktuelleRundeZeit > 8.0) {
        var s3Zeit = z.aktuelleRundeZeit - z.sektorStartZeit;
        if (s3Zeit > 1.0) {
          z.sektorZeiten[2] = s3Zeit;
          var gb3 = globaleBesteSektoren ? globaleBesteSektoren[2] : null;
          if (gb3 === null || s3Zeit < gb3) {
            z.sektorFarben[2] = 'lila';
            if (globaleBesteSektoren) globaleBesteSektoren[2] = s3Zeit;
          } else if (z.besteSektoren[2] === null || s3Zeit < z.besteSektoren[2]) {
            z.sektorFarben[2] = 'gruen';
          } else {
            z.sektorFarben[2] = 'gelb';
          }
          if (z.besteSektoren[2] === null || s3Zeit < z.besteSektoren[2]) {
            z.besteSektoren[2] = s3Zeit;
          }
        }
        z.letzteRundeZeit = z.aktuelleRundeZeit;
        if (z.besteRundeZeit === null || z.aktuelleRundeZeit < z.besteRundeZeit) {
          z.besteRundeZeit = z.aktuelleRundeZeit;
        }
        z.runde += 1;
        z.aktuelleRundeZeit = 0;
        z.sektorStartZeit = 0;
        z.aktuellerSektor = 1;
        z.zielUeberquert = true;
      } else if (!z.zielUeberquert) {
        // Erste Startüberfahrt direkt nach Ampel
        z.aktuelleRundeZeit = 0;
        z.sektorStartZeit = 0;
        z.zielUeberquert = true;
      }
    }
  }

  EEP.rennstrecke = {
    kontrollPunkte: STRECKE_PUNKTE,
    boxengassePunkte: BOXENGASSE_PUNKTE,
    punkte: PUNKTE,
    laenge: LAENGE,
    schritt: SCHRITT,
    breite: STRECKE_BREITE,
    halbBreite: STRECKE_HALB,
    randsteinMax: RANDSTEIN_MAX,
    kiesMax: KIES_MAX,
    boxHalbBreite: BOX_HALB,
    umlaufFlaeche: UMLAUF_FLAECHE,
    istImUhrzeigersinn: UMLAUF_FLAECHE > 0,
    berechneUmlaufsinn: berechneUmlaufsinn,
    punktBeiBogenlaenge: punktBeiBogenlaenge,
    sucheNaechstenPunkt: sucheNaechstenPunkt,
    sektorFuerBogenlaenge: sektorFuerBogenlaenge,
    startaufstellung: startaufstellung,
    erzeugeRundenZustand: erzeugeRundenZustand,
    aktualisiereRundenZustand: aktualisiereRundenZustand
  };
})();
