/* ============================================================================
 * js/core/stuntflug-ui.js – 4 SimplePlane-Flieger (Start: Wasserflugzeug),
 * Lara mit Pilotenhelm im Cockpit (Modus 11), Rauchspur, HUD & Ring-Sound
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.stuntflugUI = '1.0.0';

  var KAMERA_MODI = ['verfolger', 'cockpit', 'kino'];

  var spState = {
    initialisiert: false,
    flieger: null,
    rootGruppe: null,
    modellGruppen: {},
    propeller: [],
    nachbrenner: null,
    rauchPartikel: [],
    rauchIdx: 0,
    rauchTimer: 0,
    kameraIndex: 0,
    spHelm: null,
    hudEl: null,
    bannerEl: null,
    hudRefs: {},
    bannerText: '',
    bannerTimer: 0,
    eingabe: { schubHoch: false, schubRunter: false, hoch: false, runter: false, links: false, rechts: false, ruderLinks: false, ruderRechts: false, boost: false },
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

  // --------------------------------------------------------------------------
  // 1. 4 wählbare 3D-Baukasten-Flieger (lokale Nase zeigt nach -Z, 100 % waffenfrei)
  // --------------------------------------------------------------------------
  function baueFliegerModelle() {
    var root = new THREE.Group();
    spState.propeller = [];
    spState.modellGruppen = {};

    function propAnbauen(parent, zPos, mat) {
      var prop = new THREE.Group();
      prop.position.set(0, 0.05, zPos);
      addM(prop, new THREE.BoxGeometry(1.45, 0.10, 0.06), mat, 0, 0, 0);
      addM(prop, new THREE.BoxGeometry(0.10, 1.45, 0.06), mat, 0, 0, 0);
      parent.add(prop);
      spState.propeller.push(prop);
    }

    var mDunkel = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });
    var mGlas = new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.55, roughness: 0.1 });

    // 1) WASSERFLUGZEUG (Türkis / Gelb mit zwei Schwimmern – Startflieger!)
    var wf = new THREE.Group();
    var mW1 = new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.35, metalness: 0.3 });
    var mW2 = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
    addM(wf, new THREE.BoxGeometry(0.85, 0.65, 3.8), mW1, 0, 0.05, 0).castShadow = true;
    addM(wf, new THREE.BoxGeometry(5.6, 0.12, 1.15), mW1, 0, 0.48, -0.1).castShadow = true;
    addM(wf, new THREE.BoxGeometry(1.9, 0.09, 0.65), mW2, 0, 0.15, 1.7);
    addM(wf, new THREE.BoxGeometry(0.10, 0.85, 0.7), mW2, 0, 0.55, 1.7);
    addM(wf, new THREE.BoxGeometry(0.75, 0.35, 0.9), mGlas, 0, 0.42, -0.45);
    // Zwei Schwimmer (Pontoons)
    for (var sw = -1; sw <= 1; sw += 2) {
      addM(wf, new THREE.BoxGeometry(0.36, 0.30, 3.2), mW2, sw * 0.72, -0.68, -0.1).castShadow = true;
      addM(wf, new THREE.BoxGeometry(0.08, 0.52, 0.12), mDunkel, sw * 0.62, -0.36, -0.75);
      addM(wf, new THREE.BoxGeometry(0.08, 0.52, 0.12), mDunkel, sw * 0.62, -0.36, 0.65);
    }
    propAnbauen(wf, -1.98, mDunkel);
    root.add(wf); spState.modellGruppen.wasserflugzeug = wf;

    // 2) STUNT-PROPELLER (Gelb / Blau)
    var sp = new THREE.Group();
    var mS1 = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 });
    var mS2 = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35 });
    addM(sp, new THREE.BoxGeometry(0.78, 0.62, 3.6), mS1, 0, 0, 0).castShadow = true;
    addM(sp, new THREE.BoxGeometry(5.2, 0.10, 1.05), mS2, 0, 0.05, -0.2).castShadow = true;
    addM(sp, new THREE.BoxGeometry(4.4, 0.09, 0.85), mS1, 0, 0.72, -0.2);
    addM(sp, new THREE.BoxGeometry(1.8, 0.08, 0.55), mS2, 0, 0.12, 1.65);
    addM(sp, new THREE.BoxGeometry(0.10, 0.85, 0.65), mS1, 0, 0.52, 1.65);
    propAnbauen(sp, -1.88, mDunkel);
    sp.visible = false;
    root.add(sp); spState.modellGruppen.stuntprop = sp;

    // 3) TURBO-JET (Rot / Weiß mit Nachbrenner)
    var tj = new THREE.Group();
    var mJ1 = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.25, metalness: 0.5 });
    var mJ2 = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
    addM(tj, new THREE.ConeGeometry(0.45, 1.5, 10), mJ2, 0, 0.02, -1.9, -Math.PI * 0.5, 0, 0);
    addM(tj, new THREE.BoxGeometry(0.88, 0.52, 3.2), mJ1, 0, 0.02, 0.35).castShadow = true;
    addM(tj, new THREE.BoxGeometry(4.8, 0.09, 1.45), mJ1, 0, -0.02, 0.45, 0, 0, 0).castShadow = true;
    addM(tj, new THREE.BoxGeometry(0.08, 0.95, 0.85), mJ2, -0.45, 0.55, 1.5, 0, 0, 0.18);
    addM(tj, new THREE.BoxGeometry(0.08, 0.95, 0.85), mJ2, 0.45, 0.55, 1.5, 0, 0, -0.18);
    addM(tj, new THREE.BoxGeometry(0.55, 0.32, 1.1), mGlas, 0, 0.36, -0.55);
    var nach = addM(tj, new THREE.ConeGeometry(0.28, 1.1, 8), new THREE.MeshBasicMaterial({ color: 0xf97316 }), 0, 0.02, 2.45, Math.PI * 0.5, 0, 0);
    nach.visible = false;
    spState.nachbrenner = nach;
    tj.visible = false;
    root.add(tj); spState.modellGruppen.turbojet = tj;

    // 4) MEGA-SEGLER (Grün / Weiß mit großer Spannweite)
    var ms = new THREE.Group();
    var mM1 = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.4 });
    var mM2 = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    addM(ms, new THREE.BoxGeometry(0.55, 0.48, 3.9), mM2, 0, 0, 0).castShadow = true;
    addM(ms, new THREE.BoxGeometry(8.2, 0.08, 0.85), mM1, 0, 0.25, -0.1).castShadow = true;
    addM(ms, new THREE.BoxGeometry(2.2, 0.07, 0.45), mM1, 0, 0.22, 1.8);
    addM(ms, new THREE.BoxGeometry(0.08, 0.72, 0.55), mM1, 0, 0.48, 1.8);
    propAnbauen(ms, -2.02, mDunkel);
    ms.visible = false;
    root.add(ms); spState.modellGruppen.megasegler = ms;

    return root;
  }

  function baueRauchSpur(sceneGroup) {
    spState.rauchPartikel = [];
    var geo = new THREE.SphereGeometry(0.32, 6, 5);
    for (var i = 0; i < 20; i++) {
      var mat = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xe0f2fe : 0xfef08a, transparent: true, opacity: 0.0 });
      var m = new THREE.Mesh(geo, mat);
      m.visible = false;
      sceneGroup.add(m);
      spState.rauchPartikel.push({ mesh: m, mat: mat, alter: 99 });
    }
  }

  // --------------------------------------------------------------------------
  // 2. Lara mit Pilotenhelm im Cockpit (Modus 11)
  // --------------------------------------------------------------------------
  function stellePilotenHelmSicher() {
    var lara = window.EEP.laraComp;
    if (!lara || !lara.headGroup || spState.spHelm) return spState.spHelm;
    var h = new THREE.Group();
    addM(h, new THREE.SphereGeometry(0.22, 12, 10), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 }), 0, 0.04, 0);
    addM(h, new THREE.BoxGeometry(0.30, 0.11, 0.18), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.8 }), 0, 0.06, -0.14);
    addM(h, new THREE.BoxGeometry(0.08, 0.04, 0.28), new THREE.MeshStandardMaterial({ color: 0xfacc15 }), 0, 0.23, 0);
    h.visible = false;
    lara.headGroup.add(h);
    spState.spHelm = h;
    return h;
  }

  function positioniereLaraImFlieger() {
    var lara = window.EEP.laraComp, fl = spState.flieger;
    if (!lara || !fl) return;
    var helm = stellePilotenHelmSicher();
    var cockpit = (KAMERA_MODI[spState.kameraIndex] === 'cockpit');

    if (window.EEP.aktiveKamera === 11) {
      if (lara.simKoerper) lara.simKoerper.entfernt = true;
      var sx = fl.x - Math.sin(fl.yaw) * -0.15;
      var sz = fl.z - Math.cos(fl.yaw) * -0.15;
      lara.el.object3D.position.set(sx, fl.y - 0.18, sz);
      lara.el.object3D.rotation.set(fl.pitch, fl.yaw, fl.roll, 'YXZ');
      if (lara.pelvisGroup) { lara.pelvisGroup.position.y = 0.56; lara.pelvisGroup.rotation.set(0, 0, 0); }
      if (lara.torsoGroup) { lara.torsoGroup.visible = !cockpit; lara.torsoGroup.rotation.set(0, 0, 0); }
      if (lara.headGroup) { lara.headGroup.visible = !cockpit; lara.headGroup.rotation.y = 0; }
      if (helm) helm.visible = !cockpit;
      if (lara.armL && lara.armL.shoulder) lara.armL.shoulder.rotation.set(0.95, 0, 0.12);
      if (lara.armR && lara.armR.shoulder) lara.armR.shoulder.rotation.set(0.95, 0, -0.12);
    } else {
      if (helm) helm.visible = false;
      var inAnderem = [2, 3, 5, 6, 8, 10, 12, 13].indexOf(window.EEP.aktiveKamera) !== -1;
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
    if (!lara || typeof lara.tick !== 'function' || lara.tick._spWrapped) return false;
    var prevTick = lara.tick.bind(lara);
    var wrapped = function (time, dt) {
      if (window.EEP.aktiveKamera === 11) { positioniereLaraImFlieger(); return; }
      return prevTick(time, dt);
    };
    wrapped._spWrapped = true;
    lara.tick = wrapped;
    return true;
  }

  // --------------------------------------------------------------------------
  // 3. Einstieg, Ausstieg & Reset
  // --------------------------------------------------------------------------
  function setzeUntereLeisten(sichtbar) {
    ['eep-vorland-korb-hud', 'eep-schneewelt-hud', 'eep-pyramiden-hud'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.style.display = sichtbar ? '' : 'none';
    });
  }

  function steigeInFliegerEin() {
    var stEl = document.querySelector('[ki-steuerung]');
    var st = stEl && stEl.components && stEl.components['ki-steuerung'];
    if (st && typeof st.setzeKamera === 'function') st.setzeKamera(11);
    else window.EEP.aktiveKamera = 11;
    var cockpit = document.getElementById('eep-cockpit');
    if (cockpit) cockpit.classList.add('auto-modus-oben');
    setzeUntereLeisten(false);
    document.querySelectorAll('.eep-cam-btn').forEach(function (b) {
      b.classList.toggle('active', Number(b.dataset.cam) === 11);
    });
    if (spState.hudEl) spState.hudEl.style.display = 'flex';
    positioniereLaraImFlieger();
  }

  function steigeAusFliegerAus() {
    var lara = window.EEP.laraComp, fl = spState.flieger, sp = EEP.simpleplanes;
    if (spState.spHelm) spState.spHelm.visible = false;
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
    var ax = -236.0, ay = 0.35, az = 210.0, ayaw = -90;
    if (fl && sp && sp.findeInselBei(fl.x, fl.z)) {
      ax = fl.x + Math.cos(fl.yaw) * 3.0;
      az = fl.z - Math.sin(fl.yaw) * 3.0;
      ay = sp.getTerrainHeight(ax, az);
      ayaw = (fl.yaw * 180) / Math.PI;
    }
    if (sp) sp.zustand._behaltePos = true;
    if (lara) lara.teleportiereZu(ax, ay, az, ayaw);
    if (spState.hudEl) spState.hudEl.style.display = 'none';
    if (spState.bannerEl) spState.bannerEl.style.display = 'none';
    setzeUntereLeisten(true);

    if (EEP.simpleplanesUI && EEP.simpleplanesUI.bindeKamera1Erhalt) EEP.simpleplanesUI.bindeKamera1Erhalt();
    var stEl = document.querySelector('[ki-steuerung]');
    var st = stEl && stEl.components && stEl.components['ki-steuerung'];
    if (st && typeof st.setzeKamera === 'function') st.setzeKamera(1);
    else window.EEP.aktiveKamera = 1;
    if (lara) lara.teleportiereZu(ax, ay, az, ayaw);
  }

  function resetFlug() {
    if (!EEP.stuntflugPhysik || !EEP.simpleplanes) return;
    var aktTyp = spState.flieger ? spState.flieger.typ : 'wasserflugzeug';
    spState.flieger = EEP.stuntflugPhysik.erzeugeFlieger(aktTyp);
    EEP.simpleplanes.resetRinge();
    spState.bannerText = '🌊 BEREIT AUF WRIGHT AIRPORT! (W = Schub)';
    spState.bannerTimer = 2.8;
  }

  // --------------------------------------------------------------------------
  // 4. WebAudio-Sound & Ring-Klang
  // --------------------------------------------------------------------------
  function entsperreAudio() {
    var au = spState.audio;
    if (au.bereit) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      au.ctx = new AC();
      au.osc = au.ctx.createOscillator();
      au.osc.type = 'sawtooth';
      var filt = au.ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 420;
      au.gain = au.ctx.createGain(); au.gain.gain.value = 0;
      au.osc.connect(filt); filt.connect(au.gain); au.gain.connect(au.ctx.destination);
      au.osc.start(); au.bereit = true;
    } catch (e) {}
  }

  function spieleRingKlang(alleFertig) {
    if (window.EEP.soundAktiv === false) return;
    entsperreAudio();
    var au = spState.audio;
    if (!au.bereit || !au.ctx) return;
    try {
      var o = au.ctx.createOscillator(), gNode = au.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(alleFertig ? 659 : 523, au.ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(alleFertig ? 1046 : 784, au.ctx.currentTime + 0.22);
      gNode.gain.setValueAtTime(0.12, au.ctx.currentTime);
      gNode.gain.exponentialRampToValueAtTime(0.001, au.ctx.currentTime + 0.32);
      o.connect(gNode); gNode.connect(au.ctx.destination);
      o.start(); o.stop(au.ctx.currentTime + 0.34);
    } catch (e) {}
  }

  function aktualisiereSound(fl) {
    var au = spState.audio;
    if (!au.bereit || !au.ctx) return;
    var an = (window.EEP.aktiveKamera === 11) && (window.EEP.soundAktiv !== false) && fl;
    if (!an) { au.gain.gain.setTargetAtTime(0, au.ctx.currentTime, 0.05); return; }
    if (au.ctx.state === 'suspended') au.ctx.resume();
    var freq = 48 + fl.schub * 95 + (fl.boostAktiv ? 45 : 0);
    au.osc.frequency.setTargetAtTime(freq, au.ctx.currentTime, 0.05);
    au.gain.gain.setTargetAtTime(0.025 + fl.schub * 0.04, au.ctx.currentTime, 0.05);
  }

  // --------------------------------------------------------------------------
  // 5. SimplePlanes HUD, Knopf [-] & Capture-Tastenlistener
  // --------------------------------------------------------------------------
  function baueHUD() {
    if (document.getElementById('eep-sp-hud')) return;
    var hud = document.createElement('div');
    hud.id = 'eep-sp-hud';
    hud.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:9998;display:none;gap:10px;align-items:center;background:rgba(15,23,42,0.92);border:1px solid #38bdf8;border-radius:14px;padding:9px 14px;color:#f8fafc;font-family:sans-serif;font-size:12px;box-shadow:0 8px 24px rgba(0,0,0,0.6);max-width:96vw;flex-wrap:wrap;justify-content:center;';
    hud.innerHTML =
      '<div style="display:flex;align-items:center;gap:9px;">' +
        '<span id="sp-typ" style="font-weight:900;color:#38bdf8;">🌊 Wasserflugzeug</span>' +
        '<span style="font-size:18px;font-weight:900;"><span id="sp-kmh">0</span> <small style="color:#94a3b8;">km/h</small></span>' +
        '<span>Höhe <b id="sp-alt">1</b>m</span>' +
        '<span>Schub <b id="sp-schub">0%</b></span>' +
        '<span>Boost <b id="sp-boost">100%</b></span>' +
        '<span id="sp-ringe" style="background:#1e293b;padding:4px 8px;border-radius:6px;border:1px solid #facc15;color:#fef08a;font-weight:bold;">⭕ 0/10</span>' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:4px;border-left:1px solid #334155;padding-left:8px;">' +
        '<button id="sp-m-wf" class="eep-btn" style="padding:3px 7px;background:#0891b2;color:#fff;border:none;border-radius:5px;cursor:pointer;">🌊 Wasser</button>' +
        '<button id="sp-m-prop" class="eep-btn" style="padding:3px 7px;background:#ca8a04;color:#fff;border:none;border-radius:5px;cursor:pointer;">🛩️ Prop</button>' +
        '<button id="sp-m-jet" class="eep-btn" style="padding:3px 7px;background:#dc2626;color:#fff;border:none;border-radius:5px;cursor:pointer;">🚀 Jet</button>' +
        '<button id="sp-m-seg" class="eep-btn" style="padding:3px 7px;background:#16a34a;color:#fff;border:none;border-radius:5px;cursor:pointer;">🦅 Segler</button>' +
        '<button id="sp-btn-rauch" class="eep-btn" style="padding:4px 7px;background:#1e293b;color:#e2e8f0;border:1px solid #475569;border-radius:6px;cursor:pointer;">[K] Rauch</button>' +
        '<button id="sp-btn-cam" class="eep-btn" style="padding:4px 7px;background:#1e293b;color:#e2e8f0;border:1px solid #475569;border-radius:6px;cursor:pointer;">[C] Verfolger</button>' +
        '<button id="sp-btn-reset" class="eep-btn" style="padding:4px 7px;background:#0f766e;color:#fff;border:none;border-radius:6px;cursor:pointer;">[R] Neu</button>' +
        '<button id="sp-btn-exit" class="eep-btn" style="padding:4px 8px;background:#ea580c;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:bold;">Aussteigen [Enter]</button>' +
      '</div>';
    document.body.appendChild(hud);
    spState.hudEl = hud;

    var banner = document.createElement('div');
    banner.id = 'eep-sp-banner';
    banner.style.cssText = 'position:fixed;top:148px;left:50%;transform:translateX(-50%);z-index:9998;display:none;background:rgba(15,23,42,0.92);border:2px solid #38bdf8;border-radius:12px;padding:7px 16px;color:#fff;font-family:sans-serif;font-size:17px;font-weight:900;';
    document.body.appendChild(banner);
    spState.bannerEl = banner;

    ['typ', 'kmh', 'alt', 'schub', 'boost', 'ringe'].forEach(function (k) { spState.hudRefs[k] = document.getElementById('sp-' + k); });

    document.getElementById('sp-m-wf').onclick = function () { EEP.stuntflugPhysik.wechsleTyp(spState.flieger, 'wasserflugzeug'); };
    document.getElementById('sp-m-prop').onclick = function () { EEP.stuntflugPhysik.wechsleTyp(spState.flieger, 'stuntprop'); };
    document.getElementById('sp-m-jet').onclick = function () { EEP.stuntflugPhysik.wechsleTyp(spState.flieger, 'turbojet'); };
    document.getElementById('sp-m-seg').onclick = function () { EEP.stuntflugPhysik.wechsleTyp(spState.flieger, 'megasegler'); };
    document.getElementById('sp-btn-rauch').onclick = function () { if (spState.flieger) spState.flieger.rauchAktiv = !spState.flieger.rauchAktiv; };
    document.getElementById('sp-btn-cam').onclick = function () { spState.kameraIndex = (spState.kameraIndex + 1) % KAMERA_MODI.length; };
    document.getElementById('sp-btn-reset').onclick = resetFlug;
    document.getElementById('sp-btn-exit').onclick = steigeAusFliegerAus;
  }

  function erstelleSPKnopf() {
    var row = document.querySelector('#eep-cockpit .eep-btn-row');
    if (row && !document.getElementById('btn-sp-cockpit')) {
      var btn = document.createElement('button');
      btn.id = 'btn-sp-cockpit'; btn.className = 'eep-btn eep-cam-btn';
      btn.setAttribute('data-cam', '11'); btn.innerText = '✈️ SimplePlane [-]';
      btn.onclick = function (ev) { ev.stopPropagation(); entsperreAudio(); steigeInFliegerEin(); };
      row.appendChild(btn);
      return true;
    }
    return Boolean(document.getElementById('btn-sp-cockpit'));
  }

  function initialisiereEingaben() {
    var timer = setInterval(function () { if (erstelleSPKnopf()) clearInterval(timer); }, 350);
    setTimeout(function () { clearInterval(timer); }, 15000);

    window.addEventListener('keydown', function (e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      var k = e.key.toLowerCase();
      if (e.key === '-' || e.key === '_') {
        entsperreAudio(); steigeInFliegerEin(); e.preventDefault(); e.stopImmediatePropagation(); return;
      }
      if (e.key === 'Enter' && window.EEP.aktiveKamera === 11) {
        steigeAusFliegerAus(); e.preventDefault(); e.stopImmediatePropagation(); return;
      }
      if (window.EEP.aktiveKamera !== 11) return;
      entsperreAudio();
      if (k === 'w') spState.eingabe.schubHoch = true;
      else if (k === 's') spState.eingabe.schubRunter = true;
      else if (e.key === 'ArrowUp') spState.eingabe.hoch = true;
      else if (e.key === 'ArrowDown') spState.eingabe.runter = true;
      else if (e.key === 'ArrowLeft' || k === 'a') spState.eingabe.links = true;
      else if (e.key === 'ArrowRight' || k === 'd') spState.eingabe.rechts = true;
      else if (k === 'q') spState.eingabe.ruderLinks = true;
      else if (k === 'e') spState.eingabe.ruderRechts = true;
      else if (e.key === 'Shift') { spState.eingabe.boost = true; e.stopImmediatePropagation(); }
      else if (!e.repeat && k === 'k' && spState.flieger) spState.flieger.rauchAktiv = !spState.flieger.rauchAktiv;
      else if (!e.repeat && k === 't' && spState.flieger && EEP.stuntflugPhysik) EEP.stuntflugPhysik.wechsleTyp(spState.flieger);
      else if (!e.repeat && k === 'c') spState.kameraIndex = (spState.kameraIndex + 1) % KAMERA_MODI.length;
      else if (!e.repeat && k === 'r') resetFlug();
    }, true);

    window.addEventListener('keyup', function (e) {
      var k = e.key.toLowerCase();
      if (k === 'w') spState.eingabe.schubHoch = false;
      else if (k === 's') spState.eingabe.schubRunter = false;
      else if (e.key === 'ArrowUp') spState.eingabe.hoch = false;
      else if (e.key === 'ArrowDown') spState.eingabe.runter = false;
      else if (e.key === 'ArrowLeft' || k === 'a') spState.eingabe.links = false;
      else if (e.key === 'ArrowRight' || k === 'd') spState.eingabe.rechts = false;
      else if (k === 'q') spState.eingabe.ruderLinks = false;
      else if (k === 'e') spState.eingabe.ruderRechts = false;
      else if (e.key === 'Shift') spState.eingabe.boost = false;
    }, true);
  }

  // --------------------------------------------------------------------------
  // 6. Kamera, HUD-Update & Selbsttest-Anbindung (?simpleplanestest=1)
  // --------------------------------------------------------------------------
  function aktualisiereKamera(fl) {
    if (window.EEP.aktiveKamera !== 11 || !fl) return;
    var rig = document.querySelector('#kamera-rig');
    if (!rig || !rig.object3D) return;
    var modus = KAMERA_MODI[spState.kameraIndex];
    var fwdX = -Math.sin(fl.yaw) * Math.cos(fl.pitch);
    var fwdY = Math.sin(fl.pitch);
    var fwdZ = -Math.cos(fl.yaw) * Math.cos(fl.pitch);
    if (modus === 'cockpit') {
      rig.object3D.position.set(fl.x + fwdX * 0.2, fl.y + 0.72 + fwdY * 0.2, fl.z + fwdZ * 0.2);
      rig.object3D.rotation.set(fl.pitch - 0.04, fl.yaw, fl.roll * 0.5, 'YXZ');
    } else if (modus === 'kino') {
      rig.object3D.position.set(fl.x - fwdX * 11.0 + 4.0, Math.max(1.8, fl.y + 3.2), fl.z - fwdZ * 11.0);
      rig.object3D.rotation.set(-0.18, fl.yaw - 0.22, 0, 'YXZ');
    } else {
      rig.object3D.position.set(fl.x - fwdX * 7.8, Math.max(1.6, fl.y + 2.4 - fwdY * 2.5), fl.z - fwdZ * 7.8);
      rig.object3D.rotation.set(-0.20 + fl.pitch * 0.4, fl.yaw, 0, 'YXZ');
    }
  }

  function aktualisiereHUD(fl) {
    if (!spState.hudEl) return;
    var aktiv = (window.EEP.aktiveKamera === 11);
    spState.hudEl.style.display = aktiv ? 'flex' : 'none';
    var cockpit = document.getElementById('eep-cockpit');
    if (aktiv) {
      spState.hudWarAktiv = true;
      if (cockpit) cockpit.classList.add('auto-modus-oben');
      setzeUntereLeisten(false);
    } else {
      if (spState.bannerEl) spState.bannerEl.style.display = 'none';
      if (spState.hudWarAktiv) {
        spState.hudWarAktiv = false;
        if (cockpit && window.EEP.aktiveKamera !== 8 && window.EEP.aktiveKamera !== 10 && window.EEP.aktiveKamera !== 12 && window.EEP.aktiveKamera !== 13) cockpit.classList.remove('auto-modus-oben');
      }
      return;
    }
    if (!fl || !EEP.stuntflugPhysik || !EEP.simpleplanes) return;
    var r = spState.hudRefs, prof = EEP.stuntflugPhysik.holeProfil(fl.typ), rz = EEP.simpleplanes.ringZustand;
    r.typ.textContent = (fl.typ === 'wasserflugzeug' ? '🌊 ' : (fl.typ === 'turbojet' ? '🚀 ' : '🛩️ ')) + prof.name;
    r.kmh.textContent = fl.kmh;
    r.alt.textContent = Math.max(0, Math.round(fl.y - 0.8));
    r.schub.textContent = Math.round(fl.schub * 100) + '%';
    r.boost.textContent = Math.round(fl.boostEnergie) + '%';
    r.ringe.textContent = '⭕ ' + rz.getroffenAnzahl + '/10' + (rz.timerAktiv ? ' (' + rz.zeitSek.toFixed(1) + 's)' : '');
    var camBtn = document.getElementById('sp-btn-cam');
    if (camBtn) camBtn.textContent = '[C] ' + KAMERA_MODI[spState.kameraIndex];

    if (spState.bannerEl) {
      var msg = spState.bannerTimer > 0 ? spState.bannerText : '';
      if (fl.katapultAktiv) msg = '🚀 KATAPULT-START!';
      else if (fl.fangseilAktiv) msg = '⚓ FANGSEIL-LANDUNG!';
      else if (fl.aufWasser) msg = '🌊 WASSERLANDUNG!';
      else if (rz.abgeschlossen) msg = '🏆 ALLE 10 RINGE IN ' + rz.abschlussZeitSek.toFixed(1) + 's!';
      spState.bannerEl.style.display = msg ? 'block' : 'none';
      if (msg) spState.bannerEl.textContent = msg;
    }
  }

  function starteLaraSelbsttest() {
    if (!EEP.simpleplanes || !EEP.stuntflugPhysik) return;
    steigeInFliegerEin();
    spState.kameraIndex = 0; positioniereLaraImFlieger();
    var helmVerf = Boolean(spState.spHelm && spState.spHelm.visible);
    spState.kameraIndex = 1; positioniereLaraImFlieger();
    var helmCockpitAus = Boolean(EEP.laraComp && EEP.laraComp.headGroup && !EEP.laraComp.headGroup.visible);
    steigeAusFliegerAus();
    var lp = EEP.laraComp ? EEP.laraComp.el.object3D.position : { x: 0, z: 0 };
    var ausstiegOk = (lp.x >= -325 && lp.x <= -35) && Boolean(window.EEP.autos && window.EEP.autos.length === 2);

    function zeigeScreenshot() {
      erstelleSPKnopf();
      resetFlug();
      steigeInFliegerEin();
      spState.kameraIndex = 0;
      positioniereLaraImFlieger();
      aktualisiereKamera(spState.flieger);
      aktualisiereHUD(spState.flieger);
    }
    zeigeScreenshot();
    setTimeout(zeigeScreenshot, 400);
    setTimeout(zeigeScreenshot, 900);
    console.log('SIMPLEPLANES_LARA_TEST:' + JSON.stringify({ helmVerf: helmVerf, helmCockpitAus: helmCockpitAus, ausstiegOk: ausstiegOk }));
    if (helmVerf && helmCockpitAus && ausstiegOk) console.log('SIMPLEPLANES_LARA_OK');
  }

  EEP.stuntflugUI = {
    getFliegerPos: function () { return spState.flieger || { x: -999, z: -999 }; },
    init: function () {
      if (spState.initialisiert || !EEP.stuntflugPhysik) return;
      var sceneEl = document.querySelector('a-scene');
      if (!sceneEl) return;
      spState.initialisiert = true;

      spState.flieger = EEP.stuntflugPhysik.erzeugeFlieger('wasserflugzeug');
      var ent = document.getElementById('simpleplanes-flieger') || document.createElement('a-entity');
      ent.id = 'simpleplanes-flieger';
      if (!ent.parentElement) sceneEl.appendChild(ent);

      var wrapper = new THREE.Group();
      spState.rootGruppe = baueFliegerModelle();
      wrapper.add(spState.rootGruppe);
      baueRauchSpur(wrapper);
      ent.setObject3D('mesh', wrapper);

      baueHUD();
      initialisiereEingaben();
      if (typeof window !== 'undefined' && window.location && window.location.search && window.location.search.indexOf('simpleplanestest=1') !== -1) {
        setTimeout(starteLaraSelbsttest, 1350);
      }
    },

    tick: function (timeMs, deltaSec) {
      if (!spState.initialisiert) this.init();
      if (!spState.flieger || !EEP.stuntflugPhysik || !EEP.simpleplanes) return;
      bindeLaraTickWrapper();

      var fl = spState.flieger;
      var aktInp = (window.EEP.aktiveKamera === 11) ? spState.eingabe : {};
      var ring = EEP.stuntflugPhysik.schritt(fl, aktInp, deltaSec, EEP.simpleplanes);
      if (ring) {
        var fertig = EEP.simpleplanes.ringZustand.abgeschlossen;
        spState.bannerText = fertig ? ('🏆 ALLE 10 RINGE!') : ('⭕ RING ' + EEP.simpleplanes.ringZustand.getroffenAnzahl + '/10!');
        spState.bannerTimer = 2.4;
        spieleRingKlang(fertig);
      }
      if (spState.bannerTimer > 0) spState.bannerTimer = Math.max(0, spState.bannerTimer - deltaSec);

      // 3D-Flugzeug synchronisieren & aktives Modell umschalten
      spState.rootGruppe.position.set(fl.x, fl.y, fl.z);
      spState.rootGruppe.rotation.set(fl.pitch, fl.yaw, fl.roll, 'YXZ');
      Object.keys(spState.modellGruppen).forEach(function (key) {
        spState.modellGruppen[key].visible = (key === fl.typ);
      });
      for (var p = 0; p < spState.propeller.length; p++) spState.propeller[p].rotation.z = fl.propDrehung;
      if (spState.nachbrenner) spState.nachbrenner.visible = (fl.typ === 'turbojet' && (fl.boostAktiv || fl.schub > 0.8));

      // Rauchspur-Partikel aktualisieren
      spState.rauchTimer += deltaSec;
      if (fl.rauchAktiv && fl.v > 4.0 && spState.rauchTimer >= 0.08) {
        spState.rauchTimer = 0;
        var rp = spState.rauchPartikel[spState.rauchIdx];
        spState.rauchIdx = (spState.rauchIdx + 1) % spState.rauchPartikel.length;
        rp.mesh.position.set(fl.x + Math.sin(fl.yaw) * 2.0, fl.y, fl.z + Math.cos(fl.yaw) * 2.0);
        rp.mesh.scale.set(1, 1, 1); rp.mesh.visible = true; rp.alter = 0;
      }
      for (var r = 0; r < spState.rauchPartikel.length; r++) {
        var pt = spState.rauchPartikel[r];
        if (!pt.mesh.visible) continue;
        pt.alter += deltaSec;
        pt.mat.opacity = Math.max(0, 0.55 - pt.alter * 0.35);
        pt.mesh.scale.addScalar(deltaSec * 0.9);
        if (pt.alter > 1.5) pt.mesh.visible = false;
      }

      positioniereLaraImFlieger();
      aktualisiereKamera(fl);
      aktualisiereHUD(fl);
      aktualisiereSound(fl);
      void timeMs;
    }
  };

  function koppleAnSzene() {
    if (typeof AFRAME === 'undefined' || !AFRAME.components) return;
    var steuerDef = AFRAME.components['ki-steuerung'];
    if (steuerDef && steuerDef.Component && !steuerDef.Component.prototype._stuntflugGekoppelt) {
      var proto = steuerDef.Component.prototype;
      var origTick = proto.tick;
      proto._stuntflugGekoppelt = true;
      proto.tick = function (time, dt) {
        if (origTick) origTick.call(this, time, dt);
        EEP.stuntflugUI.tick(time || 0, dt ? Math.min(dt / 1000, 0.08) : 0.016);
      };
    }
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    EEP.stuntflugUI.init();
    koppleAnSzene();
  } else {
    document.addEventListener('DOMContentLoaded', function () {
      EEP.stuntflugUI.init();
      koppleAnSzene();
    });
  }
})();
