/* ============================================================================
 * js/physik/f1-physik.js – Reine F1-Fahrphysik & KI-Gegner (0 DOM/THREE/AFRAME)
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.f1Physik = '1.0.0';

  var WORLD_TO_KMH = 13.5;
  var MAX_KMH = 680.0;
  var BOOST_KMH = 740.0;
  var PIT_LIMIT_KMH = 80.0;
  var RENN_RUNDEN = 12;

  var MAX_V = MAX_KMH / WORLD_TO_KMH;
  var BOOST_V = BOOST_KMH / WORLD_TO_KMH;
  var PIT_LIMIT_V = PIT_LIMIT_KMH / WORLD_TO_KMH;
  var RUECKWAERTS_V = -8.0;

  var REIFEN = {
    soft:   { id: 'soft',   name: 'Soft',   farbe: '#ef4444', grip: 1.12, verschleiss: 0.012 },
    medium: { id: 'medium', name: 'Medium', farbe: '#facc15', grip: 1.00, verschleiss: 0.007 },
    hard:   { id: 'hard',   name: 'Hard',   farbe: '#f8fafc', grip: 0.90, verschleiss: 0.004 }
  };

  var REIFEN_REIHENFOLGE = ['soft', 'medium', 'hard'];

  // Maximale Weltgeschwindigkeit je Gang (1..8)
  var GANG_SCHWELLEN = [0, 10.0, 16.5, 23.0, 29.5, 36.0, 42.5, 48.5, 55.5];

  function clamp(v, minV, maxV) {
    return v < minV ? minV : (v > maxV ? maxV : v);
  }

  function normWinkel(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function erzeugeAuto(cfg, strecke) {
    var rz = strecke && typeof strecke.erzeugeRundenZustand === 'function'
      ? strecke.erzeugeRundenZustand()
      : { runde: 1, aktuellerSektor: 1, sektorStartZeit: 0, aktuelleRundeZeit: 0, letzteRundeZeit: null, besteRundeZeit: null, sektorZeiten: [null, null, null], besteSektoren: [null, null, null], sektorFarben: ['neutral', 'neutral', 'neutral'], zielUeberquert: false };

    return {
      id: cfg.id || 'mercedes-12',
      name: cfg.name || 'Kimi Antonelli (Lara)',
      nummer: cfg.nummer || 12,
      team: cfg.team || 'Mercedes',
      istSpieler: Boolean(cfg.istSpieler),
      x: typeof cfg.x === 'number' ? cfg.x : 0,
      y: 0.33,
      z: typeof cfg.z === 'number' ? cfg.z : -114,
      yaw: typeof cfg.yaw === 'number' ? cfg.yaw : Math.PI * 0.5,
      v: 0,
      kmh: 0,
      gang: 1,
      automatik: true,
      drehzahl: 4200,
      lenkWinkel: 0,
      radDrehung: 0,
      boostEnergie: 100,
      boostAktiv: false,
      fluegelOffen: false,
      bremsGluehen: 0,
      regenLeuchte: false,
      reifenTyp: cfg.reifenTyp || 'soft',
      reifenZustand: 100,
      boxenstoppAktiv: false,
      boxenstoppTimer: 0,
      boxenstoppSperre: 0,
      naechsterReifenTyp: cfg.naechsterReifenTyp || 'medium',
      aufRandstein: false,
      untergrund: 'asphalt',
      s: typeof cfg.s === 'number' ? cfg.s : 0,
      rundenZustand: rz,
      gesamtZeit: 0,
      zielErreicht: false,
      zielZeit: null,
      platz: cfg.platz || 1,
      kiZielQuer: typeof cfg.quer === 'number' ? cfg.quer : 0,
      kiBasisQuer: typeof cfg.quer === 'number' ? cfg.quer : 0,
      kiTempoFaktor: typeof cfg.kiTempoFaktor === 'number' ? cfg.kiTempoFaktor : 1.0,
      kiStartBoostTimer: 0
    };
  }

  function erzeugeStartFeld(strecke) {
    var slots = strecke.startaufstellung();
    var tempoFaktoren = { 'ferrari-16': 1.03, 'mercedes-12': 1.00, 'mclaren-4': 1.00, 'aston-14': 0.97 };
    var reifenStart = { 'ferrari-16': 'soft', 'mercedes-12': 'soft', 'mclaren-4': 'medium', 'aston-14': 'hard' };
    var liste = [];
    for (var i = 0; i < slots.length; i++) {
      var sl = slots[i];
      liste.push(erzeugeAuto({
        id: sl.id,
        name: sl.name,
        nummer: sl.nummer,
        team: sl.team,
        istSpieler: sl.id === 'mercedes-12',
        x: sl.x,
        z: sl.z,
        yaw: sl.yaw,
        s: sl.s,
        quer: sl.quer,
        platz: i + 1,
        reifenTyp: reifenStart[sl.id] || 'soft',
        kiTempoFaktor: tempoFaktoren[sl.id] || 0.96
      }, strecke));
    }
    return liste;
  }

  function erzeugeStartampel() {
    return {
      phase: 'frei', // 'frei' | 'ampel' | 'go'
      roteLichter: 0,
      timer: 0,
      goTimer: 0
    };
  }

  function starteAmpelSequenz(ampel) {
    if (!ampel) return;
    ampel.phase = 'ampel';
    ampel.roteLichter = 1;
    ampel.timer = 0;
    ampel.goTimer = 0;
  }

  function aktualisiereStartampel(ampel, dt) {
    if (!ampel) return ampel;
    var step = Math.max(0, dt || 0);
    if (ampel.phase === 'ampel') {
      ampel.timer += step;
      if (ampel.roteLichter < 5) {
        var sollLichter = Math.min(5, 1 + Math.floor(ampel.timer / 0.75));
        ampel.roteLichter = sollLichter;
      } else if (ampel.timer >= 3.65) {
        ampel.phase = 'go';
        ampel.roteLichter = 0;
        ampel.goTimer = 2.0;
      }
    } else if (ampel.phase === 'go') {
      ampel.goTimer -= step;
      if (ampel.goTimer <= 0) {
        ampel.phase = 'frei';
        ampel.goTimer = 0;
      }
    }
    return ampel;
  }

  function schalteGang(auto, delta) {
    if (!auto) return;
    auto.automatik = false;
    auto.gang = clamp(auto.gang + delta, -1, 8);
  }

  function naechsterReifen(typ) {
    var idx = REIFEN_REIHENFOLGE.indexOf(typ);
    return REIFEN_REIHENFOLGE[(idx + 1) % REIFEN_REIHENFOLGE.length];
  }

  function aktualisiereGetriebe(auto, gas) {
    var av = Math.abs(auto.v);
    if (auto.automatik) {
      if (auto.v < -0.25) {
        auto.gang = -1;
      } else if (av < 0.15 && !gas) {
        auto.gang = 0;
      } else {
        var zielG = 1;
        for (var gIdx = 1; gIdx <= 8; gIdx++) {
          if (av > GANG_SCHWELLEN[gIdx] * 0.92 && gIdx < 8) zielG = gIdx + 1;
        }
        auto.gang = zielG;
      }
    }

    var gangIdx = Math.max(1, Math.abs(auto.gang));
    var minV = gangIdx > 1 ? GANG_SCHWELLEN[gangIdx - 1] * 0.65 : 0;
    var maxV = GANG_SCHWELLEN[gangIdx] || MAX_V;
    var ratio = clamp((av - minV) / Math.max(1.5, maxV - minV), 0, 1);
    auto.drehzahl = Math.round(3800 + ratio * 9500 + (gas ? 600 : 0));
  }

  function schrittSpieler(auto, eingabe, dt, strecke, alleAutos, ampel, globaleBesteSektoren) {
    if (!auto || !strecke) return;
    var step = clamp(dt || 0.016, 0.001, 0.05);
    var inp = eingabe || {};
    var prevS = auto.s;

    var sInfo = strecke.sucheNaechstenPunkt(auto.x, auto.z);
    auto.untergrund = sInfo.untergrund;
    auto.aufRandstein = (sInfo.untergrund === 'randstein');
    auto.s = sInfo.s;

    if (auto.boxenstoppSperre > 0) auto.boxenstoppSperre = Math.max(0, auto.boxenstoppSperre - step);

    // Boxenstopp starten oder abarbeiten
    if (sInfo.inBoxenstoppZone && !auto.boxenstoppAktiv && Math.abs(auto.v) < 3.5 && auto.boxenstoppSperre <= 0) {
      auto.boxenstoppAktiv = true;
      auto.boxenstoppTimer = 2.5;
      auto.v = 0;
    }

    if (auto.boxenstoppAktiv) {
      auto.v = 0;
      auto.kmh = 0;
      auto.regenLeuchte = true;
      auto.boxenstoppTimer -= step;
      if (auto.boxenstoppTimer <= 0) {
        auto.reifenTyp = auto.naechsterReifenTyp || 'medium';
        auto.reifenZustand = 100;
        auto.boxenstoppAktiv = false;
        auto.boxenstoppTimer = 0;
        auto.boxenstoppSperre = 8.0;
      }
      aktualisiereGetriebe(auto, Boolean(inp.gas));
      return;
    }

    // Startampel-Sperre
    if (ampel && ampel.phase === 'ampel') {
      auto.v = 0;
      auto.kmh = 0;
      auto.drehzahl = inp.gas ? 11200 : 4400;
      auto.bremsGluehen = 0.4;
      auto.regenLeuchte = true;
      return;
    }

    var reifen = REIFEN[auto.reifenTyp] || REIFEN.soft;
    var zustandFaktor = 0.72 + 0.28 * (auto.reifenZustand / 100);
    var abtrieb = 1.0 + 0.55 * (Math.abs(auto.v) / MAX_V) * (Math.abs(auto.v) / MAX_V);

    var bodenGrip = 1.0;
    var rollWiderstand = 0.16;
    if (sInfo.untergrund === 'boxengasse') {
      bodenGrip = 0.95;
      rollWiderstand = 0.18;
    } else if (sInfo.untergrund === 'randstein') {
      bodenGrip = 0.85;
      rollWiderstand = 0.25;
    } else if (sInfo.untergrund === 'kies') {
      bodenGrip = 0.38;
      rollWiderstand = 2.6;
    } else if (sInfo.untergrund === 'gras') {
      bodenGrip = 0.45;
      rollWiderstand = 2.8;
    }

    var effektivGrip = reifen.grip * zustandFaktor * bodenGrip * abtrieb;

    // Überhol-Boost (Active Aero Heckflügel)
    var kannBoost = Boolean(inp.boost) && auto.v > 2.0 && auto.boostEnergie > 2.0 && !sInfo.inBoxengasse;
    if (kannBoost) {
      auto.boostAktiv = true;
      auto.fluegelOffen = true;
      auto.boostEnergie = Math.max(0, auto.boostEnergie - 22.0 * step);
    } else {
      auto.boostAktiv = false;
      auto.fluegelOffen = false;
      var regenRate = inp.bremse ? 12.0 : 5.0;
      auto.boostEnergie = Math.min(100, auto.boostEnergie + regenRate * step);
    }

    // Längskräfte (Beschleunigung, Kiesbett, Bremse)
    var gasKraft = 32.0 * reifen.grip;
    if (sInfo.untergrund === 'kies') gasKraft *= 0.62;
    else if (sInfo.untergrund === 'gras') gasKraft *= 0.45;
    if (auto.boostAktiv) gasKraft *= 1.40;

    if (!auto.automatik && auto.gang === 0) gasKraft = 0;

    if (inp.gas && (auto.automatik || auto.gang >= 0)) {
      var gangCap = auto.automatik
        ? (auto.boostAktiv ? BOOST_V : MAX_V)
        : Math.min(auto.boostAktiv ? BOOST_V : MAX_V, GANG_SCHWELLEN[Math.max(1, auto.gang)] || MAX_V);
      if (sInfo.untergrund === 'kies') gangCap = Math.min(gangCap, 4.8);
      if (auto.v < gangCap) {
        auto.v = Math.min(gangCap, auto.v + gasKraft * step);
      }
    } else if (inp.gas && auto.gang === -1) {
      auto.v = Math.max(RUECKWAERTS_V, auto.v - 6.0 * step);
    }

    if (inp.bremse) {
      if (auto.v > 0.2) {
        auto.v = Math.max(0, auto.v - 46.0 * Math.min(1.4, effektivGrip) * step);
        auto.bremsGluehen = Math.min(1.0, auto.bremsGluehen + 5.0 * step);
      } else if (auto.automatik || auto.gang === -1) {
        auto.v = Math.max(RUECKWAERTS_V, auto.v - 5.2 * step);
      }
    } else {
      auto.bremsGluehen = Math.max(0.0, auto.bremsGluehen - 2.6 * step);
    }

    // Rollwiderstand & Luftwiderstand
    if (!inp.gas || sInfo.untergrund === 'kies' || sInfo.untergrund === 'gras') {
      var bremsWiderstand = rollWiderstand * (1 + 0.08 * Math.abs(auto.v));
      if (sInfo.untergrund === 'kies' && auto.v > 4.8) bremsWiderstand += 24.0;
      if (auto.v > 0) auto.v = Math.max(0, auto.v - bremsWiderstand * step);
      else if (auto.v < 0 && !inp.bremse) auto.v = Math.min(0, auto.v + rollWiderstand * step);
    }

    // Boxengassen-Tempolimit 80 km/h + Regenleuchte
    if (sInfo.inBoxengasse) {
      auto.regenLeuchte = true;
      if (auto.v > PIT_LIMIT_V) {
        auto.v = Math.max(PIT_LIMIT_V, auto.v - 34.0 * step);
      }
    } else {
      auto.regenLeuchte = auto.boostAktiv;
    }

    // Lenkung (in Three.js zeigt -Z nach vorn -> links = +yaw)
    var lenkInput = (inp.links ? 1 : 0) - (inp.rechts ? 1 : 0);
    var zielLenk = lenkInput * 0.42;
    auto.lenkWinkel += (zielLenk - auto.lenkWinkel) * Math.min(1, 10.0 * step);
    if (Math.abs(auto.v) > 0.15) {
      var geschwFaktor = clamp(Math.abs(auto.v) / 10.0, 0.30, 1.0);
      var hochGeschwDampf = 1.0 - 0.22 * clamp(Math.abs(auto.v) / MAX_V, 0, 1);
      var drehRate = lenkInput * 2.95 * geschwFaktor * hochGeschwDampf * clamp(effektivGrip, 0.55, 1.40);
      if (auto.v < 0) drehRate = -drehRate;
      auto.yaw = normWinkel(auto.yaw + drehRate * step);
    }

    // Integration
    var fwdX = -Math.sin(auto.yaw);
    var fwdZ = -Math.cos(auto.yaw);
    auto.x += fwdX * auto.v * step;
    auto.z += fwdZ * auto.v * step;
    auto.radDrehung += (auto.v * step) / 0.34;

    // Sanfte Leitplanken-Begrenzung außerhalb der Kiesbetten
    var postInfo = strecke.sucheNaechstenPunkt(auto.x, auto.z);
    if (!postInfo.inBoxengasse && postInfo.querAbstand > 14.5) {
      var sign = postInfo.vorzeichenAbstand >= 0 ? 1 : -1;
      auto.x = postInfo.x + postInfo.nx * sign * 14.4;
      auto.z = postInfo.z + postInfo.nz * sign * 14.4;
      auto.v *= 0.85;
    }

    // Sanfter Fahrzeug-Abstand zu KI-Gegnern
    if (alleAutos) {
      for (var i = 0; i < alleAutos.length; i++) {
        var other = alleAutos[i];
        if (!other || other.id === auto.id) continue;
        var dx = auto.x - other.x;
        var dz = auto.z - other.z;
        var d2 = dx * dx + dz * dz;
        if (d2 > 0.001 && d2 < 2.1 * 2.1) {
          var d = Math.sqrt(d2);
          var push = (2.1 - d) * 0.5;
          auto.x += (dx / d) * push;
          auto.z += (dz / d) * push;
          auto.v *= 0.94;
        }
      }
    }

    // Reifenverschleiß & Telemetrie
    auto.reifenZustand = Math.max(15, auto.reifenZustand - reifen.verschleiss * Math.abs(auto.v) * step);
    auto.kmh = Math.round(Math.abs(auto.v) * WORLD_TO_KMH);
    auto.s = postInfo.s;
    if ((!ampel || ampel.phase !== 'ampel') && !auto.zielErreicht) auto.gesamtZeit += step;
    aktualisiereGetriebe(auto, Boolean(inp.gas));
    strecke.aktualisiereRundenZustand(auto.rundenZustand, prevS, auto.s, step, globaleBesteSektoren);
    if (!auto.zielErreicht && auto.rundenZustand.runde > RENN_RUNDEN) {
      auto.zielErreicht = true;
      auto.zielZeit = auto.gesamtZeit;
    }
  }

  function schrittKI(auto, alleAutos, dt, strecke, ampel, globaleBesteSektoren) {
    if (!auto || !strecke) return;
    var step = clamp(dt || 0.016, 0.001, 0.05);

    if (ampel && ampel.phase === 'ampel') {
      auto.v = 0;
      auto.kmh = 0;
      auto.drehzahl = 10500;
      auto.regenLeuchte = true;
      return;
    }

    var prevS = auto.s;
    var vorausNah = strecke.punktBeiBogenlaenge(auto.s + 9.0);
    var vorausFern = strecke.punktBeiBogenlaenge(auto.s + 18.0);
    var maxKruemmung = Math.max(Math.abs(vorausNah.kruemmung), Math.abs(vorausFern.kruemmung));

    if (ampel && ampel.phase === 'go') {
      auto.kiStartBoostTimer = 0;
    }
    auto.kiStartBoostTimer = 0;
    auto.boostAktiv = false;
    auto.fluegelOffen = false;

    // Faires, geschmeidiges Renntempo (~630-672 km/h auf Geraden, ruhig durch Kurven)
    var zielV = MAX_V * 0.96 * auto.kiTempoFaktor;
    if (maxKruemmung > 0.018) {
      zielV = clamp(5.8 / Math.sqrt(maxKruemmung), 20.5, MAX_V * 0.94) * auto.kiTempoFaktor;
    }
    if (auto.zielErreicht) zielV = Math.min(zielV, 14.0);

    // Überholabstand & seitliches Ausweichen
    var targetQuer = auto.kiBasisQuer;
    if (alleAutos) {
      for (var i = 0; i < alleAutos.length; i++) {
        var other = alleAutos[i];
        if (!other || other.id === auto.id) continue;
        var ds = other.s - auto.s;
        if (ds < 0) ds += strecke.laenge;
        if (ds > 0.5 && ds < 9.0) {
          var oInfo = strecke.sucheNaechstenPunkt(other.x, other.z);
          if (Math.abs(oInfo.vorzeichenAbstand - auto.kiZielQuer) < 2.2) {
            targetQuer = oInfo.vorzeichenAbstand >= 0 ? -2.6 : 2.6;
            if (ds < 5.0) zielV = Math.min(zielV, Math.max(12.0, other.v * 0.96));
          }
        }
      }
    }
    auto.kiZielQuer += (targetQuer - auto.kiZielQuer) * Math.min(1, 3.2 * step);

    if (auto.v < zielV) {
      auto.v = Math.min(zielV, auto.v + 32.0 * step);
      auto.bremsGluehen = Math.max(0, auto.bremsGluehen - 3.0 * step);
    } else {
      auto.v = Math.max(zielV, auto.v - 40.0 * step);
      auto.bremsGluehen = Math.min(1.0, auto.bremsGluehen + 4.0 * step);
    }

    // Strafferes Lenken zum Zielpunkt auf dem Spline
    var lookPt = strecke.punktBeiBogenlaenge(auto.s + 10.5);
    var zx = lookPt.x + lookPt.nx * auto.kiZielQuer;
    var zz = lookPt.z + lookPt.nz * auto.kiZielQuer;
    var zielYaw = Math.atan2(-(zx - auto.x), -(zz - auto.z));
    var diff = normWinkel(zielYaw - auto.yaw);
    auto.lenkWinkel = clamp(diff * 0.6, -0.35, 0.35);
    auto.yaw = normWinkel(auto.yaw + clamp(diff * 12.5 * step, -6.5 * step, 6.5 * step));

    auto.x += -Math.sin(auto.yaw) * auto.v * step;
    auto.z += -Math.cos(auto.yaw) * auto.v * step;
    auto.radDrehung += (auto.v * step) / 0.34;

    var curInfo = strecke.sucheNaechstenPunkt(auto.x, auto.z);
    auto.s = curInfo.s;
    auto.untergrund = curInfo.untergrund;
    auto.kmh = Math.round(Math.abs(auto.v) * WORLD_TO_KMH);
    auto.regenLeuchte = false;
    if (!auto.zielErreicht) auto.gesamtZeit += step;
    aktualisiereGetriebe(auto, auto.v < zielV);
    strecke.aktualisiereRundenZustand(auto.rundenZustand, prevS, auto.s, step, globaleBesteSektoren);
    if (!auto.zielErreicht && auto.rundenZustand.runde > RENN_RUNDEN) {
      auto.zielErreicht = true;
      auto.zielZeit = auto.gesamtZeit;
    }
  }

  function berechnePlatzierungen(alleAutos, streckenLaenge) {
    if (!alleAutos || !alleAutos.length) return [];
    var sortiert = alleAutos.slice().sort(function (a, b) {
      if (a.zielErreicht && b.zielErreicht) return (a.zielZeit || 0) - (b.zielZeit || 0);
      if (a.zielErreicht !== b.zielErreicht) return a.zielErreicht ? -1 : 1;
      var pa = ((a.rundenZustand ? a.rundenZustand.runde : 1) * streckenLaenge) + (a.s || 0);
      var pb = ((b.rundenZustand ? b.rundenZustand.runde : 1) * streckenLaenge) + (b.s || 0);
      return pb - pa;
    });
    for (var i = 0; i < sortiert.length; i++) {
      sortiert[i].platz = i + 1;
    }
    return sortiert;
  }

  EEP.f1Physik = {
    WORLD_TO_KMH: WORLD_TO_KMH,
    MAX_KMH: MAX_KMH,
    BOOST_KMH: BOOST_KMH,
    PIT_LIMIT_KMH: PIT_LIMIT_KMH,
    RENN_RUNDEN: RENN_RUNDEN,
    REIFEN: REIFEN,
    REIFEN_REIHENFOLGE: REIFEN_REIHENFOLGE,
    erzeugeAuto: erzeugeAuto,
    erzeugeStartFeld: erzeugeStartFeld,
    erzeugeStartampel: erzeugeStartampel,
    starteAmpelSequenz: starteAmpelSequenz,
    aktualisiereStartampel: aktualisiereStartampel,
    schalteGang: schalteGang,
    naechsterReifen: naechsterReifen,
    schrittSpieler: schrittSpieler,
    schrittKI: schrittKI,
    berechnePlatzierungen: berechnePlatzierungen
  };
})();
