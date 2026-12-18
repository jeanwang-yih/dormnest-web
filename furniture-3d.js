(function (global) {
  'use strict';

  const MODULE = 0.3; // 300 mm in meters
  const BOARD_T = 0.024; // 24 mm plywood (< 5 cm flat-pack)

  const FINISH_PALETTE = {
    'grade-a-birch': { primary: 0xdfc39b, accent: 0xcba675, frame: 0xd5b487, box: 0x6c87ad },
    'grade-b-yellow': { primary: 0xf7cf46, accent: 0xdfc39b, frame: 0xd5b487, box: 0x5c7fae },
    'grade-b-blue': { primary: 0x6284b5, accent: 0xdfc39b, frame: 0xd5b487, box: 0xf7cf46 },
    'grade-b-pink': { primary: 0xf78ec0, accent: 0xdfc39b, frame: 0xd5b487, box: 0x5f83b5 }
  };

  function createWoodTexture(baseHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const c = new THREE.Color(baseHex);
    const r = Math.round(c.r * 255);
    const g = Math.round(c.g * 255);
    const b = Math.round(c.b * 255);

    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle horizontal wood grain streaks
    for (let i = 0; i < 64; i++) {
      const y = (i / 64) * 256;
      const alpha = (i % 3 === 0 ? 0.06 : 0.03);
      ctx.fillStyle = i % 2 === 0 ? `rgba(110,75,35,${alpha})` : `rgba(255,255,255,${alpha})`;
      ctx.fillRect(0, y, 256, 2 + (i % 3));
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function makeMaterial(hex, opts = {}) {
    return new THREE.MeshStandardMaterial({
      color: hex,
      map: opts.textured ? createWoodTexture(hex) : null,
      roughness: opts.roughness !== undefined ? opts.roughness : 0.62,
      metalness: opts.metalness !== undefined ? opts.metalness : 0.04,
      transparent: !!opts.transparent,
      opacity: opts.opacity !== undefined ? opts.opacity : 1.0
    });
  }

  function addEdgeOutline(mesh, color = 0x5c4730, opacity = 0.28) {
    const edges = new THREE.EdgesGeometry(mesh.geometry);
    const line = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color, transparent: true, opacity })
    );
    mesh.add(line);
  }

  /**
   * Creates a part wrapper that can smoothly animate between
   * assembled, exploded, and flat-pack (<5cm) transforms.
   */
  function createPart(geo, mat, partKey, transforms) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    addEdgeOutline(mesh);

    const holder = new THREE.Group();
    holder.add(mesh);

    const a = transforms.assembled;
    const e = transforms.exploded || a;
    const f = transforms.flatpack || a;

    holder.position.set(a.pos[0], a.pos[1], a.pos[2]);
    holder.rotation.set(a.rot ? a.rot[0] : 0, a.rot ? a.rot[1] : 0, a.rot ? a.rot[2] : 0);

    holder.userData = {
      partKey,
      mesh,
      transforms: {
        assembled: {
          pos: new THREE.Vector3(...a.pos),
          rot: new THREE.Euler(...(a.rot || [0, 0, 0]))
        },
        exploded: {
          pos: new THREE.Vector3(...e.pos),
          rot: new THREE.Euler(...(e.rot || a.rot || [0, 0, 0]))
        },
        flatpack: {
          pos: new THREE.Vector3(...f.pos),
          rot: new THREE.Euler(...(f.rot || [0, 0, 0]))
        }
      }
    };
    return holder;
  }

  /**
   * Base Three.js Scene Wrapper
   */
  class BaseSceneWrapper {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.options = options;
      this.parts = [];
      this.viewMode = 'assembled';
      this.autoRotate = false;
      this.clock = new THREE.Clock();
      this.pulseMeshes = [];

      if (typeof THREE === 'undefined') {
        this.fallbackMode = true;
        this.initFallback();
        return;
      }

      this.initThree();
      this.animate();
    }

    initThree() {
      const w = this.canvas.parentElement.clientWidth || 640;
      const h = this.canvas.parentElement.clientHeight || 460;

      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(w, h, false);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      this.scene = new THREE.Scene();

      this.camera = new THREE.PerspectiveCamera(40, w / h, 0.05, 30);
      this.defaultCamPos = new THREE.Vector3(1.55, 1.18, 1.75);
      this.defaultTarget = new THREE.Vector3(0, 0.36, 0);
      this.camera.position.copy(this.defaultCamPos);

      if (THREE.OrbitControls) {
        this.controls = new THREE.OrbitControls(this.camera, this.canvas);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.07;
        this.controls.minDistance = 0.7;
        this.controls.maxDistance = 4.5;
        this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
        this.controls.target.copy(this.defaultTarget);
        this.controls.update();
      }

      // Studio Lighting
      const hemi = new THREE.HemisphereLight(0xfffdf8, 0xd9d2c5, 0.85);
      this.scene.add(hemi);

      const dir = new THREE.DirectionalLight(0xfffaf0, 0.9);
      dir.position.set(2.4, 3.6, 2.2);
      dir.castShadow = true;
      dir.shadow.mapSize.set(1024, 1024);
      dir.shadow.camera.near = 0.5;
      dir.shadow.camera.far = 10;
      const d = 1.6;
      dir.shadow.camera.left = -d;
      dir.shadow.camera.right = d;
      dir.shadow.camera.top = d;
      dir.shadow.camera.bottom = -d;
      dir.shadow.bias = -0.0005;
      this.scene.add(dir);

      const fill = new THREE.DirectionalLight(0xdbe8ff, 0.32);
      fill.position.set(-2.0, 1.5, -1.8);
      this.scene.add(fill);

      // Shadow receiver floor
      const floorGeo = new THREE.PlaneGeometry(8, 8);
      const floorMat = new THREE.ShadowMaterial({ opacity: 0.12 });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      this.scene.add(floor);

      // 300x300 mm grid floor (2.4m x 2.4m = 8 x 8 modules)
      this.gridHelper = new THREE.GridHelper(2.4, 8, 0x6284b5, 0xc9c3b6);
      this.gridHelper.position.y = 0.001;
      this.gridHelper.material.opacity = 0.45;
      this.gridHelper.material.transparent = true;
      this.scene.add(this.gridHelper);

      this.furnitureRoot = new THREE.Group();
      this.scene.add(this.furnitureRoot);

      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.canvas.parentElement);
    }

    handleResize() {
      if (!this.renderer || !this.canvas.parentElement) return;
      const w = this.canvas.parentElement.clientWidth;
      const h = this.canvas.parentElement.clientHeight;
      if (w <= 0 || h <= 0) return;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    }

    clearFurniture() {
      if (!this.furnitureRoot) return;
      while (this.furnitureRoot.children.length > 0) {
        const child = this.furnitureRoot.children[0];
        this.furnitureRoot.remove(child);
      }
      this.parts = [];
      this.pulseMeshes = [];
    }

    resetCamera() {
      if (!this.camera || !this.controls) return;
      this.camera.position.copy(this.defaultCamPos);
      this.controls.target.copy(this.defaultTarget);
      this.controls.update();
    }

    setAutoRotate(enabled) {
      this.autoRotate = enabled;
      if (this.controls) this.controls.autoRotate = enabled;
      if (this.controls) this.controls.autoRotateSpeed = 1.6;
    }

    setGridVisible(visible) {
      if (this.gridHelper) this.gridHelper.visible = visible;
    }

    setViewMode(mode) {
      this.viewMode = mode;
    }

    animate() {
      requestAnimationFrame(() => this.animate());
      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.elapsedTime;

      // Smoothly interpolate all parts toward target viewMode
      const lerpAlpha = Math.min(1, dt * 7.5);
      for (const part of this.parts) {
        const target = part.userData.transforms[this.viewMode];
        if (!target) continue;
        part.position.lerp(target.pos, lerpAlpha);

        // Interpolate Euler rotations cleanly
        part.rotation.x += (target.rot.x - part.rotation.x) * lerpAlpha;
        part.rotation.y += (target.rot.y - part.rotation.y) * lerpAlpha;
        part.rotation.z += (target.rot.z - part.rotation.z) * lerpAlpha;
      }

      // Gentle pulse on damaged parts in repair lab
      for (const pm of this.pulseMeshes) {
        if (pm.material && pm.material.emissive) {
          const s = 0.25 + 0.2 * Math.sin(elapsed * 4.2);
          pm.material.emissiveIntensity = s;
        }
      }

      if (this.controls) this.controls.update();
      if (this.renderer && this.scene && this.camera) {
        this.renderer.render(this.scene, this.camera);
      }
    }

    initFallback() {
      const ctx = this.canvas.getContext('2d');
      const w = this.canvas.width = this.canvas.parentElement.clientWidth || 600;
      const h = this.canvas.height = this.canvas.parentElement.clientHeight || 420;
      ctx.fillStyle = '#f4f1e8';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#181a1f';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DormNest 300×300 mm 模組預覽（離線簡易模式）', w / 2, h / 2);
    }
  }

  /**
   * Studio 3D Viewer: Presets, Finishes, Add-ons, Exploded & Flat-Pack <5cm
   */
  class Studio3DViewer extends BaseSceneWrapper {
    constructor(canvas) {
      super(canvas);
      this.config = {
        preset: 'desk-classic',
        finish: 'grade-a-birch',
        sideShelf: false,
        storageBox: true,
        highlightWedges: false
      };
      if (!this.fallbackMode) {
        this.rebuild();
      }
    }

    updateConfig(partial) {
      Object.assign(this.config, partial);
      if (!this.fallbackMode) this.rebuild();
    }

    addWedgePin(x, y, z, expOffset, stackIdx, matWedge) {
      const geo = new THREE.BoxGeometry(0.036, 0.016, 0.052);
      const p = createPart(geo, matWedge, 'wedge', {
        assembled: { pos: [x, y, z], rot: [0, 0, 0] },
        exploded: { pos: [x + expOffset[0], y + expOffset[1], z + expOffset[2]], rot: [0, 0, 0] },
        flatpack: { pos: [-0.42 + (stackIdx % 6) * 0.07, 0.01, 0.42 + Math.floor(stackIdx / 6) * 0.08], rot: [0, 0, 0] }
      });
      this.furnitureRoot.add(p);
      this.parts.push(p);
    }

    addStorageCube(x, y, z, matBox, stackIdx) {
      const group = new THREE.Group();
      const boxGeo = new THREE.BoxGeometry(0.27, 0.26, 0.27);
      const box = new THREE.Mesh(boxGeo, matBox);
      box.castShadow = true;
      box.receiveShadow = true;
      addEdgeOutline(box, 0x263448, 0.3);
      group.add(box);

      // Front handle cutout visual
      const handleGeo = new THREE.BoxGeometry(0.09, 0.025, 0.01);
      const handleMat = makeMaterial(0xffffff, { roughness: 0.4 });
      const handle = new THREE.Mesh(handleGeo, handleMat);
      handle.position.set(0, 0.04, 0.136);
      group.add(handle);

      group.position.set(x, y, z);
      group.userData = {
        partKey: 'storageBox',
        transforms: {
          assembled: { pos: new THREE.Vector3(x, y, z), rot: new THREE.Euler(0, 0, 0) },
          exploded: { pos: new THREE.Vector3(x, y, z + 0.32), rot: new THREE.Euler(0, 0, 0) },
          flatpack: { pos: new THREE.Vector3(0.42, 0.02 + stackIdx * 0.04, -0.35), rot: new THREE.Euler(0, 0, 0) }
        }
      };
      // Flatten storage cube visually when in flatpack
      group.userData.transforms.flatpack.pos.y = 0.13;
      this.furnitureRoot.add(group);
      this.parts.push(group);
    }

    addFlatpackRuler() {
      // Visual 5 cm caliper indicator next to the flat-pack stack
      const group = new THREE.Group();
      const postGeo = new THREE.BoxGeometry(0.012, 0.05, 0.012);
      const rulerMat = makeMaterial(0xf7cf46, { roughness: 0.3 });
      const post = new THREE.Mesh(postGeo, rulerMat);
      post.position.set(0, 0.025, 0);
      group.add(post);

      const capGeo = new THREE.BoxGeometry(0.08, 0.006, 0.02);
      const capTop = new THREE.Mesh(capGeo, rulerMat);
      capTop.position.set(0.03, 0.05, 0);
      group.add(capTop);

      group.userData = {
        partKey: 'ruler',
        transforms: {
          assembled: { pos: new THREE.Vector3(-0.78, -0.4, 0), rot: new THREE.Euler(0, 0, 0) },
          exploded: { pos: new THREE.Vector3(-0.78, -0.4, 0), rot: new THREE.Euler(0, 0, 0) },
          flatpack: { pos: new THREE.Vector3(-0.72, 0.0, 0.15), rot: new THREE.Euler(0, 0, 0) }
        }
      };
      group.position.copy(group.userData.transforms[this.viewMode].pos);
      this.furnitureRoot.add(group);
      this.parts.push(group);
    }

    rebuild() {
      this.clearFurniture();
      const pal = FINISH_PALETTE[this.config.finish] || FINISH_PALETTE['grade-a-birch'];
      const matTop = makeMaterial(pal.primary, { textured: true });
      const matFrame = makeMaterial(pal.frame, { textured: true });
      const matAccent = makeMaterial(pal.accent, { textured: true });
      const matBox = makeMaterial(pal.box, { roughness: 0.72 });
      const matWedge = makeMaterial(
        this.config.highlightWedges ? 0x38a1f3 : 0xa57c4f,
        { roughness: 0.35 }
      );
      if (this.config.highlightWedges) {
        matWedge.emissive = new THREE.Color(0x1f6fb8);
        matWedge.emissiveIntensity = 0.45;
      }

      let stackY = BOARD_T / 2;
      const nextStackY = () => {
        const y = stackY;
        stackY += BOARD_T + 0.006;
        return y;
      };

      const preset = this.config.preset;

      if (preset === 'desk-classic' || preset === 'desk-lshape') {
        // Two 600x600 top modules forming 1200x600 desktop at y = 0.75
        const leftTop = createPart(
          new THREE.BoxGeometry(0.6, BOARD_T, 0.6),
          matTop,
          'topLeft',
          {
            assembled: { pos: [-0.3, 0.75 - BOARD_T / 2, 0] },
            exploded: { pos: [-0.38, 0.98, 0] },
            flatpack: { pos: [-0.25, nextStackY(), 0], rot: [0, 0, 0] }
          }
        );
        const rightTop = createPart(
          new THREE.BoxGeometry(0.6, BOARD_T, 0.6),
          matTop,
          'topRight',
          {
            assembled: { pos: [0.3, 0.75 - BOARD_T / 2, 0] },
            exploded: { pos: [0.38, 0.98, 0] },
            flatpack: { pos: [0.25, nextStackY(), 0], rot: [0, 0, 0] }
          }
        );
        this.furnitureRoot.add(leftTop, rightTop);
        this.parts.push(leftTop, rightTop);

        // Side uprights (height 0.726, depth 0.56)
        const legGeo = new THREE.BoxGeometry(BOARD_T, 0.726, 0.56);
        const leftLeg = createPart(legGeo, matFrame, 'leftLeg', {
          assembled: { pos: [-0.57, 0.363, 0] },
          exploded: { pos: [-0.82, 0.363, 0] },
          flatpack: { pos: [-0.22, nextStackY(), 0], rot: [0, 0, Math.PI / 2] }
        });
        const midLeg = createPart(legGeo, matFrame, 'midLeg', {
          assembled: { pos: [0.28, 0.363, 0] },
          exploded: { pos: [0.28, 0.363, -0.25] },
          flatpack: { pos: [0.22, nextStackY(), 0], rot: [0, 0, Math.PI / 2] }
        });
        const rightLeg = createPart(legGeo, matFrame, 'rightLeg', {
          assembled: { pos: [0.57, 0.363, 0] },
          exploded: { pos: [0.85, 0.363, 0] },
          flatpack: { pos: [-0.22, nextStackY(), 0], rot: [0, 0, Math.PI / 2] }
        });
        this.furnitureRoot.add(leftLeg, midLeg, rightLeg);
        this.parts.push(leftLeg, midLeg, rightLeg);

        // Back cross-rail beam (tool-free torsion beam)
        const beam = createPart(
          new THREE.BoxGeometry(1.16, 0.14, BOARD_T),
          matAccent,
          'backBeam',
          {
            assembled: { pos: [0, 0.62, -0.25] },
            exploded: { pos: [0, 0.62, -0.52] },
            flatpack: { pos: [0.15, nextStackY(), 0], rot: [Math.PI / 2, 0, 0] }
          }
        );
        this.furnitureRoot.add(beam);
        this.parts.push(beam);

        // Right-bay 300mm shelf inside desk leg
        const innerShelf = createPart(
          new THREE.BoxGeometry(0.28, BOARD_T, 0.54),
          matAccent,
          'innerShelf',
          {
            assembled: { pos: [0.425, 0.35, 0] },
            exploded: { pos: [0.65, 0.35, 0.25] },
            flatpack: { pos: [0.35, nextStackY(), 0], rot: [0, 0, 0] }
          }
        );
        this.furnitureRoot.add(innerShelf);
        this.parts.push(innerShelf);

        // Tool-free Wedge Joinery Pins
        this.addWedgePin(-0.57, 0.72, 0.18, [-0.15, 0.18, 0.15], 0, matWedge);
        this.addWedgePin(-0.57, 0.72, -0.18, [-0.15, 0.18, -0.15], 1, matWedge);
        this.addWedgePin(0.57, 0.72, 0.18, [0.15, 0.18, 0.15], 2, matWedge);
        this.addWedgePin(0.57, 0.72, -0.18, [0.15, 0.18, -0.15], 3, matWedge);

        if (preset === 'desk-lshape') {
          // L-wing 600x300 extension on right front
          const wingTop = createPart(
            new THREE.BoxGeometry(0.6, BOARD_T, 0.32),
            matTop,
            'wingTop',
            {
              assembled: { pos: [0.3, 0.75 - BOARD_T / 2, 0.46] },
              exploded: { pos: [0.42, 0.98, 0.65] },
              flatpack: { pos: [-0.1, nextStackY(), 0], rot: [0, 0, 0] }
            }
          );
          const wingLeg = createPart(
            new THREE.BoxGeometry(BOARD_T, 0.726, 0.3),
            matFrame,
            'wingLeg',
            {
              assembled: { pos: [0.57, 0.363, 0.45] },
              exploded: { pos: [0.85, 0.363, 0.6] },
              flatpack: { pos: [0.25, nextStackY(), 0], rot: [0, 0, Math.PI / 2] }
            }
          );
          this.furnitureRoot.add(wingTop, wingLeg);
          this.parts.push(wingTop, wingLeg);
        }

        if (this.config.storageBox) {
          this.addStorageCube(0.425, 0.15, 0, matBox, 0);
        }
      } else if (preset === 'shelf-tower') {
        // Vertical 600 x 300 x 1200 mm 4-tier modular shelf
        const colH = 1.2;
        const sideGeo = new THREE.BoxGeometry(BOARD_T, colH, 0.3);
        const sLeft = createPart(sideGeo, matFrame, 'sLeft', {
          assembled: { pos: [-0.288, colH / 2, 0] },
          exploded: { pos: [-0.52, colH / 2, 0] },
          flatpack: { pos: [-0.2, nextStackY(), 0], rot: [0, 0, Math.PI / 2] }
        });
        const sRight = createPart(sideGeo, matFrame, 'sRight', {
          assembled: { pos: [0.288, colH / 2, 0] },
          exploded: { pos: [0.52, colH / 2, 0] },
          flatpack: { pos: [0.25, nextStackY(), 0], rot: [0, 0, Math.PI / 2] }
        });
        this.furnitureRoot.add(sLeft, sRight);
        this.parts.push(sLeft, sRight);

        const shelfHeights = [0.06, 0.38, 0.72, 1.05, 1.188];
        shelfHeights.forEach((sy, idx) => {
          const sh = createPart(
            new THREE.BoxGeometry(0.56, BOARD_T, 0.29),
            idx === 4 ? matTop : matAccent,
            `shelf-${idx}`,
            {
              assembled: { pos: [0, sy, 0] },
              exploded: { pos: [0, sy + idx * 0.08, (idx % 2 === 0 ? 0.18 : -0.18)] },
              flatpack: { pos: [0, nextStackY(), 0], rot: [0, 0, 0] }
            }
          );
          this.furnitureRoot.add(sh);
          this.parts.push(sh);
        });

        this.addWedgePin(-0.288, 1.18, 0.08, [-0.15, 0.15, 0.1], 0, matWedge);
        this.addWedgePin(0.288, 1.18, 0.08, [0.15, 0.15, 0.1], 1, matWedge);

        if (this.config.storageBox) {
          this.addStorageCube(-0.135, 0.21, 0, matBox, 0);
          this.addStorageCube(0.135, 0.54, 0, makeMaterial(0x97be5a, { roughness: 0.72 }), 1);
        }
      } else if (preset === 'coffee-duo') {
        // 900 x 600 x 450 mm shared living room modular coffee table
        const topA = createPart(
          new THREE.BoxGeometry(0.6, BOARD_T, 0.6),
          matTop,
          'coffeeTopA',
          {
            assembled: { pos: [-0.15, 0.45 - BOARD_T / 2, 0] },
            exploded: { pos: [-0.32, 0.68, 0] },
            flatpack: { pos: [-0.2, nextStackY(), 0], rot: [0, 0, 0] }
          }
        );
        const topB = createPart(
          new THREE.BoxGeometry(0.3, BOARD_T, 0.6),
          matAccent,
          'coffeeTopB',
          {
            assembled: { pos: [0.3, 0.45 - BOARD_T / 2, 0] },
            exploded: { pos: [0.5, 0.68, 0] },
            flatpack: { pos: [0.3, nextStackY(), 0], rot: [0, 0, 0] }
          }
        );
        this.furnitureRoot.add(topA, topB);
        this.parts.push(topA, topB);

        const cLegGeo = new THREE.BoxGeometry(BOARD_T, 0.426, 0.56);
        [-0.43, 0.14, 0.43].forEach((lx, idx) => {
          const leg = createPart(cLegGeo, matFrame, `cLeg-${idx}`, {
            assembled: { pos: [lx, 0.213, 0] },
            exploded: { pos: [lx * 1.45, 0.213, 0] },
            flatpack: { pos: [-0.2 + idx * 0.2, nextStackY(), 0], rot: [0, 0, Math.PI / 2] }
          });
          this.furnitureRoot.add(leg);
          this.parts.push(leg);
        });

        const lowShelf = createPart(
          new THREE.BoxGeometry(0.86, BOARD_T, 0.52),
          matAccent,
          'coffeeShelf',
          {
            assembled: { pos: [0, 0.08, 0] },
            exploded: { pos: [0, 0.08, 0.35] },
            flatpack: { pos: [0, nextStackY(), 0], rot: [0, 0, 0] }
          }
        );
        this.furnitureRoot.add(lowShelf);
        this.parts.push(lowShelf);

        this.addWedgePin(-0.43, 0.42, 0.18, [-0.12, 0.12, 0.12], 0, matWedge);
        this.addWedgePin(0.43, 0.42, 0.18, [0.12, 0.12, 0.12], 1, matWedge);

        if (this.config.storageBox) {
          this.addStorageCube(-0.15, 0.23, 0, matBox, 0);
        }
      }

      // Optional +300mm 3-tier Side Storage Column add-on
      if (this.config.sideShelf && preset !== 'shelf-tower') {
        const offsetX = preset === 'coffee-duo' ? 0.62 : 0.76;
        const sideColGeo = new THREE.BoxGeometry(BOARD_T, 0.92, 0.56);
        const colL = createPart(sideColGeo, matFrame, 'addonL', {
          assembled: { pos: [offsetX - 0.14, 0.46, 0] },
          exploded: { pos: [offsetX + 0.05, 0.46, 0] },
          flatpack: { pos: [0.35, nextStackY(), 0], rot: [0, 0, Math.PI / 2] }
        });
        const colR = createPart(sideColGeo, matFrame, 'addonR', {
          assembled: { pos: [offsetX + 0.14, 0.46, 0] },
          exploded: { pos: [offsetX + 0.42, 0.46, 0] },
          flatpack: { pos: [-0.35, nextStackY(), 0], rot: [0, 0, Math.PI / 2] }
        });
        this.furnitureRoot.add(colL, colR);
        this.parts.push(colL, colR);

        [0.06, 0.42, 0.75, 0.91].forEach((sy, i) => {
          const sh = createPart(
            new THREE.BoxGeometry(0.28, BOARD_T, 0.54),
            i === 3 ? matTop : matAccent,
            `addonShelf-${i}`,
            {
              assembled: { pos: [offsetX, sy, 0] },
              exploded: { pos: [offsetX + 0.22, sy + 0.05 * i, 0.22] },
              flatpack: { pos: [0.1, nextStackY(), 0], rot: [0, 0, 0] }
            }
          );
          this.furnitureRoot.add(sh);
          this.parts.push(sh);
        });
      }

      this.addFlatpackRuler();
    }
  }

  /**
   * Repair & Reuse Lab 3D Viewer
   */
  class Lab3DViewer extends BaseSceneWrapper {
    constructor(canvas) {
      super(canvas);
      this.labMode = 'repair'; // 'repair' | 'reuse' | 'combinator'
      this.repairStates = {
        topLeft: 'repaired_b',
        topRight: 'ok',
        leftLeg: 'ok',
        rightLeg: 'ok',
        shelf: 'ok',
        wedges: 'ok'
      };
      this.reuseStage = 'stage1';
      this.combinatorGrid = [];
      this.roomWidthCm = 150;

      if (!this.fallbackMode) {
        this.defaultCamPos = new THREE.Vector3(1.68, 1.32, 1.95);
        this.defaultTarget = new THREE.Vector3(0, 0.45, 0);
        this.camera.position.copy(this.defaultCamPos);
        if (this.controls) {
          this.controls.target.copy(this.defaultTarget);
          this.controls.update();
        }
        this.rebuild();
      }
    }

    setRepairStates(states) {
      this.labMode = 'repair';
      this.repairStates = Object.assign({}, states);
      if (!this.fallbackMode) this.rebuild();
    }

    setReuseStage(stage) {
      this.labMode = 'reuse';
      this.reuseStage = stage;
      if (!this.fallbackMode) this.rebuild();
    }

    setCombinator(grid, roomWidthCm) {
      this.labMode = 'combinator';
      this.combinatorGrid = grid.slice();
      this.roomWidthCm = roomWidthCm;
      if (!this.fallbackMode) this.rebuild();
    }

    statusMaterial(status, defaultHex = 0xdfc39b) {
      if (status === 'damaged') {
        const m = makeMaterial(0xe84b6a, { roughness: 0.45 });
        m.emissive = new THREE.Color(0xc41d42);
        m.emissiveIntensity = 0.35;
        return { mat: m, pulse: true, lift: 0.06 };
      }
      if (status === 'repaired_b') {
        return { mat: makeMaterial(0x38a1f3, { textured: true }), pulse: false, lift: 0.025 };
      }
      if (status === 'replaced_a') {
        return { mat: makeMaterial(0xf2dfc0, { textured: true }), pulse: false, lift: 0.015 };
      }
      return { mat: makeMaterial(defaultHex, { textured: true }), pulse: false, lift: 0 };
    }

    rebuild() {
      this.clearFurniture();
      if (this.labMode === 'repair') {
        this.buildRepairScene();
      } else if (this.labMode === 'reuse') {
        this.buildReuseScene();
      } else {
        this.buildCombinatorScene();
      }
    }

    buildRepairScene() {
      const s = this.repairStates;

      const addItem = (geo, pos, statusKey, defaultHex) => {
        const info = this.statusMaterial(s[statusKey], defaultHex);
        const p = createPart(geo, info.mat, statusKey, {
          assembled: { pos: [pos[0], pos[1] + info.lift, pos[2]] }
        });
        if (info.pulse) this.pulseMeshes.push(p.userData.mesh);
        this.furnitureRoot.add(p);
        this.parts.push(p);
      };

      // Top Left & Top Right 600x600 panels
      addItem(new THREE.BoxGeometry(0.59, BOARD_T, 0.59), [-0.3, 0.74, 0], 'topLeft', 0xdfc39b);
      addItem(new THREE.BoxGeometry(0.59, BOARD_T, 0.59), [0.3, 0.74, 0], 'topRight', 0xdfc39b);

      // Left & Right uprights
      addItem(new THREE.BoxGeometry(BOARD_T, 0.72, 0.56), [-0.57, 0.36, 0], 'leftLeg', 0xd2b082);
      addItem(new THREE.BoxGeometry(BOARD_T, 0.72, 0.56), [0.57, 0.36, 0], 'rightLeg', 0xd2b082);

      // Inner structural leg + shelf
      const midLeg = createPart(
        new THREE.BoxGeometry(BOARD_T, 0.72, 0.56),
        makeMaterial(0xd2b082, { textured: true }),
        'midLeg',
        { assembled: { pos: [0.27, 0.36, 0] } }
      );
      this.furnitureRoot.add(midLeg);
      this.parts.push(midLeg);

      addItem(new THREE.BoxGeometry(0.28, BOARD_T, 0.54), [0.42, 0.33, 0], 'shelf', 0xcba675);

      // Wedge pins
      const wedgeInfo = this.statusMaterial(s.wedges, 0xa57c4f);
      [[-0.57, 0.76, 0.18], [-0.57, 0.76, -0.18], [0.57, 0.76, 0.18], [0.57, 0.76, -0.18]].forEach((wp) => {
        const wPin = createPart(new THREE.BoxGeometry(0.042, 0.022, 0.056), wedgeInfo.mat, 'wedges', {
          assembled: { pos: [wp[0], wp[1] + wedgeInfo.lift, wp[2]] }
        });
        if (wedgeInfo.pulse) this.pulseMeshes.push(wPin.userData.mesh);
        this.furnitureRoot.add(wPin);
        this.parts.push(wPin);
      });
    }

    buildReuseScene() {
      const matBirch = makeMaterial(0xdfc39b, { textured: true });
      const matAccent = makeMaterial(0xf7cf46, { textured: true });
      const matBlue = makeMaterial(0x6284b5, { roughness: 0.65 });
      const matPink = makeMaterial(0xf78ec0, { textured: true });

      const addSimple = (geo, pos, mat, rot = [0, 0, 0]) => {
        const p = createPart(geo, mat, 'reuse', {
          assembled: { pos, rot }
        });
        this.furnitureRoot.add(p);
        this.parts.push(p);
      };

      if (this.reuseStage === 'stage1') {
        // 1200x600 Dorm Desk
        addSimple(new THREE.BoxGeometry(0.6, BOARD_T, 0.6), [-0.3, 0.74, 0], matBirch);
        addSimple(new THREE.BoxGeometry(0.6, BOARD_T, 0.6), [0.3, 0.74, 0], matBirch);
        addSimple(new THREE.BoxGeometry(BOARD_T, 0.72, 0.56), [-0.57, 0.36, 0], matBirch);
        addSimple(new THREE.BoxGeometry(BOARD_T, 0.72, 0.56), [0.27, 0.36, 0], matBirch);
        addSimple(new THREE.BoxGeometry(BOARD_T, 0.72, 0.56), [0.57, 0.36, 0], matBirch);
        addSimple(new THREE.BoxGeometry(0.28, BOARD_T, 0.54), [0.42, 0.33, 0], matAccent);
        addSimple(new THREE.BoxGeometry(0.26, 0.25, 0.26), [0.42, 0.14, 0], matBlue);
      } else if (this.reuseStage === 'stage2') {
        // Split into 900x600 desk + 300x600 bedside cabinet!
        addSimple(new THREE.BoxGeometry(0.9, BOARD_T, 0.6), [-0.25, 0.74, 0], matBirch);
        addSimple(new THREE.BoxGeometry(BOARD_T, 0.72, 0.56), [-0.68, 0.36, 0], matBirch);
        addSimple(new THREE.BoxGeometry(BOARD_T, 0.72, 0.56), [0.18, 0.36, 0], matBirch);

        // Separate 300mm bedside 2-tier cabinet shifted right
        addSimple(new THREE.BoxGeometry(0.3, BOARD_T, 0.58), [0.55, 0.54, 0], matAccent);
        addSimple(new THREE.BoxGeometry(0.3, BOARD_T, 0.56), [0.55, 0.27, 0], matBirch);
        addSimple(new THREE.BoxGeometry(0.3, BOARD_T, 0.56), [0.55, 0.04, 0], matBirch);
        addSimple(new THREE.BoxGeometry(BOARD_T, 0.54, 0.56), [0.41, 0.27, 0], matBirch);
        addSimple(new THREE.BoxGeometry(BOARD_T, 0.54, 0.56), [0.69, 0.27, 0], matBirch);
        addSimple(new THREE.BoxGeometry(0.25, 0.2, 0.25), [0.55, 0.16, 0], matBlue);
      } else if (this.reuseStage === 'stage3') {
        // Living room coffee table (600x600x450) + 300x900 4-tier vertical shelf
        addSimple(new THREE.BoxGeometry(0.6, BOARD_T, 0.6), [-0.32, 0.44, 0], matBirch);
        addSimple(new THREE.BoxGeometry(0.56, BOARD_T, 0.54), [-0.32, 0.1, 0], matAccent);
        addSimple(new THREE.BoxGeometry(BOARD_T, 0.43, 0.56), [-0.6, 0.215, 0], matBirch);
        addSimple(new THREE.BoxGeometry(BOARD_T, 0.43, 0.56), [-0.04, 0.215, 0], matBirch);
        addSimple(new THREE.BoxGeometry(0.26, 0.22, 0.26), [-0.32, 0.23, 0], matBlue);

        // Tall 4-tier shelf on right
        addSimple(new THREE.BoxGeometry(BOARD_T, 1.08, 0.3), [0.32, 0.54, 0], matBirch);
        addSimple(new THREE.BoxGeometry(BOARD_T, 1.08, 0.3), [0.64, 0.54, 0], matBirch);
        [0.04, 0.38, 0.72, 1.06].forEach((sy, idx) => {
          addSimple(new THREE.BoxGeometry(0.3, BOARD_T, 0.29), [0.48, sy, 0], idx === 3 ? matPink : matBirch);
        });
      } else {
        // Stage 4: Flat-pack <5cm return stack ready for campus pickup
        const stackColors = [matBirch, matBirch, matAccent, matBirch, matBirch, matPink, matBirch];
        stackColors.forEach((m, i) => {
          addSimple(new THREE.BoxGeometry(0.62, BOARD_T, 0.58), [0, BOARD_T / 2 + i * (BOARD_T + 0.005), 0], m);
        });
        addSimple(new THREE.BoxGeometry(0.26, 0.22, 0.26), [0.55, 0.11, 0], matBlue);
      }
    }

    buildCombinatorScene() {
      const matDesk = makeMaterial(0xdfc39b, { textured: true });
      const matShelf = makeMaterial(0x6284b5, { textured: true });
      const matLow = makeMaterial(0xf78ec0, { textured: true });
      const matLeg = makeMaterial(0xd2b082, { textured: true });

      const cols = 4;
      const rows = 3;
      const maxColsAllowed = Math.floor(this.roomWidthCm / 30);

      // Room width boundary indicator on floor
      const boundW = (this.roomWidthCm / 100);
      const boundGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(boundW, 0.01, 1.0));
      const boundLine = new THREE.LineSegments(
        boundGeo,
        new THREE.LineBasicMaterial({ color: 0xf7cf46 })
      );
      boundLine.position.set(0, 0.006, 0);
      this.furnitureRoot.add(boundLine);

      const addBox = (geo, pos, mat) => {
        const p = createPart(geo, mat, 'combo', { assembled: { pos } });
        this.furnitureRoot.add(p);
        this.parts.push(p);
      };

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cellType = this.combinatorGrid[r * cols + c] || 'empty';
          if (cellType === 'empty') continue;

          const x = (c - 1.5) * MODULE;
          const z = (r - 1.0) * MODULE;
          const outOfBounds = c >= maxColsAllowed;
          const opacityMat = (m) => {
            if (!outOfBounds) return m;
            const cloned = m.clone();
            cloned.transparent = true;
            cloned.opacity = 0.3;
            return cloned;
          };

          if (cellType === 'desk') {
            addBox(new THREE.BoxGeometry(0.295, BOARD_T, 0.295), [x, 0.74, z], opacityMat(matDesk));
            addBox(new THREE.BoxGeometry(0.024, 0.72, 0.024), [x - 0.125, 0.36, z - 0.125], opacityMat(matLeg));
            addBox(new THREE.BoxGeometry(0.024, 0.72, 0.024), [x + 0.125, 0.36, z + 0.125], opacityMat(matLeg));
          } else if (cellType === 'shelf') {
            addBox(new THREE.BoxGeometry(0.022, 1.18, 0.28), [x - 0.135, 0.59, z], opacityMat(matLeg));
            addBox(new THREE.BoxGeometry(0.022, 1.18, 0.28), [x + 0.135, 0.59, z], opacityMat(matLeg));
            [0.05, 0.42, 0.8, 1.17].forEach((sy, idx) => {
              addBox(new THREE.BoxGeometry(0.28, BOARD_T, 0.28), [x, sy, z], opacityMat(idx === 3 ? matShelf : matDesk));
            });
          } else if (cellType === 'low') {
            addBox(new THREE.BoxGeometry(0.295, BOARD_T, 0.295), [x, 0.44, z], opacityMat(matLow));
            addBox(new THREE.BoxGeometry(0.28, BOARD_T, 0.28), [x, 0.12, z], opacityMat(matLeg));
            addBox(new THREE.BoxGeometry(0.022, 0.43, 0.28), [x - 0.135, 0.215, z], opacityMat(matLeg));
            addBox(new THREE.BoxGeometry(0.022, 0.43, 0.28), [x + 0.135, 0.215, z], opacityMat(matLeg));
          }
        }
      }
    }
  }

  global.DormNest3D = {
    Studio3DViewer,
    Lab3DViewer
  };
})(window);
