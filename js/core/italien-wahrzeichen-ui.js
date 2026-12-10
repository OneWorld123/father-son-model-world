/* ============================================================================
 * js/core/italien-wahrzeichen-ui.js – 3D-Wahrzeichen der Italien-Insel
 * (Kolosseum, Südtirol/Drei Zinnen/Seilbahn, Pisa, Venedig, Vesuv, Amalfi, Trevi & Gelato)
 * ============================================================================ */
(function () {
  'use strict';

  var g = typeof globalThis !== 'undefined' ? globalThis : this;
  var EEP = g.EEP = g.EEP || {};
  EEP.version = EEP.version || {};
  EEP.version.italienWahrzeichenUI = '1.0.0';

  var animState = {
    zeit: 0,
    seilbahn: null,
    gondeln: [],
    vesuvRauch: [],
    brunnenTropfen: [],
    gebauteListe: []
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

  function erzeugeSchildMesh(text, bg, fg, w, h) {
    var canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = bg || '#0f172a';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = fg || '#fef08a';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 120);
    ctx.fillStyle = fg || '#ffffff';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66);
    var tex = new THREE.CanvasTexture(canvas);
    var mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    return new THREE.Mesh(new THREE.PlaneGeometry(w || 7, h || 1.8), mat);
  }

  // --------------------------------------------------------------------------
  // 1. Kolosseum im Innenfeld (-6, -158) mit begehbaren Ost-/West-Toren
  // --------------------------------------------------------------------------
  function baueKolosseum(parent, ital) {
    var cfg = ital.konfig.wahrzeichen.kolosseum;
    var y0 = ital.getTerrainHeight(cfg.x, cfg.z);
    var grp = new THREE.Group();
    grp.position.set(cfg.x, y0, cfg.z);

    var mTravertin = new THREE.MeshStandardMaterial({ color: 0xd6b88a, roughness: 0.88 });
    var mSteinDunkel = new THREE.MeshStandardMaterial({ color: 0xa17c50, roughness: 0.92 });
    var mArenaSand = new THREE.MeshStandardMaterial({ color: 0xe7d3a8, roughness: 0.95 });

    // Arena-Boden & innere Ränge
    var boden = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.14, 28), mArenaSand);
    boden.scale.set(cfg.rx - 1.5, 1, cfg.rz - 1.5);
    boden.position.y = 0.07;
    boden.receiveShadow = true;
    grp.add(boden);

    var nSeg = 20;
    var rx = 13.2, rz = 9.8;
    var pfeilerGeo = new THREE.BoxGeometry(1.1, 2.8, 1.4);
    var bogenGeo = new THREE.BoxGeometry(3.4, 0.75, 1.45);
    var sitzGeo = new THREE.BoxGeometry(3.2, 1.4, 2.2);

    for (var i = 0; i < nSeg; i++) {
      var ang = (i / nSeg) * Math.PI * 2;
      var kx = Math.cos(ang) * rx;
      var kz = Math.sin(ang) * rz;
      var tx = -Math.sin(ang) * rx;
      var tz = Math.cos(ang) * rz;
      var yaw = -Math.atan2(tz, tx);

      // Ost-Tor (i === 0) und West-Tor (i === 10) bleiben begehbar frei!
      if (i === 0 || i === 10) {
        addM(grp, new THREE.BoxGeometry(4.6, 0.9, 1.8), mSteinDunkel, kx, 5.2, kz, 0, yaw, 0);
        continue;
      }

      // Etage 1 & 2 (durchgehend)
      var pf1 = addM(grp, pfeilerGeo, mTravertin, kx, 1.4, kz, 0, yaw, 0);
      pf1.castShadow = true;
      addM(grp, bogenGeo, mSteinDunkel, kx, 2.9, kz, 0, yaw, 0);
      addM(grp, pfeilerGeo, mTravertin, kx, 4.4, kz, 0, yaw, 0);
      addM(grp, bogenGeo, mSteinDunkel, kx, 5.9, kz, 0, yaw, 0);

      // Etage 3 (Südbogen teilweise historisch offen/eingestürzt)
      if (i < 12 || i > 17) {
        addM(grp, pfeilerGeo, mTravertin, kx, 7.2, kz, 0, yaw, 0);
        addM(grp, bogenGeo, mSteinDunkel, kx, 8.6, kz, 0, yaw, 0);
      }

      // Innere Sitzstufen
      addM(grp, sitzGeo, mSteinDunkel, Math.cos(ang) * (rx - 2.3), 0.75, Math.sin(ang) * (rz - 2.0), 0, yaw, 0);
    }

    var schild = erzeugeSchildMesh('COLOSSEO ROMA', '#451a03', '#fde68a', 7.5, 1.8);
    schild.position.set(0, 10.6, 0);
    grp.add(schild);

    parent.add(grp);
    animState.gebauteListe.push('Kolosseum');
  }

  // --------------------------------------------------------------------------
  // 2. Südtirol im Westen: Drei Zinnen, Almhütte, Apfelplantage, Weinberge & Seilbahn
  // --------------------------------------------------------------------------
  function baueSuedtirol(parent, ital) {
    var grp = new THREE.Group();
    var mFels = new THREE.MeshStandardMaterial({ color: 0xb5aba0, roughness: 0.92 });
    var mSchnee = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
    var mHolz = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
    var mDach = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.8 });
    var mGruen = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 });
    var mApfel = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
    var mTraube = new THREE.MeshStandardMaterial({ color: 0x6b21a8, roughness: 0.5 });

    // Drei Zinnen-Gipfelkappen auf den Bergkegeln
    var zinnen = [
      { x: -72, y: 24.5, z: -165, h: 7.5, r: 2.2 },
      { x: -67, y: 27.5, z: -158, h: 9.0, r: 2.6 },
      { x: -64, y: 22.8, z: -170, h: 7.0, r: 2.1 }
    ];
    for (var i = 0; i < zinnen.length; i++) {
      var zn = zinnen[i];
      var turm = addM(grp, new THREE.ConeGeometry(zn.r, zn.h, 6), mFels, zn.x, zn.y, zn.z);
      turm.castShadow = true;
      addM(grp, new THREE.ConeGeometry(zn.r * 0.52, zn.h * 0.45, 6), mSchnee, zn.x, zn.y + zn.h * 0.28, zn.z);
    }

    // Almhütte mit Holzbalkon & Blumenkästen
    var ah = ital.konfig.wahrzeichen.almhuette;
    var ay = ital.getTerrainHeight(ah.x, ah.z);
    var alm = new THREE.Group();
    alm.position.set(ah.x, ay, ah.z);
    alm.rotation.y = 0.25;
    addM(alm, new THREE.BoxGeometry(5.8, 3.0, 4.6), mHolz, 0, 1.5, 0).castShadow = true;
    addM(alm, new THREE.BoxGeometry(6.4, 0.35, 1.1), mHolz, 0, 2.2, 2.7);
    addM(alm, new THREE.BoxGeometry(5.8, 0.28, 0.4), mApfel, 0, 2.5, 3.1);
    var dach = addM(alm, new THREE.ConeGeometry(4.7, 2.3, 4), mDach, 0, 4.1, 0, 0, Math.PI * 0.25, 0);
    dach.castShadow = true;
    var aSchild = erzeugeSchildMesh('SUEDTIROL ALM', '#78350f', '#fef08a', 5.8, 1.4);
    aSchild.position.set(0, 5.8, 0);
    alm.add(aSchild);
    grp.add(alm);

    // Apfelplantage & Weinberge
    var stammG = new THREE.CylinderGeometry(0.16, 0.2, 1.3, 6);
    var kroneG = new THREE.SphereGeometry(0.95, 8, 7);
    var apfelG = new THREE.SphereGeometry(0.14, 6, 5);
    for (var ax = -65; ax <= -57; ax += 4) {
      for (var az = -148; az <= -142; az += 3) {
        var hy = ital.getTerrainHeight(ax, az);
        addM(grp, stammG, mHolz, ax, hy + 0.65, az);
        addM(grp, kroneG, mGruen, ax, hy + 1.85, az);
        addM(grp, apfelG, mApfel, ax + 0.6, hy + 1.9, az + 0.4);
        addM(grp, apfelG, mApfel, ax - 0.5, hy + 2.1, az - 0.4);
      }
    }
    for (var wx = -74; wx <= -68; wx += 2.5) {
      var wy = ital.getTerrainHeight(wx, -142);
      addM(grp, new THREE.BoxGeometry(0.4, 1.1, 7.0), mGruen, wx, wy + 0.55, -142);
      addM(grp, apfelG, mTraube, wx, wy + 0.85, -140);
      addM(grp, apfelG, mTraube, wx, wy + 0.85, -144);
    }

    // Seilbahn Tal -> Berg (Drei Zinnen)
    var sbStart = new THREE.Vector3(-61, ital.getTerrainHeight(-61, -146) + 2.6, -146);
    var sbEnde = new THREE.Vector3(-66.5, 22.0, -158.0);
    var seilDir = new THREE.Vector3().subVectors(sbEnde, sbStart);
    var seilLen = seilDir.length();
    var seilMid = new THREE.Vector3().addVectors(sbStart, sbEnde).multiplyScalar(0.5);
    var seilMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, seilLen, 6),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7 })
    );
    seilMesh.position.copy(seilMid);
    seilMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), seilDir.clone().normalize());
    grp.add(seilMesh);

    var gondel = new THREE.Group();
    addM(gondel, new THREE.BoxGeometry(1.5, 1.3, 1.5), mApfel, 0, -1.1, 0);
    addM(gondel, new THREE.BoxGeometry(1.55, 0.4, 1.55), mSchnee, 0, -0.5, 0);
    addM(gondel, new THREE.CylinderGeometry(0.05, 0.05, 0.8, 5), mFels, 0, -0.2, 0);
    gondel.position.copy(seilMid);
    grp.add(gondel);
    animState.seilbahn = { mesh: gondel, start: sbStart, ende: sbEnde };

    parent.add(grp);
    animState.gebauteListe.push('Drei Zinnen');
    animState.gebauteListe.push('Almhütte');
  }

  // --------------------------------------------------------------------------
  // 3. Schiefer Turm von Pisa (18, -162) mit ~4° Neigung
  // --------------------------------------------------------------------------
  function bauePisa(parent, ital) {
    var p = ital.konfig.wahrzeichen.pisa;
    var y0 = ital.getTerrainHeight(p.x, p.z);
    var grp = new THREE.Group();
    grp.position.set(p.x, y0, p.z);

    var marmor = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
    var saeulen = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });

    var schief = new THREE.Group();
    schief.rotation.z = -0.075; // ~4.3 Grad Neigung

    addM(schief, new THREE.CylinderGeometry(2.3, 2.5, 2.2, 16), marmor, 0, 1.1, 0).castShadow = true;
    for (var et = 0; et < 5; et++) {
      var ey = 2.2 + et * 1.9 + 0.95;
      addM(schief, new THREE.CylinderGeometry(2.05, 2.1, 1.75, 16), marmor, 0, ey, 0).castShadow = true;
      addM(schief, new THREE.TorusGeometry(2.15, 0.14, 6, 16), saeulen, 0, ey + 0.85, 0, Math.PI * 0.5, 0, 0);
    }
    addM(schief, new THREE.CylinderGeometry(1.5, 1.65, 2.2, 14), saeulen, 0, 12.8, 0).castShadow = true;
    grp.add(schief);

    var pSchild = erzeugeSchildMesh('PISA', '#f8fafc', '#0f172a', 4.4, 1.4);
    pSchild.position.set(0, 15.2, 0);
    grp.add(pSchild);

    parent.add(grp);
    animState.gebauteListe.push('Pisa');
  }

  // --------------------------------------------------------------------------
  // 4. Venedig (58, -94): Kanäle, Rialto-Brücke, Gondeln & Campanile
  // --------------------------------------------------------------------------
  function baueVenedig(parent, ital) {
    var v = ital.konfig.wahrzeichen.venedig;
    var y0 = ital.getTerrainHeight(v.x, v.z);
    var grp = new THREE.Group();
    grp.position.set(v.x, y0, v.z);

    var mKanal = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.12, metalness: 0.7 });
    var mBruecke = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 });
    var mZiegel = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 });
    var mGondel = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.3 });
    var mGold = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.6 });

    // Kanalkreuz
    addM(grp, new THREE.BoxGeometry(20, 0.08, 3.6), mKanal, 0, 0.06, 0);
    addM(grp, new THREE.BoxGeometry(3.4, 0.08, 16), mKanal, -2, 0.06, 0);

    // Rialto-Bogenbrücke
    addM(grp, new THREE.BoxGeometry(2.6, 1.4, 4.8), mBruecke, -6, 0.9, 0).castShadow = true;

    // 3 schaukelnde Gondeln
    var gOffsets = [[-1, 0, 0], [4.5, 0.4, 0.2], [-2, -4.5, Math.PI * 0.5]];
    for (var gi = 0; gi < gOffsets.length; gi++) {
      var gMesh = new THREE.Group();
      addM(gMesh, new THREE.BoxGeometry(2.6, 0.28, 0.65), mGondel, 0, 0.2, 0);
      addM(gMesh, new THREE.ConeGeometry(0.18, 0.55, 5), mGold, 1.3, 0.45, 0);
      gMesh.position.set(gOffsets[gi][0], 0.06, gOffsets[gi][1]);
      gMesh.rotation.y = gOffsets[gi][2];
      grp.add(gMesh);
      animState.gondeln.push({ mesh: gMesh, basisY: 0.06, phase: gi * 1.4 });
    }

    // Campanile & Palazzi
    addM(grp, new THREE.BoxGeometry(3.2, 11.5, 3.2), mZiegel, 4.0, 5.75, 2.0).castShadow = true;
    addM(grp, new THREE.ConeGeometry(2.4, 3.4, 4), new THREE.MeshStandardMaterial({ color: 0x15803d }), 4.0, 13.2, 2.0, 0, Math.PI * 0.25, 0);
    addM(grp, new THREE.BoxGeometry(4.5, 3.8, 3.6), new THREE.MeshStandardMaterial({ color: 0xfde047 }), -7.5, 1.9, -4.5).castShadow = true;
    addM(grp, new THREE.BoxGeometry(4.2, 3.5, 3.4), new THREE.MeshStandardMaterial({ color: 0xfb7185 }), 7.5, 1.75, -4.2).castShadow = true;

    var vSchild = erzeugeSchildMesh('VENEZIA', '#0f172a', '#7dd3fc', 5.6, 1.5);
    vSchild.position.set(4.0, 16.0, 2.0);
    grp.add(vSchild);

    parent.add(grp);
    animState.gebauteListe.push('Venedig');
  }

  // --------------------------------------------------------------------------
  // 5. Vesuv (64, -196) mit ruhigem Krater & leichter Rauchfahne
  // --------------------------------------------------------------------------
  function baueVesuv(parent, ital) {
    var v = ital.konfig.wahrzeichen.vesuv;
    var grp = new THREE.Group();
    grp.position.set(v.x, 0, v.z);

    var mKrater = new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.95 });
    var mWarm = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.55 });
    var mRauch = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.45 });

    addM(grp, new THREE.TorusGeometry(2.8, 0.75, 8, 18), mKrater, 0, 20.6, 0, Math.PI * 0.5, 0, 0);
    addM(grp, new THREE.CircleGeometry(2.2, 14), mWarm, 0, 19.6, 0, -Math.PI * 0.5, 0, 0);

    for (var ri = 0; ri < 8; ri++) {
      var rMesh = new THREE.Mesh(new THREE.SphereGeometry(0.8 + (ri % 3) * 0.35, 7, 6), mRauch);
      var by = 21.0 + ri * 1.4;
      rMesh.position.set((Math.random() - 0.5) * 1.6, by, (Math.random() - 0.5) * 1.6);
      grp.add(rMesh);
      animState.vesuvRauch.push({ mesh: rMesh, baseY: 20.8, maxY: 31.5, speed: 1.4 + ri * 0.15 });
    }

    var vs = erzeugeSchildMesh('VESUVIO', '#292524', '#fb923c', 5.8, 1.5);
    vs.position.set(0, 25.0, 0);
    grp.add(vs);

    parent.add(grp);
    animState.gebauteListe.push('Vesuv');
  }

  // --------------------------------------------------------------------------
  // 6. Amalfiküste (76.5, -148): bunte Hanghäuser, Zitronen & Sonnenschirme
  // --------------------------------------------------------------------------
  function baueAmalfi(parent, ital) {
    var a = ital.konfig.wahrzeichen.amalfi;
    var grp = new THREE.Group();
    var farben = [0xf472b6, 0xfacc15, 0xfb923c, 0x60a5fa, 0xf87171, 0xfef08a];
    var mDach = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.8 });
    var mZypresse = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.9 });
    var mStamm = new THREE.MeshStandardMaterial({ color: 0x5c2e14, roughness: 0.9 });
    var mSchirm = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.7 });
    var mSchirm2 = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.7 });

    var haeuser = [
      [75.5, -154], [77.5, -151], [76.0, -147], [78.5, -144],
      [75.5, -141], [79.0, -149], [77.0, -156], [79.2, -154]
    ];
    for (var i = 0; i < haeuser.length; i++) {
      var hx = haeuser[i][0], hz = haeuser[i][1];
      var hy = ital.getTerrainHeight(hx, hz);
      var matH = new THREE.MeshStandardMaterial({ color: farben[i % farben.length], roughness: 0.85 });
      addM(grp, new THREE.BoxGeometry(2.3, 2.2, 2.3), matH, hx, hy + 1.1, hz).castShadow = true;
      addM(grp, new THREE.BoxGeometry(2.5, 0.25, 2.5), mDach, hx, hy + 2.3, hz);
    }

    // Zypressen & bunte Sonnenschirme am Strand
    for (var zi = 0; zi < 4; zi++) {
      var zx = 74.0 + (zi % 2) * 5.0;
      var zz = -157.0 + zi * 5.5;
      var zy = ital.getTerrainHeight(zx, zz);
      addM(grp, new THREE.CylinderGeometry(0.15, 0.18, 1.0, 6), mStamm, zx, zy + 0.5, zz);
      addM(grp, new THREE.ConeGeometry(0.85, 3.6, 7), mZypresse, zx, zy + 2.6, zz);

      var sx = 81.5, sz = -155.0 + zi * 4.8;
      var sy = ital.getTerrainHeight(sx, sz);
      addM(grp, new THREE.CylinderGeometry(0.06, 0.06, 1.5, 6), mStamm, sx, sy + 0.75, sz);
      addM(grp, new THREE.ConeGeometry(1.1, 0.5, 8), zi % 2 === 0 ? mSchirm : mSchirm2, sx, sy + 1.55, sz);
    }

    var as = erzeugeSchildMesh('AMALFI', '#0369a1', '#fef08a', 5.0, 1.4);
    as.position.set(a.x, ital.getTerrainHeight(a.x, a.z) + 5.2, a.z);
    grp.add(as);

    parent.add(grp);
    animState.gebauteListe.push('Amalfi');
  }

  // --------------------------------------------------------------------------
  // 7. Trevi-Brunnen (-24, -138) & Gelateria (-14, -136)
  // --------------------------------------------------------------------------
  function baueTreviUndGelato(parent, ital) {
    var tr = ital.konfig.wahrzeichen.trevi;
    var ge = ital.konfig.wahrzeichen.gelateria;
    var ty = ital.getTerrainHeight(tr.x, tr.z);

    var mMarmor = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65 });
    var mWasser = new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.12, metalness: 0.5 });
    var mTropfen = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });

    var tGrp = new THREE.Group();
    tGrp.position.set(tr.x, ty, tr.z);
    addM(tGrp, new THREE.BoxGeometry(6.8, 3.8, 1.2), mMarmor, 0, 1.9, -1.5).castShadow = true;
    addM(tGrp, new THREE.CylinderGeometry(3.4, 3.6, 0.45, 16), mMarmor, 0, 0.22, 0.6);
    addM(tGrp, new THREE.CylinderGeometry(3.0, 3.0, 0.12, 16), mWasser, 0, 0.44, 0.6);
    for (var ti = 0; ti < 10; ti++) {
      var trM = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 5), mTropfen);
      trM.position.set((Math.random() - 0.5) * 2.2, 0.6 + (ti % 4) * 0.35, 0.3 + (Math.random() - 0.5) * 1.4);
      tGrp.add(trM);
      animState.brunnenTropfen.push({ mesh: trM, phase: ti * 0.7, bx: trM.position.x, bz: trM.position.z });
    }
    parent.add(tGrp);
    animState.gebauteListe.push('Trevi-Brunnen');

    // Gelateria mit Rieseneis
    var gy = ital.getTerrainHeight(ge.x, ge.z);
    var gGrp = new THREE.Group();
    gGrp.position.set(ge.x, gy, ge.z);
    addM(gGrp, new THREE.BoxGeometry(4.4, 2.8, 3.6), new THREE.MeshStandardMaterial({ color: 0xfef3c7 }), 0, 1.4, 0).castShadow = true;
    addM(gGrp, new THREE.BoxGeometry(4.6, 0.35, 1.2), new THREE.MeshStandardMaterial({ color: 0xef4444 }), 0, 2.3, 2.1, 0.3, 0, 0);
    addM(gGrp, new THREE.ConeGeometry(0.45, 1.2, 8), new THREE.MeshStandardMaterial({ color: 0xd97706 }), 0, 3.4, 0, Math.PI, 0, 0);
    addM(gGrp, new THREE.SphereGeometry(0.45, 8, 7), new THREE.MeshStandardMaterial({ color: 0xf472b6 }), -0.3, 4.1, 0);
    addM(gGrp, new THREE.SphereGeometry(0.45, 8, 7), new THREE.MeshStandardMaterial({ color: 0x86efac }), 0.3, 4.1, 0);
    addM(gGrp, new THREE.SphereGeometry(0.42, 8, 7), new THREE.MeshStandardMaterial({ color: 0xfde047 }), 0.0, 4.6, 0);
    var gs = erzeugeSchildMesh('GELATO', '#be185d', '#fef08a', 4.4, 1.2);
    gs.position.set(0, 5.6, 0);
    gGrp.add(gs);
    parent.add(gGrp);
  }

  function baueAlle(parent, ital) {
    animState.seilbahn = null;
    animState.gondeln = [];
    animState.vesuvRauch = [];
    animState.brunnenTropfen = [];
    animState.gebauteListe = [];

    baueKolosseum(parent, ital);
    baueSuedtirol(parent, ital);
    bauePisa(parent, ital);
    baueVenedig(parent, ital);
    baueVesuv(parent, ital);
    baueAmalfi(parent, ital);
    baueTreviUndGelato(parent, ital);
  }

  function tick(dt) {
    var step = Math.max(0, Math.min(dt || 0.016, 0.08));
    animState.zeit += step;

    if (animState.seilbahn) {
      var f = 0.5 + 0.5 * Math.sin(animState.zeit * 0.45);
      animState.seilbahn.mesh.position.lerpVectors(animState.seilbahn.start, animState.seilbahn.ende, f);
    }
    for (var i = 0; i < animState.gondeln.length; i++) {
      var gd = animState.gondeln[i];
      gd.mesh.rotation.z = Math.sin(animState.zeit * 1.8 + gd.phase) * 0.05;
      gd.mesh.position.y = gd.basisY + Math.sin(animState.zeit * 2.1 + gd.phase) * 0.03;
    }
    for (var r = 0; r < animState.vesuvRauch.length; r++) {
      var vr = animState.vesuvRauch[r];
      vr.mesh.position.y += vr.speed * step;
      if (vr.mesh.position.y > vr.maxY) {
        vr.mesh.position.y = vr.baseY;
      }
    }
    for (var b = 0; b < animState.brunnenTropfen.length; b++) {
      var br = animState.brunnenTropfen[b];
      var h = Math.abs(Math.sin(animState.zeit * 3.6 + br.phase));
      br.mesh.position.y = 0.55 + h * 1.25;
    }
  }

  function liste() {
    return animState.gebauteListe.slice();
  }

  EEP.italienWahrzeichenUI = {
    baueAlle: baueAlle,
    tick: tick,
    liste: liste
  };
})();
