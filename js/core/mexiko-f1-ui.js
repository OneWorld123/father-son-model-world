/* ============================================================================
 * js/core/mexiko-f1-ui.js – 10-Team Formel-1 auf Erweiterung Mexiko (Modus 14),
 * Direkt-Wechsler zu Italien-F1, Startampel, Box & Lara mit Rennhelm
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.mexikoF1UI = '1.0.0';

  var KAMERA_MODI = ['verfolger', 'tcam', 'cockpit'];

  var mxF1 = {
    initialisiert: false,
    autos: [],
    autoMeshes: [],
    ampel: null,
    ampelLichter: [],
    helmGruppe: null,
    hudEl: null,
    bannerEl: null,
    hudRefs: {},
    kameraIndex: 0,
    hudWarAktiv: false,
    eingabe: { gas: false, bremse: false, links: false, rechts: false, boost: false },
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

  function baueF1WagenMesh(auto) {
    var root = new THREE.Group();
    var mH = new THREE.MeshStandardMaterial({ color: auto.hauptFarbe, roughness: 0.25, metalness: 0.45 });
    var mA = new THREE.MeshStandardMaterial({ color: auto.akzentFarbe, roughness: 0.3 });
    var mSchw = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });
    var mReifen = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
    var mRegen = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    addM(root, new THREE.BoxGeometry(0.68, 0.30, 3.65), mH, 0, 0.08, -0.05).castShadow = true;
    addM(root, new THREE.BoxGeometry(1.42, 0.28, 1.55), mA, 0, 0.08, 0.25).castShadow = true;
    addM(root, new THREE.BoxGeometry(1.68, 0.08, 0.48), mA, 0, -0.08, -1.85);
    addM(root, new THREE.BoxGeometry(1.45, 0.08, 0.35), mH, 0, 0.65, 1.65);
    var klappe = addM(root, new THREE.BoxGeometry(1.45, 0.06, 0.22), mA, 0, 0.78, 1.72);
    addM(root, new THREE.BoxGeometry(0.10, 0.45, 0.32), mSchw, -0.58, 0.45, 1.65);
    addM(root, new THREE.BoxGeometry(0.10, 0.45, 0.32), mSchw, 0.58, 0.45, 1.65);
    addM(root, new THREE.TorusGeometry(0.28, 0.04, 6, 12, Math.PI), mSchw, 0, 0.40, -0.25, 0.2, 0, 0);
    var regen = addM(root, new THREE.BoxGeometry(0.10, 0.14, 0.08), mRegen, 0, 0.12, 1.80);

    var raeder = [];
    var rPos = [[-0.86, -0.02, -1.25], [0.86, -0.02, -1.25], [-0.88, -0.02, 1.15], [0.88, -0.02, 1.15]];
    for (var i = 0; i < rPos.length; i++) {
      var rp = rPos[i], rg = new THREE.Group();
      rg.position.set(rp[0], rp[1], rp[2]);
      addM(rg, new THREE.CylinderGeometry(0.32, 0.32, 0.28, 12), mReifen, 0, 0, 0, 0, 0, Math.PI * 0.5).castShadow = true;
      addM(rg, new THREE.CylinderGeometry(0.16, 0.16, 0.30, 8), mA, 0, 0, 0, 0, 0, Math.PI * 0.5);
      root.add(rg);
      raeder.push(rg);
    }
    return { gruppe: root, raeder: raeder, klappe: klappe, regen: regen };
  }

  function baueStartbruecke(grp, me) {
    var pt = me.punktBeiBogenlaenge(42.0);
    var bGrp = new THREE.Group();
    bGrp.position.set(pt.x, pt.y, pt.z);
    bGrp.rotation.y = pt.yaw;
    var mStahl = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });
    addM(bGrp, new THREE.BoxGeometry(0.5, 5.2, 0.5), mStahl, -5.6, 2.6, 0);
    addM(bGrp, new THREE.BoxGeometry(0.5, 5.2, 0.5), mStahl, 5.6, 2.6, 0);
    addM(bGrp, new THREE.BoxGeometry(11.8, 1.1, 0.8), mStahl, 0, 5.0, 0);
    mxF1.ampelLichter = [];
    for (var i = 0; i < 5; i++) {
      var lMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
      addM(bGrp, new THREE.SphereGeometry(0.26, 8, 8), lMat, -2.0 + i * 1.0, 4.95, 0.45);
      mxF1.ampelLichter.push(lMat);
    }
    grp.add(bGrp);
  }

  function stelleHelmSicher() {
    var lara = window.EEP.laraComp;
    if (!lara || !lara.headGroup || mxF1.helmGruppe) return mxF1.helmGruppe;
    var h = new THREE.Group();
    addM(h, new THREE.SphereGeometry(0.22, 12, 10), new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.25 }), 0, 0.04, 0);
    addM(h, new THREE.BoxGeometry(0.30, 0.11, 0.18), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.8 }), 0, 0.06, -0.14);
    addM(h, new THREE.BoxGeometry(0.08, 0.04, 0.28), new THREE.MeshStandardMaterial({ color: 0xfacc15 }), 0, 0.23, 0);
    h.visible = false;
    lara.headGroup.add(h);
    mxF1.helmGruppe = h;
    return h;
  }

  function positioniereLara() {
    var lara = window.EEP.laraComp, sp = mxF1.autos[0];
    if (!lara || !sp) return;
    var helm = stelleHelmSicher();
    var cockpit = (KAMERA_MODI[mxF1.kameraIndex] === 'cockpit');

    if (window.EEP.aktiveKamera === 14) {
      if (lara.simKoerper) lara.simKoerper.entfernt = true;
      lara.el.object3D.position.set(sp.x, sp.y - 0.18, sp.z);
      lara.el.object3D.rotation.set(0, sp.yaw, 0, 'YXZ');
      if (lara.pelvisGroup) { lara.pelvisGroup.position.y = 0.48; lara.pelvisGroup.rotation.set(0, 0, 0); }
      if (lara.torsoGroup) { lara.torsoGroup.visible = !cockpit; lara.torsoGroup.rotation.set(0, 0, 0); }
      if (lara.headGroup) { lara.headGroup.visible = !cockpit; lara.headGroup.rotation.y = 0; }
      if (helm) helm.visible = !cockpit;
      if (lara.armL && lara.armL.shoulder) lara.armL.shoulder.rotation.set(0.95, 0, 0.12);
      if (lara.armR && lara.armR.shoulder) lara.armR.shoulder.rotation.set(0.95, 0, -0.12);
    } else {
      if (helm) helm.visible = false;
      var inAnderem = [2, 3, 5, 6, 8, 10, 11, 12, 13].indexOf(window.EEP.aktiveKamera) !== -1;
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
    if (!lara || typeof lara.tick !== 'function' || lara.tick._mxf1Wrapped) return false;
    var orig = lara.tick.bind(lara);
    var wrapped = function (time, dt) {
      if (window.EEP.aktiveKamera === 14) { positioniereLara(); return; }
      return orig(time, dt);
    };
    wrapped._mxf1Wrapped = true;
    lara.tick = wrapped;
    return true;
  }

  function bindeKamera1Erhalt() {
    var stEl = document.querySelector('[ki-steuerung]');
    var st = stEl && stEl.components && stEl.components['ki-steuerung'];
    if (!st || !st.setzeKamera || st.setzeKamera._mxf1Wrapped) return false;
    var orig = st.setzeKamera.bind(st);
    var wrapped = function (modus) {
      var lara = window.EEP.laraComp, me = EEP.mexikoErweiterung;
      var behalte = Boolean(me && me.zustand._behaltePos);
      var lp = (lara && lara.el && lara.el.object3D) ? lara.el.object3D.position : null;
      var imMex = Boolean(lp && me && me.istImGebiet(lp.x, lp.z));
      if (modus === 1 && lara && lp && (imMex || behalte)) {
        var sx = lp.x, sy = lp.y, sz = lp.z, syaw = (lara.el.object3D.rotation.y * 180) / Math.PI;
        if (me) me.zustand._behaltePos = false;
        orig(1);
        lara.teleportiereZu(sx, sy, sz, syaw);
        return;
      }
      if (me) me.zustand._behaltePos = false;
      orig(modus);
    };
    wrapped._mxf1Wrapped = true;
    st.setzeKamera = wrapped;
    return true;
  }

  function setzeUntereLeisten(sichtbar) {
    ['eep-vorland-korb-hud', 'eep-schneewelt-hud', 'eep-pyramiden-hud'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.style.display = sichtbar ? '' : 'none';
    });
  }

  function steigeInMexikoF1Ein() {
    var stEl = document.querySelector('[ki-steuerung]');
    var st = stEl && stEl.components && stEl.components['ki-steuerung'];
    if (st && typeof st.setzeKamera === 'function') st.setzeKamera(14);
    else window.EEP.aktiveKamera = 14;
    var cockpit = document.getElementById('eep-cockpit');
    if (cockpit) cockpit.classList.add('auto-modus-oben');
    setzeUntereLeisten(false);
    document.querySelectorAll('.eep-cam-btn').forEach(function (b) { b.classList.toggle('active', Number(b.dataset.cam) === 10); });
    if (mxF1.hudEl) mxF1.hudEl.style.display = 'flex';
    positioniereLara();
  }

  function wechsleZuItalienF1() {
    if (mxF1.hudEl) mxF1.hudEl.style.display = 'none';
    if (mxF1.bannerEl) mxF1.bannerEl.style.display = 'none';
    var btnIt = document.getElementById('btn-f1-cockpit');
    if (btnIt) btnIt.click();
    else {
      var stEl = document.querySelector('[ki-steuerung]');
      var st = stEl && stEl.components && stEl.components['ki-steuerung'];
      if (st && typeof st.setzeKamera === 'function') st.setzeKamera(10);
      else window.EEP.aktiveKamera = 10;
    }
  }

  function steigeAusMexikoF1Aus() {
    var lara = window.EEP.laraComp, sp = mxF1.autos[0], me = EEP.mexikoErweiterung;
    if (mxF1.helmGruppe) mxF1.helmGruppe.visible = false;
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
    var ax = sp ? sp.x - 2.6 : 518.0, az = sp ? sp.z : 180.0;
    if (!me || !me.istImGebiet(ax, az)) { ax = 518.0; az = 180.0; }
    var ay = me ? me.getTerrainHeight(ax, az) : 0.35;
    if (me) me.zustand._behaltePos = true;
    if (EEP.simpleplanes) EEP.simpleplanes.zustand._behaltePos = true;
    if (lara) lara.teleportiereZu(ax, ay, az, 180);
    if (mxF1.hudEl) mxF1.hudEl.style.display = 'none';
    if (mxF1.bannerEl) mxF1.bannerEl.style.display = 'none';

    bindeKamera1Erhalt();
    var stEl = document.querySelector('[ki-steuerung]');
    var st = stEl && stEl.components && stEl.components['ki-steuerung'];
    if (st && typeof st.setzeKamera === 'function') st.setzeKamera(1);
    else window.EEP.aktiveKamera = 1;
    if (lara) lara.teleportiereZu(ax, ay, az, 180);
  }

  function starteNeuesRennen(mitAmpel) {
    if (!EEP.mexikoF1Physik || !EEP.mexikoErweiterung) return;
    mxF1.autos = EEP.mexikoF1Physik.erzeugeStartFeld(EEP.mexikoErweiterung);
    mxF1.ampel = EEP.mexikoF1Physik.erzeugeStartampel();
    if (mitAmpel) EEP.mexikoF1Physik.starteAmpelSequenz(mxF1.ampel);
  }

  function entsperreAudio() {
    var au = mxF1.audio;
    if (au.bereit) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      au.ctx = new AC(); au.osc = au.ctx.createOscillator(); au.osc.type = 'sawtooth';
      var f = au.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
      au.gain = au.ctx.createGain(); au.gain.gain.value = 0;
      au.osc.connect(f); f.connect(au.gain); au.gain.connect(au.ctx.destination);
      au.osc.start(); au.bereit = true;
    } catch (e) {}
  }

  function aktualisiereSound(sp) {
    var au = mxF1.audio;
    if (!au.bereit || !au.ctx) return;
    var an = (window.EEP.aktiveKamera === 14) && (window.EEP.soundAktiv !== false) && sp;
    if (!an) { au.gain.gain.setTargetAtTime(0, au.ctx.currentTime, 0.05); return; }
    if (au.ctx.state === 'suspended') au.ctx.resume();
    au.osc.frequency.setTargetAtTime(85 + sp.kmh * 0.65 + (sp.boostAktiv ? 45 : 0), au.ctx.currentTime, 0.05);
    au.gain.gain.setTargetAtTime(0.02 + Math.min(0.04, sp.kmh * 0.00012), au.ctx.currentTime, 0.05);
  }

  function baueHUD() {
    if (document.getElementById('eep-mxf1-hud')) return;
    var hud = document.createElement('div');
    hud.id = 'eep-mxf1-hud';
    hud.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:9998;display:none;gap:10px;align-items:center;background:rgba(15,23,42,0.92);border:1px solid #2dd4bf;border-radius:14px;padding:9px 14px;color:#f8fafc;font-family:sans-serif;font-size:12px;box-shadow:0 8px 24px rgba(0,0,0,0.6);max-width:96vw;flex-wrap:wrap;justify-content:center;';
    hud.innerHTML =
      '<div style="display:flex;align-items:center;gap:9px;">' +
        '<span style="font-weight:900;color:#2dd4bf;">🇲🇽 F1 #12</span>' +
        '<span style="font-size:18px;font-weight:900;"><span id="mxf1-kmh">0</span> <small style="color:#94a3b8;">km/h</small></span>' +
        '<span id="mxf1-platz" style="background:#1e293b;padding:4px 8px;border-radius:6px;border:1px solid #facc15;color:#fef08a;font-weight:bold;">P1/10</span>' +
        '<span>Runde <b id="mxf1-runde">1/12</b></span>' +
        '<span>Boost <b id="mxf1-boost">100%</b></span>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:5px;border-left:1px solid #334155;padding-left:8px;">' +
        '<button id="mxf1-btn-it" class="eep-btn" style="padding:4px 8px;background:#0284c7;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:bold;">🇮🇹 Italien F1</button>' +
        '<button id="mxf1-btn-cam" class="eep-btn" style="padding:4px 8px;background:#1e293b;color:#e2e8f0;border:1px solid #475569;border-radius:6px;cursor:pointer;">[C] Verfolger</button>' +
        '<button id="mxf1-btn-race" class="eep-btn" style="padding:4px 8px;background:#16a34a;color:#fff;border:none;border-radius:6px;cursor:pointer;">[R] Startampel</button>' +
        '<button id="mxf1-btn-exit" class="eep-btn" style="padding:4px 9px;background:#ea580c;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:bold;">Aussteigen [Enter]</button>' +
      '</div>';
    document.body.appendChild(hud);
    mxF1.hudEl = hud;

    var banner = document.createElement('div');
    banner.id = 'eep-mxf1-banner';
    banner.style.cssText = 'position:fixed;top:148px;left:50%;transform:translateX(-50%);z-index:9998;display:none;background:rgba(15,23,42,0.92);border:2px solid #facc15;border-radius:12px;padding:7px 16px;color:#fff;font-family:sans-serif;font-size:17px;font-weight:900;';
    document.body.appendChild(banner);
    mxF1.bannerEl = banner;

    ['kmh', 'platz', 'runde', 'boost'].forEach(function (k) { mxF1.hudRefs[k] = document.getElementById('mxf1-' + k); });
    document.getElementById('mxf1-btn-it').onclick = wechsleZuItalienF1;
    document.getElementById('mxf1-btn-cam').onclick = function () { mxF1.kameraIndex = (mxF1.kameraIndex + 1) % KAMERA_MODI.length; };
    document.getElementById('mxf1-btn-race').onclick = function () { starteNeuesRennen(true); };
    document.getElementById('mxf1-btn-exit').onclick = steigeAusMexikoF1Aus;
  }

  function koppleItalienWechsler() {
    var itHud = document.getElementById('eep-f1-hud');
    if (itHud && !document.getElementById('btn-f1-wechsle-mexiko')) {
      var btn = document.createElement('button');
      btn.id = 'btn-f1-wechsle-mexiko'; btn.className = 'eep-btn';
      btn.style.cssText = 'padding:5px 9px;background:#0f766e;color:#fff;border:1px solid #2dd4bf;border-radius:6px;cursor:pointer;font-weight:bold;';
      btn.innerText = '🇲🇽 Mexiko F1 (10 Teams)';
      btn.onclick = function () { entsperreAudio(); steigeInMexikoF1Ein(); };
      itHud.appendChild(btn);
      return true;
    }
    return Boolean(document.getElementById('btn-f1-wechsle-mexiko'));
  }

  function initialisiereEingaben() {
    var t = setInterval(function () { bindeKamera1Erhalt(); if (koppleItalienWechsler()) clearInterval(t); }, 350);
    setTimeout(function () { clearInterval(t); }, 15000);

    window.addEventListener('keydown', function (e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (window.EEP.aktiveKamera !== 14) return;
      var k = e.key.toLowerCase();
      if (e.key === 'Enter') { steigeAusMexikoF1Aus(); e.preventDefault(); e.stopImmediatePropagation(); return; }
      entsperreAudio();
      if (k === 'w' || e.key === 'ArrowUp') mxF1.eingabe.gas = true;
      else if (k === 's' || e.key === 'ArrowDown') mxF1.eingabe.bremse = true;
      else if (k === 'a' || e.key === 'ArrowLeft') mxF1.eingabe.links = true;
      else if (k === 'd' || e.key === 'ArrowRight') mxF1.eingabe.rechts = true;
      else if (e.key === 'Shift') { mxF1.eingabe.boost = true; e.stopImmediatePropagation(); }
      else if (!e.repeat && k === 'c') mxF1.kameraIndex = (mxF1.kameraIndex + 1) % KAMERA_MODI.length;
      else if (!e.repeat && k === 'r') starteNeuesRennen(true);
    }, true);

    window.addEventListener('keyup', function (e) {
      var k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') mxF1.eingabe.gas = false;
      else if (k === 's' || e.key === 'ArrowDown') mxF1.eingabe.bremse = false;
      else if (k === 'a' || e.key === 'ArrowLeft') mxF1.eingabe.links = false;
      else if (k === 'd' || e.key === 'ArrowRight') mxF1.eingabe.rechts = false;
      else if (e.key === 'Shift') mxF1.eingabe.boost = false;
    });
  }

  function aktualisiereKamera(sp) {
    if (window.EEP.aktiveKamera !== 14 || !sp) return;
    var rig = document.querySelector('#kamera-rig');
    if (!rig || !rig.object3D) return;
    var fx = -Math.sin(sp.yaw), fz = -Math.cos(sp.yaw);
    var m = KAMERA_MODI[mxF1.kameraIndex];
    if (m === 'cockpit') {
      rig.object3D.position.set(sp.x + fx * 0.20, sp.y + 0.56, sp.z + fz * 0.20);
      rig.object3D.rotation.set(-0.04, sp.yaw, 0, 'YXZ');
    } else if (m === 'tcam') {
      rig.object3D.position.set(sp.x - fx * 0.55, sp.y + 1.05, sp.z - fz * 0.55);
      rig.object3D.rotation.set(-0.10, sp.yaw, 0, 'YXZ');
    } else {
      rig.object3D.position.set(sp.x - fx * 7.2, sp.y + 2.45, sp.z - fz * 7.2);
      rig.object3D.rotation.set(-0.22, sp.yaw, 0, 'YXZ');
    }
  }

  function aktualisiereHUD(sp) {
    if (!mxF1.hudEl) return;
    var aktiv = (window.EEP.aktiveKamera === 14);
    mxF1.hudEl.style.display = aktiv ? 'flex' : 'none';
    var cockpit = document.getElementById('eep-cockpit');
    if (aktiv) {
      mxF1.hudWarAktiv = true;
      if (cockpit) cockpit.classList.add('auto-modus-oben');
      setzeUntereLeisten(false);
    } else {
      if (mxF1.bannerEl) mxF1.bannerEl.style.display = 'none';
      if (mxF1.hudWarAktiv) {
        mxF1.hudWarAktiv = false;
        if (cockpit && [8, 10, 11, 12, 13].indexOf(window.EEP.aktiveKamera) === -1) cockpit.classList.remove('auto-modus-oben');
      }
      return;
    }
    if (!sp) return;
    var r = mxF1.hudRefs;
    r.kmh.textContent = sp.kmh;
    r.platz.textContent = 'P' + sp.platz + '/10';
    r.runde.textContent = Math.min(12, sp.runde) + '/12';
    r.boost.textContent = Math.round(sp.boostEnergie) + '%';
    var cb = document.getElementById('mxf1-btn-cam');
    if (cb) cb.textContent = '[C] ' + KAMERA_MODI[mxF1.kameraIndex];
    if (mxF1.bannerEl) {
      var msg = '';
      if (mxF1.ampel && mxF1.ampel.phase === 'ampel') msg = '🔴 STARTAMPEL ' + mxF1.ampel.roteLichter + '/5';
      else if (mxF1.ampel && mxF1.ampel.phase === 'go') msg = '🟢 GO!! ALLE 10 TEAMS!';
      else if (sp.zielErreicht) msg = '🏁 ZIEL! P' + sp.platz + '/10 IN ' + sp.zielZeit.toFixed(1) + 's!';
      else if (sp.boxenstoppAktiv) msg = '🔧 BOXENSTOPP ' + sp.boxenstoppTimer.toFixed(1) + 's';
      mxF1.bannerEl.style.display = msg ? 'block' : 'none';
      if (msg) mxF1.bannerEl.textContent = msg;
    }
  }

  function starteMexikoF1Selbsttest() {
    var me = EEP.mexikoErweiterung, phy = EEP.mexikoF1Physik;
    if (!me || !phy) return;
    me.initialisiere();

    // 1. Topographie: Landebahn 0.35m, Tiefe Schlucht < -2.5m, Schluchtbrücke > 0.5m, Dünen
    var hBahn = me.getTerrainHeight(465, 194);
    var hSchlucht = me.getTerrainHeight(394, 230);
    var hBruecke = me.getTerrainHeight(410, 180);
    var hDueneMax = Math.max(
      me.getTerrainHeight(415, 224),
      me.getTerrainHeight(425, 200),
      me.getTerrainHeight(435, 212),
      me.getTerrainHeight(440, 236)
    );
    var weltOk = Math.abs(hBahn - 0.35) < 0.05 && hSchlucht < -2.5 && hBruecke > 0.5 && hDueneMax > 1.5;

    // 2. 10-Team-F1-Rennen & 12-Runden-Abschluss prüfen
    var feld = phy.erzeugeStartFeld(me), amp = phy.erzeugeStartampel();
    var maxKmh = 0;
    for (var i = 0; i < 120; i++) {
      phy.schrittSpieler(feld[0], { gas: true, boost: true }, 0.05, me, feld, amp);
      for (var k = 1; k < feld.length; k++) phy.schrittKI(feld[k], feld, 0.05, me, amp);
      if (feld[0].kmh > maxKmh) maxKmh = feld[0].kmh;
    }
    feld[0].runde = 12; feld[0].s = me.laenge - 2;
    var ptEnd = me.punktBeiBogenlaenge(me.laenge - 2);
    feld[0].x = ptEnd.x; feld[0].z = ptEnd.z; feld[0].yaw = ptEnd.yaw;
    for (var tz = 0; tz < 40 && !feld[0].zielErreicht; tz++) phy.schrittSpieler(feld[0], { gas: true }, 0.05, me, feld, amp);
    phy.berechnePlatzierungen(feld, me.laenge);
    var f10TeamsOk = feld.length === 10 && maxKmh > 300 && feld[0].zielErreicht &&
      feld.every(function (a, idx) { return (idx === 0 || a.s > 0) && a.platz >= 1 && a.platz <= 10; });

    // 3. Lara Helm, Cockpit & Ausstieg auf Erweiterung Mexiko
    steigeInMexikoF1Ein();
    mxF1.kameraIndex = 0; positioniereLara();
    var helmVerf = Boolean(mxF1.helmGruppe && mxF1.helmGruppe.visible);
    mxF1.kameraIndex = 2; positioniereLara();
    var helmAus = Boolean(EEP.laraComp && EEP.laraComp.headGroup && !EEP.laraComp.headGroup.visible);
    steigeAusMexikoF1Aus();
    var lp = EEP.laraComp ? EEP.laraComp.el.object3D.position : { x: 0, z: 0 };
    var laraOk = helmVerf && helmAus && me.istImGebiet(lp.x, lp.z) && Boolean(window.EEP.autos && window.EEP.autos.length === 2);

    function zeigeSzene() {
      koppleItalienWechsler();
      starteNeuesRennen(false);
      steigeInMexikoF1Ein();
      mxF1.kameraIndex = 0;
      positioniereLara();
      aktualisiereKamera(mxF1.autos[0]);
      aktualisiereHUD(mxF1.autos[0]);
    }
    zeigeSzene();
    setTimeout(zeigeSzene, 400);
    setTimeout(zeigeSzene, 900);

    var res = { weltOk: weltOk, f10TeamsOk: f10TeamsOk, maxKmh: maxKmh, teams: feld.length, laraOk: laraOk };
    console.log('MEXIKO_F1_TEST_RESULT:' + JSON.stringify(res));
    if (weltOk && f10TeamsOk && laraOk) console.log('MEXIKO_F1_TEST_OK');
  }

  EEP.mexikoF1UI = {
    init: function () {
      if (mxF1.initialisiert || !EEP.mexikoF1Physik || !EEP.mexikoErweiterung) return;
      var sceneEl = document.querySelector('a-scene');
      if (!sceneEl) return;
      mxF1.initialisiert = true;
      EEP.mexikoErweiterung.initialisiere();

      var ent = document.getElementById('mexiko-f1-welt') || document.createElement('a-entity');
      ent.id = 'mexiko-f1-welt';
      if (!ent.parentElement) sceneEl.appendChild(ent);

      var grp = new THREE.Group();
      baueStartbruecke(grp, EEP.mexikoErweiterung);
      starteNeuesRennen(false);
      mxF1.autoMeshes = mxF1.autos.map(function (a) {
        var am = baueF1WagenMesh(a);
        grp.add(am.gruppe);
        return am;
      });
      ent.setObject3D('mesh', grp);

      baueHUD();
      initialisiereEingaben();
      if (typeof window !== 'undefined' && window.location && window.location.search && window.location.search.indexOf('mexikof1test=1') !== -1) {
        setTimeout(starteMexikoF1Selbsttest, 1350);
      }
    },

    tick: function (timeMs, deltaSec) {
      if (!mxF1.initialisiert) this.init();
      if (!mxF1.autos.length || !EEP.mexikoF1Physik || !EEP.mexikoErweiterung) return;
      bindeLaraTickWrapper();

      var phy = EEP.mexikoF1Physik, me = EEP.mexikoErweiterung;
      if (mxF1.ampel) {
        phy.aktualisiereStartampel(mxF1.ampel, deltaSec);
        for (var l = 0; l < mxF1.ampelLichter.length; l++) {
          var an = (mxF1.ampel.phase === 'ampel' && l < mxF1.ampel.roteLichter);
          mxF1.ampelLichter[l].color.setHex(an ? 0xef4444 : 0x1e293b);
        }
      }

      var sp = mxF1.autos[0];
      var aktInp = (window.EEP.aktiveKamera === 14) ? mxF1.eingabe : {};
      phy.schrittSpieler(sp, aktInp, deltaSec, me, mxF1.autos, mxF1.ampel);
      if (window.EEP.aktiveKamera === 14 || mxF1.hudWarAktiv) {
        for (var k = 1; k < mxF1.autos.length; k++) phy.schrittKI(mxF1.autos[k], mxF1.autos, deltaSec, me, mxF1.ampel);
      }
      phy.berechnePlatzierungen(mxF1.autos, me.laenge);

      for (var i = 0; i < mxF1.autos.length; i++) {
        var a = mxF1.autos[i], am = mxF1.autoMeshes[i];
        am.gruppe.position.set(a.x, a.y, a.z);
        am.gruppe.rotation.set(a.pitch || 0, a.yaw, 0, 'YXZ');
        for (var r = 0; r < am.raeder.length; r++) am.raeder[r].rotation.x = -a.radDrehung;
        am.klappe.rotation.x = a.fluegelOffen ? -0.55 : 0;
        am.regen.visible = Boolean(a.regenLeuchte);
      }

      positioniereLara();
      aktualisiereKamera(sp);
      aktualisiereHUD(sp);
      aktualisiereSound(sp);
      void timeMs;
    }
  };

  function koppleAnSzene() {
    if (typeof AFRAME === 'undefined' || !AFRAME.components) return;
    var sd = AFRAME.components['ki-steuerung'];
    if (sd && sd.Component && !sd.Component.prototype._mexikoF1Gekoppelt) {
      var proto = sd.Component.prototype, orig = proto.tick;
      proto._mexikoF1Gekoppelt = true;
      proto.tick = function (time, dt) {
        if (orig) orig.call(this, time, dt);
        EEP.mexikoF1UI.tick(time || 0, dt ? Math.min(dt / 1000, 0.08) : 0.016);
      };
    }
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    EEP.mexikoF1UI.init(); koppleAnSzene();
  } else {
    document.addEventListener('DOMContentLoaded', function () { EEP.mexikoF1UI.init(); koppleAnSzene(); });
  }
})();
