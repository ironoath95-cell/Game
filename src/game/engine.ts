import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ARTIFACTS, FLOORS, generateLootItem, getHeroStats, getXpToNext } from './data';
import {
  generateDungeon,
  getRoomLabelAt,
  getTileAt,
  isWalkable,
  TILE_SIZE,
  type DungeonLayout,
  type EnemyKind,
} from './dungeonGen';
import {
  createCheckpointModel,
  createChestModel,
  createCrystalCluster,
  createEnemyRig,
  createHeroRig,
  createLockedGateModel,
  createMinecartModel,
  createPortalModel,
  createPressurePlateModel,
  createSpikeTrapModel,
  createTorchModel,
  type EnemyRig,
  type HeroRig,
} from './models';
import { sound } from './sound';
import { createBiomeTextures, type BiomeTextures } from './textures';
import type { FloatingNumber, GamePhase, GearItem, HudSnapshot, RunTelemetry, SavedProgress } from './types';

// Pre-allocated scratch math helpers (zero GC churn inside loop)
const _vA = new THREE.Vector3();
const _vProj = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _pos = new THREE.Vector3();

interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  rig: EnemyRig;
  x: number;
  z: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  dmg: number;
  speed: number;
  radius: number;
  attackCooldown: number;
  specialCooldown: number;
  hitFlash: number;
  walkPhase: number;
  state: 'idle' | 'chase' | 'windup' | 'fuse';
  timer: number;
  alive: boolean;
  aggro: boolean;
  roomId: number;
  bossPhase: number;
}

interface PropEntity {
  id: number;
  kind: 'crate' | 'barrel' | 'pillar' | 'chest' | 'crystal' | 'minecart' | 'checkpoint';
  x: number;
  z: number;
  radius: number;
  mesh: THREE.Object3D;
  broken: boolean;
  opened?: boolean;
  chestRarity?: 'rare' | 'unique' | 'legendary';
  lidPivot?: THREE.Group;
  beam?: THREE.Mesh;
  aura?: THREE.Mesh;
  cpFlame?: THREE.Mesh;
  cpRing?: THREE.Mesh;
}

interface ObstacleEntity {
  tx: number;
  tz: number;
  x: number;
  z: number;
  kind: 'secret_wall' | 'locked_gate';
  mesh: THREE.Object3D;
  barsGroup?: THREE.Group;
  hp: number;
  open: boolean;
}

interface TrapEntity {
  x: number;
  z: number;
  kind: 'spikes' | 'pressure_plate';
  state: 'idle' | 'armed' | 'active' | 'cooldown';
  timer: number;
  spikesGroup?: THREE.Group;
  pad?: THREE.Mesh;
  targetSecretTx?: number;
  targetSecretTz?: number;
  triggered?: boolean;
}

interface ProjectileEntity {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  dmg: number;
  fromPlayer: boolean;
  life: number;
  crit: boolean;
  poison?: boolean;
}

interface PickupEntity {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  kind: 'emerald' | 'arrow' | 'heal' | 'key';
  value: number;
  life: number;
}

interface ParticleEntity {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  rotSpeed: number;
  gravity: number;
}

interface EffectMesh {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  update?: (t: number, mesh: THREE.Mesh) => void;
}

interface EngineCallbacks {
  onHud: (snapshot: HudSnapshot) => void;
  onLootDrop: (item: GearItem) => void;
  onEmeraldsDelta: (delta: number) => void;
  onXpGain: (amount: number, newLevel: number, newXp: number) => void;
  onRunEnded: (outcome: 'victory' | 'defeat', telemetry: RunTelemetry) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class DungeonEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private maxAniso: number;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  private worldGroup = new THREE.Group();
  private entityGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private ambientPoints: THREE.Points | null = null;

  private textures: BiomeTextures | null = null;
  private layout: DungeonLayout | null = null;
  private heroRig: HeroRig | null = null;
  private portalObj: ReturnType<typeof createPortalModel> | null = null;
  private torchFlames: Array<{ mesh: THREE.Mesh; phase: number; baseY: number }> = [];
  private torchLights: THREE.PointLight[] = [];
  private animatedLavaMat: THREE.MeshStandardMaterial | null = null;
  private animatedWaterMat: THREE.MeshStandardMaterial | null = null;

  private enemies: EnemyEntity[] = [];
  private props: PropEntity[] = [];
  private obstacles: ObstacleEntity[] = [];
  private traps: TrapEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private pickups: PickupEntity[] = [];
  private particles: ParticleEntity[] = [];
  private effects: EffectMesh[] = [];
  private floatingNumbers: Array<FloatingNumber & { wx: number; wy: number; wz: number; life: number }> = [];

  // Shared geometries/materials
  private particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  private emeraldGeo = new THREE.OctahedronGeometry(0.24, 0);
  private emeraldMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.9,
    roughness: 0.15,
    metalness: 0.35,
  });
  private healGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
  private healMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.7,
    roughness: 0.35,
  });
  private arrowDropGeo = new THREE.BoxGeometry(0.1, 0.1, 0.56);
  private arrowDropMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    roughness: 0.4,
  });
  private keyGeo = new THREE.TorusKnotGeometry(0.22, 0.08, 24, 6);
  private keyMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xeab308,
    emissiveIntensity: 1.5,
    roughness: 0.18,
    metalness: 0.92,
  });

  // Game state
  private phase: GamePhase = 'title';
  private floorId = 1;
  private equipped: SavedProgress['equipped'];
  private totalEmeralds = 0;
  private level = 1;
  private xp = 0;

  private heroX = 0;
  private heroZ = 0;
  private heroFacing = Math.PI;
  private heroHp = 130;
  private heroMaxHp = 130;
  private stamina = 100;
  private maxStamina = 100;
  private heroWalkPhase = 0;
  private poisonTimer = 0;
  private lavaTickTimer = 0;
  private dripTimer = 4.5;
  private arrows = 30;
  private keysCount = 0;
  private secretsFound = 0;
  private checkpointActive = false;
  private runEmeralds = 0;
  private score = 0;
  private comboStep = 0;
  private comboResetTimer = 0;
  private attackCooldown = 0;
  private bowCooldown = 0;
  private swingAnimTimer = 0;
  private dodgeTimer = 0;
  private dodgeCooldown = 0;
  private dodgeDirX = 0;
  private dodgeDirZ = -1;
  private potionCooldown = 0;
  private artifactCooldowns: [number, number, number] = [0, 0, 0];
  private shieldTimer = 0;
  private hasteTimer = 0;
  private portalOpen = false;
  private portalTransitioning = false;
  private shakeIntensity = 0;
  private hitstopTimer = 0;
  private elapsed = 0;
  private hudEmitTimer = 0;
  private floatUid = 1;
  private entityUid = 1;
  private toast: HudSnapshot['toast'] = null;
  private toastTimer = 0;
  private toastUid = 1;
  private recentLoot: GearItem | null = null;
  private recentLootTimer = 0;
  private contextLost = false;
  private telemetry: RunTelemetry;

  // Input state
  private keys = new Set<string>();
  private mouseDownLeft = false;
  private mouseDownRight = false;
  private aimWorldX = 0;
  private aimWorldZ = 0;
  private hasAim = false;

  // Touch input state (blended seamlessly with keyboard/mouse)
  private touchMode = false;
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private touchSprint = false;
  private touchMeleeHeld = false;
  private touchBowHeld = false;

  // Loop handles
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private pmremGenerator: THREE.PMREMGenerator;

  constructor(container: HTMLElement, initialSave: SavedProgress, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.equipped = initialSave.equipped;
    this.totalEmeralds = initialSave.emeralds;
    this.level = initialSave.level || 1;
    this.xp = initialSave.xp || 0;
    this.telemetry = this.blankTelemetry(1);
    this.isSoftwareGl = detectSoftwareWebGL();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#11181d');
    this.scene.fog = new THREE.FogExp2('#11181d', 0.017);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(36, w / h, 0.5, 160);
    this.camera.position.set(14, 19, 44);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;

    this.hemiLight = new THREE.HemisphereLight(0x8fa8c8, 0x26211d, 0.72);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffdfba, 1.55);
    this.keyLight.position.set(14, 24, 16);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 75;
    const d = 24;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.03;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0x6fa8ff, 0.56);
    this.rimLight.position.set(-16, 12, -18);
    this.scene.add(this.rimLight);

    this.scene.add(this.worldGroup, this.entityGroup, this.fxGroup);

    this.buildFloor(1, true);
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTime = performance.now();
    this.emitHud();
    this.tick();
  }

  private blankTelemetry(floorId: number): RunTelemetry {
    const fc = FLOORS[floorId - 1] ?? FLOORS[0];
    return {
      outcome: 'defeat',
      floorReached: floorId,
      floorName: fc.name,
      bossDefeated: false,
      enemiesDefeated: 0,
      meleeKills: 0,
      rangedKills: 0,
      artifactKills: 0,
      damageDealt: 0,
      damageTaken: 0,
      dodgesPerformed: 0,
      potionsUsed: 0,
      chestsOpened: 0,
      cratesBroken: 0,
      emeraldsCollected: 0,
      secretsFound: 0,
      keysFound: 0,
      trapsTriggered: 0,
      xpEarned: 0,
      playerLevel: this.level,
      elapsedSeconds: 0,
      heroPower: getHeroStats(this.equipped, this.level).totalPower,
      score: 0,
    };
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('blur', this.handleBlur);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('contextmenu', this.handleContextMenu);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private unbindEvents() {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('blur', this.handleBlur);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('contextmenu', this.handleContextMenu);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };

  private handleContextRestored = () => {
    this.contextLost = false;
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleBlur = () => {
    this.keys.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.touchMeleeHeld = false;
    this.touchBowHeld = false;
  };

  private handleContextMenu = (e: MouseEvent) => e.preventDefault();

  private handlePointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointerNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    _pointerNdc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    _raycaster.setFromCamera(_pointerNdc, this.camera);
    if (_raycaster.ray.intersectPlane(_groundPlane, _vA)) {
      this.aimWorldX = _vA.x;
      this.aimWorldZ = _vA.z;
      this.hasAim = true;
    }
  };

  private handlePointerDown = (e: PointerEvent) => {
    sound.unlock();
    if (e.pointerType === 'touch') return;
    this.handlePointerMove(e);
    if (this.phase !== 'playing') return;
    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.tryMeleeAttack();
    } else if (e.button === 2) {
      this.mouseDownRight = true;
      this.tryBowAttack();
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    if (e.button === 0) this.mouseDownLeft = false;
    if (e.button === 2) this.mouseDownRight = false;
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);
    sound.unlock();
    if (this.phase !== 'playing') return;

    if (code === 'Space') this.triggerDodge();
    else if (code === 'KeyE' || code === 'KeyF') this.usePotion();
    else if (code === 'KeyQ') this.tryBowAttack();
    else if (code === 'Digit1') this.triggerArtifact(0);
    else if (code === 'Digit2') this.triggerArtifact(1);
    else if (code === 'Digit3') this.triggerArtifact(2);
  };

  private handleKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);

  private showToast(text: string, tone: NonNullable<HudSnapshot['toast']>['tone']) {
    this.toast = { id: this.toastUid++, text, tone };
    this.toastTimer = 2.8;
  }

  private grantXp(amount: number) {
    this.xp += amount;
    this.telemetry.xpEarned += amount;
    let leveled = false;
    while (this.xp >= getXpToNext(this.level)) {
      this.xp -= getXpToNext(this.level);
      this.level++;
      leveled = true;
    }
    this.telemetry.playerLevel = this.level;
    this.callbacks.onXpGain(amount, this.level, this.xp);
    if (leveled) {
      const stats = getHeroStats(this.equipped, this.level);
      this.heroMaxHp = stats.maxHp;
      this.heroHp = stats.maxHp;
      this.stamina = this.maxStamina;
      this.telemetry.heroPower = stats.totalPower;
      sound.levelUp();
      this.showToast(`Level ${this.level}! Max HP & Power up`, 'amber');
      this.spawnBurst(this.heroX, 1.0, this.heroZ, 0xfacc15, 22, 6.8);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.4, 3.2, 28),
        new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(this.heroX, 0.1, this.heroZ);
      this.fxGroup.add(ring);
      this.effects.push({ mesh: ring, life: 0.5, maxLife: 0.5, update: (t, m) => m.scale.setScalar(0.5 + t * 0.9) });
    }
  }

  private clearGroup(group: THREE.Group) {
    while (group.children.length > 0) {
      const child = group.children.pop()!;
      child.traverse((o) => {
        if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints) {
          const m = o as THREE.Mesh;
          if (
            m.geometry &&
            m.geometry !== this.particleGeo &&
            m.geometry !== this.emeraldGeo &&
            m.geometry !== this.healGeo &&
            m.geometry !== this.arrowDropGeo &&
            m.geometry !== this.keyGeo
          ) {
            m.geometry.dispose();
          }
          if (m.material) {
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            for (const mat of mats) {
              if (
                mat !== this.emeraldMat &&
                mat !== this.healMat &&
                mat !== this.arrowDropMat &&
                mat !== this.keyMat
              ) {
                mat.dispose();
              }
            }
          }
        }
      });
    }
  }

  private buildFloor(floorId: number, resetHeroHp: boolean) {
    this.floorId = floorId;
    const fc = FLOORS[floorId - 1] ?? FLOORS[0];
    sound.setAmbientFloor(floorId);

    this.clearGroup(this.worldGroup);
    this.clearGroup(this.entityGroup);
    this.clearGroup(this.fxGroup);
    if (this.textures) this.textures.dispose();
    this.animatedLavaMat = null;
    this.animatedWaterMat = null;
    this.ambientPoints = null;

    this.enemies = [];
    this.props = [];
    this.obstacles = [];
    this.traps = [];
    this.projectiles = [];
    this.pickups = [];
    this.particles = [];
    this.effects = [];
    this.floatingNumbers = [];
    this.torchFlames = [];
    this.torchLights = [];
    this.portalOpen = false;
    this.portalTransitioning = false;
    this.keysCount = 0;
    this.secretsFound = 0;
    this.checkpointActive = false;
    this.poisonTimer = 0;

    this.scene.background = new THREE.Color(fc.fogHex);
    this.scene.fog = new THREE.FogExp2(fc.fogHex, fc.fogDensity);

    this.textures = createBiomeTextures(floorId, this.maxAniso);
    const layout = generateDungeon(floorId);
    this.layout = layout;

    const floorACount: Array<[number, number]> = [];
    const floorBCount: Array<[number, number]> = [];
    const accentCount: Array<[number, number]> = [];
    const railCount: Array<[number, number]> = [];
    const waterCount: Array<[number, number]> = [];
    const lavaCount: Array<[number, number]> = [];
    const wallCount: Array<[number, number]> = [];

    const halfW = layout.width / 2;
    const halfH = layout.height / 2;
    for (let tz = 0; tz < layout.height; tz++) {
      for (let tx = 0; tx < layout.width; tx++) {
        const t = layout.tiles[tz * layout.width + tx];
        const wx = (tx - halfW) * TILE_SIZE;
        const wz = (tz - halfH) * TILE_SIZE;
        if (t === 1 || t === 6 || t === 7) {
          if ((tx + tz) % 2 === 0) floorACount.push([wx, wz]);
          else floorBCount.push([wx, wz]);
        } else if (t === 3) accentCount.push([wx, wz]);
        else if (t === 8) railCount.push([wx, wz]);
        else if (t === 4) waterCount.push([wx, wz]);
        else if (t === 5) lavaCount.push([wx, wz]);
        else if (t === 2) wallCount.push([wx, wz]);
      }
    }

    const tileGeo = new THREE.BoxGeometry(TILE_SIZE, 0.4, TILE_SIZE);
    const addFloorInst = (coords: Array<[number, number]>, mat: THREE.Material, yOff = -0.2) => {
      if (coords.length === 0) return;
      const inst = new THREE.InstancedMesh(tileGeo.clone(), mat, coords.length);
      inst.receiveShadow = true;
      inst.castShadow = false;
      coords.forEach(([x, z], i) => {
        _pos.set(x, yOff, z);
        _quat.identity();
        _scale.set(1, 1, 1);
        _mat4.compose(_pos, _quat, _scale);
        inst.setMatrixAt(i, _mat4);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      this.worldGroup.add(inst);
    };

    addFloorInst(floorACount, new THREE.MeshStandardMaterial({ map: this.textures.floorA, roughness: 0.86, metalness: 0.06 }));
    addFloorInst(floorBCount, new THREE.MeshStandardMaterial({ map: this.textures.floorB, roughness: 0.84, metalness: 0.08 }));
    addFloorInst(accentCount, new THREE.MeshStandardMaterial({ map: this.textures.accentTile, roughness: 0.9, metalness: 0.1 }), -0.19);
    addFloorInst(railCount, new THREE.MeshStandardMaterial({ map: this.textures.railTile, roughness: 0.72, metalness: 0.25 }), -0.19);

    if (waterCount.length > 0) {
      this.animatedWaterMat = new THREE.MeshStandardMaterial({
        map: this.textures.water,
        emissive: 0x0284c7,
        emissiveIntensity: 0.35,
        roughness: 0.15,
        metalness: 0.45,
        transparent: true,
        opacity: 0.88,
      });
      addFloorInst(waterCount, this.animatedWaterMat, -0.34);
    }

    if (lavaCount.length > 0) {
      this.animatedLavaMat = new THREE.MeshStandardMaterial({
        map: this.textures.lava,
        emissive: 0xf97316,
        emissiveIntensity: 1.35,
        roughness: 0.28,
        metalness: 0.1,
      });
      addFloorInst(lavaCount, this.animatedLavaMat, -0.28);
    }
    tileGeo.dispose();

    // Solid walls
    if (wallCount.length > 0) {
      const wallH = 2.85;
      const wallGeo = new THREE.BoxGeometry(TILE_SIZE, wallH, TILE_SIZE);
      const wallSideMat = new THREE.MeshStandardMaterial({ map: this.textures.wall, roughness: 0.82, metalness: 0.08 });
      const wallTopMat = new THREE.MeshStandardMaterial({ map: this.textures.wallTop, roughness: 0.9, metalness: 0.05 });
      const wallInst = new THREE.InstancedMesh(
        wallGeo,
        [wallSideMat, wallSideMat, wallTopMat, wallTopMat, wallSideMat, wallSideMat],
        wallCount.length,
      );
      wallInst.castShadow = !this.isSoftwareGl;
      wallInst.receiveShadow = true;
      wallCount.forEach(([x, z], i) => {
        _pos.set(x, wallH / 2 - 0.1, z);
        _quat.identity();
        _scale.set(1, 1, 1);
        _mat4.compose(_pos, _quat, _scale);
        wallInst.setMatrixAt(i, _mat4);
      });
      wallInst.instanceMatrix.needsUpdate = true;
      wallInst.computeBoundingSphere();
      this.worldGroup.add(wallInst);
    }

    // Breakable Secret Walls & Locked Vault Gates
    const secretWallMat = new THREE.MeshStandardMaterial({
      map: this.textures.secretWall,
      roughness: 0.8,
      metalness: 0.1,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.08,
    });
    for (const ob of layout.obstacles) {
      if (ob.kind === 'secret_wall') {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 2.8, TILE_SIZE), secretWallMat.clone());
        mesh.position.set(ob.x, 1.35, ob.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.entityGroup.add(mesh);
        this.obstacles.push({
          tx: ob.tx,
          tz: ob.tz,
          x: ob.x,
          z: ob.z,
          kind: 'secret_wall',
          mesh,
          hp: 24,
          open: false,
        });
      } else {
        const gate = createLockedGateModel();
        gate.root.position.set(ob.x, 0, ob.z);
        gate.root.rotation.y = Math.PI / 2;
        this.entityGroup.add(gate.root);
        this.obstacles.push({
          tx: ob.tx,
          tz: ob.tz,
          x: ob.x,
          z: ob.z,
          kind: 'locked_gate',
          mesh: gate.root,
          barsGroup: gate.barsGroup,
          hp: 9999,
          open: false,
        });
      }
    }

    // Outer dark floor
    const voidFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 210),
      new THREE.MeshBasicMaterial({ color: fc.fogHex }),
    );
    voidFloor.rotation.x = -Math.PI / 2;
    voidFloor.position.y = -0.68;
    this.worldGroup.add(voidFloor);

    // Floating underground dust/ember atmospheric motes
    const moteCount = 95;
    const positions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 72;
      positions[i * 3 + 1] = 0.6 + Math.random() * 5.2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 92;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const moteMat = new THREE.PointsMaterial({
      color: fc.id === 3 ? 0xfb923c : fc.crystalHex,
      size: 0.24,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.ambientPoints = new THREE.Points(moteGeo, moteMat);
    this.worldGroup.add(this.ambientPoints);

    // Traps & Pressure Plates
    for (const tr of layout.traps) {
      if (tr.kind === 'spikes') {
        const sp = createSpikeTrapModel(this.textures.spikePlate);
        sp.root.position.set(tr.x, 0, tr.z);
        this.entityGroup.add(sp.root);
        this.traps.push({
          x: tr.x,
          z: tr.z,
          kind: 'spikes',
          state: 'idle',
          timer: 0,
          spikesGroup: sp.spikesGroup,
        });
      } else {
        const pp = createPressurePlateModel();
        pp.root.position.set(tr.x, 0, tr.z);
        this.entityGroup.add(pp.root);
        this.traps.push({
          x: tr.x,
          z: tr.z,
          kind: 'pressure_plate',
          state: 'idle',
          timer: 0,
          pad: pp.pad,
          targetSecretTx: tr.targetSecretTx,
          targetSecretTz: tr.targetSecretTz,
          triggered: false,
        });
      }
    }

    // Props
    const crateMat = new THREE.MeshStandardMaterial({ map: this.textures.crate, roughness: 0.85, metalness: 0.05 });
    const pillarMat = new THREE.MeshStandardMaterial({ map: this.textures.pillar, roughness: 0.72, metalness: 0.14 });
    let torchLightBudget = 4;

    for (const p of layout.props) {
      if (p.kind === 'pillar') {
        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.36, 1.55), pillarMat);
        base.position.y = 0.18;
        base.castShadow = true;
        base.receiveShadow = true;
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.18, 3.1, 1.18), pillarMat);
        shaft.position.y = 1.7;
        shaft.castShadow = true;
        shaft.receiveShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.36, 1.55), pillarMat);
        cap.position.y = 3.35;
        cap.castShadow = true;
        g.add(base, shaft, cap);
        g.position.set(p.x, 0, p.z);
        this.worldGroup.add(g);
        this.props.push({ id: this.entityUid++, kind: 'pillar', x: p.x, z: p.z, radius: 0.78, mesh: g, broken: false });
      } else if (p.kind === 'crate') {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), crateMat.clone());
        mesh.position.set(p.x, 0.525, p.z);
        mesh.rotation.y = (Math.random() - 0.5) * 0.25;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.entityGroup.add(mesh);
        this.props.push({ id: this.entityUid++, kind: 'crate', x: p.x, z: p.z, radius: 0.65, mesh, broken: false });
      } else if (p.kind === 'barrel') {
        const g = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(0.46, 0.42, 1.02, 8),
          new THREE.MeshStandardMaterial({ color: 0x7c4a24, roughness: 0.85, metalness: 0.08 }),
        );
        body.position.y = 0.51;
        body.castShadow = true;
        body.receiveShadow = true;
        const band1 = new THREE.Mesh(
          new THREE.CylinderGeometry(0.48, 0.48, 0.1, 8),
          new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.82 }),
        );
        band1.position.y = 0.26;
        const band2 = band1.clone();
        band2.position.y = 0.76;
        g.add(body, band1, band2);
        g.position.set(p.x, 0, p.z);
        this.entityGroup.add(g);
        this.props.push({ id: this.entityUid++, kind: 'barrel', x: p.x, z: p.z, radius: 0.56, mesh: g, broken: false });
      } else if (p.kind === 'crystal') {
        const cl = createCrystalCluster(fc.crystalHex);
        cl.position.set(p.x, 0, p.z);
        cl.rotation.y = Math.random() * Math.PI * 2;
        this.worldGroup.add(cl);
        this.props.push({ id: this.entityUid++, kind: 'crystal', x: p.x, z: p.z, radius: 0.55, mesh: cl, broken: false });
      } else if (p.kind === 'minecart') {
        const mc = createMinecartModel();
        mc.position.set(p.x, 0, p.z);
        this.worldGroup.add(mc);
        this.props.push({ id: this.entityUid++, kind: 'minecart', x: p.x, z: p.z, radius: 0.78, mesh: mc, broken: false });
      } else if (p.kind === 'checkpoint') {
        const cp = createCheckpointModel();
        cp.root.position.set(p.x, 0, p.z);
        this.entityGroup.add(cp.root);
        this.props.push({
          id: this.entityUid++,
          kind: 'checkpoint',
          x: p.x,
          z: p.z,
          radius: 0.7,
          mesh: cp.root,
          broken: false,
          cpFlame: cp.flame,
          cpRing: cp.ring,
        });
      } else if (p.kind === 'torch') {
        const t = createTorchModel(fc.id === 4 ? '#ef4444' : fc.id === 2 ? '#38bdf8' : '#f59e0b');
        t.root.position.set(p.x, 0, p.z);
        this.worldGroup.add(t.root);
        this.torchFlames.push({ mesh: t.flame, phase: Math.random() * Math.PI * 2, baseY: 1.5 });
        if (torchLightBudget > 0) {
          const pl = new THREE.PointLight(
            fc.id === 4 ? 0xc084fc : fc.id === 2 ? 0x60a5fa : 0xffaa44,
            7.0,
            15,
            1.7,
          );
          pl.position.set(p.x, 2.2, p.z);
          this.worldGroup.add(pl);
          this.torchLights.push(pl);
          torchLightBudget--;
        }
      } else if (p.kind === 'chest') {
        const rarity = p.chestRarity ?? 'rare';
        const isLeg = rarity === 'legendary';
        const ch = createChestModel(
          isLeg ? this.textures.chestLegSide : this.textures.chestSide,
          isLeg ? this.textures.chestLegTop : this.textures.chestTop,
          rarity,
          this.textures.contactShadow,
        );
        ch.root.position.set(p.x, 0, p.z);
        this.entityGroup.add(ch.root);
        this.props.push({
          id: this.entityUid++,
          kind: 'chest',
          x: p.x,
          z: p.z,
          radius: 0.78,
          mesh: ch.root,
          broken: false,
          opened: false,
          chestRarity: rarity,
          lidPivot: ch.lidPivot,
          beam: ch.beam,
          aura: ch.aura,
        });
      }
    }

    // Staircase (Floors 1-3) or Victory Portal (Floor 4)
    this.portalObj = createPortalModel(fc.accentHex, floorId < 4);
    this.portalObj.root.position.set(layout.portal.x, 0, layout.portal.z);
    this.worldGroup.add(this.portalObj.root);

    // Hero
    this.heroRig = createHeroRig(this.textures.contactShadow);
    this.syncEquipment(this.equipped);
    this.heroX = layout.spawn.x;
    this.heroZ = layout.spawn.z;
    this.heroFacing = Math.PI;
    this.heroRig.root.position.set(this.heroX, 0, this.heroZ);
    this.heroRig.root.rotation.y = this.heroFacing;
    this.entityGroup.add(this.heroRig.root);

    const stats = getHeroStats(this.equipped, this.level);
    this.heroMaxHp = stats.maxHp;
    this.stamina = this.maxStamina;
    if (resetHeroHp) this.heroHp = stats.maxHp;
    else this.heroHp = Math.min(stats.maxHp, this.heroHp + Math.round(stats.maxHp * 0.4));

    // Spawn Enemies
    for (const es of layout.enemies) {
      this.spawnEnemy(es.kind, es.x, es.z, es.roomId);
    }

    this.camera.position.set(this.heroX + 10, 17, this.heroZ + 18);
    this.camera.lookAt(this.heroX, 1.0, this.heroZ);
    this.telemetry.floorReached = Math.max(this.telemetry.floorReached, floorId);
    this.telemetry.floorName = fc.name;
  }

  private spawnEnemy(kind: EnemyKind, x: number, z: number, roomId: number) {
    if (!this.textures) return;
    const fc = FLOORS[this.floorId - 1] ?? FLOORS[0];
    const rig = createEnemyRig(kind, this.textures.contactShadow);
    rig.root.position.set(x, 0, z);
    this.entityGroup.add(rig.root);

    let hp = 48;
    let dmg = 11;
    let speed = 3.1;
    let radius = 0.56;
    if (kind === 'skeleton') {
      hp = 52;
      dmg = 12;
      speed = 2.75;
      radius = 0.54;
    } else if (kind === 'spider') {
      hp = 38;
      dmg = 10;
      speed = 4.65;
      radius = 0.56;
    } else if (kind === 'guardian') {
      hp = 92;
      dmg = 15;
      speed = 2.4;
      radius = 0.72;
    } else if (kind === 'creeper') {
      hp = 36;
      dmg = 34;
      speed = 4.15;
      radius = 0.52;
    } else if (kind === 'miniboss') {
      hp = 195;
      dmg = 21;
      speed = 2.65;
      radius = 1.05;
    } else if (kind === 'boss') {
      hp = 620;
      dmg = 26;
      speed = 2.9;
      radius = 1.38;
    }

    const scaledHp = Math.round(hp * fc.enemyHpMult);
    const scaledDmg = Math.round(dmg * fc.enemyDmgMult);

    this.enemies.push({
      id: this.entityUid++,
      kind,
      rig,
      x,
      z,
      vx: 0,
      vz: 0,
      hp: scaledHp,
      maxHp: scaledHp,
      dmg: scaledDmg,
      speed,
      radius,
      attackCooldown: 0.6 + Math.random() * 0.5,
      specialCooldown: 3.5,
      hitFlash: 0,
      walkPhase: Math.random() * Math.PI * 2,
      state: 'idle',
      timer: 0,
      alive: true,
      aggro: kind === 'boss' && false,
      roomId,
      bossPhase: 1,
    });
  }

  public startRun(floorId = 1) {
    sound.unlock();
    sound.click();
    this.phase = 'playing';
    this.runEmeralds = 0;
    this.score = 0;
    this.arrows = 34;
    this.comboStep = 0;
    this.dodgeCooldown = 0;
    this.potionCooldown = 0;
    this.artifactCooldowns = [0, 0, 0];
    this.shieldTimer = 0;
    this.hasteTimer = 0;
    this.elapsed = 0;
    this.recentLoot = null;
    this.telemetry = this.blankTelemetry(floorId);
    this.buildFloor(floorId, true);
    this.showToast(`Entered ${FLOORS[floorId - 1].name} · Variant ${this.layout?.layoutVariant ?? 1}`, 'amber');
    this.emitHud();
  }

  public respawnAtCheckpoint() {
    if (!this.layout || !this.checkpointActive) return;
    sound.checkpoint();
    this.phase = 'playing';
    this.heroX = this.layout.checkpoint.x + 1.4;
    this.heroZ = this.layout.checkpoint.z;
    this.heroHp = this.heroMaxHp;
    this.stamina = this.maxStamina;
    this.poisonTimer = 0;
    this.shieldTimer = 2.0;
    this.showToast('Respawned at Checkpoint', 'amber');
    this.emitHud();
  }

  public setPhase(next: GamePhase) {
    this.phase = next;
    if (next !== 'playing') {
      this.keys.clear();
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
      this.touchMeleeHeld = false;
      this.touchBowHeld = false;
    }
    this.emitHud();
  }

  public setTouchMode(active: boolean) {
    this.touchMode = active;
    if (active) {
      // Clear stale mouse-aim target and mouse button holds without affecting movement or gameplay state
      this.hasAim = false;
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
    } else {
      // Release virtual controls cleanly when switching back to keyboard/mouse
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
      this.touchMeleeHeld = false;
      this.touchBowHeld = false;
      this.touchSprint = false;
    }
  }

  public setTouchMove(x: number, z: number) {
    const len = Math.hypot(x, z);
    if (len > 1) {
      this.touchMoveX = x / len;
      this.touchMoveZ = z / len;
    } else {
      this.touchMoveX = x;
      this.touchMoveZ = z;
    }
  }

  public setTouchSprint(active: boolean) {
    this.touchSprint = active;
  }

  public setTouchMelee(active: boolean) {
    sound.unlock();
    this.touchMeleeHeld = active;
    if (active && this.phase === 'playing') {
      this.tryMeleeAttack();
    }
  }

  public setTouchBow(active: boolean) {
    sound.unlock();
    this.touchBowHeld = active;
    if (active && this.phase === 'playing') {
      this.tryBowAttack();
    }
  }

  private autoFaceNearestEnemy(maxRange: number): boolean {
    let bestDist = maxRange;
    let bestEnemy: EnemyEntity | null = null;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - this.heroX, e.z - this.heroZ);
      if (d < bestDist) {
        bestDist = d;
        bestEnemy = e;
      }
    }
    if (bestEnemy) {
      this.heroFacing = Math.atan2(bestEnemy.x - this.heroX, bestEnemy.z - this.heroZ);
      return true;
    }
    return false;
  }

  public syncEquipment(equipped: SavedProgress['equipped']) {
    this.equipped = equipped;
    const stats = getHeroStats(equipped, this.level);
    const oldMax = this.heroMaxHp;
    this.heroMaxHp = stats.maxHp;
    if (oldMax > 0) this.heroHp = Math.min(stats.maxHp, this.heroHp + Math.max(0, stats.maxHp - oldMax));
    this.telemetry.heroPower = stats.totalPower;
    if (this.heroRig) {
      this.heroRig.setWeaponVisual(equipped.weapon.weaponKind ?? 'sword', equipped.weapon.accentColor);
      this.heroRig.setArmorAccent(equipped.armor.accentColor);
    }
    this.emitHud();
  }

  public syncEmeralds(total: number) {
    this.totalEmeralds = total;
    this.emitHud();
  }

  public triggerDodge() {
    if (this.phase !== 'playing' || this.dodgeCooldown > 0 || this.dodgeTimer > 0) return;
    if (this.stamina < 24) {
      this.showToast('Low stamina!', 'amber');
      return;
    }
    this.stamina = Math.max(0, this.stamina - 24);
    sound.dodge();
    const { ix, iz } = this.getMoveInputVector();
    if (ix !== 0 || iz !== 0) {
      this.dodgeDirX = ix;
      this.dodgeDirZ = iz;
    } else {
      this.dodgeDirX = Math.sin(this.heroFacing);
      this.dodgeDirZ = Math.cos(this.heroFacing);
    }
    this.dodgeTimer = 0.24;
    this.dodgeCooldown = 1.0;
    this.telemetry.dodgesPerformed++;
    this.spawnBurst(this.heroX, 0.3, this.heroZ, 0xcbd5e1, 8, 4.2);
  }

  public usePotion() {
    if (this.phase !== 'playing' || this.potionCooldown > 0) return;
    if (this.heroHp >= this.heroMaxHp) return;
    const heal = Math.round(this.heroMaxHp * 0.58);
    this.heroHp = Math.min(this.heroMaxHp, this.heroHp + heal);
    this.poisonTimer = 0;
    this.potionCooldown = 12;
    this.telemetry.potionsUsed++;
    sound.potion();
    this.spawnFloatingNumber(this.heroX, 2.2, this.heroZ, `+${heal}`, '#10b981', false);
    this.spawnBurst(this.heroX, 1.0, this.heroZ, 0x10b981, 14, 4.5);
    this.emitHud();
  }

  public triggerArtifact(index: 0 | 1 | 2) {
    if (this.phase !== 'playing' || this.artifactCooldowns[index] > 0) return;
    const art = ARTIFACTS[index];
    this.artifactCooldowns[index] = art.cooldown;

    if (index === 0) {
      let tx = this.aimWorldX;
      let tz = this.aimWorldZ;
      if (!this.hasAim) {
        tx = this.heroX + Math.sin(this.heroFacing) * 4;
        tz = this.heroZ + Math.cos(this.heroFacing) * 4;
      }
      let bestDist = 9.0;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.x - this.heroX, e.z - this.heroZ);
        if (d < bestDist) {
          bestDist = d;
          tx = e.x;
          tz = e.z;
        }
      }
      sound.lightning();
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.36);

      const bolt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.36, 14, 6),
        new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.95 }),
      );
      bolt.position.set(tx, 7, tz);
      this.fxGroup.add(bolt);
      this.effects.push({ mesh: bolt, life: 0.25, maxLife: 0.25 });

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.4, 3.8, 28),
        new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(tx, 0.09, tz);
      this.fxGroup.add(ring);
      this.effects.push({ mesh: ring, life: 0.38, maxLife: 0.38, update: (t, m) => m.scale.setScalar(0.5 + t * 0.75) });
      this.spawnBurst(tx, 0.5, tz, 0x60a5fa, 18, 7.5);

      const stats = getHeroStats(this.equipped, this.level);
      const dmg = Math.round(stats.meleeDamage * 2.15 + 24);
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (Math.hypot(e.x - tx, e.z - tz) <= 4.2 + e.radius) {
          this.damageEnemy(e, dmg, true, 'artifact', tx, tz);
        }
      }
      for (const ob of this.obstacles) {
        if (!ob.open && ob.kind === 'secret_wall' && Math.hypot(ob.x - tx, ob.z - tz) <= 4.2) {
          this.breakSecretWall(ob);
        }
      }
      for (const p of this.props) {
        if (!p.broken && (p.kind === 'crate' || p.kind === 'barrel')) {
          if (Math.hypot(p.x - tx, p.z - tz) <= 4.0) this.breakProp(p);
        }
      }
    } else if (index === 1) {
      sound.shield();
      this.shieldTimer = 6.0;
      this.showToast('Iron Hide active', 'amber');
      this.spawnBurst(this.heroX, 1.0, this.heroZ, 0xf59e0b, 14, 4.5);
    } else {
      sound.portal();
      this.hasteTimer = 6.5;
      this.stamina = this.maxStamina;
      this.showToast('Gale Haste active', 'emerald');
      this.spawnBurst(this.heroX, 0.8, this.heroZ, 0x10b981, 14, 5.2);
    }
    this.emitHud();
  }

  private getMoveInputVector() {
    let ix = this.touchMoveX;
    let iz = this.touchMoveZ;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    const len = Math.hypot(ix, iz);
    if (len > 1) {
      ix /= len;
      iz /= len;
    }
    return { ix, iz };
  }

  private tryMeleeAttack() {
    if (this.attackCooldown > 0 || this.dodgeTimer > 0) return;
    if (this.stamina < 6) return;
    this.stamina = Math.max(0, this.stamina - 6);

    const stats = getHeroStats(this.equipped, this.level);
    const hasteMult = this.hasteTimer > 0 ? 0.62 : 1.0;
    const isFinisher = this.comboStep === 2;
    this.attackCooldown = (isFinisher ? 0.46 : 0.3) * hasteMult;
    this.swingAnimTimer = 0.24;
    this.comboResetTimer = 0.85;

    if (this.touchMode) {
      this.autoFaceNearestEnemy(5.2);
    } else if (this.hasAim) {
      this.heroFacing = Math.atan2(this.aimWorldX - this.heroX, this.aimWorldZ - this.heroZ);
    }
    sound.swing(this.comboStep);

    const arcGeo = new THREE.RingGeometry(
      isFinisher ? 1.15 : 0.95,
      isFinisher ? 2.65 : 2.15,
      16,
      1,
      -Math.PI * 0.42,
      Math.PI * 0.84,
    );
    const slashColor = isFinisher ? 0xf59e0b : new THREE.Color(this.equipped.weapon.accentColor).getHex();
    const arc = new THREE.Mesh(
      arcGeo,
      new THREE.MeshBasicMaterial({ color: slashColor, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false }),
    );
    arc.rotation.x = -Math.PI / 2;
    arc.rotation.z = Math.PI / 2 - this.heroFacing;
    arc.position.set(this.heroX, 0.95, this.heroZ);
    this.fxGroup.add(arc);
    this.effects.push({ mesh: arc, life: 0.18, maxLife: 0.18, update: (t, m) => m.scale.setScalar(0.85 + t * 0.28) });

    const fx = Math.sin(this.heroFacing);
    const fz = Math.cos(this.heroFacing);
    const reach = isFinisher ? 3.45 : 2.85;
    let hitAny = false;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.x - this.heroX;
      const dz = e.z - this.heroZ;
      const dist = Math.hypot(dx, dz);
      if (dist <= reach + e.radius) {
        const dot = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;
        if (dot > (isFinisher ? -0.35 : 0.12) || dist < 1.35) {
          const isCrit = isFinisher || Math.random() < stats.critChance;
          let dmg = Math.round(stats.meleeDamage * (isFinisher ? 1.48 : 1.0) * (isCrit ? 1.45 : 1.0) * (0.94 + Math.random() * 0.12));

          // Fire Aspect enchantment bonus!
          const wEnch = this.equipped.weapon.enchantment;
          if (wEnch?.id === 'fire_aspect') {
            dmg += 6 + wEnch.tier * 5;
            this.spawnBurst(e.x, 1.1, e.z, 0xf97316, 6, 3.8);
          }

          this.damageEnemy(e, dmg, isCrit, 'melee', this.heroX, this.heroZ);

          // Shocking enchantment spark burst!
          if (wEnch?.id === 'shocking' && Math.random() < (14 + wEnch.tier * 8) / 100) {
            this.spawnBurst(e.x, 1.3, e.z, 0x38bdf8, 8, 5.5);
            this.damageEnemy(e, Math.round(12 + wEnch.tier * 8), false, 'artifact', this.heroX, this.heroZ);
          }
          hitAny = true;
        }
      }
    }

    // Break cracked secret walls!
    for (const ob of this.obstacles) {
      if (ob.open || ob.kind !== 'secret_wall') continue;
      if (Math.hypot(ob.x - this.heroX, ob.z - this.heroZ) <= reach + 1.05) {
        ob.hp -= 14;
        this.spawnBurst(ob.x, 1.2, ob.z, 0x64748b, 6, 4.0);
        sound.crate();
        hitAny = true;
        if (ob.hp <= 0) this.breakSecretWall(ob);
      }
    }

    for (const p of this.props) {
      if (p.broken || (p.kind !== 'crate' && p.kind !== 'barrel')) continue;
      if (Math.hypot(p.x - this.heroX, p.z - this.heroZ) <= reach + p.radius) {
        this.breakProp(p);
        hitAny = true;
      }
    }

    if (hitAny) {
      this.hitstopTimer = isFinisher ? 0.05 : 0.025;
      this.shakeIntensity = Math.max(this.shakeIntensity, isFinisher ? 0.24 : 0.11);
    }

    this.comboStep = (this.comboStep + 1) % 3;
  }

  private tryBowAttack() {
    if (this.bowCooldown > 0 || this.dodgeTimer > 0) return;
    if (this.arrows <= 0) {
      this.showToast('Out of arrows — smash crates!', 'amber');
      this.bowCooldown = 0.4;
      return;
    }
    this.arrows--;
    this.bowCooldown = this.hasteTimer > 0 ? 0.2 : 0.34;
    if (this.touchMode) {
      this.autoFaceNearestEnemy(12.5);
    } else if (this.hasAim) {
      this.heroFacing = Math.atan2(this.aimWorldX - this.heroX, this.aimWorldZ - this.heroZ);
    }

    const stats = getHeroStats(this.equipped, this.level);
    const bEnch = this.equipped.bow.enchantment;
    const angles = [0];
    if (bEnch?.id === 'multishot') {
      if (bEnch.tier >= 2) angles.push(-0.22, 0.22, -0.4);
      else angles.push(-0.22, 0.22);
    }

    for (const offset of angles) {
      const ang = this.heroFacing + offset;
      const dirX = Math.sin(ang);
      const dirZ = Math.cos(ang);
      const isCrit = Math.random() < stats.bowCritChance;
      const fireBonus = bEnch?.id === 'fire_aspect' ? 5 + bEnch.tier * 5 : 0;
      const dmg = Math.round((stats.bowDamage + fireBonus) * (isCrit ? 1.5 : 1.0) * (0.95 + Math.random() * 0.1));

      const arrow = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.11, 0.92),
        new THREE.MeshStandardMaterial({
          color: fireBonus > 0 ? 0xf97316 : isCrit ? 0xf59e0b : 0xe2e8f0,
          emissive: fireBonus > 0 ? 0xea580c : isCrit ? 0xd97706 : 0x3b82f6,
          emissiveIntensity: 0.95,
          roughness: 0.3,
        }),
      );
      arrow.position.set(this.heroX + dirX * 0.65, 1.05, this.heroZ + dirZ * 0.65);
      arrow.rotation.y = ang;
      this.fxGroup.add(arrow);

      this.projectiles.push({
        mesh: arrow,
        x: arrow.position.x,
        y: 1.05,
        z: arrow.position.z,
        vx: dirX * 22,
        vz: dirZ * 22,
        dmg,
        fromPlayer: true,
        life: 1.8,
        crit: isCrit,
      });
    }
    sound.bow();
  }

  private breakSecretWall(ob: ObstacleEntity) {
    if (ob.open || !this.layout) return;
    ob.open = true;
    ob.mesh.visible = false;
    this.layout.tiles[ob.tz * this.layout.width + ob.tx] = 1;
    this.secretsFound++;
    this.telemetry.secretsFound++;
    this.score += 300;
    this.telemetry.score = this.score;
    this.grantXp(95);
    sound.secretBreak();
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.42);
    this.spawnBurst(ob.x, 1.4, ob.z, 0x64748b, 22, 6.8);
    this.spawnBurst(ob.x, 1.2, ob.z, 0xf59e0b, 12, 5.2);
    this.showToast('Secret wall crumbled! Hidden room revealed', 'amber');
  }

  private unlockVaultGate(ob: ObstacleEntity) {
    if (ob.open || !this.layout) return;
    if (this.keysCount <= 0) {
      this.showToast('Locked Vault! Defeat the Mini-Boss for the Key', 'amber');
      return;
    }
    this.keysCount--;
    ob.open = true;
    this.layout.tiles[ob.tz * this.layout.width + ob.tx] = 3;
    this.secretsFound++;
    this.telemetry.secretsFound++;
    this.score += 400;
    this.telemetry.score = this.score;
    this.grantXp(125);
    sound.gateOpen();
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.35);
    this.showToast('Legendary Treasure Vault unlocked!', 'amber');
  }

  private damageEnemy(
    e: EnemyEntity,
    dmg: number,
    crit: boolean,
    source: 'melee' | 'ranged' | 'artifact',
    srcX: number,
    srcZ: number,
  ) {
    if (!e.alive) return;
    e.hp -= dmg;
    e.hitFlash = 0.14;
    e.aggro = true;
    this.telemetry.damageDealt += dmg;
    sound.hit(crit);

    const dx = e.x - srcX;
    const dz = e.z - srcZ;
    const d = Math.hypot(dx, dz) || 1;
    const kb = e.kind === 'boss' || e.kind === 'miniboss' ? 1.2 : e.kind === 'guardian' ? 2.2 : 5.8;
    e.vx += (dx / d) * kb;
    e.vz += (dz / d) * kb;

    this.spawnFloatingNumber(e.x, e.kind === 'boss' ? 3.4 : 2.1, e.z, crit ? `${dmg}!` : `${dmg}`, crit ? '#f59e0b' : '#f8fafc', crit);
    this.spawnBurst(e.x, 1.0, e.z, crit ? 0xf59e0b : 0xef4444, crit ? 9 : 5, 4.5);

    // Final Boss phase transitions!
    if (e.kind === 'boss' && e.hp > 0) {
      const ratio = e.hp / e.maxHp;
      if (e.bossPhase === 1 && ratio <= 0.66) {
        e.bossPhase = 2;
        sound.bossPhase();
        this.shakeIntensity = 0.55;
        if (e.rig.coreMat) e.rig.coreMat.emissive.setHex(0xf97316);
        this.showToast('Obsidian Warden · Phase II: Magma Volley!', 'crimson');
        if (this.layout) {
          this.spawnEnemy('spider', e.x - 3, e.z + 2, 5);
          this.spawnEnemy('zombie', e.x + 3, e.z + 2, 5);
        }
      } else if (e.bossPhase === 2 && ratio <= 0.33) {
        e.bossPhase = 3;
        e.speed *= 1.28;
        sound.bossPhase();
        this.shakeIntensity = 0.7;
        if (e.rig.coreMat) e.rig.coreMat.emissive.setHex(0xfef08a);
        this.showToast('Obsidian Warden · Phase III: Cataclysm!', 'crimson');
      }
    }

    if (e.hp <= 0) {
      e.alive = false;
      e.rig.root.visible = false;
      this.telemetry.enemiesDefeated++;
      if (source === 'melee') this.telemetry.meleeKills++;
      else if (source === 'ranged') this.telemetry.rangedKills++;
      else this.telemetry.artifactKills++;

      // Leeching enchantment heal on kill!
      const wLeech = this.equipped.weapon.enchantment?.id === 'leeching' ? 4 + this.equipped.weapon.enchantment.tier * 4 : 0;
      const aLeech = this.equipped.armor.enchantment?.id === 'leeching' ? 3 + this.equipped.armor.enchantment.tier * 3 : 0;
      const totalLeech = wLeech + aLeech;
      if (totalLeech > 0 && this.heroHp < this.heroMaxHp) {
        this.heroHp = Math.min(this.heroMaxHp, this.heroHp + totalLeech);
        this.spawnFloatingNumber(this.heroX, 2.3, this.heroZ, `+${totalLeech}`, '#10b981', false);
      }

      const pts = e.kind === 'boss' ? 1600 : e.kind === 'miniboss' ? 480 : e.kind === 'guardian' ? 220 : e.kind === 'creeper' ? 160 : 120;
      const xpGain = e.kind === 'boss' ? 260 : e.kind === 'miniboss' ? 115 : e.kind === 'guardian' ? 48 : 28;
      this.score += pts;
      this.telemetry.score = this.score;
      this.grantXp(xpGain);

      this.spawnBurst(
        e.x,
        1.0,
        e.z,
        e.kind === 'creeper' ? 0x22c55e : e.kind === 'guardian' ? 0x38bdf8 : e.kind === 'boss' ? 0xef4444 : 0x5c8c4a,
        e.kind === 'boss' ? 36 : 14,
        e.kind === 'boss' ? 8.5 : 5.5,
      );

      // Loot drops
      const eCount = e.kind === 'boss' ? 16 : e.kind === 'miniboss' ? 8 : e.kind === 'guardian' ? 4 : 2;
      for (let i = 0; i < eCount; i++) this.spawnPickup(e.x, e.z, 'emerald', 5 + this.floorId * 2);
      if (Math.random() < 0.45) this.spawnPickup(e.x, e.z, 'arrow', 4 + Math.floor(Math.random() * 4));
      if (Math.random() < (e.kind === 'miniboss' ? 0.9 : 0.22)) this.spawnPickup(e.x, e.z, 'heal', Math.round(this.heroMaxHp * 0.24));

      if (e.kind === 'miniboss') {
        this.spawnPickup(e.x, e.z, 'key', 1);
        this.grantLoot(generateLootItem(this.floorId, 'rare'));
        this.showToast(`${FLOORS[this.floorId - 1].miniBossName} slain! Vault Key dropped`, 'amber');
      } else if (e.kind === 'boss') {
        this.telemetry.bossDefeated = true;
        this.shakeIntensity = 0.72;
        sound.victory();
        this.grantLoot(generateLootItem(this.floorId, 'unique'));
        this.showToast('Obsidian Warden defeated!', 'amber');
      }

      // Check floor clear (ignore optional hidden secret-room spider so players never get stuck!)
      const remainingMain = this.enemies.filter((m) => m.alive && m.roomId !== 2).length;
      if (remainingMain === 0 && !this.portalOpen) {
        this.portalOpen = true;
        sound.portal();
        this.showToast(
          this.floorId < 4 ? 'Staircase unlocked! Head north to descend.' : 'Sanctum cleared! Enter the portal.',
          'emerald',
        );
      }
    }
  }

  private damagePlayer(rawDmg: number, srcX: number, srcZ: number) {
    if (this.dodgeTimer > 0 || this.phase !== 'playing') return;
    const stats = getHeroStats(this.equipped, this.level);
    const dmg = Math.max(2, Math.round(rawDmg * stats.protectionMult * (this.shieldTimer > 0 ? 0.45 : 1.0)));
    this.heroHp = Math.max(0, this.heroHp - dmg);
    this.telemetry.damageTaken += dmg;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);
    sound.hurt();

    this.spawnFloatingNumber(this.heroX, 2.3, this.heroZ, `-${dmg}`, '#ef4444', false);
    this.spawnBurst(this.heroX, 1.0, this.heroZ, 0xef4444, 7, 4.0);

    const dx = this.heroX - srcX;
    const dz = this.heroZ - srcZ;
    const d = Math.hypot(dx, dz) || 1;
    this.tryMoveHero((dx / d) * 0.42, (dz / d) * 0.42);

    if (this.heroHp <= 0) this.endRun('defeat');
  }

  private breakProp(p: PropEntity) {
    if (p.broken) return;
    p.broken = true;
    p.mesh.visible = false;
    this.telemetry.cratesBroken++;
    this.score += 20;
    this.telemetry.score = this.score;
    sound.crate();
    this.spawnBurst(p.x, 0.6, p.z, p.kind === 'crate' ? 0x996436 : 0x7c4a24, 10, 5.2);
    this.spawnPickup(p.x, p.z, 'emerald', 3 + this.floorId);
    if (Math.random() < 0.72) this.spawnPickup(p.x, p.z, 'arrow', 5);
    if (Math.random() < 0.28) this.spawnPickup(p.x, p.z, 'heal', Math.round(this.heroMaxHp * 0.2));
  }

  private openChest(p: PropEntity) {
    if (p.opened) return;
    p.opened = true;
    this.telemetry.chestsOpened++;
    const rarity = p.chestRarity ?? 'rare';
    const isLeg = rarity === 'legendary';
    this.score += isLeg ? 650 : 240;
    this.telemetry.score = this.score;
    this.grantXp(isLeg ? 150 : 60);
    sound.chest();
    if (p.beam) p.beam.visible = false;
    if (p.aura) p.aura.visible = false;

    const item = generateLootItem(isLeg ? this.floorId + 1 : this.floorId, isLeg ? 'unique' : rarity);
    this.grantLoot(item);
    if (isLeg) {
      this.grantLoot(generateLootItem(this.floorId, 'rare'));
      this.showToast(`Legendary Vault loot: ${item.name}!`, 'amber');
    }

    const eCount = isLeg ? 16 : rarity === 'unique' ? 10 : 6;
    for (let i = 0; i < eCount; i++) this.spawnPickup(p.x, p.z, 'emerald', 6 + this.floorId * 2);
    this.spawnPickup(p.x, p.z, 'heal', Math.round(this.heroMaxHp * 0.35));
    this.spawnBurst(p.x, 0.8, p.z, isLeg || rarity === 'unique' ? 0xfacc15 : 0x3b82f6, 22, 6.4);
  }

  private grantLoot(item: GearItem) {
    this.recentLoot = item;
    this.recentLootTimer = 4.4;
    this.callbacks.onLootDrop(item);
    this.showToast(`Found ${item.name}`, item.rarity === 'unique' ? 'amber' : item.rarity === 'rare' ? 'sapphire' : 'emerald');
  }

  private spawnPickup(x: number, z: number, kind: PickupEntity['kind'], value: number) {
    const geo =
      kind === 'emerald' ? this.emeraldGeo : kind === 'heal' ? this.healGeo : kind === 'key' ? this.keyGeo : this.arrowDropGeo;
    const mat =
      kind === 'emerald' ? this.emeraldMat : kind === 'heal' ? this.healMat : kind === 'key' ? this.keyMat : this.arrowDropMat;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.65, z);
    this.fxGroup.add(mesh);

    const angle = Math.random() * Math.PI * 2;
    const spd = kind === 'key' ? 1.4 : 2.0 + Math.random() * 2.8;
    this.pickups.push({
      mesh,
      x,
      y: 0.65,
      z,
      vx: Math.cos(angle) * spd,
      vy: 4.5 + Math.random() * 2.4,
      vz: Math.sin(angle) * spd,
      kind,
      value,
      life: 45,
    });
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count: number, speed: number) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.scale.setScalar(0.65 + Math.random() * 0.9);
      mesh.position.set(x, y, z);
      this.fxGroup.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      const life = 0.32 + Math.random() * 0.34;
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 2.2 + Math.random() * 4.5,
        vz: Math.sin(angle) * spd,
        life,
        maxLife: life,
        rotSpeed: (Math.random() - 0.5) * 12,
        gravity: 15,
      });
    }
  }

  private spawnFloatingNumber(wx: number, wy: number, wz: number, text: string, color: string, crit: boolean) {
    this.floatingNumbers.push({
      id: this.floatUid++,
      wx: wx + (Math.random() - 0.5) * 0.4,
      wy,
      wz,
      x: 0,
      y: 0,
      text,
      color,
      crit,
      life: 0.82,
    });
    if (this.floatingNumbers.length > 24) this.floatingNumbers.shift();
  }

  private tryMoveHero(dx: number, dz: number) {
    if (!this.layout) return;
    const rad = 0.48;
    const nx = this.heroX + dx;
    const nz = this.heroZ + dz;
    const blockedByProp = (cx: number, cz: number) => {
      for (const p of this.props) {
        if (p.broken || p.kind === 'chest' || p.kind === 'checkpoint') continue;
        if (Math.hypot(cx - p.x, cz - p.z) < p.radius + rad) return true;
      }
      return false;
    };
    if (isWalkable(this.layout, nx, this.heroZ, rad) && !blockedByProp(nx, this.heroZ)) this.heroX = nx;
    if (isWalkable(this.layout, this.heroX, nz, rad) && !blockedByProp(this.heroX, nz)) this.heroZ = nz;
  }

  private endRun(outcome: 'victory' | 'defeat') {
    if (this.phase === 'victory' || this.phase === 'defeat') return;
    this.phase = outcome;
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.touchMeleeHeld = false;
    this.touchBowHeld = false;
    this.keys.clear();
    this.telemetry.outcome = outcome;
    this.telemetry.elapsedSeconds = Math.max(1, Math.round(this.elapsed));
    this.telemetry.score = this.score;
    this.telemetry.playerLevel = this.level;
    if (outcome === 'victory') sound.victory();
    this.emitHud();
    this.callbacks.onRunEnded(outcome, { ...this.telemetry });
  }

  private triggerCreeperBlast(e: EnemyEntity) {
    e.alive = false;
    e.rig.root.visible = false;
    sound.boom();
    this.shakeIntensity = 0.55;
    this.spawnBurst(e.x, 0.8, e.z, 0x22c55e, 18, 8.5);
    this.spawnBurst(e.x, 1.0, e.z, 0xf59e0b, 14, 7.2);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.3, 3.4, 28),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(e.x, 0.09, e.z);
    this.fxGroup.add(ring);
    this.effects.push({ mesh: ring, life: 0.35, maxLife: 0.35, update: (t, m) => m.scale.setScalar(0.6 + t * 0.7) });

    if (Math.hypot(this.heroX - e.x, this.heroZ - e.z) <= 3.4) this.damagePlayer(e.dmg, e.x, e.z);
    for (const ob of this.obstacles) {
      if (!ob.open && ob.kind === 'secret_wall' && Math.hypot(ob.x - e.x, ob.z - e.z) <= 4.0) {
        this.breakSecretWall(ob);
      }
    }
    for (const p of this.props) {
      if (!p.broken && (p.kind === 'crate' || p.kind === 'barrel')) {
        if (Math.hypot(p.x - e.x, p.z - e.z) <= 3.6) this.breakProp(p);
      }
    }
  }

  private updateSimulation(dt: number, nowSec: number) {
    // Animate torches, lava, water, ambient motes
    for (const tf of this.torchFlames) {
      const flick = Math.sin(nowSec * 9.5 + tf.phase) * 0.08 + Math.cos(nowSec * 17 + tf.phase) * 0.05;
      tf.mesh.scale.set(1 + flick * 0.8, 1 + flick * 1.4, 1 + flick * 0.8);
      tf.mesh.position.y = tf.baseY + flick * 0.25;
    }
    for (let i = 0; i < this.torchLights.length; i++) {
      this.torchLights[i].intensity = 6.5 + Math.sin(nowSec * 8 + i * 2.1) * 1.4;
    }
    if (this.animatedLavaMat) {
      this.animatedLavaMat.emissiveIntensity = 1.15 + Math.sin(nowSec * 3.2) * 0.3;
    }
    if (this.animatedWaterMat) {
      this.animatedWaterMat.emissiveIntensity = 0.28 + Math.sin(nowSec * 2.4) * 0.1;
    }
    if (this.ambientPoints) {
      this.ambientPoints.position.y = Math.sin(nowSec * 0.7) * 0.28;
    }

    // Animate chests, checkpoints, locked gates, portal
    for (const p of this.props) {
      if (p.kind === 'chest' && p.lidPivot) {
        p.lidPivot.rotation.x = THREE.MathUtils.damp(p.lidPivot.rotation.x, p.opened ? -1.85 : 0, 9, dt);
        if (p.aura && !p.opened) p.aura.scale.setScalar(1 + Math.sin(nowSec * 3.5) * 0.08);
      }
      if (p.kind === 'checkpoint' && p.cpFlame && this.checkpointActive) {
        p.cpFlame.scale.setScalar(0.95 + Math.sin(nowSec * 8) * 0.12);
      }
    }
    for (const ob of this.obstacles) {
      if (ob.kind === 'locked_gate' && ob.barsGroup && ob.open) {
        ob.barsGroup.position.y = THREE.MathUtils.damp(ob.barsGroup.position.y, 2.55, 6, dt);
      }
    }
    if (this.portalObj) {
      this.portalObj.coreMat.emissiveIntensity = THREE.MathUtils.damp(
        this.portalObj.coreMat.emissiveIntensity,
        this.portalOpen ? 2.4 : 0.22,
        5,
        dt,
      );
      this.portalObj.coreMat.opacity = THREE.MathUtils.damp(
        this.portalObj.coreMat.opacity,
        this.portalOpen ? 0.82 : 0.16,
        5,
        dt,
      );
      const swMat = this.portalObj.swirl.material as THREE.MeshBasicMaterial;
      swMat.opacity = THREE.MathUtils.damp(swMat.opacity, this.portalOpen ? 0.65 : 0, 5, dt);
      this.portalObj.swirl.rotation.z += dt * (this.portalOpen ? 2.6 : 0.4);
    }

    if (this.phase === 'title') {
      if (this.heroRig) {
        this.heroRig.cape.rotation.x = 0.22 + Math.sin(nowSec * 2.2) * 0.09;
        this.heroRig.body.position.y = Math.sin(nowSec * 2.0) * 0.04;
      }
      const ox = Math.sin(nowSec * 0.24) * 5.2;
      const oz = 16.5 + Math.cos(nowSec * 0.24) * 2.2;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.heroX + ox, 3, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 13.5, 3, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.heroZ + oz, 3, dt);
      this.camera.lookAt(this.heroX, 1.3, this.heroZ - 2.2);
      return;
    }

    if (this.phase !== 'playing') {
      this.updateEffectsAndParticles(dt);
      return;
    }

    this.elapsed += dt;
    this.dripTimer -= dt;
    if (this.dripTimer <= 0) {
      sound.ambientDrip();
      this.dripTimer = 5.5 + Math.random() * 6.5;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.bowCooldown = Math.max(0, this.bowCooldown - dt);
    this.swingAnimTimer = Math.max(0, this.swingAnimTimer - dt);
    this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
    if (this.comboResetTimer <= 0) this.comboStep = 0;
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.potionCooldown = Math.max(0, this.potionCooldown - dt);
    this.artifactCooldowns[0] = Math.max(0, this.artifactCooldowns[0] - dt);
    this.artifactCooldowns[1] = Math.max(0, this.artifactCooldowns[1] - dt);
    this.artifactCooldowns[2] = Math.max(0, this.artifactCooldowns[2] - dt);
    this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    this.hasteTimer = Math.max(0, this.hasteTimer - dt);
    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 12, dt);

    if (this.poisonTimer > 0) {
      this.poisonTimer -= dt;
      if (Math.random() < dt * 2.2) {
        this.damagePlayer(2, this.heroX, this.heroZ);
      }
    }

    // Lava tile damage check!
    if (this.layout) {
      const tileHere = getTileAt(this.layout, this.heroX, this.heroZ);
      if (tileHere === 5) {
        this.lavaTickTimer -= dt;
        if (this.lavaTickTimer <= 0) {
          this.lavaTickTimer = 0.55;
          this.damagePlayer(9 + this.floorId * 2, this.heroX, this.heroZ);
          this.spawnBurst(this.heroX, 0.2, this.heroZ, 0xf97316, 6, 3.8);
        }
      } else {
        this.lavaTickTimer = Math.max(0, this.lavaTickTimer - dt);
      }
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toast = null;
    }
    if (this.recentLootTimer > 0) {
      this.recentLootTimer -= dt;
      if (this.recentLootTimer <= 0) this.recentLoot = null;
    }

    if (this.mouseDownLeft || this.touchMeleeHeld) this.tryMeleeAttack();
    if (this.mouseDownRight || this.touchBowHeld) this.tryBowAttack();

    // Movement & Sprint Stamina
    const stats = getHeroStats(this.equipped, this.level);
    const { ix, iz } = this.getMoveInputVector();
    const wantsSprint =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint) &&
      (ix !== 0 || iz !== 0);
    const isSprinting = wantsSprint && this.stamina > 2 && this.dodgeTimer <= 0;
    if (isSprinting) {
      this.stamina = Math.max(0, this.stamina - 22 * dt);
    } else {
      this.stamina = Math.min(this.maxStamina, this.stamina + stats.staminaRegen * dt);
    }

    const speed = stats.moveSpeed * (this.hasteTimer > 0 ? 1.32 : 1.0) * (isSprinting ? 1.32 : 1.0);
    let moving = false;

    if (this.dodgeTimer > 0) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      const rollSpd = speed * 2.3;
      this.tryMoveHero(this.dodgeDirX * rollSpd * dt, this.dodgeDirZ * rollSpd * dt);
      this.heroFacing = Math.atan2(this.dodgeDirX, this.dodgeDirZ);
      moving = true;
    } else if (ix !== 0 || iz !== 0) {
      this.tryMoveHero(ix * speed * dt, iz * speed * dt);
      if (!this.mouseDownLeft && !this.mouseDownRight && !this.touchMeleeHeld && !this.touchBowHeld) {
        const targetFace = Math.atan2(ix, iz);
        let diff = targetFace - this.heroFacing;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.heroFacing += diff * Math.min(1, dt * 14);
      }
      moving = true;
    }

    // Hero animations
    if (this.heroRig) {
      this.heroRig.root.position.set(this.heroX, 0, this.heroZ);
      this.heroRig.root.rotation.y = this.heroFacing;
      if (moving) {
        this.heroWalkPhase += dt * (isSprinting || this.hasteTimer > 0 ? 17.5 : 13);
        const swing = Math.sin(this.heroWalkPhase) * 0.58;
        this.heroRig.leftLeg.rotation.x = swing;
        this.heroRig.rightLeg.rotation.x = -swing;
        this.heroRig.leftArm.rotation.x = -swing * 0.7;
        this.heroRig.body.position.y = Math.abs(Math.cos(this.heroWalkPhase)) * 0.1;
        this.heroRig.cape.rotation.x = 0.48 + Math.sin(this.heroWalkPhase * 2) * 0.12;
      } else {
        this.heroRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.heroRig.leftLeg.rotation.x, 0, 12, dt);
        this.heroRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.heroRig.rightLeg.rotation.x, 0, 12, dt);
        this.heroRig.leftArm.rotation.x = THREE.MathUtils.damp(this.heroRig.leftArm.rotation.x, 0, 12, dt);
        this.heroRig.body.position.y = THREE.MathUtils.damp(this.heroRig.body.position.y, Math.sin(nowSec * 3) * 0.03, 8, dt);
        this.heroRig.cape.rotation.x = 0.2 + Math.sin(nowSec * 2.5) * 0.06;
      }
      this.heroRig.body.rotation.x = this.dodgeTimer > 0 ? (1 - this.dodgeTimer / 0.24) * Math.PI * 2 : 0;

      if (this.swingAnimTimer > 0) {
        const p = 1 - this.swingAnimTimer / 0.24;
        const dir = this.comboStep === 1 ? -1 : 1;
        this.heroRig.rightArm.rotation.x = -1.45 + Math.sin(p * Math.PI) * 0.85;
        this.heroRig.rightArm.rotation.y = dir * (-1.1 + p * 2.3);
      } else {
        this.heroRig.rightArm.rotation.x = THREE.MathUtils.damp(
          this.heroRig.rightArm.rotation.x,
          moving ? Math.sin(this.heroWalkPhase) * 0.3 : -0.18,
          12,
          dt,
        );
        this.heroRig.rightArm.rotation.y = THREE.MathUtils.damp(this.heroRig.rightArm.rotation.y, 0, 12, dt);
      }

      this.heroRig.shieldRing.visible = this.shieldTimer > 0;
      if (this.shieldTimer > 0) this.heroRig.shieldRing.rotation.z += dt * 2.5;
      this.heroRig.hasteAura.visible = this.hasteTimer > 0;
      if (this.hasteTimer > 0) this.heroRig.hasteAura.rotation.z -= dt * 3.5;
    }

    // Auto-open chests & activate checkpoints & locked gates
    for (const p of this.props) {
      if (p.kind === 'chest' && !p.opened && Math.hypot(this.heroX - p.x, this.heroZ - p.z) < 2.15) {
        this.openChest(p);
      }
      if (p.kind === 'checkpoint' && !this.checkpointActive && Math.hypot(this.heroX - p.x, this.heroZ - p.z) < 2.2) {
        this.checkpointActive = true;
        if (p.cpFlame) p.cpFlame.visible = true;
        if (p.cpRing) (p.cpRing.material as THREE.MeshBasicMaterial).opacity = 0.68;
        this.heroHp = Math.min(this.heroMaxHp, this.heroHp + Math.round(this.heroMaxHp * 0.28));
        sound.checkpoint();
        this.spawnBurst(p.x, 1.4, p.z, 0xfbbf24, 16, 4.8);
        this.showToast('Checkpoint lit! Safe respawn ready', 'amber');
      }
    }

    for (const ob of this.obstacles) {
      if (ob.kind === 'locked_gate' && !ob.open && Math.hypot(this.heroX - ob.x, this.heroZ - ob.z) < 2.45) {
        this.unlockVaultGate(ob);
      }
    }

    // Update traps & pressure plates
    for (const tr of this.traps) {
      if (tr.kind === 'spikes') {
        const heroOn = Math.hypot(this.heroX - tr.x, this.heroZ - tr.z) < 1.05;
        if (tr.state === 'idle' && heroOn) {
          tr.state = 'armed';
          tr.timer = 0.42;
          sound.trapClick();
        } else if (tr.state === 'armed') {
          tr.timer -= dt;
          if (tr.spikesGroup) tr.spikesGroup.position.y = THREE.MathUtils.damp(tr.spikesGroup.position.y, -0.46, 12, dt);
          if (tr.timer <= 0) {
            tr.state = 'active';
            tr.timer = 0.65;
            sound.trapSnap();
            this.telemetry.trapsTriggered++;
            if (Math.hypot(this.heroX - tr.x, this.heroZ - tr.z) < 1.15) {
              this.damagePlayer(14 + this.floorId * 4, tr.x, tr.z);
            }
            for (const e of this.enemies) {
              if (e.alive && Math.hypot(e.x - tr.x, e.z - tr.z) < 1.25) {
                this.damageEnemy(e, 22 + this.floorId * 6, false, 'artifact', tr.x, tr.z);
              }
            }
          }
        } else if (tr.state === 'active') {
          tr.timer -= dt;
          if (tr.spikesGroup) tr.spikesGroup.position.y = THREE.MathUtils.damp(tr.spikesGroup.position.y, 0.02, 18, dt);
          if (tr.timer <= 0) {
            tr.state = 'cooldown';
            tr.timer = 1.6;
          }
        } else if (tr.state === 'cooldown') {
          tr.timer -= dt;
          if (tr.spikesGroup) tr.spikesGroup.position.y = THREE.MathUtils.damp(tr.spikesGroup.position.y, -0.68, 10, dt);
          if (tr.timer <= 0) tr.state = 'idle';
        }
      } else if (tr.kind === 'pressure_plate' && !tr.triggered) {
        if (Math.hypot(this.heroX - tr.x, this.heroZ - tr.z) < 0.95) {
          tr.triggered = true;
          if (tr.pad) {
            tr.pad.position.y = 0.02;
            (tr.pad.material as THREE.MeshStandardMaterial).color.setHex(0x10b981);
            (tr.pad.material as THREE.MeshStandardMaterial).emissive.setHex(0x059669);
          }
          const linked = this.obstacles.find(
            (o) => o.kind === 'secret_wall' && o.tx === tr.targetSecretTx && o.tz === tr.targetSecretTz && !o.open,
          );
          if (linked) this.breakSecretWall(linked);
        }
      }
    }

    // Staircase / Portal transition
    if (this.portalOpen && !this.portalTransitioning && this.layout) {
      if (Math.hypot(this.heroX - this.layout.portal.x, this.heroZ - this.layout.portal.z) < 2.2) {
        this.portalTransitioning = true;
        if (this.floorId < 4) {
          sound.portal();
          this.score += 400;
          this.telemetry.score = this.score;
          this.grantXp(110);
          const nextFloor = this.floorId + 1;
          this.buildFloor(nextFloor, false);
          this.showToast(`Descended stairs to ${FLOORS[nextFloor - 1].name}`, 'emerald');
          this.emitHud();
          return;
        } else {
          this.endRun('victory');
          return;
        }
      }
    }

    this.updateEnemies(dt, nowSec);
    this.updateProjectiles(dt);
    this.updatePickups(dt, nowSec);
    this.updateEffectsAndParticles(dt);

    const shakeX = (Math.random() - 0.5) * this.shakeIntensity * 1.4;
    const shakeZ = (Math.random() - 0.5) * this.shakeIntensity * 1.4;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.heroX + 8.5 + shakeX, 6.2, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 17.5, 5.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.heroZ + 17.5 + shakeZ, 6.2, dt);
    this.camera.lookAt(this.heroX, 0.85, this.heroZ - 0.6);

    this.keyLight.position.set(this.heroX + 12, 24, this.heroZ + 14);
    this.keyLight.target.position.set(this.heroX, 0, this.heroZ);

    for (let i = this.floatingNumbers.length - 1; i >= 0; i--) {
      const fn = this.floatingNumbers[i];
      fn.life -= dt;
      fn.wy += dt * 1.1;
      if (fn.life <= 0) this.floatingNumbers.splice(i, 1);
      else {
        _vProj.set(fn.wx, fn.wy, fn.wz).project(this.camera);
        fn.x = (_vProj.x * 0.5 + 0.5) * this.container.clientWidth;
        fn.y = (-_vProj.y * 0.5 + 0.5) * this.container.clientHeight;
      }
    }
  }

  private updateEnemies(dt: number, nowSec: number) {
    if (!this.layout) return;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      e.specialCooldown = Math.max(0, e.specialCooldown - dt);
      e.hitFlash = Math.max(0, e.hitFlash - dt);

      for (let i = 0; i < e.rig.materials.length; i++) {
        if (e.hitFlash > 0) e.rig.materials[i].color.setHex(0xffffff);
        else if (e.kind === 'creeper' && e.state === 'fuse') {
          e.rig.materials[i].color.copy(Math.sin(nowSec * 36) > 0 ? e.rig.baseColors[i] : new THREE.Color(0xffffff));
        } else e.rig.materials[i].color.copy(e.rig.baseColors[i]);
      }

      const dx = this.heroX - e.x;
      const dz = this.heroZ - e.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const nx = dx / dist;
      const nz = dz / dist;

      if (!e.aggro && dist < (e.kind === 'boss' ? 14.5 : e.kind === 'miniboss' ? 12 : 11.5)) {
        e.aggro = true;
        if (e.kind === 'spider') sound.spiderHiss();
      }

      e.vx = THREE.MathUtils.damp(e.vx, 0, 9, dt);
      e.vz = THREE.MathUtils.damp(e.vz, 0, 9, dt);
      let moveX = e.vx;
      let moveZ = e.vz;

      if (e.aggro) {
        if (e.kind === 'creeper') {
          if (e.state === 'fuse') {
            e.timer -= dt;
            if (e.rig.telegraph) {
              e.rig.telegraph.visible = true;
              e.rig.telegraph.scale.setScalar(0.55 + (1 - Math.max(0, e.timer / 0.85)) * 0.55);
            }
            e.rig.body.scale.setScalar(1 + Math.sin(nowSec * 28) * 0.08 + (1 - Math.max(0, e.timer / 0.85)) * 0.22);
            if (e.timer <= 0) {
              this.triggerCreeperBlast(e);
              continue;
            }
          } else if (dist < 2.2) {
            e.state = 'fuse';
            e.timer = 0.85;
            sound.creeperHiss();
          } else {
            moveX += nx * e.speed;
            moveZ += nz * e.speed;
          }
        } else if (e.kind === 'skeleton') {
          if (dist < 4.5) {
            moveX -= nx * e.speed * 0.6;
            moveZ -= nz * e.speed * 0.6;
          } else if (dist > 8.5) {
            moveX += nx * e.speed;
            moveZ += nz * e.speed;
          }
          if (e.attackCooldown <= 0 && dist < 13) {
            e.attackCooldown = 1.9 + Math.random() * 0.5;
            this.fireEnemyProjectile(e.x, e.z, nx, nz, 12, e.dmg, 0xf87171);
            sound.bow();
          }
        } else if (e.kind === 'guardian') {
          e.rig.body.position.y = Math.sin(nowSec * 4 + e.id) * 0.22;
          if (dist > 7.5) {
            moveX += nx * e.speed;
            moveZ += nz * e.speed;
          } else if (dist < 4.0) {
            moveX -= nx * e.speed * 0.4;
            moveZ -= nz * e.speed * 0.4;
          }
          if (e.attackCooldown <= 0 && dist < 13.5) {
            e.attackCooldown = 2.15;
            this.fireEnemyProjectile(e.x, e.z, nx, nz, 10.5, e.dmg, 0x38bdf8);
            sound.guardianBolt();
          }
        } else if (e.kind === 'spider') {
          if (dist < 1.55) {
            if (e.attackCooldown <= 0) {
              e.attackCooldown = 0.95;
              this.poisonTimer = 2.4;
              this.damagePlayer(e.dmg, e.x, e.z);
            }
          } else {
            const lungeMult = dist < 4.2 && e.specialCooldown <= 0 ? 2.4 : 1.0;
            if (lungeMult > 1) {
              e.specialCooldown = 3.2;
              sound.spiderHiss();
            }
            moveX += nx * e.speed * lungeMult;
            moveZ += nz * e.speed * lungeMult;
          }
        } else if (e.kind === 'miniboss' || e.kind === 'boss') {
          // Final Boss Phase 2/3 Radial Magma Volleys!
          if (e.kind === 'boss' && e.bossPhase >= 2 && e.specialCooldown <= 0 && e.state !== 'windup') {
            e.specialCooldown = e.bossPhase === 3 ? 2.8 : 4.2;
            const bolts = e.bossPhase === 3 ? 10 : 8;
            for (let b = 0; b < bolts; b++) {
              const ang = (b / bolts) * Math.PI * 2 + nowSec;
              this.fireEnemyProjectile(e.x, e.z, Math.cos(ang), Math.sin(ang), 9.5, Math.round(e.dmg * 0.72), 0xf97316);
            }
            sound.bossPhase();
          }

          if (e.state === 'windup') {
            e.timer -= dt;
            if (e.rig.telegraph) {
              e.rig.telegraph.visible = true;
              const dur = e.kind === 'boss' ? (e.bossPhase === 3 ? 0.72 : 0.9) : 0.8;
              e.rig.telegraph.scale.setScalar(0.5 + (1 - Math.max(0, e.timer / dur)) * 0.52);
            }
            e.rig.rightArm.rotation.x = -2.2;
            if (e.timer <= 0) {
              e.state = 'chase';
              e.attackCooldown = e.kind === 'boss' ? (e.bossPhase === 3 ? 1.45 : 2.0) : 2.2;
              if (e.rig.telegraph) e.rig.telegraph.visible = false;
              e.rig.rightArm.rotation.x = 0.6;
              sound.bossSlam();
              const slamRadius = e.kind === 'boss' ? 5.0 : 3.2;
              this.shakeIntensity = Math.max(this.shakeIntensity, e.kind === 'boss' ? 0.48 : 0.25);
              this.spawnBurst(e.x, 0.25, e.z, e.kind === 'boss' ? 0xef4444 : 0xf59e0b, e.kind === 'boss' ? 24 : 12, 7.2);
              if (Math.hypot(this.heroX - e.x, this.heroZ - e.z) <= slamRadius) {
                this.damagePlayer(e.dmg, e.x, e.z);
              }
            }
          } else if (dist < (e.kind === 'boss' ? 4.4 : 2.9) && e.attackCooldown <= 0) {
            e.state = 'windup';
            e.timer = e.kind === 'boss' ? (e.bossPhase === 3 ? 0.72 : 0.9) : 0.8;
          } else {
            moveX += nx * e.speed;
            moveZ += nz * e.speed;
          }
        } else {
          if (dist < 1.45) {
            if (e.attackCooldown <= 0) {
              e.attackCooldown = 1.15;
              this.damagePlayer(e.dmg, e.x, e.z);
            }
          } else {
            moveX += nx * e.speed;
            moveZ += nz * e.speed;
          }
        }
      }

      for (const other of this.enemies) {
        if (!other.alive || other.id === e.id) continue;
        const sdx = e.x - other.x;
        const sdz = e.z - other.z;
        const sdist = Math.hypot(sdx, sdz);
        const minSep = e.radius + other.radius + 0.15;
        if (sdist > 0.001 && sdist < minSep) {
          const push = (minSep - sdist) * 3.5;
          moveX += (sdx / sdist) * push;
          moveZ += (sdz / sdist) * push;
        }
      }

      const nextX = e.x + moveX * dt;
      const nextZ = e.z + moveZ * dt;
      if (isWalkable(this.layout, nextX, e.z, e.radius * 0.85)) e.x = nextX;
      if (isWalkable(this.layout, e.x, nextZ, e.radius * 0.85)) e.z = nextZ;

      e.rig.root.position.set(e.x, 0, e.z);
      if (e.aggro) e.rig.root.rotation.y = Math.atan2(nx, nz);

      const spd = Math.hypot(moveX, moveZ);
      if (spd > 0.4 && e.kind !== 'guardian') {
        e.walkPhase += dt * (e.kind === 'spider' ? 16 : 10);
        const swing = Math.sin(e.walkPhase) * 0.48;
        e.rig.leftLeg.rotation.x = swing;
        e.rig.rightLeg.rotation.x = -swing;
      } else {
        e.rig.leftLeg.rotation.x = 0;
        e.rig.rightLeg.rotation.x = 0;
      }
      if ((e.kind === 'miniboss' || e.kind === 'boss') && e.state !== 'windup') {
        e.rig.rightArm.rotation.x = THREE.MathUtils.damp(e.rig.rightArm.rotation.x, 0, 8, dt);
      }
    }
  }

  private fireEnemyProjectile(sx: number, sz: number, dirX: number, dirZ: number, speed: number, dmg: number, colorHex: number) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.22, 0.65),
      new THREE.MeshBasicMaterial({ color: colorHex }),
    );
    mesh.position.set(sx + dirX * 0.6, 1.1, sz + dirZ * 0.6);
    mesh.rotation.y = Math.atan2(dirX, dirZ);
    this.fxGroup.add(mesh);
    this.projectiles.push({
      mesh,
      x: mesh.position.x,
      y: 1.1,
      z: mesh.position.z,
      vx: dirX * speed,
      vz: dirZ * speed,
      dmg,
      fromPlayer: false,
      life: 2.6,
      crit: false,
    });
  }

  private updateProjectiles(dt: number) {
    if (!this.layout) return;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.z += pr.vz * dt;
      pr.mesh.position.set(pr.x, pr.y, pr.z);

      let remove = pr.life <= 0 || !isWalkable(this.layout, pr.x, pr.z, 0.14);

      if (pr.fromPlayer) {
        // Check secret walls even when tile blocks arrow!
        for (const ob of this.obstacles) {
          if (!ob.open && ob.kind === 'secret_wall' && Math.hypot(pr.x - ob.x, pr.z - ob.z) < 1.25) {
            ob.hp -= 12;
            this.spawnBurst(ob.x, 1.1, ob.z, 0x64748b, 6, 4.0);
            if (ob.hp <= 0) this.breakSecretWall(ob);
            remove = true;
            break;
          }
        }
      }

      if (!remove && pr.fromPlayer) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          if (Math.hypot(pr.x - e.x, pr.z - e.z) <= e.radius + 0.35) {
            this.damageEnemy(e, pr.dmg, pr.crit, 'ranged', pr.x - pr.vx * 0.1, pr.z - pr.vz * 0.1);
            remove = true;
            break;
          }
        }
        if (!remove) {
          for (const p of this.props) {
            if (!p.broken && (p.kind === 'crate' || p.kind === 'barrel')) {
              if (Math.hypot(pr.x - p.x, pr.z - p.z) <= p.radius + 0.25) {
                this.breakProp(p);
                remove = true;
                break;
              }
            }
          }
        }
      } else if (!remove && !pr.fromPlayer) {
        if (Math.hypot(pr.x - this.heroX, pr.z - this.heroZ) <= 0.68) {
          this.damagePlayer(pr.dmg, pr.x - pr.vx * 0.1, pr.z - pr.vz * 0.1);
          remove = true;
        }
      }

      if (remove) {
        this.fxGroup.remove(pr.mesh);
        pr.mesh.geometry.dispose();
        (pr.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updatePickups(dt: number, nowSec: number) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      pk.vy -= 14 * dt;
      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;
      pk.z += pk.vz * dt;
      if (pk.y < 0.38) {
        pk.y = 0.38;
        pk.vy = Math.abs(pk.vy) > 1.2 ? -pk.vy * 0.38 : 0;
        pk.vx *= 0.72;
        pk.vz *= 0.72;
      }

      const dx = this.heroX - pk.x;
      const dz = this.heroZ - pk.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 4.4 && dist > 0.05) {
        const pull = (4.4 - dist) * 5.2;
        pk.x += (dx / dist) * pull * dt;
        pk.z += (dz / dist) * pull * dt;
      }

      pk.mesh.position.set(pk.x, pk.y + Math.sin(nowSec * 5 + i) * 0.07, pk.z);
      pk.mesh.rotation.y += dt * 3.2;

      if (dist < 1.0) {
        if (pk.kind === 'emerald') {
          this.runEmeralds += pk.value;
          this.totalEmeralds += pk.value;
          this.telemetry.emeraldsCollected += pk.value;
          this.score += pk.value * 2;
          this.telemetry.score = this.score;
          this.callbacks.onEmeraldsDelta(pk.value);
          sound.emerald();
        } else if (pk.kind === 'key') {
          this.keysCount += 1;
          this.telemetry.keysFound += 1;
          sound.keyPickup();
          this.showToast('Vault Key acquired! Unlock the Golden Gate', 'amber');
          this.spawnFloatingNumber(this.heroX, 2.3, this.heroZ, '+1 Key', '#facc15', true);
        } else if (pk.kind === 'arrow') {
          this.arrows += pk.value;
          this.spawnFloatingNumber(this.heroX, 2.0, this.heroZ, `+${pk.value} arrows`, '#f59e0b', false);
        } else {
          const prev = this.heroHp;
          this.heroHp = Math.min(this.heroMaxHp, this.heroHp + pk.value);
          if (this.heroHp > prev) {
            this.spawnFloatingNumber(this.heroX, 2.1, this.heroZ, `+${this.heroHp - prev}`, '#10b981', false);
            sound.potion();
          }
        }
        this.fxGroup.remove(pk.mesh);
        this.pickups.splice(i, 1);
      } else if (pk.life <= 0) {
        this.fxGroup.remove(pk.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }

  private updateEffectsAndParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.fxGroup.remove(pt.mesh);
        (pt.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy -= pt.gravity * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y = Math.max(0.08, pt.mesh.position.y + pt.vy * dt);
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.rotation.x += pt.rotSpeed * dt;
      pt.mesh.rotation.y += pt.rotSpeed * dt;
      pt.mesh.scale.setScalar((pt.life / pt.maxLife) * 0.9);
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const ef = this.effects[i];
      ef.life -= dt;
      if (ef.life <= 0) {
        this.fxGroup.remove(ef.mesh);
        ef.mesh.geometry.dispose();
        (ef.mesh.material as THREE.Material).dispose();
        this.effects.splice(i, 1);
        continue;
      }
      const t = 1 - ef.life / ef.maxLife;
      if (ef.update) ef.update(t, ef.mesh);
      (ef.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t) * 0.85;
    }
  }

  private emitHud() {
    const aliveMain = this.enemies.filter((e) => e.alive && e.roomId !== 2);
    const activeBoss =
      this.enemies.find((e) => e.alive && (e.kind === 'boss' || e.kind === 'miniboss') && e.aggro) ?? null;
    const fc = FLOORS[this.floorId - 1] ?? FLOORS[0];
    this.callbacks.onHud({
      phase: this.phase,
      floor: this.floorId,
      floorName: fc.name,
      floorTheme: fc.theme,
      hp: Math.round(this.heroHp),
      maxHp: Math.round(this.heroMaxHp),
      stamina: Math.round(this.stamina),
      maxStamina: this.maxStamina,
      sprinting: (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && this.stamina > 2,
      shieldActive: this.shieldTimer > 0,
      hasteActive: this.hasteTimer > 0,
      poisoned: this.poisonTimer > 0,
      arrows: this.arrows,
      keys: this.keysCount,
      emeralds: this.totalEmeralds,
      runEmeralds: this.runEmeralds,
      score: this.score,
      level: this.level,
      xp: this.xp,
      xpToNext: getXpToNext(this.level),
      secretsFound: this.secretsFound,
      secretsTotal: this.layout?.secretsTotal ?? 2,
      checkpointActive: this.checkpointActive,
      enemiesAlive: aliveMain.length,
      enemiesTotal: this.enemies.filter((e) => e.roomId !== 2).length,
      portalOpen: this.portalOpen,
      portalIsStaircase: this.floorId < 4,
      nearInteract: null,
      bossName: activeBoss
        ? activeBoss.kind === 'boss'
          ? 'Obsidian Warden'
          : fc.miniBossName
        : null,
      bossHp: activeBoss ? Math.max(0, Math.round(activeBoss.hp)) : 0,
      bossMaxHp: activeBoss ? activeBoss.maxHp : 0,
      bossPhase: activeBoss ? activeBoss.bossPhase : 1,
      bossIsMini: activeBoss ? activeBoss.kind === 'miniboss' : false,
      dodgeCooldown: this.dodgeCooldown,
      dodgeMaxCooldown: 1.0,
      potionCooldown: this.potionCooldown,
      potionMaxCooldown: 12,
      artifactCooldowns: [this.artifactCooldowns[0], this.artifactCooldowns[1], this.artifactCooldowns[2]],
      artifactMaxCooldowns: [ARTIFACTS[0].cooldown, ARTIFACTS[1].cooldown, ARTIFACTS[2].cooldown],
      comboStep: this.comboStep,
      roomLabel: this.layout ? getRoomLabelAt(this.layout, this.heroX, this.heroZ) : fc.name,
      toast: this.toast,
      floatingNumbers: this.floatingNumbers.map((f) => ({
        id: f.id,
        x: f.x,
        y: f.y,
        text: f.text,
        color: f.color,
        crit: f.crit,
      })),
      telemetry: { ...this.telemetry, elapsedSeconds: Math.max(1, Math.round(this.elapsed)) },
      recentLoot: this.recentLoot,
      layoutVariant: this.layout?.layoutVariant ?? 1,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) this.frameId = window.setTimeout(poll, 5);
        else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.contextLost) {
      this.updateSimulation(dt, now / 1000);
      this.renderer.render(this.scene, this.camera);
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.06) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.unbindEvents();
    this.clearGroup(this.worldGroup);
    this.clearGroup(this.entityGroup);
    this.clearGroup(this.fxGroup);
    if (this.textures) this.textures.dispose();
    this.particleGeo.dispose();
    this.emeraldGeo.dispose();
    this.emeraldMat.dispose();
    this.healGeo.dispose();
    this.healMat.dispose();
    this.arrowDropGeo.dispose();
    this.arrowDropMat.dispose();
    this.keyGeo.dispose();
    this.keyMat.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
