import * as THREE from 'three';
import type { ProceduralModelType } from '../types/cafetina';

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createLatteArtTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 250);
  grad.addColorStop(0, '#c88d55');
  grad.addColorStop(0.55, '#8c5327');
  grad.addColorStop(0.88, '#4a2610');
  grad.addColorStop(1, '#2a1306');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Rosetta microfoam leaves
  ctx.save();
  ctx.translate(256, 256);
  for (let i = -4; i <= 4; i++) {
    const y = i * 26;
    const w = Math.max(24, 130 - Math.abs(i) * 20);
    ctx.fillStyle = 'rgba(248, 236, 214, 0.92)';
    ctx.beginPath();
    ctx.ellipse(0, y, w, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Heart crest
  ctx.fillStyle = 'rgba(255, 248, 235, 0.96)';
  ctx.beginPath();
  ctx.arc(-20, -128, 24, 0, Math.PI * 2);
  ctx.arc(20, -128, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBloodOrangeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#4c110d';
  ctx.fillRect(0, 0, 256, 256);
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fillStyle = '#8b1e16';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(128, 128, 102, 0, Math.PI * 2);
  ctx.fillStyle = '#c83e21';
  ctx.fill();
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(248, 215, 175, 0.65)';
    ctx.fillRect(10, -2, 86, 4);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadow(radius = 1.8): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.02;
  return mesh;
}

export interface BuiltProceduralScene {
  root: THREE.Group;
  animatedParts: {
    beans?: THREE.InstancedMesh;
    steam?: THREE.Group;
    splash?: THREE.Group;
    pourStream?: THREE.Mesh;
    explodeLayers?: { object: THREE.Object3D; baseY: number; offset: number }[];
  };
  dispose: () => void;
}

export function buildProceduralModel(
  type: ProceduralModelType,
  options: { isSoftwareGl: boolean; isDark: boolean; withBeans?: boolean }
): BuiltProceduralScene {
  const root = new THREE.Group();
  const animatedParts: BuiltProceduralScene['animatedParts'] = {
    explodeLayers: [],
  };
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const accentMetalMat = track(
    new THREE.MeshPhysicalMaterial({
      color: options.isDark ? 0xb5c289 : 0x8d824e,
      metalness: 0.88,
      roughness: 0.2,
      clearcoat: 0.55,
    })
  );
  const ceramicBodyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: options.isDark ? 0x1e221b : 0xfbfaf6,
      metalness: 0.04,
      roughness: 0.22,
      clearcoat: 0.65,
    })
  );
  const porcelainMat = track(
    new THREE.MeshPhysicalMaterial({
      color: options.isDark ? 0x262b22 : 0xffffff,
      metalness: 0.04,
      roughness: 0.2,
      clearcoat: 0.65,
    })
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf9fbf6,
      metalness: 0.02,
      roughness: 0.08,
      transmission: options.isSoftwareGl ? 0 : 0.88,
      transparent: true,
      opacity: options.isSoftwareGl ? 0.38 : 1,
      ior: 1.52,
      thickness: 0.6,
      depthWrite: false,
    })
  );

  const goldMat = accentMetalMat;
  const obsidianMat = ceramicBodyMat;

  root.add(createContactShadow(1.65));

  if (type === 'espresso_cup') {
    const saucerPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.75, 0.02),
      new THREE.Vector2(1.22, 0.14),
      new THREE.Vector2(1.25, 0.19),
      new THREE.Vector2(0.7, 0.09),
      new THREE.Vector2(0, 0.07),
    ];
    const saucer = new THREE.Mesh(track(new THREE.LatheGeometry(saucerPts, 48)), obsidianMat);
    saucer.castShadow = true;
    saucer.receiveShadow = true;
    root.add(saucer);
    animatedParts.explodeLayers?.push({ object: saucer, baseY: 0, offset: -0.35 });

    const saucerRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.95, 0.022, 16, 48)), goldMat);
    saucerRing.rotation.x = Math.PI / 2;
    saucerRing.position.y = 0.13;
    root.add(saucerRing);

    const cupGroup = new THREE.Group();
    const cupPts = [
      new THREE.Vector2(0, 0.08),
      new THREE.Vector2(0.42, 0.08),
      new THREE.Vector2(0.76, 0.55),
      new THREE.Vector2(0.84, 1.08),
      new THREE.Vector2(0.79, 1.1),
      new THREE.Vector2(0.71, 0.58),
      new THREE.Vector2(0.38, 0.14),
      new THREE.Vector2(0, 0.14),
    ];
    const cupMesh = new THREE.Mesh(track(new THREE.LatheGeometry(cupPts, 48)), obsidianMat);
    cupMesh.castShadow = true;
    cupGroup.add(cupMesh);

    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.815, 0.032, 20, 48)), goldMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.09;
    cupGroup.add(rim);

    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.76, 0.88, 0),
      new THREE.Vector3(1.16, 0.92, 0),
      new THREE.Vector3(1.14, 0.48, 0),
      new THREE.Vector3(0.66, 0.38, 0),
    ]);
    const handle = new THREE.Mesh(track(new THREE.TubeGeometry(handleCurve, 28, 0.065, 16, false)), obsidianMat);
    handle.castShadow = true;
    cupGroup.add(handle);

    const latteTex = track(createLatteArtTexture());
    const cremaMat = track(
      new THREE.MeshStandardMaterial({
        map: latteTex,
        roughness: 0.35,
        metalness: 0.05,
      })
    );
    const crema = new THREE.Mesh(track(new THREE.CircleGeometry(0.76, 40)), cremaMat);
    crema.rotation.x = -Math.PI / 2;
    crema.position.y = 1.01;
    cupGroup.add(crema);
    animatedParts.explodeLayers?.push({ object: crema, baseY: 1.01, offset: 0.45 });

    // Espresso splash crown
    const splashGroup = new THREE.Group();
    const espressoMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x3b1b0a,
        roughness: 0.12,
        metalness: 0.05,
        clearcoat: 1,
      })
    );
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const drop = new THREE.Mesh(track(new THREE.SphereGeometry(0.055 + (i % 2) * 0.02, 16, 16)), espressoMat);
      drop.position.set(Math.cos(a) * 0.56, 1.24 + (i % 3) * 0.11, Math.sin(a) * 0.56);
      drop.scale.set(0.8, 1.4, 0.8);
      splashGroup.add(drop);
    }
    cupGroup.add(splashGroup);
    animatedParts.splash = splashGroup;

    // Rising steam wisps
    const steamGroup = new THREE.Group();
    const steamMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xf7e7ce,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      })
    );
    for (let i = 0; i < 3; i++) {
      const sCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3((i - 1) * 0.18, 1.15, 0),
        new THREE.Vector3((i - 1) * 0.24 + 0.08, 1.55, 0.06),
        new THREE.Vector3((i - 1) * 0.14 - 0.06, 1.95, -0.05),
      ]);
      const ribbon = new THREE.Mesh(track(new THREE.TubeGeometry(sCurve, 20, 0.032, 8, false)), steamMat);
      steamGroup.add(ribbon);
    }
    cupGroup.add(steamGroup);
    animatedParts.steam = steamGroup;

    // Gold espresso spoon
    const spoonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.05, 0.18, 0.45),
      new THREE.Vector3(-0.35, 0.15, 0.85),
    ]);
    const spoonStem = new THREE.Mesh(track(new THREE.TubeGeometry(spoonCurve, 12, 0.022, 8, false)), goldMat);
    root.add(spoonStem);

    root.add(cupGroup);
  } else if (type === 'iced_glass') {
    const glassPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.5, 0),
      new THREE.Vector2(0.58, 1.58),
      new THREE.Vector2(0.55, 1.6),
      new THREE.Vector2(0.47, 0.1),
      new THREE.Vector2(0, 0.1),
    ];
    const glass = new THREE.Mesh(track(new THREE.LatheGeometry(glassPts, 32)), glassMat);
    glass.renderOrder = 3;
    root.add(glass);

    const brewMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x3a1c0b,
        roughness: 0.15,
        clearcoat: 0.9,
      })
    );
    const brewCore = new THREE.Mesh(track(new THREE.CylinderGeometry(0.52, 0.45, 1.28, 32)), brewMat);
    brewCore.position.y = 0.74;
    root.add(brewCore);

    const creamMat = track(new THREE.MeshStandardMaterial({ color: 0xf2dfc2, roughness: 0.45 }));
    const swirlCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.28, 1.32, 0),
      new THREE.Vector3(0, 1.0, 0.3),
      new THREE.Vector3(-0.28, 0.7, 0),
      new THREE.Vector3(0, 0.45, -0.25),
    ]);
    const swirl = new THREE.Mesh(track(new THREE.TubeGeometry(swirlCurve, 32, 0.055, 12, false)), creamMat);
    root.add(swirl);

    const iceMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xe8f4f8,
        roughness: 0.08,
        transparent: true,
        opacity: 0.68,
      })
    );
    for (let i = 0; i < 4; i++) {
      const ice = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.24, 0.26)), iceMat);
      ice.position.set(Math.cos(i * 1.6) * 0.18, 1.15 + (i % 2) * 0.22, Math.sin(i * 1.6) * 0.18);
      ice.rotation.set(i * 0.4, i * 0.7, 0.3);
      root.add(ice);
    }

    const foam = new THREE.Mesh(track(new THREE.CylinderGeometry(0.53, 0.52, 0.16, 32)), creamMat);
    foam.position.y = 1.44;
    root.add(foam);
    animatedParts.explodeLayers?.push({ object: foam, baseY: 1.44, offset: 0.4 });

    const strawCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.1, 0.25, 0),
      new THREE.Vector3(0.24, 1.85, 0.05),
    ]);
    const straw = new THREE.Mesh(track(new THREE.TubeGeometry(strawCurve, 12, 0.032, 12, false)), goldMat);
    root.add(straw);
  } else if (type === 'signature_coupe' || type === 'mocktail_coupe') {
    const coupePts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.52, 0.02),
      new THREE.Vector2(0.08, 0.12),
      new THREE.Vector2(0.06, 0.85),
      new THREE.Vector2(0.68, 1.05),
      new THREE.Vector2(0.74, 1.42),
      new THREE.Vector2(0.7, 1.42),
      new THREE.Vector2(0.62, 1.08),
      new THREE.Vector2(0, 0.96),
    ];
    const coupe = new THREE.Mesh(track(new THREE.LatheGeometry(coupePts, 40)), glassMat);
    coupe.renderOrder = 3;
    root.add(coupe);

    const liquidColor = type === 'mocktail_coupe' ? 0xd96b27 : 0xc89b3c;
    const liquid = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.68, 0.42, 0.34, 36)),
      track(
        new THREE.MeshPhysicalMaterial({
          color: liquidColor,
          roughness: 0.1,
          transmission: options.isSoftwareGl ? 0 : 0.45,
          transparent: true,
          opacity: 0.9,
        })
      )
    );
    liquid.position.y = 1.18;
    root.add(liquid);

    const citrusTex = track(createBloodOrangeTexture());
    const citrusMat = track(new THREE.MeshStandardMaterial({ map: citrusTex, roughness: 0.6 }));
    const orange = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 28)), citrusMat);
    orange.position.set(0.48, 1.46, 0.1);
    orange.rotation.set(0.3, 0.2, -0.7);
    root.add(orange);
    animatedParts.explodeLayers?.push({ object: orange, baseY: 1.46, offset: 0.35 });

    const rosemaryMat = track(new THREE.MeshStandardMaterial({ color: 0x3b6331, roughness: 0.7 }));
    const sprig = new THREE.Mesh(track(new THREE.CylinderGeometry(0.02, 0.025, 0.72, 8)), rosemaryMat);
    sprig.position.set(0.28, 1.54, -0.1);
    sprig.rotation.z = -0.5;
    root.add(sprig);
  } else if (type === 'chocolate_cake' || type === 'pastry_dome') {
    const plate = new THREE.Mesh(track(new THREE.CylinderGeometry(1.25, 1.1, 0.09, 48)), obsidianMat);
    plate.position.y = 0.05;
    plate.receiveShadow = true;
    root.add(plate);

    const spongeMat = track(new THREE.MeshStandardMaterial({ color: 0x2d170d, roughness: 0.85 }));
    const ganacheMat = track(new THREE.MeshPhysicalMaterial({ color: 0x1a0b05, roughness: 0.14, clearcoat: 0.9 }));

    if (type === 'chocolate_cake') {
      const wedge = new THREE.Shape();
      wedge.moveTo(0, 0);
      wedge.lineTo(1.1, -0.46);
      wedge.quadraticCurveTo(1.25, 0, 1.1, 0.46);
      wedge.closePath();

      const layer1 = new THREE.Mesh(
        track(new THREE.ExtrudeGeometry(wedge, { depth: 0.28, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 })),
        spongeMat
      );
      layer1.rotation.x = -Math.PI / 2;
      layer1.position.set(-0.55, 0.1, 0);
      layer1.castShadow = true;
      root.add(layer1);

      const midGanache = new THREE.Mesh(
        track(new THREE.ExtrudeGeometry(wedge, { depth: 0.14, bevelEnabled: false })),
        ganacheMat
      );
      midGanache.rotation.x = -Math.PI / 2;
      midGanache.position.set(-0.55, 0.4, 0);
      root.add(midGanache);
      animatedParts.explodeLayers?.push({ object: midGanache, baseY: 0.4, offset: 0.2 });

      const layer2 = new THREE.Mesh(
        track(new THREE.ExtrudeGeometry(wedge, { depth: 0.32, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 })),
        spongeMat
      );
      layer2.rotation.x = -Math.PI / 2;
      layer2.position.set(-0.55, 0.55, 0);
      root.add(layer2);
      animatedParts.explodeLayers?.push({ object: layer2, baseY: 0.55, offset: 0.42 });

      const glazeTop = new THREE.Mesh(
        track(new THREE.ExtrudeGeometry(wedge, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03 })),
        ganacheMat
      );
      glazeTop.rotation.x = -Math.PI / 2;
      glazeTop.position.set(-0.55, 0.89, 0);
      root.add(glazeTop);
      animatedParts.explodeLayers?.push({ object: glazeTop, baseY: 0.89, offset: 0.65 });

      // 24K Gold Leaf Flakes
      for (let i = 0; i < 4; i++) {
        const flake = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.015, 0.1)), goldMat);
        flake.position.set(-0.05 + i * 0.14, 1.0, (i % 2 === 0 ? 1 : -1) * 0.1);
        flake.rotation.y = i * 0.8;
        root.add(flake);
      }
    } else {
      // Italian Mascarpone Tiramisu with Savoiardi, Cream & Cocoa Layers
      const mascarponeMat = track(
        new THREE.MeshPhysicalMaterial({ color: 0xf9f3e3, roughness: 0.42, clearcoat: 0.15 })
      );
      const savoiardiMat = track(
        new THREE.MeshStandardMaterial({ color: 0x6b3e21, roughness: 0.85 })
      );
      const cocoaMat = track(
        new THREE.MeshStandardMaterial({ color: 0x3b1b0e, roughness: 0.96 })
      );

      const baseBiscuit = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.18, 0.2, 0.92)),
        savoiardiMat
      );
      baseBiscuit.position.y = 0.2;
      root.add(baseBiscuit);

      const cream1 = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.22, 0.24, 0.95)),
        mascarponeMat
      );
      cream1.position.y = 0.42;
      root.add(cream1);
      animatedParts.explodeLayers?.push({ object: cream1, baseY: 0.42, offset: 0.2 });

      const midBiscuit = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.18, 0.18, 0.92)),
        savoiardiMat
      );
      midBiscuit.position.y = 0.63;
      root.add(midBiscuit);
      animatedParts.explodeLayers?.push({ object: midBiscuit, baseY: 0.63, offset: 0.4 });

      const creamTop = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.22, 0.22, 0.95)),
        mascarponeMat
      );
      creamTop.position.y = 0.83;
      root.add(creamTop);
      animatedParts.explodeLayers?.push({ object: creamTop, baseY: 0.83, offset: 0.58 });

      const cocoaDust = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.2, 0.04, 0.93)),
        cocoaMat
      );
      cocoaDust.position.y = 0.96;
      root.add(cocoaDust);
      animatedParts.explodeLayers?.push({ object: cocoaDust, baseY: 0.96, offset: 0.76 });

      const curl = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.16, 0.045, 14, 28)),
        track(new THREE.MeshStandardMaterial({ color: 0xdab276, roughness: 0.72 }))
      );
      curl.position.y = 1.12;
      root.add(curl);
      animatedParts.explodeLayers?.push({ object: curl, baseY: 1.12, offset: 0.9 });
    }
  } else if (type === 'gelato_bowl') {
    const bowlPts = [
      new THREE.Vector2(0, 0.02),
      new THREE.Vector2(0.5, 0.04),
      new THREE.Vector2(0.95, 0.52),
      new THREE.Vector2(0.88, 0.54),
      new THREE.Vector2(0.45, 0.12),
      new THREE.Vector2(0, 0.1),
    ];
    const bowl = new THREE.Mesh(track(new THREE.LatheGeometry(bowlPts, 40)), obsidianMat);
    root.add(bowl);

    const pistachioMat = track(new THREE.MeshStandardMaterial({ color: 0xa4b97c, roughness: 0.65 }));
    const espressoMat = track(new THREE.MeshPhysicalMaterial({ color: 0x3b1a09, roughness: 0.1, clearcoat: 1 }));

    const offsets = [
      [-0.25, 0.42, 0.12],
      [0.26, 0.42, 0.08],
      [0, 0.66, -0.1],
    ];
    offsets.forEach(([x, y, z], idx) => {
      const scoop = new THREE.Mesh(track(new THREE.SphereGeometry(0.32, 28, 28)), pistachioMat);
      scoop.position.set(x, y, z);
      root.add(scoop);
      if (idx === 2) animatedParts.explodeLayers?.push({ object: scoop, baseY: y, offset: 0.35 });
    });

    const dripCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.0, -0.1),
      new THREE.Vector3(0.16, 0.72, 0.14),
      new THREE.Vector3(-0.1, 0.48, 0.26),
    ]);
    const drip = new THREE.Mesh(track(new THREE.TubeGeometry(dripCurve, 20, 0.032, 10, false)), espressoMat);
    root.add(drip);

    const tuileMat = track(new THREE.MeshStandardMaterial({ color: 0xc98842, roughness: 0.55 }));
    const tuile = new THREE.Mesh(track(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 28)), tuileMat);
    tuile.position.set(-0.34, 0.82, -0.2);
    tuile.rotation.set(0.3, 0.4, 0.85);
    root.add(tuile);
    animatedParts.explodeLayers?.push({ object: tuile, baseY: 0.82, offset: 0.5 });
  } else if (type === 'burger' || type === 'sandwich') {
    const board = new THREE.Mesh(track(new THREE.BoxGeometry(2.3, 0.09, 1.65)), obsidianMat);
    board.position.y = 0.045;
    board.receiveShadow = true;
    root.add(board);

    const bunMat = track(new THREE.MeshStandardMaterial({ color: 0xc8843f, roughness: 0.68 }));
    const pattyMat = track(new THREE.MeshStandardMaterial({ color: 0x3b1e14, roughness: 0.82 }));
    const cheeseMat = track(new THREE.MeshPhysicalMaterial({ color: 0xf4cc64, roughness: 0.32, clearcoat: 0.3 }));
    const greenMat = track(new THREE.MeshStandardMaterial({ color: 0x4b7c32, roughness: 0.7 }));

    const bottomBun = new THREE.Mesh(track(new THREE.CylinderGeometry(0.68, 0.64, 0.24, 32)), bunMat);
    bottomBun.position.y = 0.22;
    root.add(bottomBun);

    const patty = new THREE.Mesh(track(new THREE.CylinderGeometry(0.7, 0.7, 0.24, 32)), pattyMat);
    patty.position.y = 0.47;
    root.add(patty);
    animatedParts.explodeLayers?.push({ object: patty, baseY: 0.47, offset: 0.18 });

    const cheese = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 0.06, 1.18)), cheeseMat);
    cheese.position.y = 0.62;
    cheese.rotation.y = 0.45;
    root.add(cheese);
    animatedParts.explodeLayers?.push({ object: cheese, baseY: 0.62, offset: 0.36 });

    const greens = new THREE.Mesh(track(new THREE.CylinderGeometry(0.72, 0.68, 0.08, 16)), greenMat);
    greens.position.y = 0.71;
    root.add(greens);
    animatedParts.explodeLayers?.push({ object: greens, baseY: 0.71, offset: 0.52 });

    const topBun = new THREE.Mesh(track(new THREE.SphereGeometry(0.68, 32, 24, 0, Math.PI * 2, 0, Math.PI / 2)), bunMat);
    topBun.position.y = 0.76;
    topBun.scale.set(1, 0.72, 1);
    root.add(topBun);
    animatedParts.explodeLayers?.push({ object: topBun, baseY: 0.76, offset: 0.75 });
  } else {
    // Pizza / Pasta / Snacks Platter
    const plate = new THREE.Mesh(track(new THREE.CylinderGeometry(1.22, 1.1, 0.1, 44)), porcelainMat);
    plate.position.y = 0.06;
    root.add(plate);

    const goldPastaMat = track(new THREE.MeshStandardMaterial({ color: 0xdca54a, roughness: 0.45 }));
    for (let i = 0; i < 5; i++) {
      const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.45 - i * 0.05, 0.055, 14, 32)), goldPastaMat);
      ring.rotation.x = Math.PI / 2 + (i % 2) * 0.12;
      ring.position.y = 0.18 + i * 0.07;
      root.add(ring);
      animatedParts.explodeLayers?.push({ object: ring, baseY: 0.18 + i * 0.07, offset: i * 0.12 });
    }
    const garnish = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.18, 18, 18)),
      track(new THREE.MeshStandardMaterial({ color: 0xf6f0e4, roughness: 0.35 }))
    );
    garnish.position.y = 0.55;
    root.add(garnish);
  }

  // Optional orbiting coffee beans (InstancedMesh)
  if (options.withBeans) {
    const beanGeo = track(new THREE.SphereGeometry(0.085, 14, 14));
    beanGeo.scale(1.35, 0.75, 0.95);
    const beanMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2010, roughness: 0.42, metalness: 0.08 }));
    const beanCount = 24;
    const beans = new THREE.InstancedMesh(beanGeo, beanMat, beanCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < beanCount; i++) {
      const a = (i / beanCount) * Math.PI * 2;
      const r = 1.65 + (i % 4) * 0.38;
      dummy.position.set(Math.cos(a) * r, 0.35 + ((i * 0.47) % 1.4), Math.sin(a) * r);
      dummy.rotation.set(i * 0.7, i * 1.1, i * 0.3);
      const s = 0.8 + (i % 3) * 0.18;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      beans.setMatrixAt(i, dummy.matrix);
    }
    beans.instanceMatrix.needsUpdate = true;
    beans.frustumCulled = false;
    root.add(beans);
    animatedParts.beans = beans;
  }

  return {
    root,
    animatedParts,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
