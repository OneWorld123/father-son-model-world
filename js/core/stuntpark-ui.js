/* ============================================================================
 * js/core/stuntpark-ui.js – 3D Auto-Stuntpark (Stunt Island), 360°-Looping,
 * Neon-Orange Rocket-Buggy (Modus 12), Lara Stunt-Helm, HUD & WebAudio
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.stuntparkUI = '1.0.0';

  var KAMERA_MODI = ['verfolger', 'cockpit', 'action'];

  var spk = {
    initialisiert: false,
    buggy: null,
    kegel: [],
    buggyGruppe: null,
    raeder: [],
    boostFlamme: null,
    wippeGruppe: null,
    kegelMeshes: [],
    helmGruppe: null,
    hudEl: null,
    bannerEl: null,
    hudRefs: {},
    bannerText: '',
    bannerTimer: 0,
    kameraIndex: 0,
    hudWarAktiv: false,
    eingabe: { gas: false, bremse: false, links: false, rechts: false, boost: false, handbremse: false },
    audio: { ctx: null, osc: null, gain: null, bereit: false }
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

  function baueSchild(text, bg, fg, w, h) {
    var c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    var ctx = c.getContext('2d');
    ctx.fillStyle = bg || '#0f172a'; ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = fg || '#facc15'; ctx.lineWidth = 6; ctx.strokeRect(4, 4, 504, 120);
    ctx.fillStyle = fg || '#fff'; ctx.font = 'bold 46px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 256, 66);
    var mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), side: THREE.FrontSide });
    var grp = new THREE.Group();
    var geo = new THREE.PlaneGeometry(w || 10, h || 2.4);
    addM(grp, geo, mat, 0, 0, 0.05);
    addM(grp, geo, mat, 0, 0, -0.05, 0, Math.PI, 0);
    return grp;
  }

  // --------------------------------------------------------------------------
  // 1. 3D-Stuntpark (Arena, Brücke, 360°-Looping, Schanze, Steilkurve, Wippe, Kegel)
  // --------------------------------------------------------------------------
  function baueStuntParkMeshes(grp) {
    var cfg = EEP.stuntautoPhysik.KONFIG;
    var mAsphalt = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    var mGelb = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 });
    var mOrange = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35 });
    var mCyan = new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.65, roughness: 0.25 });
    var mStahl = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5, metalness: 0.4 });
    var mKegel = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    var mRot = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 });

    // Stunt Island Asphalt-Arena (Deckfläche auf Y = 0.35)
    addM(grp, new THREE.BoxGeometry(64, 0.12, 48), mAsphalt, -177.5, 0.29, 267.5).receiveShadow = true;
    addM(grp, new THREE.BoxGeometry(64, 0.22, 0.45), mOrange, -177.5, 0.45, 291.5);
    addM(grp, new THREE.BoxGeometry(22, 0.22, 0.45), mOrange, -158.0, 0.45, 243.5);
    addM(grp, new THREE.BoxGeometry(10, 0.22, 0.45), mOrange, -203.0, 0.45, 243.5);
    var schild = baueSchild('STUNT ISLAND 360', '#0f172a', '#fb923c', 11, 2.6);
    schild.position.set(-178, 3.8, 244.0);
    grp.add(schild);
    addM(grp, new THREE.BoxGeometry(0.3, 3.5, 0.3), mStahl, -183, 2.0, 244.0);
    addM(grp, new THREE.BoxGeometry(0.3, 3.5, 0.3), mStahl, -173, 2.0, 244.0);

    // Verbindungsbrücke Wright Isles <-> Stunt Island
    addM(grp, new THREE.BoxGeometry(12, 0.24, 15), mStahl, -188, 0.24, 247).receiveShadow = true;
    addM(grp, new THREE.BoxGeometry(0.35, 0.7, 15), mGelb, -193.8, 0.65, 247);
    addM(grp, new THREE.BoxGeometry(0.35, 0.7, 15), mGelb, -182.2, 0.65, 247);

    // Leuchtendes Turbo-Boost-Pad direkt vor dem Looping
    var bp = cfg.boostPad;
    var bpW = bp.xMax - bp.xMin, bpD = bp.zMax - bp.zMin;
    var bpX = (bp.xMin + bp.xMax) * 0.5, bpZ = (bp.zMin + bp.zMax) * 0.5;
    addM(grp, new THREE.BoxGeometry(bpW, 0.08, bpD), mCyan, bpX, 0.36, bpZ);
    for (var bx = -3; bx <= 3; bx += 3) {
      addM(grp, new THREE.BoxGeometry(1.1, 0.10, bpD * 0.7), mGelb, bpX + bx, 0.37, bpZ);
    }

    // Echter 360°-Helix-Looping (36 Segmente, exakt deckungsgleich mit stuntauto-physik.js)
    var lp = cfg.looping, segs = 36;
    var segLen = (Math.PI * 2 * lp.r) / segs + 0.16;
    for (var s = 0; s < segs; s++) {
      var th = ((s + 0.5) / segs) * Math.PI * 2;
      var lx = lp.x + Math.sin(th) * lp.r;
      var ly = lp.basisY + lp.r * (1.0 - Math.cos(th));
      var lz = (lp.z - lp.spurVersatz * 0.5) + (th / (Math.PI * 2)) * lp.spurVersatz;
      var segMesh = addM(grp, new THREE.BoxGeometry(segLen, 0.28, 3.3), mOrange, lx, ly, lz, 0, 0, th);
      segMesh.castShadow = true;
      addM(grp, new THREE.BoxGeometry(segLen * 0.65, 0.31, 0.6), mGelb, lx, ly, lz, 0, 0, th);
    }
    // Stützpfeiler für Looping seitlich (entlang Z, damit Ein- & Ausfahrt entlang X komplett frei bleiben!)
    addM(grp, new THREE.CylinderGeometry(0.35, 0.45, 19.6, 8), mStahl, lp.x, 9.9, lp.z - 3.8);
    addM(grp, new THREE.CylinderGeometry(0.35, 0.45, 19.6, 8), mStahl, lp.x, 9.9, lp.z + 3.8);
    addM(grp, new THREE.BoxGeometry(0.8, 0.55, 8.4), mStahl, lp.x, 19.6, lp.z);

    // Doppel-Sprungschanze & Stunt-Ring
    var sc = cfg.schanze;
    var scLen = sc.xMax - sc.xMin, scZ = (sc.zMin + sc.zMax) * 0.5;
    var rAng = Math.atan2(sc.maxHoehe, scLen);
    var rHyp = Math.sqrt(scLen * scLen + sc.maxHoehe * sc.maxHoehe);
    addM(grp, new THREE.BoxGeometry(rHyp, 0.25, sc.zMax - sc.zMin), mOrange, (sc.xMin + sc.xMax) * 0.5, 0.35 + sc.maxHoehe * 0.5, scZ, 0, 0, rAng).castShadow = true;
    addM(grp, new THREE.BoxGeometry(0.6, sc.maxHoehe, sc.zMax - sc.zMin), mStahl, sc.xMax - 0.3, 0.35 + sc.maxHoehe * 0.5, scZ);
    var sr = cfg.stuntRing;
    var ringMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.75 });
    addM(grp, new THREE.TorusGeometry(3.6, 0.32, 10, 26), ringMat, sr.x, sr.y, sr.z, 0, Math.PI * 0.5, 0);

    // 35°-Steilkurve (14 geneigte Bahnsegmente)
    var sk = cfg.steilkurve, skMidR = (sk.rInnen + sk.rAussen) * 0.5, skW = sk.rAussen - sk.rInnen;
    for (var k = 0; k < 14; k++) {
      var a = (k / 13) * Math.PI;
      var kx = sk.cx + Math.cos(a) * skMidR;
      var kz = sk.cz + Math.sin(a) * skMidR;
      var kSeg = new THREE.Group();
      kSeg.position.set(kx, 1.85, kz);
      kSeg.rotation.y = -a + Math.PI * 0.5;
      addM(kSeg, new THREE.BoxGeometry(3.2, 0.28, skW), mCyan, 0, 0, 0, 0.45, 0, 0);
      grp.add(kSeg);
    }

    // Riesen-Wippe (Seesaw)
    var wp = cfg.wippe;
    addM(grp, new THREE.CylinderGeometry(0.45, 0.7, 1.15, 8), mStahl, wp.cx, 0.92, wp.cz, Math.PI * 0.5, 0, 0);
    var wippeGrp = new THREE.Group();
    wippeGrp.position.set(wp.cx, 1.50, wp.cz);
    addM(wippeGrp, new THREE.BoxGeometry(wp.halbLaenge * 2, 0.25, wp.halbBreite * 2), mGelb, 0, 0, 0).castShadow = true;
    addM(wippeGrp, new THREE.BoxGeometry(wp.halbLaenge * 1.8, 0.27, 0.6), mOrange, 0, 0, 0);
    grp.add(wippeGrp);
    spk.wippeGruppe = wippeGrp;

    // 10 Riesen-Kegel
    spk.kegelMeshes = [];
    for (var kgI = 0; kgI < spk.kegel.length; kgI++) {
      var kgData = spk.kegel[kgI];
      var kgGrp = new THREE.Group();
      kgGrp.position.set(kgData.x, kgData.y, kgData.z);
      addM(kgGrp, new THREE.CylinderGeometry(0.24, 0.34, 1.35, 10), mKegel, 0, 0.68, 0).castShadow = true;
      addM(kgGrp, new THREE.CylinderGeometry(0.29, 0.30, 0.22, 10), mRot, 0, 0.95, 0);
      grp.add(kgGrp);
      spk.kegelMeshes.push(kgGrp);
    }
  }

  // --------------------------------------------------------------------------
  // 2. Neon-Orange / Schwarz / Cyan Rocket-Buggy (Nase nach -Z, 100 % waffenfrei)
  // --------------------------------------------------------------------------
  function baueRocketBuggy() {
    var root = new THREE.Group();
    var mOr = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.28, metalness: 0.35 });
    var mSchw = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });
    var mCy = new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.5, roughness: 0.25 });
    var mReifen = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

    addM(root, new THREE.BoxGeometry(1.55, 0.42, 3.35), mOr, 0, 0.05, 0).castShadow = true;
    addM(root, new THREE.BoxGeometry(1.15, 0.24, 1.1), mOr, 0, 0.16, -1.25);
    addM(root, new THREE.BoxGeometry(1.1, 0.55, 1.15), mSchw, 0, 0.52, 0.1);
    addM(root, new THREE.BoxGeometry(1.75, 0.10, 0.55), mOr, 0, 0.86, 1.48);
    addM(root, new THREE.BoxGeometry(0.10, 0.45, 0.3), mSchw, -0.55, 0.62, 1.48);
    addM(root, new THREE.BoxGeometry(0.10, 0.45, 0.3), mSchw, 0.55, 0.62, 1.48);
    // Boost-Düse + blaue Raketen-Flamme
    addM(root, new THREE.CylinderGeometry(0.24, 0.28, 0.45, 10), mSchw, 0, 0.25, 1.72, Math.PI * 0.5, 0, 0);
    var flamme = addM(root, new THREE.ConeGeometry(0.28, 1.45, 10), new THREE.MeshBasicMaterial({ color: 0x22d3ee }), 0, 0.25, 2.55, Math.PI * 0.5, 0, 0);
    flamme.visible = false;
    spk.boostFlamme = flamme;

    // 4 breite Stunt-Räder (Radius 0.38 bei Y = -0.10 -> Unterkante exakt -0.48)
    spk.raeder = [];
    var rPos = [[-0.95, -0.10, -1.05], [0.95, -0.10, -1.05], [-0.98, -0.10, 1.05], [0.98, -0.10, 1.05]];
    for (var i = 0; i < rPos.length; i++) {
      var rp = rPos[i];
      var rg = new THREE.Group();
      rg.position.set(rp[0], rp[1], rp[2]);
      addM(rg, new THREE.CylinderGeometry(0.38, 0.38, 0.36, 14), mReifen, 0, 0, 0, 0, 0, Math.PI * 0.5).castShadow = true;
      addM(rg, new THREE.CylinderGeometry(0.21, 0.21, 0.38, 10), mCy, 0, 0, 0, 0, 0, Math.PI * 0.5);
      root.add(rg);
      spk.raeder.push(rg);
    }
    return root;
  }

  // --------------------------------------------------------------------------
  // 3. Lara Croft mit Stunt-Helm (Modus 12) & Einstieg/Ausstieg
  // --------------------------------------------------------------------------
  function stelleHelmSicher() {
    var lara = window.EEP.laraComp;
    if (!lara || !lara.headGroup || spk.helmGruppe) return spk.helmGruppe;
    var h = new THREE.Group();
    addM(h, new THREE.SphereGeometry(0.22, 12, 10), new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.25 }), 0, 0.04, 0);
    addM(h, new THREE.BoxGeometry(0.30, 0.11, 0.18), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.8 }), 0, 0.06, -0.14);
    addM(h, new THREE.BoxGeometry(0.08, 0.04, 0.28), new THREE.MeshStandardMaterial({ color: 0x06b6d4 }), 0, 0.23, 0);
    h.visible = false;
    lara.headGroup.add(h);
    spk.helmGruppe = h;
    return h;
  }

  function positioniereLaraImBuggy() {
    var lara = window.EEP.laraComp, bg = spk.buggy;
    if (!lara || !bg) return;
    var helm = stelleHelmSicher();
    var cockpit = (KAMERA_MODI[spk.kameraIndex] === 'cockpit');

    if (window.EEP.aktiveKamera === 12) {
      if (lara.simKoerper) lara.simKoerper.entfernt = true;
      lara.el.object3D.position.set(bg.x, bg.y - 0.16, bg.z);
      lara.el.object3D.rotation.set(bg.pitch, bg.yaw, bg.roll, 'YXZ');
      if (lara.pelvisGroup) { lara.pelvisGroup.position.y = 0.52; lara.pelvisGroup.rotation.set(0, 0, 0); }
      if (lara.torsoGroup) { lara.torsoGroup.visible = !cockpit; lara.torsoGroup.rotation.set(0, 0, 0); }
      if (lara.headGroup) { lara.headGroup.visible = !cockpit; lara.headGroup.rotation.y = 0; }
      if (helm) helm.visible = !cockpit;
      if (lara.armL && lara.armL.shoulder) lara.armL.shoulder.rotation.set(0.95, 0, 0.12);
      if (lara.armR && lara.armR.shoulder) lara.armR.shoulder.rotation.set(0.95, 0, -0.12);
    } else {
      if (helm) helm.visible = false;
      var inAnderem = [2, 3, 5, 6, 8, 10, 11, 13, 14].indexOf(window.EEP.aktiveKamera) !== -1;
      if (!inAnderem) {
        if (lara.pelvisGroup) lara.pelvisGroup.position.y = 0.94;
        if (lara.headGroup) lara.headGroup.visible = true;
        if (lara.torsoGroup) lara.torsoGroup.visible = true;
        if (lara.simKoerper) lara.simKoerper.entfernt = false;
      }
    }
  }

  function bindeLaraTickWrapper() {
    var lara = window.EEP.laraComp;
    if (!lara || typeof lara.tick !== 'function' || lara.tick._spkWrapped) return false;
    var prevTick = lara.tick.bind(lara);
    var wrapped = function (time, dt) {
      if (window.EEP.aktiveKamera === 12) { positioniereLaraImBuggy(); return; }
      return prevTick(time, dt);
    };
    wrapped._spkWrapped = true;
    lara.tick = wrapped;
    return true;
  }

  function setzeUntereLeisten(sichtbar) {
    ['eep-vorland-korb-hud', 'eep-schneewelt-hud', 'eep-pyramiden-hud'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.style.display = sichtbar ? '' : 'none';
    });
  }

  function steigeInBuggyEin() {
    var stEl = document.querySelector('[ki-steuerung]');
    var st = stEl && stEl.components && stEl.components['ki-steuerung'];
    if (st && typeof st.setzeKamera === 'function') st.setzeKamera(12);
    else window.EEP.aktiveKamera = 12;
    var cockpit = document.getElementById('eep-cockpit');
    if (cockpit) cockpit.classList.add('auto-modus-oben');
    setzeUntereLeisten(false);
    document.querySelectorAll('.eep-cam-btn').forEach(function (b) {
      b.classList.toggle('active', Number(b.dataset.cam) === 12);
    });
    if (spk.hudEl) spk.hudEl.style.display = 'flex';
    positioniereLaraImBuggy();
  }

  function steigeAusBuggyAus() {
    var lara = window.EEP.laraComp, bg = spk.buggy, sp = EEP.simpleplanes, me = EEP.mexikoErweiterung;
    if (spk.helmGruppe) spk.helmGruppe.visible = false;
    if (lara) {
      if (lara.pelvisGroup) lara.pelvisGroup.position.y = 0.94;
      if (lara.headGroup) lara.headGroup.visible = true;
      if (lara.torsoGroup) { lara.torsoGroup.visible = true; lara.torsoGroup.rotation.set(0, 0, 0); }
      ['beinL', 'beinR', 'armL', 'armR'].forEach(function (n) {
        if (!lara[n]) return;
        ['hip', 'knee', 'shoulder', 'elbow'].forEach(function (j) { if (lara[n][j]) lara[n][j].rotation.set(0, 0, 0); });
      });
      if (lara.simKoerper) lara.simKoerper.entfernt = false;
    }
    var ax = bg ? bg.x + 2.8 : -200.0, az = bg ? bg.z + 2.5 : 262.0;
    var inMex = Boolean(me && me.istImGebiet(ax, az));
    if (!inMex && (ax < -210 || ax > -145 || az < 242 || az > 292)) { ax = -200.0; az = 262.0; }
    var ay = inMex ? me.getTerrainHeight(ax, az) : (sp ? sp.getTerrainHeight(ax, az) : 0.35);
    if (sp) sp.zustand._behaltePos = true;
    if (me) me.zustand._behaltePos = true;
    if (lara) lara.teleportiereZu(ax, Math.max(0.35, ay), az, -90);
    if (spk.hudEl) spk.hudEl.style.display = 'none';
    if (spk.bannerEl) spk.bannerEl.style.display = 'none';

    var rig = document.querySelector('#kamera-rig');
    if (rig && rig.object3D) rig.object3D.rotation.set(0, 0, 0, 'YXZ');
    if (EEP.simpleplanesUI && EEP.simpleplanesUI.bindeKamera1Erhalt) EEP.simpleplanesUI.bindeKamera1Erhalt();
    var stEl = document.querySelector('[ki-steuerung]');
    var st = stEl && stEl.components && stEl.components['ki-steuerung'];
    if (st && typeof st.setzeKamera === 'function') st.setzeKamera(1);
    else window.EEP.aktiveKamera = 1;
    if (lara) lara.teleportiereZu(ax, Math.max(0.35, ay), az, -90);
  }

  function resetStuntPark() {
    if (!EEP.stuntautoPhysik) return;
    EEP.stuntautoPhysik.resetPark(spk.buggy, spk.kegel);
    spk.bannerText = '🔄 BEREIT VOR DEM 360°-LOOPING! (W + Shift)';
    spk.bannerTimer = 2.8;
  }

  // --------------------------------------------------------------------------
  // 4. WebAudio & HUD / Eingaben
  // --------------------------------------------------------------------------
  function entsperreAudio() {
    var au = spk.audio;
    if (au.bereit) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      au.ctx = new AC(); au.osc = au.ctx.createOscillator(); au.osc.type = 'sawtooth';
      var f = au.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520;
      au.gain = au.ctx.createGain(); au.gain.gain.value = 0;
      au.osc.connect(f); f.connect(au.gain); au.gain.connect(au.ctx.destination);
      au.osc.start(); au.bereit = true;
    } catch (e) {}
  }

  function spieleStuntKlang() {
    if (window.EEP.soundAktiv === false) return;
    entsperreAudio();
    var au = spk.audio;
    if (!au.bereit || !au.ctx) return;
    try {
      var o = au.ctx.createOscillator(), gNode = au.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(523, au.ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(1046, au.ctx.currentTime + 0.25);
      gNode.gain.setValueAtTime(0.14, au.ctx.currentTime);
      gNode.gain.exponentialRampToValueAtTime(0.001, au.ctx.currentTime + 0.35);
      o.connect(gNode); gNode.connect(au.ctx.destination);
      o.start(); o.stop(au.ctx.currentTime + 0.36);
    } catch (e) {}
  }

  function aktualisiereSound(bg) {
    var au = spk.audio;
    if (!au.bereit || !au.ctx) return;
    var an = (window.EEP.aktiveKamera === 12) && (window.EEP.soundAktiv !== false) && bg;
    if (!an) { au.gain.gain.setTargetAtTime(0, au.ctx.currentTime, 0.05); return; }
    if (au.ctx.state === 'suspended') au.ctx.resume();
    var freq = 58 + Math.abs(bg.v) * 4.5 + (bg.boostAktiv ? 55 : 0);
    au.osc.frequency.setTargetAtTime(freq, au.ctx.currentTime, 0.05);
    au.gain.gain.setTargetAtTime(0.025 + Math.min(0.05, Math.abs(bg.v) * 0.0015), au.ctx.currentTime, 0.05);
  }

  function baueHUD() {
    if (document.getElementById('eep-stuntpark-hud')) return;
    var hud = document.createElement('div');
    hud.id = 'eep-stuntpark-hud';
    hud.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:9998;display:none;gap:10px;align-items:center;background:rgba(15,23,42,0.92);border:1px solid #fb923c;border-radius:14px;padding:9px 14px;color:#f8fafc;font-family:sans-serif;font-size:12px;box-shadow:0 8px 24px rgba(0,0,0,0.6);max-width:96vw;flex-wrap:wrap;justify-content:center;';
    hud.innerHTML =
      '<div style="display:flex;align-items:center;gap:9px;">' +
        '<span style="font-weight:900;color:#fb923c;">🏎️ Rocket-Buggy</span>' +
        '<span style="font-size:18px;font-weight:900;"><span id="spk-kmh">0</span> <small style="color:#94a3b8;">km/h</small></span>' +
        '<span>Boost <b id="spk-boost">100%</b></span>' +
        '<span style="background:#1e293b;padding:4px 8px;border-radius:6px;border:1px solid #fb923c;color:#fed7aa;font-weight:bold;">🔄 <b id="spk-loops">0</b></span>' +
        '<span>🚀 <b id="spk-sprung">0.0m</b></span>' +
        '<span>🎳 <b id="spk-kegel">0/10</b></span>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:5px;border-left:1px solid #334155;padding-left:8px;">' +
        '<button id="spk-btn-cam" class="eep-btn" style="padding:4px 8px;background:#1e293b;color:#e2e8f0;border:1px solid #475569;border-radius:6px;cursor:pointer;">[C] Verfolger</button>' +
        '<button id="spk-btn-reset" class="eep-btn" style="padding:4px 8px;background:#0f766e;color:#fff;border:none;border-radius:6px;cursor:pointer;">[R] Neu &amp; Kegel</button>' +
        '<button id="spk-btn-exit" class="eep-btn" style="padding:4px 9px;background:#ea580c;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:bold;">Aussteigen [Enter]</button>' +
      '</div>';
    document.body.appendChild(hud);
    spk.hudEl = hud;

    var banner = document.createElement('div');
    banner.id = 'eep-sp-stunt-banner';
    banner.style.cssText = 'position:fixed;top:148px;left:50%;transform:translateX(-50%);z-index:9998;display:none;background:rgba(15,23,42,0.92);border:2px solid #fb923c;border-radius:12px;padding:7px 16px;color:#fff;font-family:sans-serif;font-size:17px;font-weight:900;';
    document.body.appendChild(banner);
    spk.bannerEl = banner;

    ['kmh', 'boost', 'loops', 'sprung', 'kegel'].forEach(function (k) { spk.hudRefs[k] = document.getElementById('spk-' + k); });
    document.getElementById('spk-btn-cam').onclick = function () { spk.kameraIndex = (spk.kameraIndex + 1) % KAMERA_MODI.length; };
    document.getElementById('spk-btn-reset').onclick = resetStuntPark;
    document.getElementById('spk-btn-exit').onclick = steigeAusBuggyAus;
  }

  function erstelleBuggyKnopf() {
    var row = document.querySelector('#eep-cockpit .eep-btn-row');
    if (row && !document.getElementById('btn-spk-cockpit')) {
      var btn = document.createElement('button');
      btn.id = 'btn-spk-cockpit'; btn.className = 'eep-btn eep-cam-btn';
      btn.setAttribute('data-cam', '12'); btn.innerText = '🏎️ Stunt-Buggy [+]';
      btn.onclick = function (ev) { ev.stopPropagation(); entsperreAudio(); steigeInBuggyEin(); };
      row.appendChild(btn);
      return true;
    }
    return Boolean(document.getElementById('btn-spk-cockpit'));
  }

  function initialisiereEingaben() {
    var t = setInterval(function () { if (erstelleBuggyKnopf()) clearInterval(t); }, 350);
    setTimeout(function () { clearInterval(t); }, 15000);

    window.addEventListener('keydown', function (e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      var k = e.key.toLowerCase();
      if (e.key === '+' || e.key === '=') {
        entsperreAudio(); steigeInBuggyEin(); e.preventDefault(); e.stopImmediatePropagation(); return;
      }
      if (e.key === 'Enter' && window.EEP.aktiveKamera === 12) {
        steigeAusBuggyAus(); e.preventDefault(); e.stopImmediatePropagation(); return;
      }
      if (window.EEP.aktiveKamera !== 12) return;
      entsperreAudio();
      if (k === 'w' || e.key === 'ArrowUp') spk.eingabe.gas = true;
      else if (k === 's' || e.key === 'ArrowDown') spk.eingabe.bremse = true;
      else if (k === 'a' || e.key === 'ArrowLeft') spk.eingabe.links = true;
      else if (k === 'd' || e.key === 'ArrowRight') spk.eingabe.rechts = true;
      else if (e.key === 'Shift') { spk.eingabe.boost = true; e.stopImmediatePropagation(); }
      else if (e.code === 'Space' || e.key === ' ') { spk.eingabe.handbremse = true; e.preventDefault(); e.stopImmediatePropagation(); }
      else if (!e.repeat && k === 'c') spk.kameraIndex = (spk.kameraIndex + 1) % KAMERA_MODI.length;
      else if (!e.repeat && k === 'r') resetStuntPark();
    }, true);

    window.addEventListener('keyup', function (e) {
      var k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') spk.eingabe.gas = false;
      else if (k === 's' || e.key === 'ArrowDown') spk.eingabe.bremse = false;
      else if (k === 'a' || e.key === 'ArrowLeft') spk.eingabe.links = false;
      else if (k === 'd' || e.key === 'ArrowRight') spk.eingabe.rechts = false;
      else if (e.key === 'Shift') spk.eingabe.boost = false;
      else if (e.code === 'Space' || e.key === ' ') spk.eingabe.handbremse = false;
    });
  }

  // --------------------------------------------------------------------------
  // 5. Überkopf-Kamera, HUD-Update & Selbsttest (?stuntparktest=1)
  // --------------------------------------------------------------------------
  function aktualisiereKamera(bg) {
    if (window.EEP.aktiveKamera !== 12 || !bg) return;
    var rig = document.querySelector('#kamera-rig');
    if (!rig || !rig.object3D) return;
    var qBg = new THREE.Quaternion().setFromEuler(new THREE.Euler(bg.pitch, bg.yaw, bg.roll, 'YXZ'));
    var modus = KAMERA_MODI[spk.kameraIndex];
    var ofs, pitchTilt;
    if (modus === 'cockpit') {
      ofs = new THREE.Vector3(0, 0.92, -0.05); pitchTilt = -0.04;
    } else if (modus === 'action') {
      ofs = new THREE.Vector3(3.2, 2.2, 6.2); pitchTilt = -0.18;
    } else {
      ofs = new THREE.Vector3(0, 2.6, 7.6); pitchTilt = -0.20;
    }
    ofs.applyQuaternion(qBg);
    rig.object3D.position.set(bg.x + ofs.x, Math.max(0.65, bg.y + ofs.y), bg.z + ofs.z);
    var qTilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitchTilt);
    rig.object3D.quaternion.copy(qBg).multiply(qTilt);
  }

  function aktualisiereHUD(bg) {
    if (!spk.hudEl) return;
    var aktiv = (window.EEP.aktiveKamera === 12);
    spk.hudEl.style.display = aktiv ? 'flex' : 'none';
    var cockpit = document.getElementById('eep-cockpit');
    if (aktiv) {
      spk.hudWarAktiv = true;
      if (cockpit) cockpit.classList.add('auto-modus-oben');
      setzeUntereLeisten(false);
    } else {
      if (spk.bannerEl) spk.bannerEl.style.display = 'none';
      if (spk.hudWarAktiv) {
        spk.hudWarAktiv = false;
        if (cockpit && [8, 10, 11, 13, 14].indexOf(window.EEP.aktiveKamera) === -1) cockpit.classList.remove('auto-modus-oben');
      }
      return;
    }
    if (!bg) return;
    var r = spk.hudRefs;
    r.kmh.textContent = bg.kmh;
    r.boost.textContent = Math.round(bg.boostEnergie) + '%';
    r.loops.textContent = bg.loopAnzahl;
    r.sprung.textContent = bg.maxSprungMeter.toFixed(1) + 'm';
    r.kegel.textContent = bg.kegelUmgeworfen + '/10';
    var camBtn = document.getElementById('spk-btn-cam');
    if (camBtn) camBtn.textContent = '[C] ' + KAMERA_MODI[spk.kameraIndex];
    if (spk.bannerEl) {
      var msg = spk.bannerTimer > 0 ? spk.bannerText : '';
      spk.bannerEl.style.display = msg ? 'block' : 'none';
      if (msg) spk.bannerEl.textContent = msg;
    }
  }

  function starteStuntparkSelbsttest() {
    var phy = EEP.stuntautoPhysik, sp = EEP.simpleplanes;
    if (!phy || !sp) return;
    var bg = phy.erzeugeBuggy(), kg = phy.erzeugeKegel();

    // 1. 360°-Looping komplett über Kopf prüfen
    bg.x = -192; bg.z = 262.2; bg.yaw = -Math.PI * 0.5; bg.v = 28;
    var maxY = 0;
    for (var i = 0; i < 120; i++) {
      phy.schritt(bg, { gas: true, boost: true }, 0.05, sp, kg);
      if (bg.y > maxY) maxY = bg.y;
    }
    var loopOk = (bg.loopAnzahl >= 1) && (maxY > 15.0);

    // 2. Schanze, Wippe & Kegel prüfen
    bg.x = -163; bg.z = 268; bg.yaw = -Math.PI * 0.5; bg.v = 28; bg.loopAktiv = false; bg.inDerLuft = false;
    for (var j = 0; j < 70; j++) phy.schritt(bg, { gas: true }, 0.05, sp, kg);
    var sprungOk = bg.maxSprungMeter > 3.0;

    bg.x = -170; bg.z = 280; bg.v = 0; bg.inDerLuft = false;
    for (var w = 0; w < 20; w++) phy.schritt(bg, {}, 0.05, sp, kg);
    var wippeOk = Math.abs(bg.wippeWinkel) > 0.08;

    bg.x = -160; bg.z = 280.5; bg.yaw = -Math.PI * 0.5; bg.v = 22; bg.inDerLuft = false;
    for (var k = 0; k < 30; k++) phy.schritt(bg, { gas: true }, 0.05, sp, kg);
    var kegelOk = bg.kegelUmgeworfen >= 4;

    // 3. Lara Helm, Cockpit & Ausstieg auf Stunt Island prüfen
    steigeInBuggyEin();
    spk.kameraIndex = 0; positioniereLaraImBuggy();
    var helmVerf = Boolean(spk.helmGruppe && spk.helmGruppe.visible);
    spk.kameraIndex = 1; positioniereLaraImBuggy();
    var helmCockpitAus = Boolean(EEP.laraComp && EEP.laraComp.headGroup && !EEP.laraComp.headGroup.visible);
    steigeAusBuggyAus();
    var lp = EEP.laraComp ? EEP.laraComp.el.object3D.position : { x: 0, z: 0 };
    var laraOk = helmVerf && helmCockpitAus && (lp.x >= -212 && lp.x <= -144 && lp.z >= 242 && lp.z <= 294) && Boolean(window.EEP.autos && window.EEP.autos.length === 2);

    function zeigeSzene() {
      erstelleBuggyKnopf();
      resetStuntPark();
      steigeInBuggyEin();
      spk.kameraIndex = 0;
      positioniereLaraImBuggy();
      aktualisiereKamera(spk.buggy);
      aktualisiereHUD(spk.buggy);
    }
    zeigeSzene();
    setTimeout(zeigeSzene, 400);
    setTimeout(zeigeSzene, 900);

    var res = { loopOk: loopOk, maxLoopY: Math.round(maxY * 10) / 10, sprungOk: sprungOk, wippeOk: wippeOk, kegelOk: kegelOk, laraOk: laraOk };
    console.log('STUNTPARK_TEST_RESULT:' + JSON.stringify(res));
    if (loopOk && sprungOk && wippeOk && kegelOk && laraOk) console.log('STUNTPARK_TEST_OK');
  }

  EEP.stuntparkUI = {
    getBuggyPos: function () { return spk.buggy || { x: -999, z: -999 }; },
    setBuggyPos: function (x, y, z, yaw) {
      if (!spk.buggy) return;
      spk.buggy.x = x; spk.buggy.y = y; spk.buggy.z = z; spk.buggy.yaw = yaw || 0;
      spk.buggy.v = 0; spk.buggy.vy = 0; spk.buggy.loopAktiv = false; spk.buggy.inDerLuft = false;
    },
    init: function () {
      if (spk.initialisiert || !EEP.stuntautoPhysik || !EEP.simpleplanes) return;
      var sceneEl = document.querySelector('a-scene');
      if (!sceneEl) return;
      spk.initialisiert = true;
      EEP.simpleplanes.initialisiere();

      spk.buggy = EEP.stuntautoPhysik.erzeugeBuggy();
      spk.kegel = EEP.stuntautoPhysik.erzeugeKegel();

      var ent = document.getElementById('simpleplanes-stuntpark') || document.createElement('a-entity');
      ent.id = 'simpleplanes-stuntpark';
      if (!ent.parentElement) sceneEl.appendChild(ent);

      var grp = new THREE.Group();
      baueStuntParkMeshes(grp);
      spk.buggyGruppe = baueRocketBuggy();
      grp.add(spk.buggyGruppe);
      ent.setObject3D('mesh', grp);

      baueHUD();
      initialisiereEingaben();
      if (typeof window !== 'undefined' && window.location && window.location.search && window.location.search.indexOf('stuntparktest=1') !== -1) {
        setTimeout(starteStuntparkSelbsttest, 1350);
      }
    },

    tick: function (timeMs, deltaSec) {
      if (!spk.initialisiert) this.init();
      if (!spk.buggy || !EEP.stuntautoPhysik || !EEP.simpleplanes) return;
      bindeLaraTickWrapper();

      var bg = spk.buggy;
      var aktInp = (window.EEP.aktiveKamera === 12) ? spk.eingabe : {};
      var ev = EEP.stuntautoPhysik.schritt(bg, aktInp, deltaSec, EEP.simpleplanes, spk.kegel);
      if (ev === 'looping') {
        spk.bannerText = '🔄 360° LOOPING GESCHAFFT! (' + bg.loopAnzahl + ')';
        spk.bannerTimer = 2.8; spieleStuntKlang();
      } else if (ev === 'ring') {
        spk.bannerText = '⭕ STUNT-RING DURCHSPRUNGEN!';
        spk.bannerTimer = 2.4; spieleStuntKlang();
      } else if (ev === 'strike') {
        spk.bannerText = '🎳 STRIKE! ALLE 10 KEGEL!';
        spk.bannerTimer = 3.0; spieleStuntKlang();
      }
      if (spk.bannerTimer > 0) spk.bannerTimer = Math.max(0, spk.bannerTimer - deltaSec);

      spk.buggyGruppe.position.set(bg.x, bg.y, bg.z);
      spk.buggyGruppe.rotation.set(bg.pitch, bg.yaw, bg.roll, 'YXZ');
      for (var i = 0; i < spk.raeder.length; i++) spk.raeder[i].rotation.x = -bg.radDrehung;
      if (spk.boostFlamme) spk.boostFlamme.visible = bg.boostAktiv || bg.aufBoostPad;
      if (spk.wippeGruppe) spk.wippeGruppe.rotation.z = bg.wippeWinkel;
      for (var k = 0; k < spk.kegel.length; k++) {
        var kd = spk.kegel[k], km = spk.kegelMeshes[k];
        if (!km) continue;
        km.position.set(kd.x, kd.y, kd.z);
        km.rotation.set(kd.rotX, 0, kd.rotZ);
      }

      positioniereLaraImBuggy();
      aktualisiereKamera(bg);
      aktualisiereHUD(bg);
      aktualisiereSound(bg);
      void timeMs;
    }
  };

  function koppleAnSzene() {
    if (typeof AFRAME === 'undefined' || !AFRAME.components) return;
    var sd = AFRAME.components['ki-steuerung'];
    if (sd && sd.Component && !sd.Component.prototype._stuntparkGekoppelt) {
      var proto = sd.Component.prototype, orig = proto.tick;
      proto._stuntparkGekoppelt = true;
      proto.tick = function (time, dt) {
        if (orig) orig.call(this, time, dt);
        EEP.stuntparkUI.tick(time || 0, dt ? Math.min(dt / 1000, 0.08) : 0.016);
      };
    }
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    EEP.stuntparkUI.init(); koppleAnSzene();
  } else {
    document.addEventListener('DOMContentLoaded', function () { EEP.stuntparkUI.init(); koppleAnSzene(); });
  }
})();
