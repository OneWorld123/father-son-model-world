/* ============================================================================
 * js/core/simpleplanes-ui.js – 3D SimplePlanes-Archipel (Wright Isles,
 * kreuzende USS Tiny, Krakabloa, Yeager, Snowstone, 10 Stunt-Ringe, Musik & Test)
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.simpleplanesUI = '1.0.0';

  var state = {
    initialisiert: false,
    weltGruppe: null,
    ussTinyMesh: null,
    ringMeshes: [],
    rauchPartikel: [],
    ytApiGeladen: false,
    ytBereit: false,
    ytPlayer: null,
    ytSpieltGerade: false
  };

  function addM(parent, geo, mat, x, y, z, rx, ry, rz) {
    var m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    parent.add(m);
    return m;
  }

  function erzeugeDoppelSchild(text, bg, fg, w, h) {
    var c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    var ctx = c.getContext('2d');
    ctx.fillStyle = bg || '#0f172a';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = fg || '#fef08a';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 120);
    ctx.fillStyle = fg || '#ffffff';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66);
    var tex = new THREE.CanvasTexture(c);
    var mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.FrontSide });
    var grp = new THREE.Group();
    var pGeo = new THREE.PlaneGeometry(w || 8, h || 2);
    addM(grp, pGeo, mat, 0, 0, 0.05, 0, 0, 0);
    addM(grp, pGeo, mat, 0, 0, -0.05, 0, Math.PI, 0);
    return grp;
  }

  // --------------------------------------------------------------------------
  // 1. Archipel-Terrain (4 Inseln, außerhalb unter Wasser -1.2 m abgesenkt)
  // --------------------------------------------------------------------------
  function baueArchipelTerrain(sp) {
    var bX = 290, bZ = 230, mx = -180, mz = 230;
    var geo = new THREE.PlaneGeometry(bX, bZ, 80, 64);
    geo.rotateX(-Math.PI / 2);

    var pos = geo.attributes.position, cols = [];
    var cGras = new THREE.Color(0x4d7c0f), cSand = new THREE.Color(0xfde047);
    var cFels = new THREE.Color(0x57534e), cLava = new THREE.Color(0xf97316);
    var cSchnee = new THREE.Color(0xf8fafc), cMeer = new THREE.Color(0x0369a1);

    for (var i = 0; i < pos.count; i++) {
      var wx = pos.getX(i) + mx;
      var wz = pos.getZ(i) + mz;
      var info = sp.findeInselBei(wx, wz);
      if (!info) {
        pos.setY(i, -1.2);
        cols.push(cMeer.r, cMeer.g, cMeer.b);
        continue;
      }
      var wy = sp.getTerrainHeight(wx, wz);
      pos.setY(i, wy);
      var c = cGras;
      if (info.insel.id === 'snowstone' && wy > 1.0) c = cSchnee;
      else if (info.insel.id === 'krakabloa' && wy > 28.0) c = cLava;
      else if (info.insel.id === 'krakabloa' && wy > 3.2) c = cFels;
      else if (info.normDist > 0.90) c = cSand;
      cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    var m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }));
    m.position.set(mx, 0, mz);
    m.receiveShadow = true;
    return m;
  }

  // --------------------------------------------------------------------------
  // 2. Pisten, Wright Isles (Sky Park City & Mega-Rampe), Krakabloa, Yeager & Snowstone
  // --------------------------------------------------------------------------
  function bauePiste(parent, x, y, z, laenge, breite, titel) {
    var mAsph = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    var mLine = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    addM(parent, new THREE.BoxGeometry(laenge, 0.08, breite), mAsph, x, y + 0.06, z).receiveShadow = true;
    for (var s = -laenge * 0.42; s <= laenge * 0.42; s += 6) {
      addM(parent, new THREE.BoxGeometry(3.2, 0.02, 0.45), mLine, x + s, y + 0.11, z);
    }
    var schild = erzeugeDoppelSchild(titel, '#0f172a', '#38bdf8', 9.0, 1.8);
    schild.position.set(x, y + 3.2, z - breite * 0.65);
    parent.add(schild);
  }

  function baueInselnHighlights(parent, sp) {
    // 4 Pisten
    bauePiste(parent, -218, 0.30, 196, 68, 14, 'WRIGHT AIRPORT');
    bauePiste(parent, -106, 0.30, 319, 40, 10, 'BANDIT AIRPORT');
    bauePiste(parent, -285, 0.30, 300, 46, 11, 'YEAGER AIRPORT');
    bauePiste(parent, -205, 3.60, 315, 30, 8,  'SNOWSTONE');

    // Wright Tower & Hangar
    var mBeton = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });
    var mGlas = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.6 });
    var mHangar = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });
    addM(parent, new THREE.BoxGeometry(3.8, 9.5, 3.8), mBeton, -206, 5.0, 178).castShadow = true;
    addM(parent, new THREE.BoxGeometry(5.0, 2.2, 5.0), mGlas, -206, 10.6, 178);
    addM(parent, new THREE.BoxGeometry(11.0, 5.2, 9.0), mHangar, -230, 2.9, 178).castShadow = true;

    // Sky Park City & durchfliegbarer goldener Brückenbogen (-239, 224)
    var stadtCols = [0x64748b, 0x38bdf8, 0xf8fafc, 0x94a3b8, 0x475569];
    var skyPos = [[-250, 12, 224], [-228, 15, 224], [-254, 10, 236], [-234, 11, 240], [-244, 14, 242]];
    for (var hi = 0; hi < skyPos.length; hi++) {
      var hp = skyPos[hi];
      addM(parent, new THREE.BoxGeometry(5.2, hp[1], 5.2), new THREE.MeshStandardMaterial({ color: stadtCols[hi], roughness: 0.6 }), hp[0], hp[1] * 0.5 + 0.3, hp[2]).castShadow = true;
    }
    var mGold = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.5 });
    addM(parent, new THREE.TorusGeometry(9.2, 0.85, 8, 20, Math.PI), mGold, -239, 3.8, 224, 0, -0.35, 0);

    // Mega-Rampe Richtung Osten (-204..-188, z 230..240)
    var mRampe = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.7 });
    var rGeo = new THREE.BoxGeometry(17.0, 0.5, 10.0);
    addM(parent, rGeo, mRampe, -196, 2.65, 235, 0, 0, 0.295).castShadow = true;

    // Krakabloa Fels-Tunnelbogen (-112, 296) + Vulkan-Rauch
    var mFels = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.92 });
    addM(parent, new THREE.TorusGeometry(10.5, 1.9, 8, 18, Math.PI), mFels, -112, 2.5, 296, 0, 0.25, 0).castShadow = true;
    var mRauch = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.45 });
    state.rauchPartikel = [];
    for (var ri = 0; ri < 7; ri++) {
      var rm = addM(parent, new THREE.SphereGeometry(1.1 + (ri % 3) * 0.4, 7, 6), mRauch, -85 + (Math.random() - 0.5) * 2.5, 34.5 + ri * 1.8, 295 + (Math.random() - 0.5) * 2.5);
      state.rauchPartikel.push({ mesh: rm, baseY: 34.0, maxY: 48.0, speed: 1.8 + ri * 0.2 });
    }

    // Yeager Leuchtturm (-264, 282)
    addM(parent, new THREE.CylinderGeometry(1.2, 1.8, 11.0, 12), new THREE.MeshStandardMaterial({ color: 0xf8fafc }), -264, 5.8, 282).castShadow = true;
    addM(parent, new THREE.CylinderGeometry(1.35, 1.55, 3.0, 12), new THREE.MeshStandardMaterial({ color: 0xdc2626 }), -264, 6.2, 282);
    addM(parent, new THREE.SphereGeometry(1.0, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }), -264, 11.8, 282);
    void sp;
  }

  // --------------------------------------------------------------------------
  // 3. Langsam kreuzender Flugzeugträger USS Tiny & 10 leuchtende Stunt-Ringe
  // --------------------------------------------------------------------------
  function baueUssTiny(parent, sp) {
    var grp = new THREE.Group();
    var mRumpf = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 });
    var mDeck = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1 });
    var mGelb = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    var mRot = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    var mInsel = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.6 });

    // Schiffsrumpf & großes 56 x 16 m Flugdeck (Nase lokal -Z)
    addM(grp, new THREE.BoxGeometry(12.5, 2.8, 52.0), mRumpf, 0, 1.5, 0).castShadow = true;
    addM(grp, new THREE.BoxGeometry(16.0, 0.45, 56.0), mDeck, 0, 3.0, 0).receiveShadow = true;
    for (var z = -22; z <= 22; z += 5.5) addM(grp, new THREE.BoxGeometry(0.4, 0.04, 3.0), mGelb, 0, 3.24, z);
    for (var s = 14; s <= 20; s += 3) addM(grp, new THREE.BoxGeometry(11.0, 0.05, 0.25), mRot, 0, 3.25, s);

    // Brücken-Insel rechts (100 % waffenfrei)
    addM(grp, new THREE.BoxGeometry(3.2, 4.5, 9.0), mInsel, 6.2, 5.4, 4.0).castShadow = true;
    addM(grp, new THREE.CylinderGeometry(0.15, 0.2, 3.5, 8), mInsel, 6.2, 9.0, 4.0);
    var uSchild = erzeugeDoppelSchild('USS TINY', '#0f172a', '#fef08a', 7.0, 1.5);
    uSchild.position.set(6.2, 6.2, -1.2);
    grp.add(uSchild);

    grp.position.set(sp.ussTiny.x, 0, sp.ussTiny.z);
    grp.rotation.y = sp.ussTiny.yaw;
    parent.add(grp);
    state.ussTinyMesh = grp;
  }

  function baueStuntRinge(parent, sp) {
    state.ringMeshes = [];
    var ringe = sp.ringZustand.ringe;
    for (var i = 0; i < ringe.length; i++) {
      var rg = ringe[i];
      var mat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.9, roughness: 0.3 });
      var m = addM(parent, new THREE.TorusGeometry(rg.radius, 0.55, 10, 28), mat, rg.x, rg.y, rg.z, 0, rg.yaw, 0);
      state.ringMeshes.push({ mesh: m, mat: mat, data: rg });
    }
  }

  // --------------------------------------------------------------------------
  // 4. YouTube-Fliegermusik (zCTJmXrgsFg) & HUD / Kamera-1-Erhalt
  // --------------------------------------------------------------------------
  function initialisiereMusikPlayer() {
    if (typeof document === 'undefined' || state.ytApiGeladen) return;
    if (typeof window !== 'undefined' && window.location && /(italientest|f1test|simpleplanestest|stuntparktest|rallyetest|mexikof1test)=1/.test(window.location.search || '')) return;
    state.ytApiGeladen = true;

    var wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;left:-200px;bottom:-200px;width:1px;height:1px;opacity:0.01;pointer-events:none;';
    var inner = document.createElement('div');
    inner.id = 'eep-yt-sp-player';
    wrap.appendChild(inner);
    document.body.appendChild(wrap);

    function bauePlayer() {
      if (!window.YT || !window.YT.Player || state.ytPlayer) return;
      state.ytPlayer = new window.YT.Player('eep-yt-sp-player', {
        height: '1', width: '1', videoId: EEP.simpleplanes.konfig.youtubeVideoId,
        playerVars: { autoplay: 0, controls: 0, disablekb: 1, fs: 0, loop: 1, playlist: EEP.simpleplanes.konfig.youtubeVideoId, modestbranding: 1, rel: 0, origin: window.location.origin },
        events: { onReady: function (ev) { state.ytBereit = true; if (ev && ev.target && ev.target.setVolume) ev.target.setVolume(0); } }
      });
    }
    if (window.YT && window.YT.Player) bauePlayer();
    else {
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () { if (typeof prev === 'function') prev(); bauePlayer(); };
      if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
        var tag = document.createElement('script'); tag.src = 'https://www.youtube.com/iframe_api'; tag.async = true; document.head.appendChild(tag);
      }
    }
  }

  function aktualisiereMusik(deltaSec) {
    if (!EEP.simpleplanes) return;
    var p = (window.EEP.aktiveKamera === 11 && EEP.stuntflugUI) ? EEP.stuntflugUI.getFliegerPos()
      : ((window.EEP.aktiveKamera === 12 && EEP.stuntparkUI) ? EEP.stuntparkUI.getBuggyPos()
      : ((window.EEP.aktiveKamera === 8 && EEP.autoComp) ? EEP.autoComp.el.object3D.position
      : ((EEP.laraComp && (window.EEP.aktiveKamera === 1 || window.EEP.aktiveKamera === 4 || window.EEP.aktiveKamera === 9)) ? EEP.laraComp.el.object3D.position : { x: -999, z: -999 })));
    var imGebiet = EEP.simpleplanes.istInGebiet(p.x, p.z) || window.EEP.aktiveKamera === 11 || window.EEP.aktiveKamera === 12;
    var z = EEP.simpleplanes.aktualisiereMusik(deltaSec, imGebiet, window.EEP.soundAktiv !== false);

    if (z.musikSpielt && !state.ytApiGeladen) initialisiereMusikPlayer();
    if (!state.ytBereit || !state.ytPlayer) return;
    if (state.ytPlayer.setVolume) state.ytPlayer.setVolume(Math.round(Math.max(0, Math.min(1, z.musikLautstaerke)) * 100));
    if (z.musikSpielt && !state.ytSpieltGerade) {
      var ct = state.ytPlayer.getCurrentTime ? state.ytPlayer.getCurrentTime() : 0;
      if (Math.abs(ct - z.musikPositionSek) > 1.5 && z.musikPositionSek > 0.2 && state.ytPlayer.seekTo) state.ytPlayer.seekTo(z.musikPositionSek, true);
      if (state.ytPlayer.playVideo) state.ytPlayer.playVideo();
      state.ytSpieltGerade = true;
    } else if (z.musikSpielt && state.ytSpieltGerade) {
      var yt = state.ytPlayer.getCurrentTime ? state.ytPlayer.getCurrentTime() : 0;
      if (typeof yt === 'number' && yt > 0) z.musikPositionSek = Math.round(yt * 1000) / 1000;
    } else if (!z.musikSpielt && state.ytSpieltGerade) {
      var st = state.ytPlayer.getCurrentTime ? state.ytPlayer.getCurrentTime() : 0;
      if (typeof st === 'number' && st > 0) z.musikPositionSek = Math.round(st * 1000) / 1000;
      if (state.ytPlayer.pauseVideo) state.ytPlayer.pauseVideo();
      state.ytSpieltGerade = false;
    }
  }

  function bindeKamera1Erhalt() {
    var stEl = document.querySelector('[ki-steuerung]');
    var st = stEl && stEl.components && stEl.components['ki-steuerung'];
    if (!st || !st.setzeKamera || st.setzeKamera._spWrapped) return false;
    var orig = st.setzeKamera.bind(st);
    var wrapped = function (modus) {
      var lara = window.EEP.laraComp;
      var behalte = Boolean(EEP.simpleplanes && EEP.simpleplanes.zustand._behaltePos);
      var lp = (lara && lara.el && lara.el.object3D) ? lara.el.object3D.position : null;
      var aufArchipel = Boolean(lp && EEP.simpleplanes && EEP.simpleplanes.istInGebiet(lp.x, lp.z));
      if (modus === 1 && lara && lp && (aufArchipel || behalte)) {
        var sx = lp.x, sy = lp.y, sz = lp.z, syaw = (lara.el.object3D.rotation.y * 180) / Math.PI;
        if (EEP.simpleplanes) EEP.simpleplanes.zustand._behaltePos = false;
        orig(1);
        lara.teleportiereZu(sx, sy, sz, syaw);
        return;
      }
      if (EEP.simpleplanes) EEP.simpleplanes.zustand._behaltePos = false;
      orig(modus);
    };
    wrapped._spWrapped = true;
    st.setzeKamera = wrapped;
    return true;
  }

  function erstelleSchnellreiseKnopf() {
    var tpSample = document.querySelector('#eep-auto-hud .eep-car-tp');
    if (tpSample && tpSample.parentElement && !document.getElementById('btn-teleport-simpleplanes')) {
      var btn = document.createElement('button');
      btn.id = 'btn-teleport-simpleplanes';
      btn.className = 'eep-btn eep-car-tp';
      btn.setAttribute('data-tp', '-236,0.35,210,-90');
      btn.innerText = '✈️ SimplePlanes';
      btn.onclick = function () {
        var t = EEP.simpleplanes.konfig.teleportSimplePlanes;
        if (EEP.autoComp && EEP.autoComp.teleportiereZu) {
          EEP.autoComp.teleportiereZu(t.x, t.y, t.z, t.rotY);
          var z2 = window.EEP.autos && window.EEP.autos.find(function (a) { return a !== EEP.autoComp; });
          if (z2 && z2.teleportiereZu) z2.teleportiereZu(t.x + 3.5, t.y, t.z + 2.0, t.rotY);
        }
        if (EEP.laraComp && EEP.laraComp.teleportiereZu && window.EEP.aktiveKamera !== 8) {
          EEP.simpleplanes.zustand._behaltePos = true;
          EEP.laraComp.teleportiereZu(t.x - 3.0, t.y, t.z, -90);
        }
      };
      tpSample.parentElement.appendChild(btn);
      return true;
    }
    return Boolean(document.getElementById('btn-teleport-simpleplanes'));
  }

  // --------------------------------------------------------------------------
  // 5. Selbsttest (?simpleplanestest=1)
  // --------------------------------------------------------------------------
  function starteSelbsttest() {
    if (!EEP.simpleplanes || !EEP.welt || !EEP.stuntflugPhysik) return;
    var sp = EEP.simpleplanes, phy = EEP.stuntflugPhysik;

    var qWright = EEP.welt.abfrage(-220, 196);
    var qVulkan = EEP.welt.abfrage(-85, 295);
    var qSnow = EEP.welt.abfrage(-205, 315);
    var qMeer = EEP.welt.abfrage(-150, 200);
    var inselnUndMeerOk = (qWright.untergrund === 'strasse' && qWright.hoehe <= 0.4) &&
      (qVulkan.hoehe >= 25.0) && (qSnow.hoehe >= 3.5) && (qMeer.untergrund === 'wasser');

    var u0x = sp.ussTiny.x, u0z = sp.ussTiny.z;
    for (var t = 0; t < 40; t++) sp.aktualisiereUssTiny(0.05);
    var ussBewegt = Math.hypot(sp.ussTiny.x - u0x, sp.ussTiny.z - u0z) > 0.5;
    var ussDeckOk = sp.istAufUssTinyDeck(sp.ussTiny.x, 3.2, sp.ussTiny.z);

    var fl = phy.erzeugeFlieger();
    var startTypOk = (fl.typ === 'wasserflugzeug');
    // Wasserlandung testen
    fl.x = -150; fl.z = 160; fl.y = 0.4; fl.v = 10.0; fl.schub = 0.1;
    phy.schritt(fl, {}, 0.05, sp);
    var wasserOk = fl.aufWasser && fl.y >= 0.6;

    // Fangseil & Katapult auf USS Tiny testen
    fl.x = sp.ussTiny.x; fl.z = sp.ussTiny.z; fl.y = 3.2 + 0.85; fl.v = 12.0; fl.schub = 0.2;
    phy.schritt(fl, {}, 0.05, sp);
    var fangseilOk = fl.fangseilAktiv;
    fl.schub = 1.0; fl.boostEnergie = 100;
    for (var tk = 0; tk < 25; tk++) phy.schritt(fl, { boost: true }, 0.05, sp);
    var katapultOk = fl.kmh > 180;

    // Alle 10 Ringe durchfliegen testen
    sp.resetRinge();
    for (var ri = 0; ri < sp.ringZustand.ringe.length; ri++) {
      var rg = sp.ringZustand.ringe[ri];
      sp.pruefeRinge(rg.x, rg.y, rg.z, 0.5);
    }
    var ringeOk = sp.ringZustand.abgeschlossen && sp.ringZustand.getroffenAnzahl === 10;
    sp.resetRinge();

    // Alle 4 Typen testen
    var typenOk = phy.TYP_REIHENFOLGE.every(function (tp) {
      var f4 = phy.erzeugeFlieger(tp); f4.schub = 1.0;
      for (var k = 0; k < 20; k++) phy.schritt(f4, {}, 0.05, sp);
      return f4.kmh > 40;
    });

    erstelleSchnellreiseKnopf();
    var res = {
      inselnUndMeerOk: inselnUndMeerOk,
      ussTinyOk: ussBewegt && ussDeckOk && fangseilOk && katapultOk,
      fliegerUndRingeOk: startTypOk && wasserOk && ringeOk && typenOk,
      vulkanHoehe: Math.round(qVulkan.hoehe),
      ringeCount: 10
    };
    console.log('SIMPLEPLANES_TEST_RESULT:' + JSON.stringify(res));
    if (res.inselnUndMeerOk && res.ussTinyOk && res.fliegerUndRingeOk) console.log('SIMPLEPLANES_TEST_OK');
  }

  EEP.simpleplanesUI = {
    bindeKamera1Erhalt: bindeKamera1Erhalt,
    init: function () {
      if (state.initialisiert || !EEP.simpleplanes) return;
      var sceneEl = document.querySelector('a-scene');
      if (!sceneEl) return;
      state.initialisiert = true;
      EEP.simpleplanes.initialisiere();

      var entity = document.getElementById('simpleplanes-welt') || document.createElement('a-entity');
      entity.id = 'simpleplanes-welt';
      if (!entity.parentElement) sceneEl.appendChild(entity);

      var grp = new THREE.Group();
      state.weltGruppe = grp;
      grp.add(baueArchipelTerrain(EEP.simpleplanes));
      baueInselnHighlights(grp, EEP.simpleplanes);
      baueUssTiny(grp, EEP.simpleplanes);
      baueStuntRinge(grp, EEP.simpleplanes);
      entity.setObject3D('mesh', grp);

      var hudTimer = setInterval(function () {
        bindeKamera1Erhalt();
        if (erstelleSchnellreiseKnopf()) clearInterval(hudTimer);
      }, 350);
      setTimeout(function () { clearInterval(hudTimer); }, 15000);

      if (typeof window !== 'undefined' && window.location && window.location.search && window.location.search.indexOf('simpleplanestest=1') !== -1) {
        setTimeout(starteSelbsttest, 1300);
      }
    },

    tick: function (timeMs, deltaSec) {
      if (!state.initialisiert) this.init();
      bindeKamera1Erhalt();
      if (!EEP.simpleplanes) return;

      var u = EEP.simpleplanes.aktualisiereUssTiny(deltaSec);
      if (state.ussTinyMesh) {
        state.ussTinyMesh.position.set(u.x, 0, u.z);
        state.ussTinyMesh.rotation.y = u.yaw;
      }
      for (var i = 0; i < state.ringMeshes.length; i++) {
        var rm = state.ringMeshes[i];
        rm.mat.color.setHex(rm.data.durchflogen ? 0x22c55e : 0xfacc15);
        rm.mat.emissive.setHex(rm.data.durchflogen ? 0x16a34a : 0xeab308);
        rm.mesh.rotation.z = (timeMs || 0) * 0.0005;
      }
      for (var r = 0; r < state.rauchPartikel.length; r++) {
        var rp = state.rauchPartikel[r];
        rp.mesh.position.y += rp.speed * deltaSec;
        if (rp.mesh.position.y > rp.maxY) rp.mesh.position.y = rp.baseY;
      }
      aktualisiereMusik(deltaSec);
    }
  };

  function koppleAnSzene() {
    if (typeof AFRAME === 'undefined' || !AFRAME.components) return;
    var steuerDef = AFRAME.components['ki-steuerung'];
    if (steuerDef && steuerDef.Component && !steuerDef.Component.prototype._spGekoppelt) {
      var proto = steuerDef.Component.prototype;
      var origTick = proto.tick;
      proto._spGekoppelt = true;
      proto.tick = function (time, dt) {
        if (origTick) origTick.call(this, time, dt);
        EEP.simpleplanesUI.tick(time || 0, dt ? Math.min(dt / 1000, 0.08) : 0.016);
      };
    }
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    EEP.simpleplanesUI.init();
    koppleAnSzene();
  } else {
    document.addEventListener('DOMContentLoaded', function () {
      EEP.simpleplanesUI.init();
      koppleAnSzene();
    });
  }
})();
