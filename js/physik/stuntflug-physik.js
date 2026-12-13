/* ============================================================================
 * js/physik/stuntflug-physik.js – Reine Stuntflug-Physik (0 DOM/THREE/AFRAME)
 * 4 Flieger (Wasserflugzeug Start), USS Tiny Fangseil & Katapult, Wasserlandung
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.stuntflugPhysik = '1.0.0';

  var WORLD_TO_KMH = 16.0;

  var FLIEGER_TYPEN = {
    wasserflugzeug: { id: 'wasserflugzeug', name: 'Wasserflugzeug', maxV: 22.0, startV: 7.5, rollRate: 1.9, pitchRate: 1.5, wasserLandung: true,  haupt: 0x06b6d4, akzent: 0xfacc15 },
    stuntprop:      { id: 'stuntprop',      name: 'Stunt-Propeller', maxV: 25.0, startV: 8.0, rollRate: 2.8, pitchRate: 2.1, wasserLandung: false, haupt: 0xfacc15, akzent: 0x2563eb },
    turbojet:       { id: 'turbojet',       name: 'Turbo-Jet',       maxV: 32.0, startV: 10.5, rollRate: 2.5, pitchRate: 1.9, wasserLandung: false, haupt: 0xdc2626, akzent: 0xf8fafc },
    megasegler:     { id: 'megasegler',     name: 'Mega-Segler',     maxV: 18.0, startV: 5.5, rollRate: 1.5, pitchRate: 1.3, wasserLandung: false, haupt: 0x16a34a, akzent: 0xf8fafc }
  };

  var TYP_REIHENFOLGE = ['wasserflugzeug', 'stuntprop', 'turbojet', 'megasegler'];

  function clamp(v, minV, maxV) {
    return v < minV ? minV : (v > maxV ? maxV : v);
  }

  function normWinkel(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function holeProfil(typ) {
    return FLIEGER_TYPEN[typ] || FLIEGER_TYPEN.wasserflugzeug;
  }

  function erzeugeFlieger(typ) {
    var profil = holeProfil(typ || 'wasserflugzeug');
    return {
      typ: profil.id,
      x: -242.0,
      y: 1.15,
      z: 196.0,
      yaw: -Math.PI * 0.5, // Blickrichtung Ost (+X) über die 68m Wright Airport Startbahn
      pitch: 0.0,
      roll: 0.0,
      schub: 0.0,
      v: 0.0,
      kmh: 0,
      boostEnergie: 100.0,
      boostAktiv: false,
      rauchAktiv: true,
      aufDeck: false,
      aufWasser: false,
      aufBoden: true,
      fangseilAktiv: false,
      katapultAktiv: false,
      propDrehung: 0.0
    };
  }

  function wechsleTyp(flieger, neuerTyp) {
    if (!flieger) return;
    if (neuerTyp && FLIEGER_TYPEN[neuerTyp]) {
      flieger.typ = neuerTyp;
    } else {
      var idx = TYP_REIHENFOLGE.indexOf(flieger.typ);
      flieger.typ = TYP_REIHENFOLGE[(idx + 1) % TYP_REIHENFOLGE.length];
    }
  }

  function schritt(f, eingabe, dt, spWelt) {
    if (!f) return null;
    var step = clamp(dt || 0.016, 0.001, 0.05);
    var inp = eingabe || {};
    var prof = holeProfil(f.typ);

    // Schub steuern (W / S)
    if (inp.schubHoch) f.schub = Math.min(1.0, f.schub + 0.55 * step);
    if (inp.schubRunter) f.schub = Math.max(0.0, f.schub - 0.65 * step);

    // Boost
    var kannBoost = Boolean(inp.boost) && f.boostEnergie > 2.0 && f.schub >= 0.4;
    if (kannBoost) {
      f.boostAktiv = true;
      f.boostEnergie = Math.max(0.0, f.boostEnergie - 20.0 * step);
    } else {
      f.boostAktiv = false;
      f.boostEnergie = Math.min(100.0, f.boostEnergie + 8.0 * step);
    }

    // Beschleunigung & Luftwiderstand
    var zielMaxV = f.boostAktiv ? (prof.maxV * 1.18) : prof.maxV;
    var schubKraft = f.schub * (f.boostAktiv ? 17.5 : 11.5);
    var drag = 0.22 * f.v;
    f.v = clamp(f.v + (schubKraft - drag) * step, 0.0, zielMaxV);

    // USS Tiny Deck-Check
    f.fangseilAktiv = false;
    f.katapultAktiv = false;
    f.aufDeck = Boolean(spWelt && spWelt.istAufUssTinyDeck(f.x, f.y, f.z));

    if (f.aufDeck && spWelt) {
      f.y = spWelt.ussTiny.y + 0.85;
      if (f.pitch < 0) f.pitch = 0.0;
      if (f.schub >= 0.85 && f.boostAktiv) {
        f.katapultAktiv = true;
        f.v = clamp(f.v + 24.0 * step, 0.0, prof.maxV * 1.18);
      } else if (f.v > 2.0 && !inp.schubHoch && f.schub < 0.70) {
        f.fangseilAktiv = true;
        f.v = Math.max(0.0, f.v - 18.0 * step);
      }
      if (f.v < 6.0) {
        f.x += spWelt.ussTiny.vx * step;
        f.z += spWelt.ussTiny.vz * step;
      }
    }

    // Rollen, Nicken, Seitenruder
    var rollInp = (inp.links ? 1 : 0) - (inp.rechts ? 1 : 0);
    if (rollInp !== 0 && f.y > 1.25) {
      f.roll = clamp(f.roll + rollInp * prof.rollRate * step, -1.15, 1.15);
    } else {
      f.roll += (0.0 - f.roll) * Math.min(1.0, 3.2 * step);
    }

    var pitchInp = (inp.hoch ? 1 : 0) - (inp.runter ? 1 : 0);
    if (pitchInp > 0) {
      var kannAbheben = (f.v >= prof.startV * 0.55) || (f.y > 1.5);
      if (kannAbheben) f.pitch = clamp(f.pitch + prof.pitchRate * step, -0.78, 0.85);
    } else if (pitchInp < 0) {
      f.pitch = clamp(f.pitch - prof.pitchRate * step, -0.78, 0.85);
    } else {
      f.pitch += (0.0 - f.pitch) * Math.min(1.0, 1.8 * step);
    }

    var ruderInp = (inp.ruderLinks ? 1 : 0) - (inp.ruderRechts ? 1 : 0);
    var rollKurve = f.y > 1.3 ? (f.roll * 1.25) : 0.0;
    var bodenLenk = (f.y <= 1.5 || f.aufDeck || f.aufWasser) ? (rollInp * 1.1) : 0.0;
    f.yaw = normWinkel(f.yaw + (ruderInp * 1.35 + rollKurve + bodenLenk) * step);

    // 3D-Bewegung (lokal -Z nach vorn)
    var fwdX = -Math.sin(f.yaw) * Math.cos(f.pitch);
    var fwdY = Math.sin(f.pitch);
    var fwdZ = -Math.cos(f.yaw) * Math.cos(f.pitch);
    f.x += fwdX * f.v * step;
    f.y += fwdY * f.v * step;
    f.z += fwdZ * f.v * step;

    // Auftrieb vs. sanfte Schwerkraft
    if (f.y > 1.2 && !f.aufDeck && !f.aufWasser) {
      var auftrieb = clamp(f.v / Math.max(4.0, prof.startV), 0.0, 1.15);
      if (auftrieb < 0.85) {
        f.y -= (1.0 - auftrieb) * 2.4 * step;
      }
    }

    // Wasser- & Inselboden-Kontakt (SimplePlanes-Archipel + Bandit-Insel + Mexiko-Erweiterung)
    var insel = spWelt && spWelt.findeInselBei(f.x, f.z);
    var br = EEP.banditRallye;
    var me = EEP.mexikoErweiterung;
    var aufBandit = !insel && br && br.istAufInsel(f.x, f.z);
    var aufMex = !insel && !aufBandit && me && me.istImGebiet(f.x, f.z);
    f.aufWasser = false;
    f.aufBoden = false;

    if (!f.aufDeck) {
      if ((insel && spWelt) || aufBandit || aufMex) {
        var bodenY = aufBandit ? br.getTerrainHeight(f.x, f.z) : (aufMex ? me.getTerrainHeight(f.x, f.z) : spWelt.getTerrainHeight(f.x, f.z));
        if (f.y <= bodenY + 0.85) {
          f.y = bodenY + 0.85;
          f.aufBoden = true;
          if (f.pitch < 0) f.pitch = 0.0;
          if (insel && spWelt) {
            var rm = spWelt.konfig.rampe;
            if (f.x >= rm.xMin && f.x <= rm.xMax && f.z >= rm.zMin && f.z <= rm.zMax && f.v > 4.0) {
              f.pitch = Math.max(f.pitch, 0.30);
            }
          }
        }
      } else if (f.y <= 0.85) {
        if (prof.wasserLandung) {
          f.y = 0.85;
          f.aufWasser = true;
          if (f.pitch < 0) f.pitch = 0.0;
          if (!inp.schubHoch && f.schub < 0.35) {
            f.v = Math.max(0.0, f.v - 2.2 * step);
          }
        } else {
          // Kinderfreundlicher Wasserschutz fuer Nicht-Wasserflugzeuge
          f.y = 1.25;
          f.pitch = Math.max(0.12, f.pitch);
        }
      }
    }

    // Weiche Weltgrenzen um das Archipel / die Spielwelt (-480..480)
    if (f.x < -460 || f.x > 460 || f.z < -460 || f.z > 460) {
      f.x = clamp(f.x, -460, 460);
      f.z = clamp(f.z, -460, 460);
      f.yaw = normWinkel(f.yaw + Math.PI * 0.5 * step);
    }
    f.y = clamp(f.y, 0.85, 110.0);

    f.kmh = Math.round(Math.abs(f.v) * WORLD_TO_KMH);
    f.propDrehung += (8.0 + f.schub * 36.0) * step;

    if (spWelt && typeof spWelt.pruefeRinge === 'function') {
      return spWelt.pruefeRinge(f.x, f.y, f.z, step);
    }
    return null;
  }

  EEP.stuntflugPhysik = {
    WORLD_TO_KMH: WORLD_TO_KMH,
    FLIEGER_TYPEN: FLIEGER_TYPEN,
    TYP_REIHENFOLGE: TYP_REIHENFOLGE,
    holeProfil: holeProfil,
    erzeugeFlieger: erzeugeFlieger,
    wechsleTyp: wechsleTyp,
    schritt: schritt
  };
})();
