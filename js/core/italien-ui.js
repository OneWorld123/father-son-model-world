/* ============================================================================
 * js/core/italien-ui.js – 3D-Darstellung der Italien-Insel, Rennstrecke,
 * Boxengasse, Porto Italia, Fähre, Volare-Musik & Selbsttest (?italientest=1)
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.italienUI = '1.0.0';

  var state = {
    initialisiert: false,
    weltGruppe: null,
    ampelLichter: [],
    goSignalMesh: null,
    faehreMesh: null,
    faehreProgress: 0.5,
    faehreDir: 1,
    faehrePause: 2.5,
    ytApiGeladen: false,
    ytBereit: false,
    ytPlayer: null,
    ytSpieltGerade: false,
    kameraWrapperTimer: null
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

  function erzeugeSchild(text, bg, fg, w, h) {
    var c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    var ctx = c.getContext('2d');
    ctx.fillStyle = bg || '#0f172a';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = fg || '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 120);
    ctx.fillStyle = fg || '#ffffff';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66);
    var tex = new THREE.CanvasTexture(c);
    return new THREE.Mesh(new THREE.PlaneGeometry(w || 8, h || 2), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  }

  // --------------------------------------------------------------------------
  // 1. Insel-Terrain-Mesh (unter Wasser abgesenkt außerhalb des Küstenpolygons)
  // --------------------------------------------------------------------------
  function baueInselTerrain(ital) {
    var bX = 176, bZ = 154;
    var mx = 0, mz = -150;
    var geo = new THREE.PlaneGeometry(bX, bZ, 72, 64);
    geo.rotateX(-Math.PI / 2);

    var pos = geo.attributes.position;
    var cols = [];
    var cGras = new THREE.Color(0x3f7d20);
    var cSand = new THREE.Color(0xfde047);
    var cFels = new THREE.Color(0x8c857b);
    var cSchnee = new THREE.Color(0xf8fafc);
    var cVesuv = new THREE.Color(0x57534e);
    var cMeerGrund = new THREE.Color(0x0369a1);

    for (var i = 0; i < pos.count; i++) {
      var wx = pos.getX(i) + mx;
      var wz = pos.getZ(i) + mz;
      var innen = ital.istInPolygon(wx, wz);
      if (!innen) {
        pos.setY(i, -1.2);
        cols.push(cMeerGrund.r, cMeerGrund.g, cMeerGrund.b);
        continue;
      }

      var wy = ital.getTerrainHeight(wx, wz);
      pos.setY(i, wy);
      var kDist = ital.abstandZurKueste(wx, wz);
      var c = cGras;
      if (wx < -45 && wy > 16.0) {
        c = cSchnee;
      } else if (wy > 2.2) {
        c = wx > 40 ? cVesuv : cFels;
      } else if (kDist <= ital.konfig.strandBreite) {
        c = cSand;
      }
      cols.push(c.r, c.g, c.b);
    }

    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    var mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.04 }));
    mesh.position.set(mx, 0, mz);
    mesh.receiveShadow = true;
    return mesh;
  }

  // --------------------------------------------------------------------------
  // 2. Geschlossene Formel-Rennstrecke, Randsteine, Kiesbetten & Pfeile
  // --------------------------------------------------------------------------
  function baueStreckenStreifen(pts, halbBreite, yOffset, mat, geschlossen) {
    var positions = [];
    var indices = [];
    var n = pts.length;
    for (var i = 0; i < n; i++) {
      var p = pts[i];
      var tx = p.tx, tz = p.tz;
      if (typeof tx !== 'number') {
        var prev = pts[Math.max(0, i - 1)];
        var next = pts[Math.min(n - 1, i + 1)];
        var dx = next.x - prev.x, dz = next.z - prev.z;
        var len = Math.max(Math.sqrt(dx * dx + dz * dz), 1e-4);
        tx = dx / len;
        tz = dz / len;
      }
      var nx = -tz, nz = tx;
      positions.push(p.x - nx * halbBreite, yOffset, p.z - nz * halbBreite);
      positions.push(p.x + nx * halbBreite, yOffset, p.z + nz * halbBreite);
    }
    var maxSeg = geschlossen ? n : n - 1;
    for (var s = 0; s < maxSeg; s++) {
      var a = s * 2;
      var b = ((s + 1) % n) * 2;
      indices.push(a, a + 1, b);
      indices.push(a + 1, b + 1, b);
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    var m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    return m;
  }

  function baueRennstrecke(parent, strecke) {
    var pts = strecke.punkte;
    var mAsphalt = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    var mKies = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.96, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });

    // Kiesbett-Streifen außen um die gesamte Strecke und Asphalt deutlich darüber (kein Z-Fighting)
    parent.add(baueStreckenStreifen(pts, 12.2, 0.32, mKies, true));
    parent.add(baueStreckenStreifen(pts, strecke.halbBreite, 0.39, mAsphalt, true));

    // Boxengasse
    parent.add(baueStreckenStreifen(strecke.boxengassePunkte, strecke.boxHalbBreite, 0.388, mAsphalt, false));

    // Rot-weiße Randsteine entlang der Kurven (InstancedMesh)
    var curbGeo = new THREE.BoxGeometry(1.1, 0.08, 1.4);
    var mRot = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 });
    var mWeiss = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
    var nCurbs = Math.ceil(pts.length * 0.6) + 4;
    var instR = new THREE.InstancedMesh(curbGeo, mRot, nCurbs);
    var instW = new THREE.InstancedMesh(curbGeo, mWeiss, nCurbs);
    var dummy = new THREE.Object3D();
    var rIdx = 0, wIdx = 0;

    for (var i = 0; i < pts.length; i += 2) {
      var p = pts[i];
      var seite = (i % 4 === 0) ? 1 : -1;
      for (var s = -1; s <= 1; s += 2) {
        dummy.position.set(p.x + p.nx * s * 5.55, 0.395, p.z + p.nz * s * 5.55);
        dummy.rotation.set(0, Math.atan2(-p.tx, -p.tz), 0);
        dummy.updateMatrix();
        if (((i / 2) + (s > 0 ? 0 : 1)) % 2 === 0 && rIdx < nCurbs) {
          instR.setMatrixAt(rIdx++, dummy.matrix);
        } else if (wIdx < nCurbs) {
          instW.setMatrixAt(wIdx++, dummy.matrix);
        }
      }
    }
    instR.count = rIdx;
    instW.count = wIdx;
    parent.add(instR);
    parent.add(instW);

    // Reifenstapel in schnellen Kurven-Außenseiten
    var reifenGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.85, 8);
    var reifenMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    for (var k = 0; k < pts.length; k += 5) {
      var kp = pts[k];
      if (Math.abs(kp.kruemmung) > 0.025) {
        var aussen = kp.kruemmung > 0 ? 1 : -1;
        addM(parent, reifenGeo, reifenMat, kp.x + kp.nx * aussen * 13.0, 0.72, kp.z + kp.nz * aussen * 13.0);
      }
    }

    // Richtungspfeil (Uhrzeigersinn nach Norden) auf Westgerade bei (-50, -148)
    var mGelb = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    addM(parent, new THREE.BoxGeometry(0.6, 0.04, 3.2), mGelb, -50.0, 0.405, -148.0);
    addM(parent, new THREE.ConeGeometry(0.95, 1.8, 3), mGelb, -50.0, 0.405, -150.2, -Math.PI * 0.5, 0, 0);
  }

  // --------------------------------------------------------------------------
  // 3. Start-Ziel-Brücke, 5 Startampel-Lichter, Tribüne & 3 Boxengaragen
  // --------------------------------------------------------------------------
  function baueStartZielUndBox(parent) {
    var mDunkel = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
    var mWeiss = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 });
    var mSchwarz = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });

    // Karierte Start-Ziel-Linie bei (0, -114)
    for (var row = 0; row < 2; row++) {
      for (var col = 0; col < 10; col++) {
        var mat = (row + col) % 2 === 0 ? mWeiss : mSchwarz;
        addM(parent, new THREE.BoxGeometry(0.75, 0.03, 0.95), mat, -0.38 + row * 0.76, 0.405, -118.5 + col * 1.0);
      }
    }

    // Startbrücke "START / ARRIVO" + 5 Ampellichter
    addM(parent, new THREE.BoxGeometry(0.6, 5.2, 0.6), mDunkel, 0, 2.9, -119.5);
    addM(parent, new THREE.BoxGeometry(0.6, 5.2, 0.6), mDunkel, 0, 2.9, -108.5);
    addM(parent, new THREE.BoxGeometry(1.1, 1.3, 12.0), mDunkel, 0, 5.3, -114.0).castShadow = true;

    var brueckeSchild = erzeugeSchild('START / ARRIVO', '#0f172a', '#5eead4', 9.2, 1.1);
    brueckeSchild.position.set(0.62, 5.3, -114.0);
    brueckeSchild.rotation.y = Math.PI * 0.5;
    parent.add(brueckeSchild);
    var brueckeSchild2 = brueckeSchild.clone();
    brueckeSchild2.position.x = -0.62;
    brueckeSchild2.rotation.y = -Math.PI * 0.5;
    parent.add(brueckeSchild2);

    addM(parent, new THREE.BoxGeometry(0.28, 0.9, 6.4), mSchwarz, 0.62, 4.15, -114.0);
    state.ampelLichter = [];
    for (var a = 0; a < 5; a++) {
      var lMat = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0x000000, emissiveIntensity: 1.5 });
      var lMesh = addM(parent, new THREE.SphereGeometry(0.32, 10, 8), lMat, 0.80, 4.15, -116.4 + a * 1.2);
      state.ampelLichter.push({ mesh: lMesh, mat: lMat });
    }

    // Überdachte Haupttribüne (0, -127.5) mit italienischen Fans (Grün/Weiß/Rot)
    var mTrib = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
    var mDach = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
    addM(parent, new THREE.BoxGeometry(25, 3.8, 5.6), mTrib, 0, 2.2, -127.5).castShadow = true;
    addM(parent, new THREE.BoxGeometry(26, 0.3, 6.8), mDach, 0, 5.8, -127.0, 0.12, 0, 0).castShadow = true;
    var fanCols = [0x16a34a, 0xf8fafc, 0xdc2626];
    for (var f = 0; f < 24; f++) {
      addM(parent, new THREE.BoxGeometry(0.45, 0.55, 0.45), new THREE.MeshStandardMaterial({ color: fanCols[f % 3] }), -10.5 + f * 0.9, 4.3, -125.8);
    }

    // Boxengasse Tempolimit "80" & 3 Garagen (Ferrari, Mercedes #12, McLaren)
    var pit80 = erzeugeSchild('BOX 80 km/h', '#facc15', '#0f172a', 4.0, 1.3);
    pit80.position.set(17.5, 2.2, -101.2);
    pit80.rotation.y = Math.PI;
    parent.add(pit80);

    var garagen = [
      { x: -12, titel: '16 FERRARI', farbe: 0xdc2626, akzent: 0xfacc15, bg: '#991b1b' },
      { x:   0, titel: '12 MERCEDES', farbe: 0xcbd5e1, akzent: 0x2dd4bf, bg: '#0f766e' },
      { x:  12, titel: '4 McLAREN', farbe: 0xf97316, akzent: 0x0f172a, bg: '#9a3412' }
    ];
    for (var gi = 0; gi < garagen.length; gi++) {
      var gr = garagen[gi];
      addM(parent, new THREE.BoxGeometry(8.6, 3.6, 4.4), new THREE.MeshStandardMaterial({ color: gr.farbe, roughness: 0.6 }), gr.x, 2.1, -96.5).castShadow = true;
      addM(parent, new THREE.BoxGeometry(8.8, 0.45, 4.8), new THREE.MeshStandardMaterial({ color: gr.akzent }), gr.x, 4.05, -96.5);
      var gs = erzeugeSchild(gr.titel, gr.bg, '#ffffff', 6.8, 1.2);
      gs.position.set(gr.x, 3.3, -98.8);
      gs.rotation.y = Math.PI;
      parent.add(gs);
    }
  }

  // --------------------------------------------------------------------------
  // 4. Hafen "PORTO ITALIA", Straße zum Fahrerlager & 3-Punkte-Atlantikfähre
  // --------------------------------------------------------------------------
  function baueHafenUndFaehre(parent) {
    var mPier = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
    var mStrasse = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
    var mPoller = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });

    // Hafenmole (0, -88 .. -76) + Zufahrtsstraße ins Fahrerlager
    addM(parent, new THREE.BoxGeometry(10.8, 0.65, 13.0), mPier, 0, 0.35, -82.5).castShadow = true;
    addM(parent, new THREE.BoxGeometry(5.6, 0.06, 11.0), mStrasse, 0, 0.33, -93.0);
    addM(parent, new THREE.BoxGeometry(24.0, 0.06, 5.2), mStrasse, -11, 0.33, -94.0);
    addM(parent, mPoller ? new THREE.CylinderGeometry(0.22, 0.22, 0.7, 8) : new THREE.BoxGeometry(0.4, 0.7, 0.4), mPoller, -4.5, 0.9, -77.5);
    addM(parent, new THREE.CylinderGeometry(0.22, 0.22, 0.7, 8), mPoller, 4.5, 0.9, -77.5);

    var hSchild = erzeugeSchild('PORTO ITALIA', '#0369a1', '#fef08a', 7.5, 1.6);
    hSchild.position.set(0, 3.2, -79.0);
    parent.add(hSchild);

    // Animierte Italien-Fähre (Europa -212 <-> Porto Italia 0 <-> Amerika +214 bei Z=-71)
    var faehre = new THREE.Group();
    addM(faehre, new THREE.BoxGeometry(14.5, 1.4, 4.4), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }), 0, 0.7, 0).castShadow = true;
    addM(faehre, new THREE.BoxGeometry(14.6, 0.3, 4.5), new THREE.MeshStandardMaterial({ color: 0x16a34a }), 0, 0.35, 0);
    addM(faehre, new THREE.BoxGeometry(9.0, 1.5, 3.2), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }), -0.5, 1.9, 0).castShadow = true;
    addM(faehre, new THREE.CylinderGeometry(0.45, 0.5, 1.4, 10), new THREE.MeshStandardMaterial({ color: 0xdc2626 }), -1.5, 3.1, 0);
    faehre.position.set(0, 0.15, -71.0);
    parent.add(faehre);
    state.faehreMesh = faehre;
  }

  // --------------------------------------------------------------------------
  // 5. YouTube-Inselmusik "Volare" (6jWsIpAbo-8) mit 3s Fade & Resume
  // --------------------------------------------------------------------------
  function initialisiereMusikPlayer() {
    if (typeof document === 'undefined' || state.ytApiGeladen) return;
    if (typeof window !== 'undefined' && window.location && /(italientest|f1test)=1/.test(window.location.search || '')) return;
    state.ytApiGeladen = true;

    var wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;left:-200px;bottom:-200px;width:1px;height:1px;opacity:0.01;pointer-events:none;';
    var inner = document.createElement('div');
    inner.id = 'eep-yt-italien-player';
    wrap.appendChild(inner);
    document.body.appendChild(wrap);

    function bauePlayer() {
      if (!window.YT || !window.YT.Player || state.ytPlayer) return;
      state.ytPlayer = new window.YT.Player('eep-yt-italien-player', {
        height: '1',
        width: '1',
        videoId: EEP.italien.konfig.youtubeVideoId,
        playerVars: {
          autoplay: 0, controls: 0, disablekb: 1, fs: 0, loop: 1,
          playlist: EEP.italien.konfig.youtubeVideoId, modestbranding: 1, rel: 0, origin: window.location.origin
        },
        events: {
          onReady: function (ev) {
            state.ytBereit = true;
            if (ev && ev.target && typeof ev.target.setVolume === 'function') ev.target.setVolume(0);
          }
        }
      });
    }

    if (window.YT && window.YT.Player) {
      bauePlayer();
    } else {
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () {
        if (typeof prev === 'function') prev();
        bauePlayer();
      };
      if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
        var tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.async = true;
        document.head.appendChild(tag);
      }
    }
  }

  function ermittleSpielerPosition() {
    var m = window.EEP.aktiveKamera;
    if (m === 10 && EEP.f1UI && typeof EEP.f1UI.getSpielerPos === 'function') {
      return EEP.f1UI.getSpielerPos();
    }
    if (m === 8 && EEP.autoComp && EEP.autoComp.el && EEP.autoComp.el.object3D) {
      return EEP.autoComp.el.object3D.position;
    }
    if ((m === 1 || m === 4 || m === 9) && EEP.laraComp && EEP.laraComp.el && EEP.laraComp.el.object3D) {
      return EEP.laraComp.el.object3D.position;
    }
    var rig = document.querySelector('#kamera-rig');
    return (rig && rig.object3D) ? rig.object3D.position : { x: -999, z: -999 };
  }

  function aktualisiereInselMusik(deltaSec) {
    if (!EEP.italien) return;
    var p = ermittleSpielerPosition();
    var aufInsel = EEP.italien.istAufInsel(p.x, p.z);
    var z = EEP.italien.aktualisiereMusik(deltaSec, aufInsel, window.EEP.soundAktiv !== false);

    if (z.musikSpielt && !state.ytApiGeladen) initialisiereMusikPlayer();
    if (!state.ytBereit || !state.ytPlayer) return;

    if (typeof state.ytPlayer.setVolume === 'function') {
      state.ytPlayer.setVolume(Math.round(Math.max(0, Math.min(1, z.musikLautstaerke)) * 100));
    }
    if (z.musikSpielt && !state.ytSpieltGerade) {
      var curT = state.ytPlayer.getCurrentTime ? state.ytPlayer.getCurrentTime() : 0;
      if (Math.abs(curT - z.musikPositionSek) > 1.5 && z.musikPositionSek > 0.2 && state.ytPlayer.seekTo) {
        state.ytPlayer.seekTo(z.musikPositionSek, true);
      }
      if (state.ytPlayer.playVideo) state.ytPlayer.playVideo();
      state.ytSpieltGerade = true;
    } else if (z.musikSpielt && state.ytSpieltGerade) {
      var ytT = state.ytPlayer.getCurrentTime ? state.ytPlayer.getCurrentTime() : 0;
      if (typeof ytT === 'number' && ytT > 0) z.musikPositionSek = Math.round(ytT * 1000) / 1000;
    } else if (!z.musikSpielt && state.ytSpieltGerade) {
      var stopT = state.ytPlayer.getCurrentTime ? state.ytPlayer.getCurrentTime() : 0;
      if (typeof stopT === 'number' && stopT > 0) z.musikPositionSek = Math.round(stopT * 1000) / 1000;
      if (state.ytPlayer.pauseVideo) state.ytPlayer.pauseVideo();
      state.ytSpieltGerade = false;
    }
  }

  // --------------------------------------------------------------------------
  // 6. HUD-Schnellreise & Kamera-1-Wrapper (kein DE-Teleport auf der Insel!)
  // --------------------------------------------------------------------------
  function bindeKamera1Erhalt() {
    var stEl = document.querySelector('[ki-steuerung]');
    var st = stEl && stEl.components && stEl.components['ki-steuerung'];
    if (!st || !st.setzeKamera || st.setzeKamera._italienWrapped) return false;

    var orig = st.setzeKamera.bind(st);
    var wrapped = function (modus) {
      var lara = window.EEP.laraComp;
      var behalte = Boolean(EEP.italien && EEP.italien.zustand._behaltePos);
      var lp = (lara && lara.el && lara.el.object3D) ? lara.el.object3D.position : null;
      var aufInsel = Boolean(lp && EEP.italien && EEP.italien.istAufInsel(lp.x, lp.z));

      if (modus === 1 && lara && lp && (aufInsel || behalte)) {
        var sx = lp.x, sy = lp.y, sz = lp.z;
        var syawDeg = (lara.el.object3D.rotation.y * 180) / Math.PI;
        if (EEP.italien) EEP.italien.zustand._behaltePos = false;
        orig(1);
        lara.teleportiereZu(sx, sy, sz, syawDeg);
        return;
      }
      if (EEP.italien) EEP.italien.zustand._behaltePos = false;
      orig(modus);
    };
    wrapped._italienWrapped = true;
    st.setzeKamera = wrapped;
    return true;
  }

  function erstelleSchnellreiseKnopf() {
    var tpSample = document.querySelector('#eep-auto-hud .eep-car-tp');
    if (tpSample && tpSample.parentElement && !document.getElementById('btn-teleport-italien')) {
      var btn = document.createElement('button');
      btn.id = 'btn-teleport-italien';
      btn.className = 'eep-btn eep-car-tp';
      btn.setAttribute('data-tp', '-22,0.35,-96,180');
      btn.innerText = '🇮🇹 Italien';
      btn.onclick = function () {
        var t = EEP.italien.konfig.teleportItalien;
        if (EEP.autoComp && typeof EEP.autoComp.teleportiereZu === 'function') {
          EEP.autoComp.teleportiereZu(t.x, t.y, t.z, t.rotY);
          if (window.EEP.autos) {
            var zweiter = window.EEP.autos.find(function (a) { return a !== EEP.autoComp; });
            if (zweiter && typeof zweiter.teleportiereZu === 'function') {
              zweiter.teleportiereZu(t.x + 3.5, t.y, t.z + 2.0, t.rotY);
            }
          }
        }
        if (EEP.laraComp && typeof EEP.laraComp.teleportiereZu === 'function' && window.EEP.aktiveKamera !== 8) {
          EEP.italien.zustand._behaltePos = true;
          EEP.laraComp.teleportiereZu(t.x - 3.0, t.y, t.z, 180);
        }
      };
      tpSample.parentElement.appendChild(btn);
      return true;
    }
    return Boolean(document.getElementById('btn-teleport-italien'));
  }

  function initialisiereHUD() {
    var timer = setInterval(function () {
      bindeKamera1Erhalt();
      if (erstelleSchnellreiseKnopf()) clearInterval(timer);
    }, 350);
    setTimeout(function () { clearInterval(timer); }, 15000);
  }

  // --------------------------------------------------------------------------
  // 7. Bau der Welt & Selbsttest (?italientest=1)
  // --------------------------------------------------------------------------
  function baueItalienWelt(sceneEl) {
    if (!EEP.italien || !EEP.rennstrecke) return;
    var ital = EEP.italien;
    var str = EEP.rennstrecke;
    ital.initialisiere();

    var entity = document.getElementById('italien-welt');
    if (!entity) {
      entity = document.createElement('a-entity');
      entity.id = 'italien-welt';
      sceneEl.appendChild(entity);
    }

    var group = new THREE.Group();
    state.weltGruppe = group;
    group.add(baueInselTerrain(ital));
    baueRennstrecke(group, str);
    baueStartZielUndBox(group);
    baueHafenUndFaehre(group);

    if (EEP.italienWahrzeichenUI && typeof EEP.italienWahrzeichenUI.baueAlle === 'function') {
      EEP.italienWahrzeichenUI.baueAlle(group, ital);
    }

    entity.setObject3D('mesh', group);
  }

  function starteItalienSelbsttest() {
    if (!EEP.italien || !EEP.rennstrecke || !EEP.welt || !EEP.kollision) return;
    var ital = EEP.italien;
    var str = EEP.rennstrecke;

    var qMitte = EEP.welt.abfrage(0, -150);
    var qMeerN = EEP.welt.abfrage(0, -240);
    var qMeerS = EEP.welt.abfrage(0, -60);
    var qDolo = EEP.welt.abfrage(-67, -158);
    var qVesuv = EEP.welt.abfrage(64, -196);
    var kuesteOk = ital.kuestePolygon.every(function (p) { return p[0] > -100 && p[0] < 100; });
    var inselLageOk = (qMitte.untergrund !== 'wasser' && qMitte.hoehe >= 0.2 && qMitte.hoehe <= 0.5) &&
      (qMeerN.untergrund === 'wasser' && qMeerS.untergrund === 'wasser') &&
      (qDolo.hoehe >= 18.0 && qVesuv.hoehe >= 15.0) && kuesteOk;

    var geschlossenDist = Math.hypot(
      str.punkte[str.punkte.length - 1].x - str.punkte[0].x,
      str.punkte[str.punkte.length - 1].z - str.punkte[0].z
    );
    var minKuestenAbstand = Infinity;
    for (var i = 0; i < str.punkte.length; i++) {
      var d = ital.abstandZurKueste(str.punkte[i].x, str.punkte[i].z);
      if (d < minKuestenAbstand) minKuestenAbstand = d;
    }
    var uAsphalt = str.sucheNaechstenPunkt(0, -114).untergrund;
    var uKies = str.sucheNaechstenPunkt(0, -122).untergrund;
    var uGras = str.sucheNaechstenPunkt(-20, -140).untergrund;
    var streckeOk = (str.laenge >= 380 && str.laenge <= 520) && (geschlossenDist < 2.0) &&
      str.istImUhrzeigersinn && uAsphalt === 'asphalt' && uKies === 'kies' && uGras === 'gras' &&
      minKuestenAbstand >= 6.0;

    var wahrz = EEP.italienWahrzeichenUI ? EEP.italienWahrzeichenUI.liste() : [];
    var alleFreiVonStrecke = true;
    var wObj = ital.konfig.wahrzeichen;
    ['kolosseum', 'dreiZinnen', 'almhuette', 'pisa', 'venedig', 'vesuv', 'amalfi', 'trevi'].forEach(function (k) {
      if (str.sucheNaechstenPunkt(wObj[k].x, wObj[k].z).querAbstand <= 8.0) alleFreiVonStrecke = false;
    });
    var kolWand = EEP.kollision.pruefe({ id: 'probe-kol-w', form: 'kreis', x: -6, z: -148.2, radius: 0.35 });
    var kolTor = EEP.kollision.pruefe({ id: 'probe-kol-t', form: 'kreis', x: 7.2, z: -158.0, radius: 0.35 });

    erstelleSchnellreiseKnopf();
    var btn = document.getElementById('btn-teleport-italien');
    if (btn) btn.click();
    var tpOk = EEP.autoComp ? ital.istAufInsel(EEP.autoComp.el.object3D.position.x, EEP.autoComp.el.object3D.position.z) : true;
    var wahrzeichenOk = (wahrz.length >= 8) && alleFreiVonStrecke && Boolean(kolWand) && (kolTor === null) && tpOk;

    var res = {
      inselLageOk: inselLageOk,
      streckeOk: streckeOk,
      wahrzeichenOk: wahrzeichenOk,
      alleFreiVonStrecke: alleFreiVonStrecke,
      kolWandOk: Boolean(kolWand),
      kolTorOk: kolTor === null,
      tpOk: tpOk,
      streckenLaenge: Math.round(str.laenge),
      minKuestenAbstand: Math.round(minKuestenAbstand * 10) / 10,
      wahrzeichenAnzahl: wahrz.length
    };
    console.log('ITALIEN_TEST_RESULT:' + JSON.stringify(res));
    if (inselLageOk && streckeOk && wahrzeichenOk) console.log('ITALIEN_TEST_OK');

    // Übersichtskamera auf die gesamte Italien-Insel für Screenshot
    function setzePanoramaKamera() {
      var stEl = document.querySelector('[ki-steuerung]');
      if (stEl && stEl.components && stEl.components['ki-steuerung']) {
        stEl.components['ki-steuerung'].setzeKamera(7);
      }
      var rig = document.querySelector('#kamera-rig');
      var cam = document.querySelector('#haupt-kamera');
      if (cam && cam.object3D) {
        cam.object3D.position.set(0, 0, 0);
        cam.object3D.rotation.set(0, 0, 0);
      }
      if (rig && rig.object3D) {
        rig.object3D.position.set(0, 112, 8);
        rig.object3D.rotation.set(-0.74, 0, 0, 'YXZ');
      }
    }
    setzePanoramaKamera();
    setTimeout(setzePanoramaKamera, 400);
    setTimeout(setzePanoramaKamera, 900);
  }

  EEP.italienUI = {
    bindeKamera1Erhalt: bindeKamera1Erhalt,
    init: function () {
      if (state.initialisiert) return;
      var sceneEl = document.querySelector('a-scene');
      if (!sceneEl) return;
      state.initialisiert = true;

      baueItalienWelt(sceneEl);
      initialisiereHUD();

      if (typeof window !== 'undefined' && window.location && window.location.search) {
        if (window.location.search.indexOf('italientest=1') !== -1) {
          setTimeout(starteItalienSelbsttest, 1400);
        }
      }
    },

    setzeStartampel: function (anzahlRot, istGo) {
      for (var i = 0; i < state.ampelLichter.length; i++) {
        var l = state.ampelLichter[i];
        var an = !istGo && i < anzahlRot;
        l.mat.color.setHex(an ? 0xff1744 : (istGo ? 0x22c55e : 0x330000));
        l.mat.emissive.setHex(an ? 0xff0000 : (istGo ? 0x16a34a : 0x000000));
      }
    },

    tick: function (timeMs, deltaSec) {
      if (!state.initialisiert) this.init();
      bindeKamera1Erhalt();

      if (EEP.italienWahrzeichenUI && typeof EEP.italienWahrzeichenUI.tick === 'function') {
        EEP.italienWahrzeichenUI.tick(deltaSec);
      }

      // Fähre zwischen Europa (-212) <-> Porto Italia (0) <-> Amerika (+214)
      if (state.faehreMesh) {
        if (state.faehrePause > 0) {
          state.faehrePause -= deltaSec;
        } else {
          state.faehreProgress += state.faehreDir * deltaSec * 0.045;
          if (state.faehreProgress >= 1.0) {
            state.faehreProgress = 1.0;
            state.faehreDir = -1;
            state.faehrePause = 3.0;
          } else if (state.faehreProgress <= 0.0) {
            state.faehreProgress = 0.0;
            state.faehreDir = 1;
            state.faehrePause = 3.0;
          } else if (Math.abs(state.faehreProgress - 0.5) < 0.004) {
            state.faehrePause = 3.5;
            state.faehreProgress += state.faehreDir * 0.005;
          }
        }
        state.faehreMesh.position.x = -212 + state.faehreProgress * 426;
        state.faehreMesh.rotation.y = state.faehreDir > 0 ? 0 : Math.PI;
      }

      aktualisiereInselMusik(deltaSec);
    }
  };

  function koppleAnSzene() {
    if (typeof AFRAME === 'undefined' || !AFRAME.components) return;
    var steuerDef = AFRAME.components['ki-steuerung'];
    if (steuerDef && steuerDef.Component && !steuerDef.Component.prototype._italienGekoppelt) {
      var proto = steuerDef.Component.prototype;
      var origTick = proto.tick;
      proto._italienGekoppelt = true;
      proto.tick = function (time, dt) {
        if (origTick) origTick.call(this, time, dt);
        var deltaSec = dt ? Math.min(dt / 1000, 0.08) : 0.016;
        EEP.italienUI.tick(time || 0, deltaSec);
      };
    }
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    EEP.italienUI.init();
    koppleAnSzene();
  } else {
    document.addEventListener('DOMContentLoaded', function () {
      EEP.italienUI.init();
      koppleAnSzene();
    });
  }
})();
