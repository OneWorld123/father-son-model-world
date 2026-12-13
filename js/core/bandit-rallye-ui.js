/* ============================================================================
 * js/core/bandit-rallye-ui.js – 3D Bandit Airport & Bergische Rallye-Insel,
 * 4x4 Rallye-Flitzer (Modus 13), 2 KI-Gegner, blaue Pfeile & Lara Rallye-Helm
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.banditRallyeUI = '1.0.0';

  var KAMERA_MODI = ['verfolger', 'haube', 'cockpit'];

  var brState = {
    initialisiert: false,
    autos: [],
    autoMeshes: [],
    staubPartikel: [],
    staubIdx: 0,
    staubTimer: 0,
    cpTorMeshes: [],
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
    ctx.strokeStyle = fg || '#38bdf8'; ctx.lineWidth = 6; ctx.strokeRect(4, 4, 504, 120);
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
  // 1. 3D-Insel, Bandit Airport Landebahn, Berge & Blaue Rallye-Piste
  // --------------------------------------------------------------------------
  function baueInselTerrain(br) {
    var bX = 154, bZ = 158, mx = -425, mz = 228;
    var geo = new THREE.PlaneGeometry(bX, bZ, 68, 68);
    geo.rotateX(-Math.PI / 2);

    var pos = geo.attributes.position, cols = [];
    var cGras = new THREE.Color(0x4d7c0f), cBerg = new THREE.Color(0x3f6212);
    var cFels = new THREE.Color(0x64748b), cSchotter = new THREE.Color(0xa16207);
    var cSand = new THREE.Color(0xfde047), cMeer = new THREE.Color(0x0369a1);

    for (var i = 0; i < pos.count; i++) {
      var wx = pos.getX(i) + mx, wz = pos.getZ(i) + mz;
      if (!br.istAufInsel(wx, wz)) {
        pos.setY(i, -1.2);
        cols.push(cMeer.r, cMeer.g, cMeer.b);
        continue;
      }
      var wy = br.getTerrainHeight(wx, wz);
      pos.setY(i, wy);
      var info = br.sucheNaechstenPunkt(wx, wz);
      var randNah = !br.istAufInsel(wx + 3.5, wz) || !br.istAufInsel(wx - 3.5, wz) ||
                    !br.istAufInsel(wx, wz + 3.5) || !br.istAufInsel(wx, wz - 3.5);
      var c = cGras;
      if (info.untergrund === 'schotter') c = cSchotter;
      else if (wy > 14.5) c = cFels;
      else if (wy > 6.0) c = cBerg;
      else if (randNah && wy < 1.2) c = cSand;
      cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    var m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }));
    m.position.set(mx, 0, mz);
    m.receiveShadow = true;
    return m;
  }

  function baueBanditAirport(grp) {
    var mAsphalt = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88 });
    var mWeiss = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    var mHangar = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 });
    var mDach = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 });
    var mRot = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });

    // 84m gestrichelte Landebahn (X = -478..-464, Z = 184..268)
    addM(grp, new THREE.BoxGeometry(14, 0.08, 84), mAsphalt, -471, 0.32, 226).receiveShadow = true;
    for (var s = 0; s < 9; s++) {
      addM(grp, new THREE.BoxGeometry(0.65, 0.09, 4.8), mWeiss, -471, 0.325, 190 + s * 9.0);
    }
    // Hangar & Tower links neben der Bahn
    addM(grp, new THREE.BoxGeometry(9, 4.6, 13), mHangar, -484, 2.6, 212).castShadow = true;
    addM(grp, new THREE.BoxGeometry(9.6, 0.6, 13.6), mDach, -484, 5.1, 212);
    addM(grp, new THREE.BoxGeometry(3.4, 9.2, 3.4), mHangar, -484, 4.9, 232).castShadow = true;
    addM(grp, new THREE.BoxGeometry(4.4, 1.5, 4.4), mDach, -484, 10.2, 232);
    // Windsack & Schilder
    addM(grp, new THREE.CylinderGeometry(0.12, 0.12, 4.2, 6), mHangar, -462, 2.4, 192);
    addM(grp, new THREE.ConeGeometry(0.4, 1.8, 8), mRot, -461.2, 4.3, 192, 0, 0, -Math.PI * 0.5);

    var s1 = baueSchild('BANDIT AIRPORT', '#0f172a', '#7dd3fc', 11, 2.5);
    s1.position.set(-484, 12.2, 232);
    grp.add(s1);
    var s2 = baueSchild('LANDEBAHN', '#0f172a', '#fef08a', 9, 2.1);
    s2.position.set(-471, 2.6, 271);
    grp.add(s2);
    addM(grp, new THREE.BoxGeometry(0.25, 2.5, 0.25), mHangar, -475, 1.4, 271);
    addM(grp, new THREE.BoxGeometry(0.25, 2.5, 0.25), mHangar, -467, 1.4, 271);
  }

  function baueRallyePisteUndTore(grp, br) {
    var mPfeil = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.75 });
    var mPfosten = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
    var mHolz = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
    var mTanne = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85 });
    var pts = br.punkte;

    // Leuchtende blaue Rallye-Pfeile entlang der gesamten Bergpiste (flach auf Piste + geerdete Schilder)
    var cps = br.checkpoints;
    for (var i = 2; i < pts.length; i += 4) {
      var p = pts[i];
      var nahAnTor = cps.some(function (cp) {
        return Math.hypot(p.x - cp.x, p.z - cp.z) < 9.5;
      });
      if (nahAnTor) continue;

      var chev = new THREE.Group();
      chev.position.set(p.x, p.y + 0.04, p.z);
      chev.rotation.y = p.yaw;
      addM(chev, new THREE.BoxGeometry(0.28, 0.05, 1.4), mPfeil, -0.34, 0, 0, 0, -0.55, 0);
      addM(chev, new THREE.BoxGeometry(0.28, 0.05, 1.4), mPfeil, 0.34, 0, 0, 0, 0.55, 0);
      grp.add(chev);

      var ax = p.x + p.nx * 5.2, az = p.z + p.nz * 5.2;
      var ay = br.getTerrainHeight(ax, az);
      if (br.istAufInsel(ax, az)) {
        var pf = new THREE.Group();
        pf.position.set(ax, ay, az);
        pf.rotation.y = p.yaw;
        addM(pf, new THREE.CylinderGeometry(0.11, 0.13, 2.3, 6), mPfosten, 0, 1.15, 0);
        addM(pf, new THREE.BoxGeometry(0.20, 0.72, 0.92), mPfosten, 0, 2.35, 0);
        addM(pf, new THREE.ConeGeometry(0.28, 0.65, 4), mPfeil, 0, 2.35, 0, -Math.PI * 0.5, 0, 0);
        grp.add(pf);
      }
    }

    // 8 Checkpoint-Bögen
    brState.cpTorMeshes = [];
    for (var c = 0; c < cps.length; c++) {
      var cp = cps[c];
      var tor = new THREE.Group();
      tor.position.set(cp.x, cp.y, cp.z);
      tor.rotation.y = cp.yaw;
      var mTor = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65 });
      addM(tor, new THREE.BoxGeometry(0.45, 5.2, 0.45), mPfosten, -4.4, 2.6, 0);
      addM(tor, new THREE.BoxGeometry(0.45, 5.2, 0.45), mPfosten, 4.4, 2.6, 0);
      var quer = addM(tor, new THREE.BoxGeometry(9.2, 0.75, 0.65), mTor, 0, 5.1, 0);
      grp.add(tor);
      brState.cpTorMeshes.push({ quer: quer, mat: mTor, id: cp.id });
    }

    // Holz-Bergbrücke am Kamm & Nadelbäume an den Hängen
    addM(grp, new THREE.BoxGeometry(8.5, 0.35, 11.0), mHolz, -398, 8.35, 236, 0, 0.6, 0);
    var baumPos = [
      [-436, 178], [-410, 182], [-382, 198], [-398, 224], [-424, 232],
      [-442, 236], [-418, 266], [-438, 278], [-380, 206], [-406, 204]
    ];
    for (var b = 0; b < baumPos.length; b++) {
      var bx = baumPos[b][0], bz = baumPos[b][1], by = br.getTerrainHeight(bx, bz);
      if (by < 0.4) continue;
      addM(grp, new THREE.CylinderGeometry(0.28, 0.36, 2.0, 6), mHolz, bx, by + 1.0, bz);
      addM(grp, new THREE.ConeGeometry(1.9, 5.2, 7), mTanne, bx, by + 4.2, bz).castShadow = true;
    }
  }

  // --------------------------------------------------------------------------
  // 2. 4x4 Rallye-Fahrzeuge (Spieler Blau/Gelb #1 + 2 KI-Gegner, 100 % waffenfrei)
  // --------------------------------------------------------------------------
  function baueRallyeWagen(hauptFarbe, akzentFarbe, istSpieler) {
    var root = new THREE.Group();
    var mH = new THREE.MeshStandardMaterial({ color: hauptFarbe, roughness: 0.30, metalness: 0.35 });
    var mA = new THREE.MeshStandardMaterial({ color: akzentFarbe, roughness: 0.35 });
    var mSchw = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 });
    var mGlas = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.15, transparent: true, opacity: 0.65 });
    var mLicht = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    var mReifen = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

    addM(root, new THREE.BoxGeometry(1.75, 0.58, 3.75), mH, 0, 0.08, 0).castShadow = true;
    addM(root, new THREE.BoxGeometry(1.42, 0.48, 1.85), mH, 0, 0.56, 0.12).castShadow = true;
    addM(root, new THREE.BoxGeometry(1.32, 0.36, 1.55), mGlas, 0, 0.56, 0.05);
    addM(root, new THREE.BoxGeometry(1.78, 0.14, 1.9), mA, 0, 0.39, -0.45);
    // Dachhutze & Heckspoiler
    addM(root, new THREE.BoxGeometry(0.45, 0.16, 0.55), mA, 0, 0.86, 0.10);
    addM(root, new THREE.BoxGeometry(1.75, 0.10, 0.45), mA, 0, 0.84, 1.72);
    addM(root, new THREE.BoxGeometry(0.10, 0.42, 0.25), mSchw, -0.60, 0.60, 1.72);
    addM(root, new THREE.BoxGeometry(0.10, 0.42, 0.25), mSchw, 0.60, 0.60, 1.72);
    // 4 Zusatz-Rallye-Scheinwerfer auf der Haube
    if (istSpieler) {
      for (var sx = -0.45; sx <= 0.46; sx += 0.30) {
        addM(root, new THREE.CylinderGeometry(0.10, 0.11, 0.18, 8), mLicht, sx, 0.42, -1.68, Math.PI * 0.5, 0, 0);
      }
    }

    var raeder = [];
    var rPos = [[-0.95, -0.08, -1.15], [0.95, -0.08, -1.15], [-0.95, -0.08, 1.15], [0.95, -0.08, 1.15]];
    for (var i = 0; i < rPos.length; i++) {
      var rp = rPos[i], rg = new THREE.Group();
      rg.position.set(rp[0], rp[1], rp[2]);
      addM(rg, new THREE.CylinderGeometry(0.36, 0.36, 0.32, 12), mReifen, 0, 0, 0, 0, 0, Math.PI * 0.5).castShadow = true;
      addM(rg, new THREE.CylinderGeometry(0.20, 0.20, 0.34, 8), mA, 0, 0, 0, 0, 0, Math.PI * 0.5);
      root.add(rg);
      raeder.push(rg);
    }
    return { gruppe: root, raeder: raeder };
  }

  function baueStaubSpur(parent) {
    brState.staubPartikel = [];
    var geo = new THREE.SphereGeometry(0.28, 6, 5);
    for (var i = 0; i < 18; i++) {
      var mat = new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.0 });
      var m = new THREE.Mesh(geo, mat);
      m.visible = false; parent.add(m);
      brState.staubPartikel.push({ mesh: m, mat: mat, alter: 99 });
    }
  }

  // --------------------------------------------------------------------------
  // 3. Lara mit Rallye-Helm (Modus 13), Kamera-1-Wrapper & Ausstieg
  // --------------------------------------------------------------------------
  function stelleHelmSicher() {
    var lara = window.EEP.laraComp;
    if (!lara || !lara.headGroup || brState.helmGruppe) return brState.helmGruppe;
    var h = new THREE.Group();
    addM(h, new THREE.SphereGeometry(0.22, 12, 10), new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.3 }), 0, 0.04, 0);
    addM(h, new THREE.BoxGeometry(0.30, 0.11, 0.18), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.8 }), 0, 0.06, -0.14);
    addM(h, new THREE.BoxGeometry(0.08, 0.04, 0.28), new THREE.MeshStandardMaterial({ color: 0xfacc15 }), 0, 0.23, 0);
    h.visible = false;
    lara.headGroup.add(h);
    brState.helmGruppe = h;
    return h;
  }

  function positioniereLaraImRallye() {
    var lara = window.EEP.laraComp, sp = brState.autos[0];
    if (!lara || !sp) return;
    var helm = stelleHelmSicher();
    var cockpit = (KAMERA_MODI[brState.kameraIndex] === 'cockpit');

    if (window.EEP.aktiveKamera === 13) {
      if (lara.simKoerper) lara.simKoerper.entfernt = true;
      lara.el.object3D.position.set(sp.x, sp.y - 0.10, sp.z);
      lara.el.object3D.rotation.set(sp.pitch, sp.yaw, sp.roll, 'YXZ');
      if (lara.pelvisGroup) { lara.pelvisGroup.position.y = 0.56; lara.pelvisGroup.rotation.set(0, 0, 0); }
      if (lara.torsoGroup) { lara.torsoGroup.visible = !cockpit; lara.torsoGroup.rotation.set(0, 0, 0); }
      if (lara.headGroup) { lara.headGroup.visible = !cockpit; lara.headGroup.rotation.y = 0; }
      if (helm) helm.visible = !cockpit;
      if (lara.armL && lara.armL.shoulder) lara.armL.shoulder.rotation.set(0.95, 0, 0.12);
      if (lara.armR && lara.armR.shoulder) lara.armR.shoulder.rotation.set(0.95, 0, -0.12);
    } else {
      if (helm) helm.visible = false;
      var inAnderem = [2, 3, 5, 6, 8, 10, 11, 12, 14].indexOf(window.EEP.aktiveKamera) !== -1;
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
    if (!lara || typeof lara.tick !== 'function' || lara.tick._brWrapped) return false;
    var orig = lara.tick.bind(lara);
    var wrapped = function (time, dt) {
      if (window.EEP.aktiveKamera === 13) { positioniereLaraImRallye(); return; }
      return orig(time, dt);
    };
    wrapped._brWrapped = true;
    lara.tick = wrapped;
    return true;
  }

  function bindeKamera1Erhalt() {
    var stEl = document.querySelector('[ki-steuerung]');
    var st = stEl && stEl.components && stEl.components['ki-steuerung'];
    if (!st || !st.setzeKamera || st.setzeKamera._brWrapped) return false;
    var orig = st.setzeKamera.bind(st);
    var wrapped = function (modus) {
      var lara = window.EEP.laraComp;
      var behalte = Boolean(EEP.banditRallye && EEP.banditRallye.zustand._behaltePos);
      var lp = (lara && lara.el && lara.el.object3D) ? lara.el.object3D.position : null;
      var aufInsel = Boolean(lp && EEP.banditRallye && EEP.banditRallye.istAufInsel(lp.x, lp.z));
      if (modus === 1 && lara && lp && (aufInsel || behalte)) {
        var sx = lp.x, sy = lp.y, sz = lp.z, syaw = (lara.el.object3D.rotation.y * 180) / Math.PI;
        if (EEP.banditRallye) EEP.banditRallye.zustand._behaltePos = false;
        orig(1);
        lara.teleportiereZu(sx, sy, sz, syaw);
        return;
      }
      if (EEP.banditRallye) EEP.banditRallye.zustand._behaltePos = false;
      orig(modus);
    };
    wrapped._brWrapped = true;
    st.setzeKamera = wrapped;
    return true;
  }

  function setzeUntereLeisten(sichtbar) {
    ['eep-vorland-korb-hud', 'eep-schneewelt-hud', 'eep-pyramiden-hud'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.style.display = sichtbar ? '' : 'none';
    });
  }

  function steigeInRallyeEin() {
    var stEl = document.querySelector('[ki-steuerung]');
    var st = stEl && stEl.components && stEl.components['ki-steuerung'];
    if (st && typeof st.setzeKamera === 'function') st.setzeKamera(13);
    else window.EEP.aktiveKamera = 13;
    var cockpit = document.getElementById('eep-cockpit');
    if (cockpit) cockpit.classList.add('auto-modus-oben');
    setzeUntereLeisten(false);
    document.querySelectorAll('.eep-cam-btn').forEach(function (b) {
      b.classList.toggle('active', Number(b.dataset.cam) === 13);
    });
    if (brState.hudEl) brState.hudEl.style.display = 'flex';
    positioniereLaraImRallye();
  }

  function steigeAusRallyeAus() {
    var lara = window.EEP.laraComp, sp = brState.autos[0], br = EEP.banditRallye;
    if (brState.helmGruppe) brState.helmGruppe.visible = false;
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
    var ax = sp ? sp.x - 2.6 : -456.0, az = sp ? sp.z : 256.0;
    if (!br || !br.istAufInsel(ax, az)) { ax = -456.0; az = 256.0; }
    var ay = br ? br.getTerrainHeight(ax, az) : 0.45;
    if (br) br.zustand._behaltePos = true;
    if (EEP.simpleplanes) EEP.simpleplanes.zustand._behaltePos = true;
    if (lara) lara.teleportiereZu(ax, ay, az, 0);
    if (brState.hudEl) brState.hudEl.style.display = 'none';
    if (brState.bannerEl) brState.bannerEl.style.display = 'none';

    bindeKamera1Erhalt();
    var stEl = document.querySelector('[ki-steuerung]');
    var st = stEl && stEl.components && stEl.components['ki-steuerung'];
    if (st && typeof st.setzeKamera === 'function') st.setzeKamera(1);
    else window.EEP.aktiveKamera = 1;
    if (lara) lara.teleportiereZu(ax, ay, az, 0);
  }

  function resetRennen() {
    if (!EEP.rallyePhysik || !EEP.banditRallye) return;
    brState.autos = EEP.rallyePhysik.erzeugeStartFeld(EEP.banditRallye);
    brState.bannerText = '🏁 BERG-RALLYE STARTKLAR! (W + Shift)';
    brState.bannerTimer = 2.8;
  }

  // --------------------------------------------------------------------------
  // 4. WebAudio, HUD, Cockpit-Knopf [#] & Tastatur
  // --------------------------------------------------------------------------
  function entsperreAudio() {
    var au = brState.audio;
    if (au.bereit) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      au.ctx = new AC(); au.osc = au.ctx.createOscillator(); au.osc.type = 'sawtooth';
      var f = au.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 460;
      au.gain = au.ctx.createGain(); au.gain.gain.value = 0;
      au.osc.connect(f); f.connect(au.gain); au.gain.connect(au.ctx.destination);
      au.osc.start(); au.bereit = true;
    } catch (e) {}
  }

  function spieleCheckpointKlang() {
    if (window.EEP.soundAktiv === false) return;
    entsperreAudio();
    var au = brState.audio;
    if (!au.bereit || !au.ctx) return;
    try {
      var o = au.ctx.createOscillator(), gNode = au.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(587, au.ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(880, au.ctx.currentTime + 0.18);
      gNode.gain.setValueAtTime(0.12, au.ctx.currentTime);
      gNode.gain.exponentialRampToValueAtTime(0.001, au.ctx.currentTime + 0.26);
      o.connect(gNode); gNode.connect(au.ctx.destination);
      o.start(); o.stop(au.ctx.currentTime + 0.28);
    } catch (e) {}
  }

  function aktualisiereSound(sp) {
    var au = brState.audio;
    if (!au.bereit || !au.ctx) return;
    var an = (window.EEP.aktiveKamera === 13) && (window.EEP.soundAktiv !== false) && sp;
    if (!an) { au.gain.gain.setTargetAtTime(0, au.ctx.currentTime, 0.05); return; }
    if (au.ctx.state === 'suspended') au.ctx.resume();
    au.osc.frequency.setTargetAtTime(55 + Math.abs(sp.v) * 4.8 + (sp.boostAktiv ? 42 : 0), au.ctx.currentTime, 0.05);
    au.gain.gain.setTargetAtTime(0.025 + Math.min(0.045, Math.abs(sp.v) * 0.002), au.ctx.currentTime, 0.05);
  }

  function baueHUD() {
    if (document.getElementById('eep-rallye-hud')) return;
    var hud = document.createElement('div');
    hud.id = 'eep-rallye-hud';
    hud.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:9998;display:none;gap:10px;align-items:center;background:rgba(15,23,42,0.92);border:1px solid #38bdf8;border-radius:14px;padding:9px 14px;color:#f8fafc;font-family:sans-serif;font-size:12px;box-shadow:0 8px 24px rgba(0,0,0,0.6);max-width:96vw;flex-wrap:wrap;justify-content:center;';
    hud.innerHTML =
      '<div style="display:flex;align-items:center;gap:9px;">' +
        '<span style="font-weight:900;color:#38bdf8;">🏁 Rallye 4x4 #1</span>' +
        '<span style="font-size:18px;font-weight:900;"><span id="br-kmh">0</span> <small style="color:#94a3b8;">km/h</small></span>' +
        '<span id="br-platz" style="background:#1e293b;padding:4px 8px;border-radius:6px;border:1px solid #facc15;color:#fef08a;font-weight:bold;">P1/3</span>' +
        '<span>Boost <b id="br-boost">100%</b></span>' +
        '<span>Runde <b id="br-runde">1</b></span>' +
        '<span>CP <b id="br-cp">0/8</b></span>' +
        '<span id="br-zeit" style="color:#94a3b8;">0.0s</span>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:5px;border-left:1px solid #334155;padding-left:8px;">' +
        '<button id="br-btn-cam" class="eep-btn" style="padding:4px 8px;background:#1e293b;color:#e2e8f0;border:1px solid #475569;border-radius:6px;cursor:pointer;">[C] Verfolger</button>' +
        '<button id="br-btn-reset" class="eep-btn" style="padding:4px 8px;background:#0f766e;color:#fff;border:none;border-radius:6px;cursor:pointer;">[R] Neu</button>' +
        '<button id="br-btn-exit" class="eep-btn" style="padding:4px 9px;background:#ea580c;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:bold;">Aussteigen [Enter]</button>' +
      '</div>';
    document.body.appendChild(hud);
    brState.hudEl = hud;

    var banner = document.createElement('div');
    banner.id = 'eep-rallye-banner';
    banner.style.cssText = 'position:fixed;top:148px;left:50%;transform:translateX(-50%);z-index:9998;display:none;background:rgba(15,23,42,0.92);border:2px solid #38bdf8;border-radius:12px;padding:7px 16px;color:#fff;font-family:sans-serif;font-size:17px;font-weight:900;';
    document.body.appendChild(banner);
    brState.bannerEl = banner;

    ['kmh', 'platz', 'boost', 'runde', 'cp', 'zeit'].forEach(function (k) { brState.hudRefs[k] = document.getElementById('br-' + k); });
    document.getElementById('br-btn-cam').onclick = function () { brState.kameraIndex = (brState.kameraIndex + 1) % KAMERA_MODI.length; };
    document.getElementById('br-btn-reset').onclick = resetRennen;
    document.getElementById('br-btn-exit').onclick = steigeAusRallyeAus;
  }

  function erstelleRallyeKnopf() {
    var row = document.querySelector('#eep-cockpit .eep-btn-row');
    if (row && !document.getElementById('btn-br-cockpit')) {
      var btn = document.createElement('button');
      btn.id = 'btn-br-cockpit'; btn.className = 'eep-btn eep-cam-btn';
      btn.setAttribute('data-cam', '13'); btn.innerText = '🏁 Rallye [#]';
      btn.onclick = function (ev) { ev.stopPropagation(); entsperreAudio(); steigeInRallyeEin(); };
      row.appendChild(btn);
      return true;
    }
    return Boolean(document.getElementById('btn-br-cockpit'));
  }

  function initialisiereEingaben() {
    var t = setInterval(function () { bindeKamera1Erhalt(); if (erstelleRallyeKnopf()) clearInterval(t); }, 350);
    setTimeout(function () { clearInterval(t); }, 15000);

    window.addEventListener('keydown', function (e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      var k = e.key.toLowerCase();
      if (e.key === '#') {
        entsperreAudio(); steigeInRallyeEin(); e.preventDefault(); e.stopImmediatePropagation(); return;
      }
      if (e.key === 'Enter' && window.EEP.aktiveKamera === 13) {
        steigeAusRallyeAus(); e.preventDefault(); e.stopImmediatePropagation(); return;
      }
      if (window.EEP.aktiveKamera !== 13) return;
      entsperreAudio();
      if (k === 'w' || e.key === 'ArrowUp') brState.eingabe.gas = true;
      else if (k === 's' || e.key === 'ArrowDown') brState.eingabe.bremse = true;
      else if (k === 'a' || e.key === 'ArrowLeft') brState.eingabe.links = true;
      else if (k === 'd' || e.key === 'ArrowRight') brState.eingabe.rechts = true;
      else if (e.key === 'Shift') { brState.eingabe.boost = true; e.stopImmediatePropagation(); }
      else if (e.code === 'Space' || e.key === ' ') { brState.eingabe.handbremse = true; e.preventDefault(); e.stopImmediatePropagation(); }
      else if (!e.repeat && k === 'c') brState.kameraIndex = (brState.kameraIndex + 1) % KAMERA_MODI.length;
      else if (!e.repeat && k === 'r') resetRennen();
    }, true);

    window.addEventListener('keyup', function (e) {
      var k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') brState.eingabe.gas = false;
      else if (k === 's' || e.key === 'ArrowDown') brState.eingabe.bremse = false;
      else if (k === 'a' || e.key === 'ArrowLeft') brState.eingabe.links = false;
      else if (k === 'd' || e.key === 'ArrowRight') brState.eingabe.rechts = false;
      else if (e.key === 'Shift') brState.eingabe.boost = false;
      else if (e.code === 'Space' || e.key === ' ') brState.eingabe.handbremse = false;
    });
  }

  // --------------------------------------------------------------------------
  // 5. Kamera, HUD-Update & Selbsttest (?rallyetest=1)
  // --------------------------------------------------------------------------
  function aktualisiereKamera(sp) {
    if (window.EEP.aktiveKamera !== 13 || !sp) return;
    var rig = document.querySelector('#kamera-rig');
    if (!rig || !rig.object3D) return;
    var fwdX = -Math.sin(sp.yaw), fwdZ = -Math.cos(sp.yaw);
    var m = KAMERA_MODI[brState.kameraIndex];
    if (m === 'cockpit') {
      rig.object3D.position.set(sp.x + fwdX * 0.15, sp.y + 0.92, sp.z + fwdZ * 0.15);
      rig.object3D.rotation.set(sp.pitch - 0.04, sp.yaw, sp.roll * 0.4, 'YXZ');
    } else if (m === 'haube') {
      rig.object3D.position.set(sp.x - fwdX * 0.45, sp.y + 1.18, sp.z - fwdZ * 0.45);
      rig.object3D.rotation.set(sp.pitch - 0.08, sp.yaw, 0, 'YXZ');
    } else {
      rig.object3D.position.set(sp.x - fwdX * 6.8, sp.y + 2.55, sp.z - fwdZ * 6.8);
      rig.object3D.rotation.set(-0.20 + sp.pitch * 0.5, sp.yaw, 0, 'YXZ');
    }
  }

  function aktualisiereHUD(sp) {
    if (!brState.hudEl) return;
    var aktiv = (window.EEP.aktiveKamera === 13);
    brState.hudEl.style.display = aktiv ? 'flex' : 'none';
    var cockpit = document.getElementById('eep-cockpit');
    if (aktiv) {
      brState.hudWarAktiv = true;
      if (cockpit) cockpit.classList.add('auto-modus-oben');
      setzeUntereLeisten(false);
    } else {
      if (brState.bannerEl) brState.bannerEl.style.display = 'none';
      if (brState.hudWarAktiv) {
        brState.hudWarAktiv = false;
        if (cockpit && [8, 10, 11, 12, 14].indexOf(window.EEP.aktiveKamera) === -1) cockpit.classList.remove('auto-modus-oben');
      }
      return;
    }
    if (!sp) return;
    var r = brState.hudRefs;
    r.kmh.textContent = sp.kmh;
    r.platz.textContent = 'P' + sp.platz + '/' + brState.autos.length;
    r.boost.textContent = Math.round(sp.boostEnergie) + '%';
    r.runde.textContent = sp.runde;
    r.cp.textContent = sp.cpIndex + '/8';
    r.zeit.textContent = sp.zeitSek.toFixed(1) + 's';
    var cb = document.getElementById('br-btn-cam');
    if (cb) cb.textContent = '[C] ' + KAMERA_MODI[brState.kameraIndex];
    if (brState.bannerEl) {
      var msg = brState.bannerTimer > 0 ? brState.bannerText : '';
      brState.bannerEl.style.display = msg ? 'block' : 'none';
      if (msg) brState.bannerEl.textContent = msg;
    }
  }

  function starteRallyeSelbsttest() {
    var br = EEP.banditRallye, phy = EEP.rallyePhysik;
    if (!br || !phy) return;
    br.initialisiere();

    // 1. Insel-Höhenfeld: Landebahn, Gipfel > 18m & Bucht Wasser
    var hBahn = br.getTerrainHeight(-471, 226);
    var hGipfel = br.getTerrainHeight(-418, 194);
    var hBucht = br.getTerrainHeight(-368, 258);
    var inselOk = Math.abs(hBahn - 0.35) < 0.1 && hGipfel > 18.0 && hBucht === 0.0;

    // 2. Rallye-Rennen & KI-Gegner simulieren
    var feld = phy.erzeugeStartFeld(br);
    var maxKmh = 0;
    for (var i = 0; i < 120; i++) {
      phy.schrittSpieler(feld[0], { gas: true, boost: true }, 0.05, br, feld);
      phy.schrittKI(feld[1], feld, 0.05, br);
      phy.schrittKI(feld[2], feld, 0.05, br);
      if (feld[0].kmh > maxKmh) maxKmh = feld[0].kmh;
    }
    phy.berechnePlatzierungen(feld, br.laenge);
    var rennenOk = maxKmh > 140 && feld[0].cpGesamt >= 1 && feld[1].cpGesamt >= 1 &&
      feld.every(function (a) { return a.platz >= 1 && a.platz <= 3; });

    // 3. Lara Helm, Cockpit & Ausstieg auf der Bandit-Insel
    steigeInRallyeEin();
    brState.kameraIndex = 0; positioniereLaraImRallye();
    var helmVerf = Boolean(brState.helmGruppe && brState.helmGruppe.visible);
    brState.kameraIndex = 2; positioniereLaraImRallye();
    var helmAus = Boolean(EEP.laraComp && EEP.laraComp.headGroup && !EEP.laraComp.headGroup.visible);
    steigeAusRallyeAus();
    var lp = EEP.laraComp ? EEP.laraComp.el.object3D.position : { x: 0, z: 0 };
    var laraOk = helmVerf && helmAus && br.istAufInsel(lp.x, lp.z) && Boolean(window.EEP.autos && window.EEP.autos.length === 2);

    function zeigeSzene() {
      erstelleRallyeKnopf();
      resetRennen();
      steigeInRallyeEin();
      brState.kameraIndex = 0;
      positioniereLaraImRallye();
      aktualisiereKamera(brState.autos[0]);
      aktualisiereHUD(brState.autos[0]);
    }
    zeigeSzene();
    setTimeout(zeigeSzene, 400);
    setTimeout(zeigeSzene, 900);

    var res = { inselOk: inselOk, hGipfel: Math.round(hGipfel * 10) / 10, rennenOk: rennenOk, maxKmh: maxKmh, laraOk: laraOk };
    console.log('RALLYE_TEST_RESULT:' + JSON.stringify(res));
    if (inselOk && rennenOk && laraOk) console.log('RALLYE_TEST_OK');
  }

  EEP.banditRallyeUI = {
    getSpielerPos: function () { return brState.autos[0] || { x: -999, z: -999 }; },
    init: function () {
      if (brState.initialisiert || !EEP.banditRallye || !EEP.rallyePhysik) return;
      var sceneEl = document.querySelector('a-scene');
      if (!sceneEl) return;
      brState.initialisiert = true;
      EEP.banditRallye.initialisiere();

      var ent = document.getElementById('bandit-rallye-welt') || document.createElement('a-entity');
      ent.id = 'bandit-rallye-welt';
      if (!ent.parentElement) sceneEl.appendChild(ent);

      var grp = new THREE.Group();
      grp.add(baueInselTerrain(EEP.banditRallye));
      baueBanditAirport(grp);
      baueRallyePisteUndTore(grp, EEP.banditRallye);
      baueStaubSpur(grp);

      brState.autos = EEP.rallyePhysik.erzeugeStartFeld(EEP.banditRallye);
      brState.autoMeshes = [
        baueRallyeWagen(0x2563eb, 0xfacc15, true),
        baueRallyeWagen(0xdc2626, 0xf8fafc, false),
        baueRallyeWagen(0x16a34a, 0xf8fafc, false)
      ];
      for (var i = 0; i < brState.autoMeshes.length; i++) grp.add(brState.autoMeshes[i].gruppe);
      ent.setObject3D('mesh', grp);

      baueHUD();
      initialisiereEingaben();
      if (typeof window !== 'undefined' && window.location && window.location.search && window.location.search.indexOf('rallyetest=1') !== -1) {
        setTimeout(starteRallyeSelbsttest, 1350);
      }
    },

    tick: function (timeMs, deltaSec) {
      if (!brState.initialisiert) this.init();
      if (!brState.autos.length || !EEP.banditRallye || !EEP.rallyePhysik) return;
      bindeLaraTickWrapper();

      var sp = brState.autos[0], br = EEP.banditRallye, phy = EEP.rallyePhysik;
      var aktInp = (window.EEP.aktiveKamera === 13) ? brState.eingabe : {};
      var cpHit = phy.schrittSpieler(sp, aktInp, deltaSec, br, brState.autos);
      if (window.EEP.aktiveKamera === 13 || brState.hudWarAktiv) {
        for (var k = 1; k < brState.autos.length; k++) phy.schrittKI(brState.autos[k], brState.autos, deltaSec, br);
      }
      phy.berechnePlatzierungen(brState.autos, br.laenge);

      if (cpHit) {
        brState.bannerText = sp.cpIndex === 0 ? ('🏁 RUNDE ' + (sp.runde - 1) + ' ABGESCHLOSSEN!') : ('🔵 CHECKPOINT ' + sp.cpIndex + '/8');
        brState.bannerTimer = 2.0;
        spieleCheckpointKlang();
      }
      if (brState.bannerTimer > 0) brState.bannerTimer = Math.max(0, brState.bannerTimer - deltaSec);

      for (var i = 0; i < brState.autos.length; i++) {
        var a = brState.autos[i], am = brState.autoMeshes[i];
        am.gruppe.position.set(a.x, a.y, a.z);
        am.gruppe.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ');
        for (var r = 0; r < am.raeder.length; r++) am.raeder[r].rotation.x = -a.radDrehung;
      }
      for (var c = 0; c < brState.cpTorMeshes.length; c++) {
        var pass = c < sp.cpIndex;
        brState.cpTorMeshes[c].mat.color.setHex(pass ? 0x22c55e : 0x38bdf8);
        brState.cpTorMeshes[c].mat.emissive.setHex(pass ? 0x16a34a : 0x0284c7);
      }

      // Schotter-Staubspur hinter Spieler #1
      brState.staubTimer += deltaSec;
      if (sp.v > 6.0 && brState.staubTimer >= 0.08 && window.EEP.aktiveKamera === 13) {
        brState.staubTimer = 0;
        var pt = brState.staubPartikel[brState.staubIdx];
        brState.staubIdx = (brState.staubIdx + 1) % brState.staubPartikel.length;
        pt.mesh.position.set(sp.x + Math.sin(sp.yaw) * 2.1, sp.y - 0.15, sp.z + Math.cos(sp.yaw) * 2.1);
        pt.mesh.scale.set(1, 1, 1); pt.mesh.visible = true; pt.alter = 0;
      }
      for (var s = 0; s < brState.staubPartikel.length; s++) {
        var st = brState.staubPartikel[s];
        if (!st.mesh.visible) continue;
        st.alter += deltaSec;
        st.mat.opacity = Math.max(0, 0.50 - st.alter * 0.45);
        st.mesh.scale.addScalar(deltaSec * 1.1);
        if (st.alter > 1.1) st.mesh.visible = false;
      }

      positioniereLaraImRallye();
      aktualisiereKamera(sp);
      aktualisiereHUD(sp);
      aktualisiereSound(sp);
      void timeMs;
    }
  };

  function koppleAnSzene() {
    if (typeof AFRAME === 'undefined' || !AFRAME.components) return;
    var sd = AFRAME.components['ki-steuerung'];
    if (sd && sd.Component && !sd.Component.prototype._banditRallyeGekoppelt) {
      var proto = sd.Component.prototype, orig = proto.tick;
      proto._banditRallyeGekoppelt = true;
      proto.tick = function (time, dt) {
        if (orig) orig.call(this, time, dt);
        EEP.banditRallyeUI.tick(time || 0, dt ? Math.min(dt / 1000, 0.08) : 0.016);
      };
    }
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    EEP.banditRallyeUI.init(); koppleAnSzene();
  } else {
    document.addEventListener('DOMContentLoaded', function () { EEP.banditRallyeUI.init(); koppleAnSzene(); });
  }
})();
