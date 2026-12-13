/* ============================================================================
 * js/physik/stuntauto-physik.js – Reine Stunt-Buggy-Physik (0 DOM/THREE/AFRAME)
 * 360°-Looping, Boost-Pad, Sprungschanze, Steilkurve, Wippe & 10 Kegel
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.stuntautoPhysik = '1.0.0';

  var WORLD_TO_KMH = 7.2;
  var MAX_KMH = 185.0;
  var BOOST_KMH = 265.0;
  var MAX_V = MAX_KMH / WORLD_TO_KMH;
  var BOOST_V = BOOST_KMH / WORLD_TO_KMH;
  var FAHRZEUG_HOEHE = 0.48;

  var KONFIG = {
    arena: { xMin: -209.0, xMax: -146.0, zMin: 244.0, zMax: 291.0, basisY: 0.35 },
    bruecke: { xMin: -194.0, xMax: -182.0, zMin: 232.0, zMax: 254.0 },
    start: { x: -204.0, y: 0.83, z: 262.2, yaw: -Math.PI * 0.5 },
    boostPad: { xMin: -196.0, xMax: -186.0, zMin: 259.6, zMax: 264.8 },
    looping: { x: -176.0, z: 264.0, r: 9.5, basisY: 0.35, spurVersatz: 3.6, minV: 16.0 },
    schanze: { xMin: -162.0, xMax: -152.0, zMin: 264.0, zMax: 272.0, maxHoehe: 3.8 },
    stuntRing: { x: -148.0, y: 7.2, z: 268.0, r: 4.5 },
    steilkurve: { cx: -190.0, cz: 279.0, rInnen: 6.5, rAussen: 13.5 },
    wippe: { cx: -174.0, cz: 280.0, halbLaenge: 7.5, halbBreite: 3.0, maxWinkel: 0.28 },
    kegelBasis: { x: -158.0, z: 280.5 }
  };

  function clamp(v, minV, maxV) {
    return v < minV ? minV : (v > maxV ? maxV : v);
  }

  function normWinkel(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function erzeugeKegel() {
    var liste = [];
    var idx = 0;
    var bx = KONFIG.kegelBasis.x, bz = KONFIG.kegelBasis.z;
    for (var reihe = 0; reihe < 4; reihe++) {
      for (var col = 0; col <= reihe; col++) {
        var x = bx + reihe * 1.45;
        var z = bz + (col - reihe * 0.5) * 1.45;
        liste.push({
          id: idx++,
          basisX: x, basisZ: z,
          x: x, y: 0.35, z: z,
          vx: 0, vy: 0, vz: 0,
          rotX: 0, rotZ: 0,
          umgeworfen: false
        });
      }
    }
    return liste;
  }

  function erzeugeBuggy() {
    var st = KONFIG.start;
    return {
      x: st.x, y: st.y, z: st.z,
      yaw: st.yaw, pitch: 0, roll: 0,
      v: 0, vy: 0, kmh: 0,
      lenkWinkel: 0, radDrehung: 0,
      boostEnergie: 100, boostAktiv: false, aufBoostPad: false,
      inDerLuft: false, aufSchanze: false, ringCooldown: 0,
      loopAktiv: false, loopTheta: 0, loopAnzahl: 0,
      ringAnzahl: 0,
      sprungStartX: st.x, sprungStartZ: st.z,
      letzterSprungMeter: 0, maxSprungMeter: 0,
      wippeWinkel: 0,
      kegelUmgeworfen: 0, strikeErreicht: false
    };
  }

  function resetPark(buggy, kegel) {
    var frisch = erzeugeBuggy();
    if (buggy) {
      Object.keys(frisch).forEach(function (k) { buggy[k] = frisch[k]; });
    }
    if (kegel && kegel.length) {
      var neu = erzeugeKegel();
      for (var i = 0; i < Math.min(kegel.length, neu.length); i++) {
        kegel[i].x = neu[i].x; kegel[i].y = neu[i].y; kegel[i].z = neu[i].z;
        kegel[i].vx = 0; kegel[i].vy = 0; kegel[i].vz = 0;
        kegel[i].rotX = 0; kegel[i].rotZ = 0;
        kegel[i].umgeworfen = false;
      }
    }
    return buggy;
  }

  function berechneSteilkurve(x, z) {
    var sk = KONFIG.steilkurve;
    var dx = x - sk.cx, dz = z - sk.cz;
    var dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < sk.rInnen || dist > sk.rAussen || dz < -1.0) return null;
    var frac = clamp((dist - sk.rInnen) / (sk.rAussen - sk.rInnen), 0, 1);
    return {
      hoehe: KONFIG.arena.basisY + frac * 3.1,
      roll: frac * 0.52 * (dx >= 0 ? -1 : 1)
    };
  }

  function aktualisiereKegel(buggy, kegel, step) {
    if (!kegel || !kegel.length) return false;
    var umgef = 0, neuerStrike = false;
    for (var i = 0; i < kegel.length; i++) {
      var kg = kegel[i];
      if (!kg.umgeworfen) {
        var dx = kg.x - buggy.x, dz = kg.z - buggy.z;
        if (dx * dx + dz * dz < 2.2 * 2.2 && Math.abs(buggy.y - 0.85) < 2.2) {
          kg.umgeworfen = true;
          var dist = Math.max(0.2, Math.sqrt(dx * dx + dz * dz));
          var spd = Math.max(8.0, Math.abs(buggy.v) * 0.85);
          kg.vx = (dx / dist) * spd * 0.6 - Math.sin(buggy.yaw) * spd * 0.4;
          kg.vy = 5.5 + Math.min(6.0, Math.abs(buggy.v) * 0.25);
          kg.vz = (dz / dist) * spd * 0.6 - Math.cos(buggy.yaw) * spd * 0.4;
        }
      } else {
        kg.vy -= 18.0 * step;
        kg.x += kg.vx * step;
        kg.y += kg.vy * step;
        kg.z += kg.vz * step;
        kg.rotX = clamp(kg.rotX + 6.5 * step, -1.5, 1.5);
        kg.rotZ = clamp(kg.rotZ + 4.0 * step, -1.5, 1.5);
        if (kg.y < 0.35) {
          kg.y = 0.35;
          kg.vy = 0;
          kg.vx *= 0.86;
          kg.vz *= 0.86;
        }
      }
      if (kg.umgeworfen) umgef++;
    }
    buggy.kegelUmgeworfen = umgef;
    if (umgef >= kegel.length && !buggy.strikeErreicht) {
      buggy.strikeErreicht = true;
      neuerStrike = true;
    }
    return neuerStrike;
  }

  function schritt(buggy, eingabe, dt, simpleplanes, kegel) {
    if (!buggy) return null;
    var step = clamp(dt || 0.016, 0.001, 0.05);
    var inp = eingabe || {};
    var lp = KONFIG.looping;
    var ereignis = null;

    if (buggy.ringCooldown > 0) buggy.ringCooldown = Math.max(0, buggy.ringCooldown - step);

    // 1. Echter 360°-Looping über Kopf
    if (buggy.loopAktiv) {
      var loopBaseV = clamp(buggy.v, 24.0, BOOST_V);
      var loopSpd = Math.min(BOOST_V, loopBaseV + (inp.boost ? 6.0 : 0));
      buggy.loopTheta += (loopSpd / lp.r) * step;
      if (buggy.loopTheta >= Math.PI * 2) {
        buggy.loopAktiv = false;
        buggy.loopTheta = 0;
        buggy.loopAnzahl += 1;
        buggy.x = lp.x + 1.5;
        buggy.y = lp.basisY + FAHRZEUG_HOEHE;
        buggy.z = lp.z + lp.spurVersatz * 0.5;
        buggy.yaw = -Math.PI * 0.5;
        buggy.pitch = 0;
        buggy.roll = 0;
        buggy.v = loopBaseV;
        ereignis = 'looping';
      } else {
        var th = buggy.loopTheta;
        buggy.x = lp.x + Math.sin(th) * lp.r;
        buggy.y = (lp.basisY + FAHRZEUG_HOEHE) + lp.r * (1.0 - Math.cos(th));
        buggy.z = (lp.z - lp.spurVersatz * 0.5) + (th / (Math.PI * 2)) * lp.spurVersatz;
        buggy.yaw = -Math.PI * 0.5;
        buggy.pitch = th;
        buggy.roll = 0;
        buggy.v = loopBaseV;
        buggy.kmh = Math.round(loopSpd * WORLD_TO_KMH);
        buggy.radDrehung += (loopSpd * step) / 0.40;
        aktualisiereKegel(buggy, kegel, step);
        return ereignis;
      }
    }

    // 2. Boost-Pad & Raketen-Boost
    var bp = KONFIG.boostPad;
    buggy.aufBoostPad = (buggy.x >= bp.xMin && buggy.x <= bp.xMax && buggy.z >= bp.zMin && buggy.z <= bp.zMax && !buggy.inDerLuft);
    if (buggy.aufBoostPad) {
      buggy.v = Math.max(buggy.v, 31.0);
      buggy.boostEnergie = Math.min(100, buggy.boostEnergie + 40.0 * step);
    }

    var kannBoost = Boolean(inp.boost) && buggy.boostEnergie > 1.5 && buggy.v >= 1.5;
    if (kannBoost) {
      buggy.boostAktiv = true;
      buggy.boostEnergie = Math.max(0, buggy.boostEnergie - 20.0 * step);
    } else {
      buggy.boostAktiv = false;
      buggy.boostEnergie = Math.min(100, buggy.boostEnergie + (inp.bremse ? 18.0 : 8.0) * step);
    }

    // 3. Antrieb, Bremse & Drift-Lenkung
    var gasKraft = 22.0 * (buggy.boostAktiv ? 1.65 : 1.0);
    var zielMaxV = buggy.boostAktiv ? BOOST_V : MAX_V;
    if (inp.gas) {
      if (buggy.v < zielMaxV) buggy.v = Math.min(zielMaxV, buggy.v + gasKraft * step);
    }
    if (inp.bremse) {
      if (buggy.v > 0.3) buggy.v = Math.max(0, buggy.v - 28.0 * step);
      else buggy.v = Math.max(-9.0, buggy.v - 14.0 * step);
    }
    if (inp.handbremse && buggy.v > 2.0) {
      buggy.v = Math.max(2.0, buggy.v - 10.0 * step);
    }
    if (!inp.gas && !inp.bremse) {
      var drag = 3.2 + 0.12 * Math.abs(buggy.v);
      if (buggy.v > 0) buggy.v = Math.max(0, buggy.v - drag * step);
      else if (buggy.v < 0) buggy.v = Math.min(0, buggy.v + drag * step);
    }

    var lenkInput = (inp.links ? 1 : 0) - (inp.rechts ? 1 : 0);
    buggy.lenkWinkel += (lenkInput * 0.45 - buggy.lenkWinkel) * Math.min(1, 10.0 * step);
    if (Math.abs(buggy.v) > 0.25) {
      var driftMult = inp.handbremse ? 1.38 : 1.0;
      var luftMult = buggy.inDerLuft ? 0.38 : 1.0;
      var spdF = clamp(Math.abs(buggy.v) / 6.0, 0.35, 1.0);
      var turnRate = lenkInput * 2.55 * driftMult * luftMult * spdF;
      if (buggy.v < 0) turnRate = -turnRate;
      buggy.yaw = normWinkel(buggy.yaw + turnRate * step);
    }

    // Horizontal bewegen
    buggy.x += -Math.sin(buggy.yaw) * buggy.v * step;
    buggy.z += -Math.cos(buggy.yaw) * buggy.v * step;
    buggy.radDrehung += (buggy.v * step) / 0.40;

    // 4. Looping-Einstieg prüfen
    var loopZStart = lp.z - lp.spurVersatz * 0.5;
    if (Math.abs(buggy.x - lp.x) < 2.6 && Math.abs(buggy.z - loopZStart) < 2.8 &&
        -Math.sin(buggy.yaw) > 0.55 && buggy.v >= lp.minV && !buggy.inDerLuft) {
      buggy.loopAktiv = true;
      buggy.loopTheta = 0.04;
      return ereignis;
    }

    // 5. Bodenhöhe (Arena, Brücke, Mexiko-Erweiterung, Schanze, Steilkurve, Wippe)
    var ar = KONFIG.arena, br = KONFIG.bruecke;
    var me = EEP.mexikoErweiterung;
    var inMex = Boolean(me && me.istImGebiet(buggy.x, buggy.z));
    var aufBruecke = (buggy.x >= br.xMin && buggy.x <= br.xMax && buggy.z >= br.zMin && buggy.z <= br.zMax);
    if (inMex) {
      var mg = me.konfig.grenzen;
      if (buggy.x < mg.xMin + 2) buggy.x = mg.xMin + 2;
      if (buggy.x > mg.xMax - 2) buggy.x = mg.xMax - 2;
      if (buggy.z < mg.zMin + 2) buggy.z = mg.zMin + 2;
      if (buggy.z > mg.zMax - 2) buggy.z = mg.zMax - 2;
    } else if (!aufBruecke) {
      if (buggy.x < ar.xMin) { buggy.x = ar.xMin; buggy.v *= 0.7; }
      if (buggy.x > ar.xMax) { buggy.x = ar.xMax; buggy.v *= 0.7; }
      if (buggy.z < ar.zMin) { buggy.z = ar.zMin; buggy.v *= 0.7; }
      if (buggy.z > ar.zMax) { buggy.z = ar.zMax; buggy.v *= 0.7; }
    }

    var bodenY = inMex ? me.getTerrainHeight(buggy.x, buggy.z) : (simpleplanes ? simpleplanes.getTerrainHeight(buggy.x, buggy.z) : ar.basisY);
    if (!inMex && bodenY < ar.basisY) bodenY = ar.basisY;
    var zielPitch = 0, zielRoll = 0;

    // Schanze
    var sc = KONFIG.schanze;
    var warAufSchanze = buggy.aufSchanze;
    if (buggy.x >= sc.xMin && buggy.x <= sc.xMax && buggy.z >= sc.zMin && buggy.z <= sc.zMax) {
      var rf = (buggy.x - sc.xMin) / (sc.xMax - sc.xMin);
      bodenY = ar.basisY + sc.maxHoehe * rf;
      zielPitch = Math.atan2(sc.maxHoehe, sc.xMax - sc.xMin) * (-Math.sin(buggy.yaw));
      buggy.aufSchanze = true;
    } else {
      buggy.aufSchanze = false;
      if (warAufSchanze && buggy.v > 8.0 && !buggy.inDerLuft) {
        buggy.vy = Math.max(buggy.vy, buggy.v * 0.42);
        buggy.inDerLuft = true;
        buggy.sprungStartX = buggy.x;
        buggy.sprungStartZ = buggy.z;
      }
    }

    // Steilkurve
    var skInfo = berechneSteilkurve(buggy.x, buggy.z);
    if (skInfo && skInfo.hoehe > bodenY) {
      bodenY = skInfo.hoehe;
      zielRoll = skInfo.roll;
    }

    // Riesen-Wippe
    var wp = KONFIG.wippe;
    var aufWippe = (Math.abs(buggy.x - wp.cx) <= wp.halbLaenge && Math.abs(buggy.z - wp.cz) <= wp.halbBreite);
    var sollWippe = aufWippe ? -clamp((buggy.x - wp.cx) / wp.halbLaenge, -1, 1) * wp.maxWinkel : 0;
    buggy.wippeWinkel += (sollWippe - buggy.wippeWinkel) * Math.min(1, 3.8 * step);
    if (aufWippe) {
      var wpY = ar.basisY + 1.15 + Math.sin(buggy.wippeWinkel) * (buggy.x - wp.cx);
      if (wpY > bodenY) {
        bodenY = wpY;
        zielPitch = buggy.wippeWinkel * (-Math.sin(buggy.yaw));
      }
    }

    // Vertikale Sprung- & Schwerkraftphysik
    var zielY = bodenY + FAHRZEUG_HOEHE;
    if (buggy.inDerLuft || buggy.y > zielY + 0.18) {
      buggy.inDerLuft = true;
      buggy.vy -= 18.5 * step;
      buggy.y += buggy.vy * step;
      if (buggy.y <= zielY) {
        buggy.y = zielY;
        buggy.vy = 0;
        buggy.inDerLuft = false;
        var sdx = buggy.x - buggy.sprungStartX, sdz = buggy.z - buggy.sprungStartZ;
        var weite = Math.round(Math.sqrt(sdx * sdx + sdz * sdz) * 10) / 10;
        if (weite >= 2.0) {
          buggy.letzterSprungMeter = weite;
          if (weite > buggy.maxSprungMeter) buggy.maxSprungMeter = weite;
        }
      }
    } else {
      buggy.y = zielY;
      buggy.vy = 0;
    }

    buggy.pitch += (zielPitch - buggy.pitch) * Math.min(1, 10.0 * step);
    buggy.roll += (zielRoll - buggy.roll) * Math.min(1, 8.0 * step);
    buggy.kmh = Math.round(Math.abs(buggy.v) * WORLD_TO_KMH);

    // Stunt-Ring in der Luft prüfen
    var sr = KONFIG.stuntRing;
    var rdx = buggy.x - sr.x, rdy = buggy.y - sr.y, rdz = buggy.z - sr.z;
    if (buggy.ringCooldown <= 0 && (rdx * rdx + rdy * rdy + rdz * rdz) <= sr.r * sr.r) {
      buggy.ringAnzahl += 1;
      buggy.ringCooldown = 2.0;
      ereignis = 'ring';
    }

    if (aktualisiereKegel(buggy, kegel, step)) {
      ereignis = 'strike';
    }
    return ereignis;
  }

  EEP.stuntautoPhysik = {
    WORLD_TO_KMH: WORLD_TO_KMH,
    MAX_KMH: MAX_KMH,
    BOOST_KMH: BOOST_KMH,
    KONFIG: KONFIG,
    erzeugeBuggy: erzeugeBuggy,
    erzeugeKegel: erzeugeKegel,
    resetPark: resetPark,
    schritt: schritt
  };
})();
