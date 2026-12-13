/* ============================================================================
 * js/core/mexiko-erweiterung-ui.js – 3D-Landschaft Erweiterung Mexiko
 * (Wüste/Dünen, Tiefe Schlucht, 3 Brücken, Hafen, Autogarage, Flughafen,
 *  Feld, Mexiko-Highlights & Schnellreise für G-Klassen + Rocket-Buggy)
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.mexikoErweiterungUI = '1.0.0';

  var state = { initialisiert: false };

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
    ctx.fillStyle = fg || '#fff'; ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 256, 66);
    var mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), side: THREE.FrontSide });
    var grp = new THREE.Group();
    var geo = new THREE.PlaneGeometry(w || 10, h || 2.4);
    addM(grp, geo, mat, 0, 0, 0.05);
    addM(grp, geo, mat, 0, 0, -0.05, 0, Math.PI, 0);
    return grp;
  }

  function baueTerrainMesh(me) {
    var bX = 152, bZ = 212, mx = 460, mz = 210;
    var geo = new THREE.PlaneGeometry(bX, bZ, 72, 84);
    geo.rotateX(-Math.PI / 2);

    var pos = geo.attributes.position, cols = [];
    var cSand = new THREE.Color(0xf59e0b), cDuene = new THREE.Color(0xfbbf24);
    var cSchlucht = new THREE.Color(0x1e293b), cFels = new THREE.Color(0x78716c);
    var cFeld = new THREE.Color(0x65a30d), cAsphalt = new THREE.Color(0x1f2937);
    var cRand = new THREE.Color(0xdc2626), cBasis = new THREE.Color(0xd97706);

    for (var i = 0; i < pos.count; i++) {
      var wx = pos.getX(i) + mx, wz = pos.getZ(i) + mz;
      var wy = me.getTerrainHeight(wx, wz);
      pos.setY(i, wy);
      var f1Info = me.sucheNaechstenPunkt(wx, wz);
      var c = cBasis;
      if (wy < -1.0) c = cSchlucht;
      else if (wx >= 478 && wx <= 504 && wz >= 118 && wz <= 144) c = cFeld;
      else if (f1Info.untergrund === 'asphalt' || f1Info.untergrund === 'boxengasse') c = cAsphalt;
      else if (f1Info.untergrund === 'randstein') c = cRand;
      else if (wx < 425 && wz < 146 && wy > 1.0) c = cFels;
      else if (wx < 456 && wy > 1.7) c = cDuene;
      else if (wx < 456) c = cSand;
      cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    var m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }));
    m.position.set(mx, 0, mz);
    m.receiveShadow = true;
    return m;
  }

  function baueBauwerkeUndWueste(grp, me) {
    var k = me.konfig;
    var mAsph = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    var mWeiss = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    var mStahl = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55 });
    var mHolz = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 });
    var mGelb = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
    var mBlau = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 });
    var mGar = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 });

    // 1. Hafen im Norden + Felsen-Brücke + Schluchtbrücke
    addM(grp, new THREE.BoxGeometry(18, 0.9, 10), mStahl, k.hafen.x, 0.35, k.hafen.z - 5);
    addM(grp, new THREE.BoxGeometry(4, 0.9, 12), mStahl, k.hafen.x - 6, 0.35, k.hafen.z - 12);
    addM(grp, new THREE.BoxGeometry(4, 0.9, 12), mStahl, k.hafen.x + 6, 0.35, k.hafen.z - 12);
    var hs = baueSchild('HAFEN MEXIKO', '#0f172a', '#7dd3fc', 9, 2.0);
    hs.position.set(k.hafen.x, 3.0, k.hafen.z - 4);
    grp.add(hs);

    var fb = k.felsenBruecke;
    addM(grp, new THREE.BoxGeometry(fb.xMax - fb.xMin, 0.4, fb.zMax - fb.zMin), mStahl, (fb.xMin + fb.xMax) * 0.5, fb.hoehe - 0.15, (fb.zMin + fb.zMax) * 0.5);
    addM(grp, new THREE.BoxGeometry(0.3, 0.7, fb.zMax - fb.zMin), mGelb, fb.xMin + 0.3, fb.hoehe + 0.35, (fb.zMin + fb.zMax) * 0.5);
    addM(grp, new THREE.BoxGeometry(0.3, 0.7, fb.zMax - fb.zMin), mGelb, fb.xMax - 0.3, fb.hoehe + 0.35, (fb.zMin + fb.zMax) * 0.5);

    var sb = k.schluchtBruecke;
    addM(grp, new THREE.BoxGeometry(sb.xMax - sb.xMin, 0.4, sb.zMax - sb.zMin), mHolz, (sb.xMin + sb.xMax) * 0.5, sb.hoehe - 0.15, (sb.zMin + sb.zMax) * 0.5);
    addM(grp, new THREE.BoxGeometry(0.35, 0.7, sb.zMax - sb.zMin), mGelb, sb.xMin + 0.3, sb.hoehe + 0.35, (sb.zMin + sb.zMax) * 0.5);
    addM(grp, new THREE.BoxGeometry(0.35, 0.7, sb.zMax - sb.zMin), mGelb, sb.xMax - 0.3, sb.hoehe + 0.35, (sb.zMin + sb.zMax) * 0.5);

    // 2. Autogarage unten links + Straße "AMG Simpleplanes"
    addM(grp, new THREE.BoxGeometry(14, 4.2, 10), mGar, 401, 2.45, 294).castShadow = true;
    addM(grp, new THREE.BoxGeometry(14.8, 0.6, 10.8), mBlau, 401, 4.8, 294);
    var gs = baueSchild('AUTOGARAGE', '#0f172a', '#38bdf8', 9.5, 2.0);
    gs.position.set(401, 6.2, 289.0);
    grp.add(gs);

    var ls = baueSchild('LANGSAM HOCH', '#78350f', '#fef08a', 7.5, 1.6);
    ls.position.set(430, 3.8, 263);
    grp.add(ls);
    var ss = baueSchild('STEIL NACH OBEN', '#7c2d12', '#fb923c', 8.5, 1.6);
    ss.position.set(443, 6.6, 156);
    grp.add(ss);

    // 3. Flughafen Mexiko-Ost (108m Landebahn, Terminal, Hangar, Tower)
    var lb = k.landebahn;
    addM(grp, new THREE.BoxGeometry(14, 0.08, 108), mAsph, 465, 0.32, 194).receiveShadow = true;
    for (var s = 0; s < 11; s++) addM(grp, new THREE.BoxGeometry(0.65, 0.09, 4.8), mWeiss, 465, 0.325, 146 + s * 9.5);
    addM(grp, new THREE.BoxGeometry(3.5, 10.5, 3.5), mGar, 476, 5.6, 154).castShadow = true;
    addM(grp, new THREE.BoxGeometry(4.6, 1.6, 4.6), mBlau, 476, 11.4, 154);
    addM(grp, new THREE.BoxGeometry(7.5, 4.8, 13.0), mGar, 476, 2.7, 178).castShadow = true;
    addM(grp, new THREE.BoxGeometry(8.2, 0.6, 13.8), mBlau, 476, 5.3, 178);
    addM(grp, new THREE.BoxGeometry(7.0, 5.2, 18.0), mWeiss, 476, 2.9, 206).castShadow = true;
    var fs = baueSchild('FLUGHAFEN MEXIKO', '#0f172a', '#7dd3fc', 11, 2.3);
    fs.position.set(476, 13.8, 154);
    grp.add(fs);

    // 4. Feld oben rechts & F1-Überführungsbrücke im Südosten + Boxengasse
    for (var fx = 481; fx <= 501; fx += 5) {
      for (var fz = 121; fz <= 141; fz += 5) {
        addM(grp, new THREE.CylinderGeometry(0.25, 0.35, 1.4, 6), mGelb, fx, 1.05, fz);
      }
    }
    var box = k.boxengasse;
    addM(grp, new THREE.BoxGeometry(7.0, 3.6, 24.0), mGar, 531.0, 2.15, box.stopZ).castShadow = true;
    var bs = baueSchild('BOX 10 TEAMS', '#0f172a', '#2dd4bf', 10, 2.2);
    bs.position.set(531.0, 5.2, box.stopZ);
    bs.rotation.y = Math.PI * 0.5;
    grp.add(bs);

    // 5. Mexiko-Highlights im F1-Infield (Sonnentempel, Riesen-Sombrero, Kakteen, Mariachi)
    var hl = k.highlights;
    var mGold = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45 });
    var mRot = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
    var mKakt = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7 });
    // Mini Azteken-Sonnentempel
    addM(grp, new THREE.BoxGeometry(9.0, 1.8, 9.0), mGold, hl.cx, 1.2, hl.cz - 10).castShadow = true;
    addM(grp, new THREE.BoxGeometry(6.2, 1.8, 6.2), mGold, hl.cx, 2.9, hl.cz - 10).castShadow = true;
    addM(grp, new THREE.BoxGeometry(3.4, 1.8, 3.4), mRot, hl.cx, 4.6, hl.cz - 10);
    // Riesen-Sombrero-Pavillon
    addM(grp, new THREE.CylinderGeometry(4.5, 4.8, 0.45, 16), mGelb, hl.cx, 2.8, hl.cz + 6);
    addM(grp, new THREE.CylinderGeometry(1.1, 2.0, 2.4, 14), mRot, hl.cx, 4.1, hl.cz + 6);
    for (var px = -3; px <= 3; px += 6) addM(grp, new THREE.CylinderGeometry(0.2, 0.2, 2.6, 6), mStahl, hl.cx + px, 1.6, hl.cz + 6);
    // Saguaro-Kakteen-Allee
    var kPos = [[494, 210], [508, 212], [495, 240], [509, 238], [418, 238], [435, 200]];
    for (var ki = 0; ki < kPos.length; ki++) {
      var kx = kPos[ki][0], kz = kPos[ki][1], ky = me.getTerrainHeight(kx, kz);
      addM(grp, new THREE.CylinderGeometry(0.38, 0.42, 3.4, 8), mKakt, kx, ky + 1.7, kz).castShadow = true;
      addM(grp, new THREE.CylinderGeometry(0.22, 0.22, 1.3, 6), mKakt, kx - 0.55, ky + 2.2, kz, 0, 0, 0.5);
      addM(grp, new THREE.CylinderGeometry(0.22, 0.22, 1.3, 6), mKakt, kx + 0.55, ky + 2.5, kz, 0, 0, -0.5);
    }
    var hsIn = baueSchild('MEXIKO HIGHLIGHTS', '#7c2d12', '#fde047', 10, 2.1);
    hsIn.position.set(hl.cx, 6.8, hl.cz - 2);
    grp.add(hsIn);
  }

  function erstelleSchnellreiseKnoepfe(me) {
    var autoRow = document.querySelector('#eep-auto-hud .eep-car-tp') && document.querySelector('#eep-auto-hud .eep-car-tp').parentElement;
    if (autoRow && !document.getElementById('btn-tp-mexiko-garage')) {
      var b1 = document.createElement('button');
      b1.id = 'btn-tp-mexiko-garage'; b1.className = 'eep-btn eep-car-tp';
      b1.innerText = '🔧 Mexiko Autogarage';
      b1.onclick = function () {
        var gP = me.konfig.autogarage;
        if (EEP.autoComp && EEP.autoComp.teleportiereZu) {
          EEP.autoComp.teleportiereZu(gP.tpX, gP.tpY, gP.tpZ, 180);
          var z2 = window.EEP.autos && window.EEP.autos.find(function (a) { return a !== EEP.autoComp; });
          if (z2 && z2.teleportiereZu) z2.teleportiereZu(gP.tpX + 3.5, gP.tpY, gP.tpZ, 180);
        }
        if (EEP.laraComp && EEP.laraComp.teleportiereZu && window.EEP.aktiveKamera !== 8) {
          me.zustand._behaltePos = true;
          EEP.laraComp.teleportiereZu(gP.tpX - 3.0, gP.tpY, gP.tpZ, 180);
        }
      };
      autoRow.appendChild(b1);
    }
    var spkHud = document.getElementById('eep-stuntpark-hud');
    if (spkHud && !document.getElementById('btn-spk-mexiko-wueste')) {
      var b2 = document.createElement('button');
      b2.id = 'btn-spk-mexiko-wueste'; b2.className = 'eep-btn';
      b2.style.cssText = 'padding:4px 8px;background:#b45309;color:#fff;border:none;border-radius:6px;cursor:pointer;';
      b2.innerText = '🏜️ Mexiko Wüste';
      b2.onclick = function () {
        if (EEP.stuntparkUI && EEP.stuntparkUI.setBuggyPos) EEP.stuntparkUI.setBuggyPos(408, 0.85, 284, Math.PI);
      };
      spkHud.appendChild(b2);
    }
  }

  EEP.mexikoErweiterungUI = {
    init: function () {
      if (state.initialisiert || !EEP.mexikoErweiterung) return;
      var sceneEl = document.querySelector('a-scene');
      if (!sceneEl) return;
      state.initialisiert = true;
      EEP.mexikoErweiterung.initialisiere();

      var ent = document.getElementById('mexiko-erweiterung-welt') || document.createElement('a-entity');
      ent.id = 'mexiko-erweiterung-welt';
      if (!ent.parentElement) sceneEl.appendChild(ent);

      var grp = new THREE.Group();
      grp.add(baueTerrainMesh(EEP.mexikoErweiterung));
      baueBauwerkeUndWueste(grp, EEP.mexikoErweiterung);
      ent.setObject3D('mesh', grp);

      var t = setInterval(function () { erstelleSchnellreiseKnoepfe(EEP.mexikoErweiterung); }, 500);
      setTimeout(function () { clearInterval(t); }, 15000);
    }
  };

  if (document.readyState === 'complete' || document.readyState === 'interactive') EEP.mexikoErweiterungUI.init();
  else document.addEventListener('DOMContentLoaded', function () { EEP.mexikoErweiterungUI.init(); });
})();
