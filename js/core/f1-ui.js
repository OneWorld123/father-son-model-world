/* ============================================================================
 * js/core/f1-ui.js – 3D Mercedes-AMG F1 #12 (Kimi Antonelli), Lara mit Helm,
 * 3 KI-Gegner, Boxencrew, F1-HUD, 3 Kameras, WebAudio-Sound & Test (?f1test=1)
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.f1UI = '1.0.0';

  var TEAM_FARBEN = {
    'mercedes-12': { haupt: 0xcbd5e1, zweit: 0x0f172a, akzent: 0x2dd4bf, helm: 0xfacc15, trikolore: true, halo: 'ANTONELLI' },
    'ferrari-16':  { haupt: 0xdc2626, zweit: 0x0f172a, akzent: 0xfacc15, helm: 0xef4444, trikolore: false, halo: '' },
    'mclaren-4':   { haupt: 0xf97316, zweit: 0x0f172a, akzent: 0x38bdf8, helm: 0x84cc16, trikolore: false, halo: '' },
    'aston-14':    { haupt: 0x047857, zweit: 0x0f172a, akzent: 0xa3e635, helm: 0x38bdf8, trikolore: false, halo: '' }
  };

  var KAMERA_MODI = ['verfolger', 'tcam', 'cockpit'];

  var f1State = {
    initialisiert: false,
    gruppe: null,
    autos: [],
    meshes: {},
    ampel: null,
    globaleBesteSektoren: [null, null, null],
    eingabe: { gas: false, bremse: false, links: false, rechts: false, boost: false },
    kameraIndex: 0,
    laraHelm: null,
    crewMitglieder: [],
    hudEl: null,
    bannerEl: null,
    hudRefs: {},
    audio: { ctx: null, osc: null, osc2: null, gain: null, bereit: false }
  };

  function addM(p, geo, mat, x, y, z, rx, ry, rz) {
    var m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    p.add(m);
    return m;
  }

  function erzeugeTextSchild(text, bg, fg, w, h) {
    var c = document.createElement('canvas'); c.width = 256; c.height = 64;
    var ctx = c.getContext('2d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = fg; ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 128, 34);
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), side: THREE.DoubleSide }));
  }

  function formatZeit(sek) {
    if (typeof sek !== 'number' || !isFinite(sek)) return '--.--';
    var m = Math.floor(sek / 60), rest = sek - m * 60;
    var sStr = rest < 10 ? ('0' + rest.toFixed(2)) : rest.toFixed(2);
    return m > 0 ? (m + ':' + sStr) : (sStr + 's');
  }

  // --------------------------------------------------------------------------
  // 1. Detailliertes 3D-Formel-1-Modell (lokale Nase zeigt nach -Z!)
  // --------------------------------------------------------------------------
  function erzeugeF1WagenMesh(autoData) {
    var cfg = TEAM_FARBEN[autoData.id] || TEAM_FARBEN['mercedes-12'];
    var root = new THREE.Group();

    var mHaupt = new THREE.MeshStandardMaterial({ color: cfg.haupt, roughness: 0.25, metalness: 0.65 });
    var mZweit = new THREE.MeshStandardMaterial({ color: cfg.zweit, roughness: 0.55, metalness: 0.3 });
    var mAkzent = new THREE.MeshStandardMaterial({ color: cfg.akzent, roughness: 0.35, metalness: 0.4 });
    var mGummi = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
    var mFelge = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 });
    var mReifenRing = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    var mBrems = new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0x000000, emissiveIntensity: 1.5 });
    var mRegen = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0x000000, emissiveIntensity: 2.0 });

    // Unterboden & Diffusor
    addM(root, new THREE.BoxGeometry(1.45, 0.08, 3.85), mZweit, 0, 0.14, 0.05).castShadow = true;
    addM(root, new THREE.BoxGeometry(1.05, 0.16, 0.45), mZweit, 0, 0.2, 2.05, -0.25, 0, 0);

    // Nase & Monocoque
    addM(root, new THREE.BoxGeometry(0.42, 0.24, 1.5), mHaupt, 0, 0.28, -1.35).castShadow = true;
    addM(root, new THREE.BoxGeometry(0.62, 0.36, 1.45), mHaupt, 0, 0.34, -0.2).castShadow = true;
    addM(root, new THREE.BoxGeometry(0.55, 0.42, 1.35), mHaupt, 0, 0.44, 0.95).castShadow = true;

    // Seitenkästen & Akzentstreifen
    for (var side = -1; side <= 1; side += 2) {
      addM(root, new THREE.BoxGeometry(0.38, 0.32, 1.45), mHaupt, side * 0.48, 0.32, 0.45).castShadow = true;
      addM(root, new THREE.BoxGeometry(0.40, 0.07, 1.35), mAkzent, side * 0.49, 0.46, 0.45);
      addM(root, new THREE.BoxGeometry(0.28, 0.22, 0.12), mZweit, side * 0.46, 0.32, -0.26);
    }

    // Startnummer & Trikolore auf der Nase
    var numSchild = erzeugeTextSchild(String(autoData.nummer), '#' + cfg.haupt.toString(16).padStart(6, '0'), '#0f172a', 0.42, 0.28);
    numSchild.position.set(0, 0.415, -1.2);
    numSchild.rotation.x = -Math.PI * 0.5;
    root.add(numSchild);

    if (cfg.trikolore) {
      addM(root, new THREE.BoxGeometry(0.14, 0.02, 0.28), new THREE.MeshBasicMaterial({ color: 0x16a34a }), -0.14, 0.525, -0.68);
      addM(root, new THREE.BoxGeometry(0.14, 0.02, 0.28), new THREE.MeshBasicMaterial({ color: 0xf8fafc }), 0.0, 0.525, -0.68);
      addM(root, new THREE.BoxGeometry(0.14, 0.02, 0.28), new THREE.MeshBasicMaterial({ color: 0xdc2626 }), 0.14, 0.525, -0.68);
    }

    // Mehrteiliger Frontflügel + Endplatten
    addM(root, new THREE.BoxGeometry(1.96, 0.06, 0.42), mZweit, 0, 0.14, -2.05).castShadow = true;
    addM(root, new THREE.BoxGeometry(1.90, 0.04, 0.18), mAkzent, 0, 0.19, -1.92, 0.2, 0, 0);
    addM(root, new THREE.BoxGeometry(0.05, 0.26, 0.48), mAkzent, -0.97, 0.24, -2.05);
    addM(root, new THREE.BoxGeometry(0.05, 0.26, 0.48), mAkzent, 0.97, 0.24, -2.05);

    // Cockpit, Lenkrad mit LEDs, Halo & T-Cam
    addM(root, new THREE.BoxGeometry(0.48, 0.14, 0.65), mZweit, 0, 0.26, 0.02);
    addM(root, new THREE.BoxGeometry(0.28, 0.16, 0.06), mZweit, 0, 0.52, -0.32, -0.25, 0, 0);
    addM(root, new THREE.BoxGeometry(0.18, 0.03, 0.02), new THREE.MeshBasicMaterial({ color: 0x22c55e }), 0, 0.58, -0.35);

    // Halo Schutzbügel + ANTONELLI Schild
    addM(root, new THREE.TorusGeometry(0.32, 0.036, 6, 14, Math.PI), mZweit, 0, 0.62, 0.02, 0, Math.PI * 0.5, 0);
    addM(root, new THREE.CylinderGeometry(0.03, 0.03, 0.34, 6), mZweit, 0, 0.56, -0.34, -0.55, 0, 0);
    if (cfg.halo) {
      var haloS = erzeugeTextSchild(cfg.halo, '#0f172a', '#2dd4bf', 0.46, 0.11);
      haloS.position.set(0, 0.72, -0.18);
      root.add(haloS);
    }

    // Airbox & T-Cam
    addM(root, new THREE.BoxGeometry(0.34, 0.34, 0.65), mAkzent, 0, 0.76, 0.52);
    addM(root, new THREE.BoxGeometry(0.62, 0.05, 0.1), mZweit, 0, 0.98, 0.46);

    // Heckflügel mit beweglicher Klappe (flapPivot)
    addM(root, new THREE.BoxGeometry(0.06, 0.62, 0.46), mZweit, -0.55, 0.58, 1.88);
    addM(root, new THREE.BoxGeometry(0.06, 0.62, 0.46), mZweit, 0.55, 0.58, 1.88);
    addM(root, new THREE.BoxGeometry(1.12, 0.05, 0.28), mZweit, 0, 0.78, 1.88, 0.15, 0, 0);
    var flapPivot = new THREE.Group();
    flapPivot.position.set(0, 0.88, 1.98);
    addM(flapPivot, new THREE.BoxGeometry(1.10, 0.04, 0.20), mAkzent, 0, 0, -0.08, 0.28, 0, 0);
    root.add(flapPivot);

    // Blinkende Regenleuchte hinten
    addM(root, new THREE.BoxGeometry(0.09, 0.14, 0.06), mRegen, 0, 0.32, 2.08);

    // Fahrerfigur nur für Computer-Gegner (bei #12 steigt Lara direkt ein!)
    if (!autoData.istSpieler) {
      addM(root, new THREE.BoxGeometry(0.34, 0.34, 0.22), mHaupt, 0, 0.45, 0.06);
      addM(root, new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshStandardMaterial({ color: cfg.helm, roughness: 0.3 }), 0, 0.72, 0.06);
      addM(root, new THREE.BoxGeometry(0.22, 0.07, 0.12), mZweit, 0, 0.73, -0.04);
    }

    // 4 breite Slick-Räder mit Bremsscheibe & farbigem Reifenring
    var radCoords = [
      { x: -0.84, z: -1.35, b: 0.32 }, { x: 0.84, z: -1.35, b: 0.32 },
      { x: -0.88, z:  1.35, b: 0.38 }, { x: 0.88, z:  1.35, b: 0.38 }
    ];
    var radPivots = [], radMeshes = [];
    for (var r = 0; r < radCoords.length; r++) {
      var rc = radCoords[r];
      addM(root, new THREE.BoxGeometry(Math.abs(rc.x) * 0.72, 0.04, 0.12), mZweit, rc.x * 0.55, 0.28, rc.z);
      var piv = new THREE.Group(); piv.position.set(rc.x, 0.34, rc.z);
      var wheel = new THREE.Group();
      addM(wheel, new THREE.CylinderGeometry(0.34, 0.34, rc.b, 16), mGummi, 0, 0, 0, 0, 0, Math.PI * 0.5).castShadow = true;
      addM(wheel, new THREE.CylinderGeometry(0.20, 0.20, rc.b + 0.02, 12), mFelge, 0, 0, 0, 0, 0, Math.PI * 0.5);
      addM(wheel, new THREE.TorusGeometry(0.245, 0.036, 8, 18), mReifenRing, rc.b * 0.5 + 0.012, 0, 0, 0, Math.PI * 0.5, 0);
      addM(wheel, new THREE.TorusGeometry(0.245, 0.036, 8, 18), mReifenRing, -rc.b * 0.5 - 0.012, 0, 0, 0, Math.PI * 0.5, 0);
      addM(wheel, new THREE.TorusGeometry(0.342, 0.022, 6, 18), mReifenRing, 0, 0, 0, 0, Math.PI * 0.5, 0);
      addM(wheel, new THREE.CylinderGeometry(0.16, 0.16, 0.08, 10), mBrems, rc.x > 0 ? -rc.b * 0.38 : rc.b * 0.38, 0, 0, 0, 0, Math.PI * 0.5);
      piv.add(wheel); root.add(piv); radPivots.push(piv); radMeshes.push(wheel);
    }

    return { root: root, flapPivot: flapPivot, radPivots: radPivots, radMeshes: radMeshes, reifenRingMat: mReifenRing, bremsMat: mBrems, regenMat: mRegen };
  }

  // --------------------------------------------------------------------------
  // 2. Lara Crofts Rennhelm, Sitzpose im #12 & Aussteigen auf Italien
  // --------------------------------------------------------------------------
  function stelleLaraHelmSicher() {
    var lara = window.EEP.laraComp;
    if (!lara || !lara.headGroup || f1State.laraHelm) return f1State.laraHelm;
    var helm = new THREE.Group();
    var mSchale = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.3 });
    var mVisier = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.85 });
    var mAkz = new THREE.MeshStandardMaterial({ color: 0x2dd4bf, roughness: 0.3 });

    addM(helm, new THREE.SphereGeometry(0.23, 14, 12), mSchale, 0, 0.05, 0);
    addM(helm, new THREE.BoxGeometry(0.32, 0.12, 0.20), mVisier, 0, 0.06, -0.14);
    addM(helm, new THREE.BoxGeometry(0.10, 0.05, 0.30), mAkz, 0, 0.25, 0.0);
    helm.visible = false;
    lara.headGroup.add(helm);
    f1State.laraHelm = helm;
    return helm;
  }

  function positioniereLaraImF1() {
    var lara = window.EEP.laraComp;
    var spieler = f1State.autos[1]; // mercedes-12
    if (!lara || !spieler) return;

    var helm = stelleLaraHelmSicher();
    var cockpitModus = (KAMERA_MODI[f1State.kameraIndex] === 'cockpit');

    if (window.EEP.aktiveKamera === 10) {
      if (lara.simKoerper) lara.simKoerper.entfernt = true;
      var sx = spieler.x - Math.sin(spieler.yaw) * 0.06;
      var sz = spieler.z - Math.cos(spieler.yaw) * 0.06;
      lara.el.object3D.position.set(sx, spieler.y - 0.14, sz);
      lara.el.object3D.rotation.set(0, spieler.yaw, 0);
      lara.posY = spieler.y - 0.14;
      if (lara.pelvisGroup) {
        lara.pelvisGroup.position.y = 0.42;
        lara.pelvisGroup.rotation.set(0, 0, 0);
      }
      if (lara.torsoGroup) {
        lara.torsoGroup.rotation.set(0.05, spieler.lenkWinkel * 0.2, 0);
        lara.torsoGroup.visible = !cockpitModus;
      }
      if (lara.headGroup) {
        lara.headGroup.rotation.y = spieler.lenkWinkel * 0.4;
        lara.headGroup.visible = !cockpitModus;
      }
      if (helm) helm.visible = !cockpitModus;
      if (lara.beinL && lara.beinL.hip) lara.beinL.hip.rotation.set(1.52, 0.06, 0);
      if (lara.beinR && lara.beinR.hip) lara.beinR.hip.rotation.set(1.52, -0.06, 0);
      if (lara.beinL && lara.beinL.knee) lara.beinL.knee.rotation.set(-0.08, 0, 0);
      if (lara.beinR && lara.beinR.knee) lara.beinR.knee.rotation.set(-0.08, 0, 0);
      if (lara.armL && lara.armL.shoulder) lara.armL.shoulder.rotation.set(0.95 + spieler.lenkWinkel * 0.4, 0, 0.12);
      if (lara.armR && lara.armR.shoulder) lara.armR.shoulder.rotation.set(0.95 - spieler.lenkWinkel * 0.4, 0, -0.12);
      if (lara.armL && lara.armL.elbow) lara.armL.elbow.rotation.set(0.55, 0, 0);
      if (lara.armR && lara.armR.elbow) lara.armR.elbow.rotation.set(0.55, 0, 0);
    } else {
      if (helm) helm.visible = false;
      var anderFzg = (window.EEP.aktiveKamera === 2 || window.EEP.aktiveKamera === 3 ||
        window.EEP.aktiveKamera === 5 || window.EEP.aktiveKamera === 6 || window.EEP.aktiveKamera === 8 ||
        window.EEP.aktiveKamera === 11 || window.EEP.aktiveKamera === 12 || window.EEP.aktiveKamera === 13);
      if (!anderFzg) {
        if (lara.pelvisGroup) lara.pelvisGroup.position.y = 0.94;
        if (lara.headGroup) { lara.headGroup.visible = true; lara.headGroup.rotation.y = 0; }
        if (lara.torsoGroup) {
          lara.torsoGroup.visible = true;
          lara.torsoGroup.rotation.set(0, 0, 0);
        }
        if (lara.simKoerper) lara.simKoerper.entfernt = false;
      }
    }
  }

  function bindeLaraTickWrapper() {
    var lara = window.EEP.laraComp;
    if (!lara || typeof lara.tick !== 'function' || lara.tick._f1Wrapped) return false;
    var origTick = lara.tick.bind(lara);
    var wrapped = function (time, dt) {
      if (window.EEP.aktiveKamera === 10) {
        positioniereLaraImF1();
        return;
      }
      return origTick(time, dt);
    };
    wrapped._f1Wrapped = true;
    lara.tick = wrapped;
    return true;
  }

  // --------------------------------------------------------------------------
  // 3. Animierte Boxencrew & Startaufstellung / Ein-/Aussteigen
  // --------------------------------------------------------------------------
  function baueBoxencrew(parent) {
    var mOver = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
    var mAkz = new THREE.MeshStandardMaterial({ color: 0x2dd4bf, roughness: 0.5 });
    var mHelm = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
    var basisPos = [[-2.5, -100.2], [2.5, -100.2], [-2.5, -101.2], [2.5, -101.2]];
    f1State.crewMitglieder = [];
    for (var i = 0; i < basisPos.length; i++) {
      var m = new THREE.Group();
      addM(m, new THREE.BoxGeometry(0.45, 0.9, 0.32), mOver, 0, 0.65, 0);
      addM(m, new THREE.BoxGeometry(0.47, 0.22, 0.34), mAkz, 0, 0.95, 0);
      addM(m, new THREE.SphereGeometry(0.18, 8, 7), mHelm, 0, 1.28, 0);
      m.position.set(basisPos[i][0], 0.3, basisPos[i][1]);
      parent.add(m);
      f1State.crewMitglieder.push({
        mesh: m,
        basisX: basisPos[i][0],
        basisZ: basisPos[i][1],
        offX: i % 2 === 0 ? -1.15 : 1.15,
        offZ: i < 2 ? -1.2 : 1.2
      });
    }
  }

  function setzeUntereLeistenSichtbar(sichtbar) {
    ['eep-vorland-korb-hud', 'eep-schneewelt-hud', 'eep-pyramiden-hud'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.style.display = sichtbar ? '' : 'none';
    });
  }

  function steigeInF1Ein() {
    var stEl = document.querySelector('[ki-steuerung]');
    var st = stEl && stEl.components && stEl.components['ki-steuerung'];
    if (st && typeof st.setzeKamera === 'function') st.setzeKamera(10);
    else window.EEP.aktiveKamera = 10;
    var cockpit = document.getElementById('eep-cockpit');
    if (cockpit) cockpit.classList.add('auto-modus-oben');
    setzeUntereLeistenSichtbar(false);
    document.querySelectorAll('.eep-cam-btn').forEach(function (b) {
      b.classList.toggle('active', Number(b.dataset.cam) === 10);
    });
    if (f1State.hudEl) f1State.hudEl.style.display = 'flex';
    positioniereLaraImF1();
  }

  function steigeAusF1Aus() {
    var spieler = f1State.autos[1], lara = window.EEP.laraComp;
    if (f1State.laraHelm) f1State.laraHelm.visible = false;
    if (lara) {
      if (lara.pelvisGroup) { lara.pelvisGroup.position.y = 0.94; lara.pelvisGroup.rotation.set(0, 0, 0); }
      if (lara.headGroup) { lara.headGroup.visible = true; lara.headGroup.rotation.y = 0; }
      if (lara.torsoGroup) { lara.torsoGroup.visible = true; lara.torsoGroup.rotation.set(0, 0, 0); }
      ['beinL', 'beinR', 'armL', 'armR'].forEach(function (name) {
        var g = lara[name];
        if (!g) return;
        ['hip', 'knee', 'shoulder', 'elbow'].forEach(function (j) { if (g[j]) g[j].rotation.set(0, 0, 0); });
      });
      if (lara.simKoerper) lara.simKoerper.entfernt = false;
    }
    if (spieler && lara) {
      var px = spieler.x + Math.cos(spieler.yaw) * 2.4, pz = spieler.z - Math.sin(spieler.yaw) * 2.4;
      var py = EEP.italien ? EEP.italien.getTerrainHeight(px, pz) : 0.30;
      if (EEP.italien) EEP.italien.zustand._behaltePos = true;
      lara.teleportiereZu(px, py, pz, (spieler.yaw * 180) / Math.PI);
    }
    if (f1State.hudEl) f1State.hudEl.style.display = 'none';
    if (f1State.bannerEl) f1State.bannerEl.style.display = 'none';
    setzeUntereLeistenSichtbar(true);
    var stEl = document.querySelector('[ki-steuerung]');
    var st = stEl && stEl.components && stEl.components['ki-steuerung'];
    if (EEP.italienUI && EEP.italienUI.bindeKamera1Erhalt) EEP.italienUI.bindeKamera1Erhalt();
    if (st && typeof st.setzeKamera === 'function') st.setzeKamera(1);
    else window.EEP.aktiveKamera = 1;
    if (spieler && lara) lara.teleportiereZu(px, py, pz, (spieler.yaw * 180) / Math.PI);
  }

  function starteNeuesRennen() {
    if (!EEP.rennstrecke || !EEP.f1Physik) return;
    var slots = EEP.rennstrecke.startaufstellung();
    for (var i = 0; i < f1State.autos.length && i < slots.length; i++) {
      var a = f1State.autos[i], sl = slots[i];
      a.x = sl.x; a.z = sl.z; a.yaw = sl.yaw; a.s = sl.s;
      a.v = 0; a.kmh = 0; a.boxenstoppAktiv = false;
      a.gesamtZeit = 0; a.zielErreicht = false; a.zielZeit = null;
      a.rundenZustand = EEP.rennstrecke.erzeugeRundenZustand();
    }
    f1State.globaleBesteSektoren = [null, null, null];
    EEP.f1Physik.starteAmpelSequenz(f1State.ampel);
  }

  // --------------------------------------------------------------------------
  // 4. WebAudio F1-V6-Turbo-Hybrid-Sound
  // --------------------------------------------------------------------------
  function aktualisiereF1Sound(spieler) {
    var tonAn = (window.EEP.aktiveKamera === 10) && (window.EEP.soundAktiv !== false) && spieler;
    var au = f1State.audio;
    if (!tonAn) {
      if (au.gain && au.ctx) au.gain.gain.setTargetAtTime(0.0, au.ctx.currentTime, 0.05);
      return;
    }
    if (!au.bereit) return;
    if (au.ctx.state === 'suspended') au.ctx.resume();
    var freq = 58 + (spieler.drehzahl / 13500) * 195 + (spieler.aufRandstein ? 18 : 0);
    au.osc.frequency.setTargetAtTime(freq, au.ctx.currentTime, 0.04);
    au.osc2.frequency.setTargetAtTime(freq * 1.5, au.ctx.currentTime, 0.04);
    var vol = 0.035 + (spieler.kmh / 340) * 0.045;
    au.gain.gain.setTargetAtTime(vol, au.ctx.currentTime, 0.05);
  }

  function entsperreAudio() {
    var au = f1State.audio;
    if (au.bereit) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      au.ctx = new AC();
      au.osc = au.ctx.createOscillator(); au.osc2 = au.ctx.createOscillator();
      au.osc.type = 'sawtooth'; au.osc2.type = 'triangle';
      var filt = au.ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 520;
      au.gain = au.ctx.createGain(); au.gain.gain.value = 0;
      au.osc.connect(filt); au.osc2.connect(filt); filt.connect(au.gain); au.gain.connect(au.ctx.destination);
      au.osc.start(); au.osc2.start(); au.bereit = true;
    } catch (e) { /* Audio optional */ }
  }

  // --------------------------------------------------------------------------
  // 5. F1-HUD, Knopf [0] & Capture-Phase Keyboard-Listener
  // --------------------------------------------------------------------------
  function baueF1HUD() {
    if (document.getElementById('eep-f1-hud')) return;

    var hud = document.createElement('div');
    hud.id = 'eep-f1-hud';
    hud.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:9998;display:none;gap:12px;align-items:center;background:rgba(15,23,42,0.9);border:1px solid #2dd4bf;border-radius:14px;padding:10px 16px;color:#f8fafc;font-family:sans-serif;font-size:12px;box-shadow:0 8px 24px rgba(0,0,0,0.6);max-width:96vw;flex-wrap:wrap;justify-content:center;';
    hud.innerHTML =
      '<div style="display:flex;align-items:center;gap:10px;">' +
        '<div><span id="f1-pos" style="font-weight:900;font-size:16px;color:#2dd4bf;">P2/4</span> ' +
        '<span style="color:#94a3b8;">#12 ANTONELLI</span></div>' +
        '<div style="font-size:20px;font-weight:900;min-width:90px;"><span id="f1-kmh">0</span> <span style="font-size:11px;color:#94a3b8;">km/h</span></div>' +
        '<div id="f1-gang" style="background:#1e293b;padding:4px 9px;border-radius:6px;font-weight:bold;border:1px solid #475569;">G1 AUTO</div>' +
        '<div>Boost <span id="f1-boost-txt">100%</span><div style="width:74px;height:7px;background:#334155;border-radius:4px;overflow:hidden;"><div id="f1-boost-bar" style="width:100%;height:100%;background:#2dd4bf;"></div></div></div>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:8px;border-left:1px solid #334155;padding-left:10px;">' +
        '<span id="f1-runde" style="font-weight:bold;">Runde 1</span>' +
        '<span id="f1-zeit" style="font-family:monospace;font-size:13px;">00.00s</span>' +
        '<span id="f1-best" style="color:#c084fc;font-family:monospace;">Best --.--</span>' +
        '<span id="f1-s1" style="padding:2px 5px;border-radius:4px;background:#334155;">S1</span>' +
        '<span id="f1-s2" style="padding:2px 5px;border-radius:4px;background:#334155;">S2</span>' +
        '<span id="f1-s3" style="padding:2px 5px;border-radius:4px;background:#334155;">S3</span>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:5px;border-left:1px solid #334155;padding-left:10px;">' +
        '<button id="f1-btn-soft" class="eep-btn" style="padding:3px 7px;background:#dc2626;color:#fff;border:none;border-radius:5px;cursor:pointer;">🔴 Soft</button>' +
        '<button id="f1-btn-med" class="eep-btn" style="padding:3px 7px;background:#ca8a04;color:#fff;border:none;border-radius:5px;cursor:pointer;">🟡 Med</button>' +
        '<button id="f1-btn-hard" class="eep-btn" style="padding:3px 7px;background:#475569;color:#fff;border:none;border-radius:5px;cursor:pointer;">⚪ Hard</button>' +
        '<button id="f1-btn-cam" class="eep-btn" style="padding:4px 8px;background:#1e293b;color:#e2e8f0;border:1px solid #475569;border-radius:6px;cursor:pointer;">[C] Verfolger</button>' +
        '<button id="f1-btn-race" class="eep-btn" style="padding:4px 8px;background:#0f766e;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:bold;">🏁 Start [R]</button>' +
        '<button id="f1-btn-exit" class="eep-btn" style="padding:4px 8px;background:#ea580c;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:bold;">Aussteigen [Enter]</button>' +
      '</div>';
    document.body.appendChild(hud);
    f1State.hudEl = hud;

    var banner = document.createElement('div');
    banner.id = 'eep-f1-banner';
    banner.style.cssText = 'position:fixed;top:128px;left:50%;transform:translateX(-50%);z-index:9998;display:none;background:rgba(15,23,42,0.92);border:2px solid #facc15;border-radius:12px;padding:8px 18px;color:#fff;font-family:sans-serif;font-size:20px;font-weight:900;letter-spacing:2px;';
    document.body.appendChild(banner);
    f1State.bannerEl = banner;

    ['kmh', 'pos', 'gang', 'boost-txt', 'boost-bar', 'runde', 'zeit', 'best', 's1', 's2', 's3'].forEach(function (k) {
      f1State.hudRefs[k] = document.getElementById('f1-' + k);
    });

    function waehleReifen(typ) { if (f1State.autos[1]) f1State.autos[1].naechsterReifenTyp = typ; }
    document.getElementById('f1-btn-soft').onclick = function () { waehleReifen('soft'); };
    document.getElementById('f1-btn-med').onclick = function () { waehleReifen('medium'); };
    document.getElementById('f1-btn-hard').onclick = function () { waehleReifen('hard'); };
    document.getElementById('f1-btn-cam').onclick = function () { f1State.kameraIndex = (f1State.kameraIndex + 1) % KAMERA_MODI.length; };
    document.getElementById('f1-btn-race').onclick = starteNeuesRennen;
    document.getElementById('f1-btn-exit').onclick = steigeAusF1Aus;
  }

  function erstelleF1Knopf() {
    var row = document.querySelector('#eep-cockpit .eep-btn-row');
    if (row && !document.getElementById('btn-f1-cockpit')) {
      var btn = document.createElement('button');
      btn.id = 'btn-f1-cockpit'; btn.className = 'eep-btn eep-cam-btn';
      btn.setAttribute('data-cam', '10'); btn.innerText = '🏎️ F1 #12 [0]';
      btn.onclick = function (ev) { ev.stopPropagation(); entsperreAudio(); steigeInF1Ein(); };
      row.appendChild(btn);
      return true;
    }
    return Boolean(document.getElementById('btn-f1-cockpit'));
  }

  function initialisiereTastenUndKnopf() {
    var timer = setInterval(function () { if (erstelleF1Knopf()) clearInterval(timer); }, 350);
    setTimeout(function () { clearInterval(timer); }, 15000);

    window.addEventListener('keydown', function (e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      var k = e.key.toLowerCase();

      if (e.key === '0') { entsperreAudio(); steigeInF1Ein(); e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (e.key === 'Enter') {
        if (window.EEP.aktiveKamera === 10) { steigeAusF1Aus(); e.preventDefault(); e.stopImmediatePropagation(); return; }
        var lara = window.EEP.laraComp, sp = f1State.autos[1];
        if ((window.EEP.aktiveKamera === 1) && lara && sp && lara.el && lara.el.object3D) {
          var lp = lara.el.object3D.position;
          if (Math.hypot(lp.x - sp.x, lp.z - sp.z) <= 6.0) { entsperreAudio(); steigeInF1Ein(); e.preventDefault(); e.stopImmediatePropagation(); return; }
        }
      }
      if (window.EEP.aktiveKamera !== 10) return;
      entsperreAudio();
      if (e.key === 'ArrowUp' || k === 'w') f1State.eingabe.gas = true;
      else if (e.key === 'ArrowDown' || k === 's') f1State.eingabe.bremse = true;
      else if (e.key === 'ArrowLeft' || k === 'a') f1State.eingabe.links = true;
      else if (e.key === 'ArrowRight' || k === 'd') f1State.eingabe.rechts = true;
      else if (e.key === 'Shift') { f1State.eingabe.boost = true; e.stopImmediatePropagation(); }
      else if (!e.repeat && k === 'c') f1State.kameraIndex = (f1State.kameraIndex + 1) % KAMERA_MODI.length;
      else if (!e.repeat && k === 'r') starteNeuesRennen();
      else if (!e.repeat && k === 'g' && f1State.autos[1]) f1State.autos[1].automatik = !f1State.autos[1].automatik;
      else if (!e.repeat && k === 'e' && f1State.autos[1] && EEP.f1Physik) EEP.f1Physik.schalteGang(f1State.autos[1], 1);
      else if (!e.repeat && k === 'q' && f1State.autos[1] && EEP.f1Physik) EEP.f1Physik.schalteGang(f1State.autos[1], -1);
      else if (!e.repeat && k === 'x' && f1State.autos[1] && EEP.f1Physik) f1State.autos[1].naechsterReifenTyp = EEP.f1Physik.naechsterReifen(f1State.autos[1].naechsterReifenTyp);
    }, true);

    window.addEventListener('keyup', function (e) {
      var k = e.key.toLowerCase();
      if (e.key === 'ArrowUp' || k === 'w') f1State.eingabe.gas = false;
      else if (e.key === 'ArrowDown' || k === 's') f1State.eingabe.bremse = false;
      else if (e.key === 'ArrowLeft' || k === 'a') f1State.eingabe.links = false;
      else if (e.key === 'ArrowRight' || k === 'd') f1State.eingabe.rechts = false;
      else if (e.key === 'Shift') f1State.eingabe.boost = false;
    }, true);
  }

  // --------------------------------------------------------------------------
  // 6. Synchronisation 3D-Meshes, F1-Kamera, HUD & Selbsttest (?f1test=1)
  // --------------------------------------------------------------------------
  function aktualisiereF1Kamera(spieler) {
    if (window.EEP.aktiveKamera !== 10 || !spieler) return;
    var rig = document.querySelector('#kamera-rig');
    if (!rig || !rig.object3D) return;
    var modus = KAMERA_MODI[f1State.kameraIndex];
    var fwdX = -Math.sin(spieler.yaw);
    var fwdZ = -Math.cos(spieler.yaw);

    if (modus === 'cockpit') {
      rig.object3D.position.set(spieler.x - fwdX * 0.08, spieler.y + 0.72, spieler.z - fwdZ * 0.08);
      rig.object3D.rotation.set(-0.04, spieler.yaw, 0, 'YXZ');
    } else if (modus === 'tcam') {
      rig.object3D.position.set(spieler.x - fwdX * 0.9, spieler.y + 1.48, spieler.z - fwdZ * 0.9);
      rig.object3D.rotation.set(-0.14, spieler.yaw, 0, 'YXZ');
    } else {
      rig.object3D.position.set(spieler.x - fwdX * 5.6, spieler.y + 2.35, spieler.z - fwdZ * 5.6);
      rig.object3D.rotation.set(-0.22, spieler.yaw, 0, 'YXZ');
    }
  }

  function aktualisiereHUD(spieler, timeMs) {
    if (!f1State.hudEl) return;
    var aktiv = (window.EEP.aktiveKamera === 10);
    f1State.hudEl.style.display = aktiv ? 'flex' : 'none';
    var cockpit = document.getElementById('eep-cockpit');
    if (aktiv) {
      f1State.hudWarAktiv = true;
      if (cockpit) cockpit.classList.add('auto-modus-oben');
    } else {
      if (f1State.bannerEl) f1State.bannerEl.style.display = 'none';
      if (f1State.hudWarAktiv) {
        f1State.hudWarAktiv = false;
        if (cockpit && window.EEP.aktiveKamera !== 8 && window.EEP.aktiveKamera !== 11 && window.EEP.aktiveKamera !== 12 && window.EEP.aktiveKamera !== 13) cockpit.classList.remove('auto-modus-oben');
      }
      return;
    }
    if (!spieler) return;

    var r = f1State.hudRefs;
    r.kmh.textContent = spieler.kmh;
    r.pos.textContent = 'P' + spieler.platz + '/' + f1State.autos.length;
    var gTxt = spieler.gang === -1 ? 'R' : (spieler.gang === 0 ? 'N' : 'G' + spieler.gang);
    r.gang.textContent = gTxt + (spieler.automatik ? ' AUTO' : ' MAN');
    r['boost-txt'].textContent = Math.round(spieler.boostEnergie) + '%';
    r['boost-bar'].style.width = Math.round(spieler.boostEnergie) + '%';
    var rz = spieler.rundenZustand;
    var maxR = EEP.f1Physik ? EEP.f1Physik.RENN_RUNDEN : 12;
    r.runde.textContent = 'Runde ' + Math.min(rz.runde, maxR) + '/' + maxR + ' (' + spieler.reifenTyp.toUpperCase() + ' ' + Math.round(spieler.reifenZustand) + '%)';
    r.zeit.textContent = formatZeit(rz.aktuelleRundeZeit);
    r.best.textContent = 'Best ' + formatZeit(rz.besteRundeZeit);

    var farbenMap = { lila: '#9333ea', gruen: '#16a34a', gelb: '#ca8a04', neutral: '#334155' };
    for (var s = 0; s < 3; s++) {
      var elS = r['s' + (s + 1)];
      if (elS) { elS.style.background = farbenMap[rz.sektorFarben[s]] || '#334155'; elS.textContent = 'S' + (s + 1) + (rz.sektorZeiten[s] ? ' ' + rz.sektorZeiten[s].toFixed(1) : ''); }
    }
    var camBtn = document.getElementById('f1-btn-cam');
    if (camBtn) camBtn.textContent = '[C] ' + KAMERA_MODI[f1State.kameraIndex];
    if (f1State.bannerEl) {
      if (spieler.zielErreicht) {
        f1State.bannerEl.style.display = 'block'; f1State.bannerEl.textContent = '🏁 RENNEN BEENDET! 🏆 Platz ' + spieler.platz + '/' + f1State.autos.length + ' · Best ' + formatZeit(rz.besteRundeZeit) + ' · [R] Neu';
      } else if (spieler.boxenstoppAktiv) {
        f1State.bannerEl.style.display = 'block'; f1State.bannerEl.textContent = '🔧 BOXENSTOPP ' + spieler.boxenstoppTimer.toFixed(1) + 's → ' + spieler.naechsterReifenTyp.toUpperCase();
      } else if (f1State.ampel && f1State.ampel.phase === 'ampel') {
        f1State.bannerEl.style.display = 'block'; f1State.bannerEl.textContent = '🔴 '.repeat(f1State.ampel.roteLichter) + '⚪ '.repeat(5 - f1State.ampel.roteLichter);
      } else if (f1State.ampel && f1State.ampel.phase === 'go') {
        f1State.bannerEl.style.display = 'block'; f1State.bannerEl.textContent = '🟢 GO! GO! GO!';
      } else { f1State.bannerEl.style.display = 'none'; }
    }
    void timeMs;
  }

  function starteF1Selbsttest() {
    if (!EEP.f1Physik || !EEP.rennstrecke || !EEP.italien) return;
    var phy = EEP.f1Physik, str = EEP.rennstrecke, ital = EEP.italien;

    var kopie = phy.erzeugeAuto({ id: 'test-12', nummer: 12, istSpieler: true, x: 34, z: -114, yaw: Math.PI * 0.5 }, str);
    var speedAsphalt = 0;
    for (var t1 = 0; t1 < 80; t1++) {
      phy.schrittSpieler(kopie, { gas: true, boost: t1 > 45 }, 0.05, str, null, null, null);
      if (kopie.kmh > speedAsphalt) speedAsphalt = kopie.kmh;
    }
    var boostOk = kopie.fluegelOffen && kopie.boostEnergie < 99.0;

    kopie.x = 0; kopie.z = -122.0; kopie.v = 18.0; // 8 m neben Start/Ziel = Kiesbett
    for (var t2 = 0; t2 < 60; t2++) phy.schrittSpieler(kopie, { gas: true }, 0.05, str, null, null, null);
    var kiesKmh = kopie.kmh;
    var kiesOk = kiesKmh > 20 && kiesKmh < 90;

    kopie.x = 0; kopie.z = -104.0; kopie.v = 0; kopie.naechsterReifenTyp = 'medium'; kopie.boxenstoppSperre = 0;
    for (var t3 = 0; t3 < 60; t3++) phy.schrittSpieler(kopie, {}, 0.05, str, null, null, null);
    var boxOk = (kopie.reifenTyp === 'medium') && (kopie.reifenZustand === 100);
    var physikOk = (speedAsphalt > 250) && boostOk && kiesOk && boxOk;

    var testAmpel = phy.erzeugeStartampel();
    phy.starteAmpelSequenz(testAmpel);
    var maxRot = 0;
    for (var ta = 0; ta < 90; ta++) {
      phy.aktualisiereStartampel(testAmpel, 0.05);
      if (testAmpel.roteLichter > maxRot) maxRot = testAmpel.roteLichter;
    }
    var ampelOk = (maxRot === 5) && (testAmpel.phase === 'frei' || testAmpel.phase === 'go');

    var kiProbe = phy.erzeugeAuto({ id: 'ferrari-16', nummer: 16, x: 0, z: -114, yaw: Math.PI * 0.5, s: 0, kiTempoFaktor: 1.03 }, str);
    var kiMaxKmh = 0;
    for (var tk = 0; tk < 900; tk++) {
      phy.schrittKI(kiProbe, null, 0.05, str, null, null);
      if (kiProbe.kmh > kiMaxKmh) kiMaxKmh = kiProbe.kmh;
    }
    var kiRundeOk = (kiProbe.rundenZustand.runde >= 2) && (kiProbe.rundenZustand.sektorZeiten[0] !== null) && (kiMaxKmh >= 290);
    var endPt = str.punktBeiBogenlaenge(str.laenge - 2);
    kiProbe.x = endPt.x; kiProbe.z = endPt.z; kiProbe.yaw = endPt.yaw; kiProbe.s = endPt.s;
    kiProbe.rundenZustand.runde = 12; kiProbe.rundenZustand.aktuelleRundeZeit = 25.0;
    for (var tz = 0; tz < 40 && !kiProbe.zielErreicht; tz++) phy.schrittKI(kiProbe, null, 0.05, str, null, null);
    var ziel12Ok = Boolean(kiProbe.zielErreicht);
    phy.berechnePlatzierungen(f1State.autos, str.laenge);
    var platzOk = f1State.autos.every(function (a) { return a.platz >= 1 && a.platz <= 4; });

    starteNeuesRennen();
    f1State.ampel.phase = 'frei';
    steigeInF1Ein();
    f1State.kameraIndex = 0;
    positioniereLaraImF1();
    var helmVerfolger = Boolean(f1State.laraHelm && f1State.laraHelm.visible);
    f1State.kameraIndex = 2;
    positioniereLaraImF1();
    var cockpitVersteckt = Boolean(EEP.laraComp && EEP.laraComp.headGroup && !EEP.laraComp.headGroup.visible);
    var bestandUnberuehrt = Boolean(window.EEP.autos && window.EEP.autos.length === 2);

    steigeAusF1Aus();
    var lp = EEP.laraComp ? EEP.laraComp.el.object3D.position : { x: 0, z: 0 };
    var ausstiegOk = ital.istAufInsel(lp.x, lp.z) && lp.x > -100;

    function zeigeF1ScreenshotSzene() {
      erstelleF1Knopf();
      starteNeuesRennen();
      f1State.ampel.phase = 'ampel'; f1State.ampel.roteLichter = 3; f1State.ampel.timer = 1.6;
      steigeInF1Ein();
      f1State.kameraIndex = 0;
      positioniereLaraImF1();
      aktualisiereF1Kamera(f1State.autos[1]);
      aktualisiereHUD(f1State.autos[1], 0);
    }
    zeigeF1ScreenshotSzene();
    setTimeout(zeigeF1ScreenshotSzene, 400);
    setTimeout(zeigeF1ScreenshotSzene, 900);

    var res = {
      physikOk: physikOk,
      ampelRennenOk: ampelOk && kiRundeOk && ziel12Ok && platzOk,
      laraUndBestandOk: helmVerfolger && cockpitVersteckt && bestandUnberuehrt && ausstiegOk,
      kiMaxKmh: kiMaxKmh,
      ziel12Ok: ziel12Ok,
      speedAsphalt: speedAsphalt,
      kiesKmh: kiesKmh
    };
    console.log('F1_TEST_RESULT:' + JSON.stringify(res));
    if (res.physikOk && res.ampelRennenOk && res.laraUndBestandOk) console.log('F1_TEST_OK');
  }

  EEP.f1UI = {
    getSpielerPos: function () {
      return f1State.autos[1] || { x: -999, z: -999 };
    },

    init: function () {
      if (f1State.initialisiert) return;
      if (!EEP.rennstrecke || !EEP.f1Physik) return;
      var sceneEl = document.querySelector('a-scene');
      if (!sceneEl) return;
      f1State.initialisiert = true;

      var ent = document.getElementById('italien-f1-welt');
      if (!ent) {
        ent = document.createElement('a-entity');
        ent.id = 'italien-f1-welt';
        sceneEl.appendChild(ent);
      }
      var grp = new THREE.Group();
      f1State.gruppe = grp;

      f1State.ampel = EEP.f1Physik.erzeugeStartampel();
      f1State.autos = EEP.f1Physik.erzeugeStartFeld(EEP.rennstrecke);
      for (var i = 0; i < f1State.autos.length; i++) {
        var a = f1State.autos[i];
        var mObj = erzeugeF1WagenMesh(a);
        mObj.root.position.set(a.x, a.y, a.z);
        mObj.root.rotation.y = a.yaw;
        grp.add(mObj.root);
        f1State.meshes[a.id] = mObj;
      }
      baueBoxencrew(grp);
      ent.setObject3D('mesh', grp);

      baueF1HUD();
      initialisiereTastenUndKnopf();

      if (typeof window !== 'undefined' && window.location && window.location.search && window.location.search.indexOf('f1test=1') !== -1) {
        setTimeout(starteF1Selbsttest, 1400);
      }
    },

    tick: function (timeMs, deltaSec) {
      if (!f1State.initialisiert) this.init();
      if (!f1State.autos.length || !EEP.f1Physik || !EEP.rennstrecke) return;
      bindeLaraTickWrapper();

      EEP.f1Physik.aktualisiereStartampel(f1State.ampel, deltaSec);
      if (EEP.italienUI && typeof EEP.italienUI.setzeStartampel === 'function') {
        EEP.italienUI.setzeStartampel(f1State.ampel.roteLichter, f1State.ampel.phase === 'go');
      }

      var spieler = f1State.autos[1];
      var reifenFarben = { soft: 0xef4444, medium: 0xfacc15, hard: 0xf8fafc };

      for (var i = 0; i < f1State.autos.length; i++) {
        var a = f1State.autos[i];
        if (a.istSpieler) {
          var aktiveInp = (window.EEP.aktiveKamera === 10) ? f1State.eingabe : {};
          EEP.f1Physik.schrittSpieler(a, aktiveInp, deltaSec, EEP.rennstrecke, f1State.autos, f1State.ampel, f1State.globaleBesteSektoren);
        } else {
          EEP.f1Physik.schrittKI(a, f1State.autos, deltaSec, EEP.rennstrecke, f1State.ampel, f1State.globaleBesteSektoren);
        }

        var mObj = f1State.meshes[a.id];
        if (mObj) {
          mObj.root.position.set(a.x, a.y, a.z);
          mObj.root.rotation.y = a.yaw;
          mObj.flapPivot.rotation.x = a.fluegelOffen ? 0.52 : 0.0;
          mObj.reifenRingMat.color.setHex(reifenFarben[a.reifenTyp] || 0xef4444);
          mObj.bremsMat.emissive.setRGB(a.bremsGluehen, a.bremsGluehen * 0.28, 0);
          var blink = a.regenLeuchte && ((Math.floor(timeMs / 180) % 2) === 0);
          mObj.regenMat.emissive.setHex(blink ? 0xff0000 : 0x000000);
          for (var r = 0; r < mObj.radMeshes.length; r++) {
            mObj.radMeshes[r].rotation.x = -a.radDrehung;
            if (r < 2) mObj.radPivots[r].rotation.y = a.lenkWinkel;
          }
        }
      }

      EEP.f1Physik.berechnePlatzierungen(f1State.autos, EEP.rennstrecke.laenge);

      // Boxencrew animieren
      for (var c = 0; c < f1State.crewMitglieder.length; c++) {
        var cm = f1State.crewMitglieder[c];
        var zx = spieler.boxenstoppAktiv ? (spieler.x + cm.offX) : cm.basisX;
        var zz = spieler.boxenstoppAktiv ? (spieler.z + cm.offZ) : cm.basisZ;
        cm.mesh.position.x += (zx - cm.mesh.position.x) * Math.min(1, 6 * deltaSec);
        cm.mesh.position.z += (zz - cm.mesh.position.z) * Math.min(1, 6 * deltaSec);
        cm.mesh.position.y = spieler.boxenstoppAktiv ? (0.3 + Math.abs(Math.sin(timeMs * 0.015 + c)) * 0.14) : 0.3;
      }

      positioniereLaraImF1();
      aktualisiereF1Kamera(spieler);
      aktualisiereHUD(spieler, timeMs);
      aktualisiereF1Sound(spieler);
    }
  };

  function koppleAnSzene() {
    if (typeof AFRAME === 'undefined' || !AFRAME.components) return;
    var steuerDef = AFRAME.components['ki-steuerung'];
    if (steuerDef && steuerDef.Component && !steuerDef.Component.prototype._f1Gekoppelt) {
      var proto = steuerDef.Component.prototype;
      var origTick = proto.tick;
      proto._f1Gekoppelt = true;
      proto.tick = function (time, dt) {
        if (origTick) origTick.call(this, time, dt);
        var deltaSec = dt ? Math.min(dt / 1000, 0.08) : 0.016;
        EEP.f1UI.tick(time || 0, deltaSec);
      };
    }
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    EEP.f1UI.init();
    koppleAnSzene();
  } else {
    document.addEventListener('DOMContentLoaded', function () {
      EEP.f1UI.init();
      koppleAnSzene();
    });
  }
})();
