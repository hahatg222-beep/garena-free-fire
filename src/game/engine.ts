import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ARMOR_LEVELS,
  BOT_NAMES,
  CLASH_BUY_DURATION,
  CROUCH_SPEED,
  DIFFICULTY_TUNING,
  GLOO_WALL_DEPTH,
  GLOO_WALL_HEIGHT,
  GLOO_WALL_HP,
  GLOO_WALL_WIDTH,
  GRAVITY,
  ISLAND_RADIUS,
  JUMP_VELOCITY,
  MAX_GLOO_WALLS,
  MAX_MEDKITS,
  MAX_SIMULTANEOUS_ATTACKERS,
  MEDKIT_CAST_TIME,
  MEDKIT_HEAL_AMOUNT,
  PARACHUTE_START_HEIGHT,
  PLAYABLE_RADIUS,
  PLAYER_HEIGHT,
  PLAYER_MAX_EP,
  PLAYER_MAX_HP,
  PLAYER_RADIUS,
  SPRINT_SPEED,
  TOTAL_COMBATANTS,
  WALK_SPEED,
  WEAPONS,
} from './constants';
import { SoundEngine } from './audio';
import {
  createAirdropCrate,
  createArmoryPedestal,
  createBuildingMesh,
  createBushClusterMesh,
  createCrateMesh,
  createEvoKillVfx,
  createGlooWallMesh,
  createLootMesh,
  createPalmMesh,
  createPlaneCabinMesh,
  createRockMesh,
  createSoldierMesh,
  createTransportPlaneMesh,
  createWeaponModel,
  updateWeaponVfx,
  type EvoKillVfxInstance,
  type SoldierRig,
} from './models';
import {
  angleDiff,
  applyDamageWithArmor,
  calculateWeaponDamage,
  chooseBotWeaponForRange,
  convertEpToHp,
  createInitialSafeZone,
  createRunSummary,
  getArmorReduction,
  isOutsideSafeZone,
  loadSavedStats,
  persistSavedStats,
  rayIntersectAabb,
  rayIntersectSphere,
  resolveCircleVsAabbs,
  stepSafeZone,
} from './rules';
import {
  activateSkill,
  createInitialSkillState,
  getActiveModifiers,
  getCharacterById,
  loadSelectedCharacterId,
  persistSelectedCharacterId,
  stepSkillState,
  type CharacterId,
  type SkillRuntimeState,
} from './characters';
import {
  equipWeaponSkin,
  getEquippedSkinDef,
  getSkinById,
  getSkinLevelSpec,
  getSkinsForWeapon,
  loadPlayerProfile,
  persistPlayerProfile,
  upgradeWeaponSkin,
  type PlayerProfile,
  type WeaponSkinDef,
} from './skins';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import type {
  BotArchetype,
  BoxCollider,
  DamagePop,
  DifficultyMode,
  GameMode,
  GamePhase,
  GraphicsQuality,
  HudSnapshot,
  KillFeedEntry,
  LootDef,
  RunSummary,
  SafeZoneState,
  SavedStats,
  Vec3,
  WeaponId,
  WeaponSlotState,
} from './types';
import {
  BOT_SPAWN_POINTS,
  BUILDINGS,
  CRATES,
  LANDMARKS,
  PALMS,
  ROAD_SEGMENTS,
  ROCKS,
  buildStaticColliders,
  createClashLoot,
  createInitialLoot,
  groundHeightAt,
  nearestLandmarkName,
} from './worldData';

// Pre-allocated scratch math helpers (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0);

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
  gravity: number;
}

interface TracerSlot {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface GlooEntity {
  collider: BoxCollider;
  mesh: THREE.Group;
  yaw: number;
}

interface BotEntity {
  id: number;
  name: string;
  team: 'ally' | 'enemy';
  archetype: BotArchetype;
  rig: SoldierRig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  armor: number;
  armorLevel: number;
  weaponId: WeaponId;
  alive: boolean;
  koTimer: number; // >0 while toppling on KO
  fireCooldown: number;
  stateTimer: number;
  strafeDir: number;
  patrolTargetX: number;
  patrolTargetZ: number;
  flashTimer: number;
  stridePhase: number;
  telegraphTimer: number;
  laserLine?: THREE.Line;
  glooCooldown: number;
  glooLeft: number;
  lastFiringTime: number;
  hasToken: boolean;
  lastAttackerId: number; // -1 = player, >=0 = bot id, -2 = storm
  airState: 'in_plane' | 'dropping' | 'ground';
  dropDelay: number;
  dropTargetX: number;
  dropTargetZ: number;
  characterId: CharacterId;
  skillState: SkillRuntimeState;
  skillAuraAccum: number;
  medkitLeft: number;
  healingTimer: number;
  skinLevel: number;
  skinId?: string;
  primaryWeaponId: WeaponId;
  secondaryWeaponId: WeaponId;
  magAmmo: number;
  reloadTimer: number;
  burstShotsLeft: number;
  vy: number;
  grounded: boolean;
  jumpCooldown: number;
  isCrouching: boolean;
  crouchTimer: number;
  recoilKick: number;
  stuckTimer: number;
  lastCheckX: number;
  lastCheckZ: number;
}

interface PlaneState {
  active: boolean;
  flying: boolean; // true while plane is still crossing or exiting sky
  view: 'cabin' | 'exterior';
  cabinTimer: number; // seated cabin intro before swooping outside behind plane
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  x: number;
  y: number;
  z: number;
  heading: number; // yaw where local -Z points toward end
  elapsed: number;
  duration: number;
  introTimer: number; // smooth camera swoosh into chase view
  lookYawOffset: number;
  lookPitchOffset: number;
}

export interface MobileControlState {
  moveX: number;
  moveY: number;
  firing: boolean;
  ads: boolean;
}

const PARTICLE_COUNT = 120;
const TRACER_COUNT = 16;

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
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

export class FreeFireEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private sound = new SoundEngine();

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextureSet;
  private isSoftwareGl = false;

  private frameId = 0;
  private isDisposed = false;
  private lastTime = 0;
  private elapsedTime = 0;
  private hudEmitAccum = 0;

  // Dynamic world refs
  private worldGroup = new THREE.Group();
  private lootMeshes = new Map<string, THREE.Group>();
  private staticColliders: BoxCollider[] = [];
  private glooEntities: GlooEntity[] = [];
  private lootItems: LootDef[] = [];
  private airdropMesh: THREE.Group | null = null;
  private airdropPos: { x: number; z: number } | null = null;
  private airdropSpawned = false;
  private safeZoneMesh!: THREE.Mesh;
  private safeZoneCapRing!: THREE.Mesh;

  // Pooled particles & tracers
  private particleMesh!: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;
  private tracers: TracerSlot[] = [];
  private tracerCursor = 0;

  // Player state
  private playerRig!: SoldierRig;
  private playerX = 0;
  private playerY = 0;
  private playerZ = 22;
  private playerVx = 0;
  private playerVy = 0;
  private playerVz = 0;
  private playerYaw = 0; // 0 faces -Z (toward Clock Tower)
  private playerPitch = -0.06;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private playerHp = PLAYER_MAX_HP;
  private playerEp = 30;
  private playerArmor = 50;
  private playerArmorLevel = 1;
  private playerStride = 0;
  private playerFlashTimer = 0;
  private weapons: WeaponSlotState[] = [];
  private activeSlot = 0;
  private fireCooldown = 0;
  private reloading = false;
  private reloadTimer = 0;
  private glooCount = 3;
  private medkitCount = 2;
  private healing = false;
  private healTimer = 0;
  private kills = 0;
  private headshots = 0;
  private damageDealt = 0;
  private survivalTime = 0;
  private rank = TOTAL_COMBATANTS;
  private recoilPitch = 0;
  private cameraTrauma = 0;
  private hitstopTimer = 0;
  private currentFov = 62;
  private damageIndicatorAngle: number | null = null;
  private damageIndicatorAlpha = 0;
  private hitmarkerType: 'none' | 'normal' | 'headshot' | 'kill' = 'none';
  private hitmarkerAlpha = 0;
  private stormPingTimer = 0;
  private lastShotBlocked = false;
  private nearbyLootLabel: string | null = null;
  private nearbyWeaponDrop: HudSnapshot['nearbyWeaponDrop'] = null;
  private nearbyWeaponDropRef: LootDef | null = null;
  private killFeed: KillFeedEntry[] = [];
  private feedIdCounter = 1;
  private damagePops: Array<{
    id: number;
    amount: number;
    worldX: number;
    worldY: number;
    worldZ: number;
    isHeadshot: boolean;
    isKill: boolean;
    age: number;
  }> = [];
  private popIdCounter = 1;

  // Match & Safe Zone
  private phase: GamePhase = 'title';
  private mode: GameMode = 'survival';
  private difficulty: DifficultyMode = 'normal';
  private selectedCharacterId: CharacterId = loadSelectedCharacterId();
  private profile: PlayerProfile = loadPlayerProfile();
  private previewWeaponId: WeaponId = 'ak47';
  private previewSkinLevelOverride: number | null = null;
  private armoryInspect = false;
  private armoryGroup = new THREE.Group();
  private armoryWeaponMesh: THREE.Group | null = null;
  private armoryPedestal: THREE.Group | null = null;
  private armoryYaw = 1.05;
  private cloudGroups: THREE.Group[] = [];
  private killVfxList: EvoKillVfxInstance[] = [];
  private evoKillBanner: {
    title: string;
    weaponId: WeaponId;
    weaponName: string;
    victim: string;
    accent: string;
    level: number;
    timer: number;
  } | null = null;
  private sensitivity = 1.35;
  private graphicsQuality: GraphicsQuality = 'medium';
  private sunLight: THREE.DirectionalLight | null = null;
  private oceanMat: THREE.MeshStandardMaterial | null = null;
  private oceanWaveTex: THREE.CanvasTexture | null = null;
  private dustPoints: THREE.Points | null = null;
  private planeMesh: THREE.Group | null = null;
  private planeCabinMesh: THREE.Group | null = null;
  private crouchToggled = false;
  private planeState: PlaneState = {
    active: false,
    flying: false,
    view: 'exterior',
    cabinTimer: 0,
    startX: -85,
    startZ: 70,
    endX: 85,
    endZ: -70,
    x: -85,
    y: 62,
    z: 70,
    heading: 0,
    elapsed: 0,
    duration: 13.0,
    introTimer: 0,
    lookYawOffset: 0,
    lookPitchOffset: -0.14,
  };
  private smoothYaw = 0;
  private smoothPitch = -0.14;
  private clashRound = 1;
  private clashAllyScore = 0;
  private clashEnemyScore = 0;
  private clashRoundResetTimer = 0;
  private clashBanner: string | null = null;
  private clashBuyTimer = 0;
  private clashCash = 800;
  private clashAllyBarrier: THREE.Mesh | null = null;
  private clashEnemyBarrier: THREE.Mesh | null = null;
  private skillState: SkillRuntimeState = createInitialSkillState();
  private skillParticleAccum = 0;
  private safeZone: SafeZoneState = createInitialSafeZone();
  private bots: BotEntity[] = [];
  private savedStats: SavedStats = loadSavedStats();
  private endSnapshot: RunSummary | null = null;

  // Input state
  private keys = new Set<string>();
  private mouseDown = false;
  private rightMouseDown = false;
  private adsToggled = false;
  private pointerLocked = false;
  private dragActive = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private mobileInput: MobileControlState = { moveX: 0, moveY: 0, firing: false, ads: false };
  private cameraPosCurrent = new THREE.Vector3(0, 14, 40);
  private cameraLookCurrent = new THREE.Vector3(0, 2, 0);
  private muzzleLight!: THREE.PointLight;
  private muzzleLightTimer = 0;
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.initRendererAndScene();
    this.armoryGroup.visible = false;
    this.scene.add(this.armoryGroup);
    this.bindEvents();
    this.setupInitialWorld();
    this.setPhase('title');
    this.emitHud();
    this.lastTime = performance.now();
    this.tick();
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = detectSoftwareGl();
    const width = Math.max(320, this.container.clientWidth || window.innerWidth);
    const height = Math.max(240, this.container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x6bbce8);
    this.scene.fog = new THREE.Fog(0xa8d6ed, 92, 360);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.15, 700);

    // Rich sunlit golden-hour tropical lighting with deeper ambient bounce
    const hemi = new THREE.HemisphereLight(0xc8eaff, 0x466628, 0.78);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe1a0, 1.95);
    sun.position.set(58, 82, 46);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -108;
      sun.shadow.camera.right = 108;
      sun.shadow.camera.top = 108;
      sun.shadow.camera.bottom = -108;
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 245;
      sun.shadow.bias = -0.0003;
      sun.shadow.normalBias = 0.02;
    }
    this.sunLight = sun;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x80d8ff, 0.62);
    rim.position.set(-45, 28, -40);
    this.scene.add(rim);

    // Muzzle flash light
    this.muzzleLight = new THREE.PointLight(0xffb703, 0, 12);
    this.scene.add(this.muzzleLight);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.buildStaticEnvironment();
    this.initParticlePool();
    this.initTracerPool();
    this.scene.add(this.worldGroup);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildStaticEnvironment(): void {
    // 1. Sculpted Expanded Tropical Island Terrain (vertex-colored grass -> beach sand -> shallow seabed)
    const size = 264;
    const segs = 68;
    const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const col = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = groundHeightAt(x, z);
      pos.setY(i, h);
      const r = Math.hypot(x, z);
      if (r > 103) {
        col.setHex(0xcab683); // submerged sand
      } else if (r > 92) {
        const t = Math.min(1, (r - 92) / 11);
        col.setHex(0xa8ba78).lerp(_color.setHex(0xe3cfa0), t); // beach transition
      } else if (h > 0.7) {
        col.setHex(0xb4c287); // sunlit hill crest
      } else {
        col.setHex(0xffffff); // preserves rich procedural grass map
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.grassMap,
      bumpMap: this.textures.grassBump,
      bumpScale: 0.06,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.0,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.scene.add(terrainMesh);

    // 2. Central Clock Tower interlocking flagstone plaza disc
    const plaza = new THREE.Mesh(
      new THREE.CircleGeometry(12.2, 32),
      new THREE.MeshStandardMaterial({
        map: this.textures.stonePlazaMap,
        bumpMap: this.textures.stonePlazaBump,
        bumpScale: 0.08,
        roughness: 0.84,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.y = 0.06;
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // 3. Textured packed dirt roads connecting landmarks
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.dirtRoadMap,
      roughness: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    for (const seg of ROAD_SEGMENTS) {
      const dx = seg.x2 - seg.x1;
      const dz = seg.z2 - seg.z1;
      const len = Math.hypot(dx, dz);
      const road = new THREE.Mesh(new THREE.PlaneGeometry(seg.width, len), roadMat);
      road.rotation.x = -Math.PI / 2;
      road.rotation.z = Math.atan2(dx, dz);
      road.position.set((seg.x1 + seg.x2) / 2, 0.045, (seg.z1 + seg.z2) / 2);
      road.receiveShadow = true;
      this.scene.add(road);
    }

    // 0. Sunlit Tropical Gradient Sky Dome + Glowing Sun Disc
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 4;
    skyCanvas.height = 256;
    const sCtx = skyCanvas.getContext('2d');
    if (sCtx) {
      const grad = sCtx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0.0, '#185aa5');
      grad.addColorStop(0.32, '#3a9ee0');
      grad.addColorStop(0.50, '#8ed2f2');
      grad.addColorStop(0.58, '#fde5b2');
      grad.addColorStop(0.68, '#b8e0f0');
      grad.addColorStop(1.0, '#7cbcd6');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 4, 256);
    }
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(420, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    this.scene.add(skyDome);

    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(14, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xfff3c4, fog: false })
    );
    sunDisc.position.set(170, 145, 130);
    this.scene.add(sunDisc);

    const sunHalo = new THREE.Mesh(
      new THREE.SphereGeometry(28, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xfde08a, transparent: true, opacity: 0.25, fog: false, depthWrite: false })
    );
    sunHalo.position.copy(sunDisc.position);
    this.scene.add(sunHalo);

    // 4. Shimmering Rippling Turquoise Ocean extending to horizon fog
    this.oceanWaveTex = this.textures.oceanWaveMap;
    this.oceanMat = new THREE.MeshStandardMaterial({
      color: 0x0a8ea8,
      bumpMap: this.oceanWaveTex,
      bumpScale: 0.35,
      roughness: 0.09,
      metalness: 0.45,
    });
    const ocean = new THREE.Mesh(
      new THREE.CircleGeometry(640, 48),
      this.oceanMat
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -1.6;
    this.scene.add(ocean);

    // Distant volcanic/tropical archipelago silhouette islands blended into aerial horizon fog
    const islandMat = new THREE.MeshStandardMaterial({
      color: 0x45736e,
      roughness: 0.96,
      flatShading: true,
    });
    const farPeaks: Array<[number, number, number, number]> = [
      [-245, -215, 46, 28], [-195, -250, 34, 20],
      [228, -228, 52, 32], [272, -172, 38, 22],
      [-275, 138, 50, 30], [-232, 205, 32, 18],
      [246, 195, 46, 26], [176, 256, 36, 20],
      [-40, -290, 56, 34], [32, 290, 48, 26],
    ];
    for (const [ix, iz, rad, ht] of farPeaks) {
      const peak = new THREE.Mesh(new THREE.ConeGeometry(rad, ht, 7), islandMat);
      peak.position.set(ix, ht * 0.32 - 2.4, iz);
      peak.rotation.y = ix * 0.13;
      this.scene.add(peak);
    }

    // Subtle sunlit floating dust motes / tropical breeze sparkles (soft circular glow sprites)
    const moteCanvas = document.createElement('canvas');
    moteCanvas.width = 32;
    moteCanvas.height = 32;
    const mCtx = moteCanvas.getContext('2d');
    if (mCtx) {
      const mGrad = mCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
      mGrad.addColorStop(0, 'rgba(255, 248, 210, 1)');
      mGrad.addColorStop(0.45, 'rgba(255, 238, 170, 0.45)');
      mGrad.addColorStop(1, 'rgba(255, 238, 170, 0)');
      mCtx.fillStyle = mGrad;
      mCtx.fillRect(0, 0, 32, 32);
    }
    const moteTex = new THREE.CanvasTexture(moteCanvas);
    const moteCount = 75;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 6 + Math.random() * 52;
      motePositions[i * 3] = Math.cos(a) * r;
      motePositions[i * 3 + 1] = 1.4 + Math.random() * 7.2;
      motePositions[i * 3 + 2] = Math.sin(a) * r;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    this.dustPoints = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({
        map: moteTex,
        color: 0xfff7cc,
        size: 0.34,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.scene.add(this.dustPoints);

    // Rich double shoreline foam rings for wider island
    const foamInner = new THREE.Mesh(
      new THREE.RingGeometry(100.5, 105.5, 64),
      new THREE.MeshBasicMaterial({ color: 0xe6f9fc, transparent: true, opacity: 0.48, depthWrite: false })
    );
    foamInner.rotation.x = -Math.PI / 2;
    foamInner.position.y = -1.52;
    this.scene.add(foamInner);

    const foamOuter = new THREE.Mesh(
      new THREE.RingGeometry(107.5, 111.5, 64),
      new THREE.MeshBasicMaterial({ color: 0xcdf0f8, transparent: true, opacity: 0.24, depthWrite: false })
    );
    foamOuter.rotation.x = -Math.PI / 2;
    foamOuter.position.y = -1.53;
    this.scene.add(foamOuter);

    // 5. Buildings, Crates, Rocks, Palms
    for (const b of BUILDINGS) {
      this.scene.add(createBuildingMesh(b, this.textures));
    }
    for (const c of CRATES) {
      this.scene.add(createCrateMesh(c, this.textures));
    }
    for (const r of ROCKS) {
      this.scene.add(createRockMesh(r, groundHeightAt(r.x, r.z)));
    }
    for (const p of PALMS) {
      this.scene.add(createPalmMesh(p, groundHeightAt(p.x, p.z)));
    }

    // 5b. Decorative tropical bush & grass clusters around the island
    const bushSpots: Array<[number, number, number]> = [
      [-14, 9, 1.05], [15, 11, 1.15], [-16, -10, 0.95], [16, -12, 1.1],
      [-26, 22, 1.25], [27, 21, 1.1], [-29, -20, 1.2], [29, -22, 1.05],
      [-40, 8, 1.3], [42, 12, 1.2], [-38, -32, 1.15], [38, -30, 1.25],
      [9, 25, 0.95], [-11, 28, 1.05], [11, -28, 1.1], [-12, -26, 0.95],
      [-46, 28, 1.2], [45, -16, 1.15], [-20, 40, 1.25], [22, 38, 1.15],
      [-24, -40, 1.1], [24, -42, 1.3], [36, 30, 1.15], [-36, 30, 1.05],
      [4, 46, 1.0], [-4, -46, 1.15], [48, 2, 1.2], [-48, -4, 1.1],
    ];
    for (const [bx, bz, bs] of bushSpots) {
      this.scene.add(createBushClusterMesh(bx, bz, groundHeightAt(bx, bz), bs));
    }

    // 6. Soft drifting multi-sphere stylized clouds
    this.cloudGroups = [];
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
    });
    const cloudCoords: Array<[number, number, number, number]> = [
      [-68, 84, -55, 1.35],
      [48, 92, -78, 1.6],
      [82, 82, 28, 1.25],
      [-58, 90, 62, 1.45],
      [0, 98, -98, 1.8],
      [-92, 86, 18, 1.3],
      [35, 88, 86, 1.5],
    ];
    for (const [cx, cy, cz, cs] of cloudCoords) {
      const cg = new THREE.Group();
      const puffs: Array<[number, number, number, number]> = [
        [0, 0, 0, 6.2],
        [-5.5, -0.8, 1.2, 4.6],
        [5.8, -1.0, -0.8, 4.8],
        [-2.2, 2.2, -1.0, 4.5],
        [2.6, 1.6, 1.4, 4.0],
      ];
      for (const [px, py, pz, pr] of puffs) {
        const pm = new THREE.Mesh(new THREE.SphereGeometry(pr, 9, 7), cloudMat);
        pm.scale.set(1.25, 0.72, 1.0);
        pm.position.set(px, py, pz);
        cg.add(pm);
      }
      cg.position.set(cx, cy, cz);
      cg.scale.setScalar(cs);
      this.scene.add(cg);
      this.cloudGroups.push(cg);
    }

    // 6b. Military Transport Cargo Airplane & Seated Cabin Interior for Survival Mode
    this.planeMesh = createTransportPlaneMesh();
    this.planeMesh.visible = false;
    this.scene.add(this.planeMesh);

    this.planeCabinMesh = createPlaneCabinMesh();
    this.planeCabinMesh.position.set(0, 185, 0);
    this.planeCabinMesh.visible = false;
    this.scene.add(this.planeCabinMesh);

    // 7. Translucent Safe Zone Energy Wall (Vòng Bo)
    this.safeZoneMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 36, 48, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.scene.add(this.safeZoneMesh);

    this.safeZoneCapRing = new THREE.Mesh(
      new THREE.RingGeometry(0.985, 1.0, 48),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.safeZoneCapRing.rotation.x = -Math.PI / 2;
    this.safeZoneCapRing.position.y = 0.22;
    this.scene.add(this.safeZoneCapRing);

    // 7b. Clash Squad 10s Safe-Zone Buy Barriers (Ally cyan dome & Enemy amber-red dome)
    this.clashAllyBarrier = new THREE.Mesh(
      new THREE.CylinderGeometry(9.5, 9.5, 8.5, 36, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.clashAllyBarrier.position.set(0, 4.2, 19.5);
    this.clashAllyBarrier.visible = false;
    this.scene.add(this.clashAllyBarrier);

    this.clashEnemyBarrier = new THREE.Mesh(
      new THREE.CylinderGeometry(9.5, 9.5, 8.5, 36, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.clashEnemyBarrier.position.set(0, 4.2, -19.5);
    this.clashEnemyBarrier.visible = false;
    this.scene.add(this.clashEnemyBarrier);

    // 8. Player Rig (created once)
    this.playerRig = createSoldierMesh(true, 'player', this.textures.contactShadowMap, 'mp40');
    this.scene.add(this.playerRig.group);
  }

  private initParticlePool(): void {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, PARTICLE_COUNT);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.3,
        size: 0.1,
        color: 0xffffff,
        gravity: 12,
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);
  }

  private initTracerPool(): void {
    const geo = new THREE.CylinderGeometry(0.032, 0.032, 1, 5);
    geo.rotateX(Math.PI / 2);
    for (let i = 0; i < TRACER_COUNT; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.9 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.tracers.push({ mesh, life: 0, maxLife: 0.09 });
    }
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    color: number,
    speed = 5,
    size = 0.15,
    gravity = 14
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_COUNT;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      p.vx = Math.cos(a) * spd;
      p.vy = (0.35 + Math.random() * 0.85) * speed * 0.8;
      p.vz = Math.sin(a) * spd;
      p.life = 0.22 + Math.random() * 0.25;
      p.maxLife = p.life;
      p.size = size * (0.7 + Math.random() * 0.65);
      p.color = color;
      p.gravity = gravity;
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex: string): void {
    const slot = this.tracers[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % TRACER_COUNT;
    const dist = start.distanceTo(end);
    if (dist < 0.2) return;
    slot.mesh.position.copy(start).lerp(end, 0.5);
    slot.mesh.lookAt(end);
    slot.mesh.scale.set(1, 1, Math.min(dist, 90));
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.set(colorHex);
    mat.opacity = 0.92;
    slot.mesh.visible = true;
    slot.life = 0.085;
    slot.maxLife = 0.085;
  }

  private setupInitialWorld(): void {
    // Clear previous dynamic objects
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    this.lootMeshes.clear();
    this.glooEntities = [];
    this.bots.forEach((b) => {
      if (b.laserLine) this.scene.remove(b.laserLine);
    });
    this.bots = [];
    this.airdropMesh = null;
    this.airdropPos = null;
    this.airdropSpawned = false;
    this.clashRoundResetTimer = 0;
    this.clashBanner = null;
    this.clashBuyTimer = this.mode === 'clash' ? CLASH_BUY_DURATION : 0;
    this.clashCash = 800;
    if (this.clashAllyBarrier) this.clashAllyBarrier.visible = this.clashBuyTimer > 0;
    if (this.clashEnemyBarrier) this.clashEnemyBarrier.visible = this.clashBuyTimer > 0;

    this.staticColliders = buildStaticColliders();
    this.lootItems = this.mode === 'clash' ? createClashLoot() : createInitialLoot();

    for (const item of this.lootItems) {
      const mesh = createLootMesh(item.kind, item.weaponId, item.armorLevel);
      mesh.position.set(item.x, groundHeightAt(item.x, item.z), item.z);
      this.lootMeshes.set(item.id, mesh);
      this.worldGroup.add(mesh);
    }

    // Reset Safe Zone
    if (this.mode === 'clash') {
      this.safeZone = {
        phaseIndex: 1,
        currentX: 0,
        currentZ: 2,
        currentRadius: 34,
        startX: 0,
        startZ: 2,
        startRadius: 34,
        targetX: 0,
        targetZ: 0,
        targetRadius: 12,
        phaseState: 'waiting',
        timer: 26,
        damagePerSec: 6,
      };
    } else {
      const offsetAngle = Math.random() * Math.PI * 2;
      const offsetR = Math.random() * 10;
      this.safeZone = createInitialSafeZone({
        x: Math.cos(offsetAngle) * offsetR,
        z: Math.sin(offsetAngle) * offsetR,
      });
    }
    this.syncSafeZoneVisuals();

    // Reset player
    this.playerX = 0;
    this.playerZ = 22;
    this.playerY = groundHeightAt(this.playerX, this.playerZ);
    this.playerVx = 0;
    this.playerVy = 0;
    this.playerVz = 0;
    this.playerYaw = 0; // straight at Clock Tower!
    this.playerPitch = -0.05;
    this.grounded = true;
    this.playerHp = PLAYER_MAX_HP;
    this.playerEp = this.mode === 'clash' ? 60 : 40;
    this.playerArmor = this.mode === 'clash' ? 75 : 50;
    this.playerArmorLevel = this.mode === 'clash' ? 2 : 1;
    this.glooCount = 3;
    this.medkitCount = 2;
    this.healing = false;
    this.healTimer = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this.kills = 0;
    this.headshots = 0;
    this.damageDealt = 0;
    this.survivalTime = 0;
    this.rank = this.mode === 'clash' ? 8 : TOTAL_COMBATANTS;
    this.fireCooldown = 0;
    this.recoilPitch = 0;
    this.cameraTrauma = 0;
    this.damageIndicatorAlpha = 0;
    this.damageIndicatorAngle = null;
    this.hitmarkerAlpha = 0;
    this.hitmarkerType = 'none';
    this.killFeed = [];
    this.damagePops = [];
    this.endSnapshot = null;
    this.nearbyLootLabel = null;
    this.adsToggled = false;
    this.rightMouseDown = false;
    this.mouseDown = false;

    this.weapons = [
      { id: 'mp40', ammo: this.getPlayerMagSize('mp40'), reserve: 150 },
      { id: 'ak47', ammo: this.getPlayerMagSize('ak47'), reserve: 130 },
      { id: 'm1887', ammo: this.getPlayerMagSize('m1887'), reserve: 24 },
    ];
    this.activeSlot = 0;
    this.skillState = createInitialSkillState();
    this.skillParticleAccum = 0;
    this.applyCharacterVisuals();
    this.swapRigWeapon(this.playerRig, this.phase === 'title' ? this.previewWeaponId : this.weapons[0].id, true);
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.set(0, this.playerYaw, 0);
    this.playerRig.bodyGroup.rotation.set(0, 0, 0);
    this.playerRig.parachuteGroup.visible = false;

    if (this.mode === 'clash') {
      this.spawnClashSquadBots();
    } else {
      // Spawn 11 distinct AI combatants (with character skills, medkits, and random plain/Evo gun skins!)
      const archetypes: BotArchetype[] = ['rusher', 'tactical', 'sniper', 'rusher', 'tactical', 'rusher', 'sniper', 'tactical', 'rusher', 'sniper', 'tactical'];
      const charPool: CharacterId[] = ['flash', 'medic', 'iron', 'hawkeye'];
      for (let i = 0; i < BOT_SPAWN_POINTS.length; i++) {
        const sp = BOT_SPAWN_POINTS[i];
        const arch = archetypes[i % archetypes.length];
        const weaponId: WeaponId = arch === 'sniper' ? 'awm' : arch === 'rusher' ? (i % 2 === 0 ? 'mp40' : 'm1887') : 'ak47';
        const characterId = charPool[i % charPool.length];
        const charDef = getCharacterById(characterId);
        // ~65% of bots carry random gun skins from the catalog (Lv2..Lv4); ~35% carry plain default guns (Lv0)
        const skinRoll = Math.random();
        const skinLevel = skinRoll < 0.35 ? 0 : skinRoll < 0.6 ? 2 : skinRoll < 0.85 ? 3 : 4;
        const pool = getSkinsForWeapon(weaponId);
        const botSkinDef = pool[Math.floor(Math.random() * pool.length)];
        const rig = createSoldierMesh(false, arch, this.textures.contactShadowMap, weaponId, 'enemy');
        this.swapRigWeapon(rig, weaponId, false, skinLevel, botSkinDef);
        if (rig.auraRing) {
          (rig.auraRing.material as THREE.MeshBasicMaterial).color.setHex(charDef.auraHex);
          rig.auraRing.visible = false;
        }
        const y = groundHeightAt(sp.x, sp.z);
        rig.group.position.set(sp.x, y, sp.z);
        this.worldGroup.add(rig.group);

        let laserLine: THREE.Line | undefined;
        if (arch === 'sniper') {
          const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -10)]);
          const lm = new THREE.LineBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.85 });
          laserLine = new THREE.Line(lg, lm);
          laserLine.visible = false;
          this.scene.add(laserLine);
        }

        const secondaryWeaponId: WeaponId =
          arch === 'sniper' ? 'mp40' : arch === 'rusher' ? 'ak47' : i % 2 === 0 ? 'mp40' : 'm1887';
        const botArmorLv = arch === 'tactical' ? (i % 3 === 0 ? 3 : 2) : arch === 'rusher' ? 2 : 1;
        const botArmorDur = ARMOR_LEVELS[botArmorLv].maxDurability;

        this.bots.push({
          id: i,
          name: BOT_NAMES[i % BOT_NAMES.length],
          team: 'enemy',
          archetype: arch,
          rig,
          x: sp.x,
          y,
          z: sp.z,
          vx: 0,
          vz: 0,
          yaw: Math.random() * Math.PI * 2,
          hp: arch === 'rusher' ? 135 : arch === 'sniper' ? 115 : 150,
          maxHp: arch === 'rusher' ? 135 : arch === 'sniper' ? 115 : 150,
          armor: botArmorDur,
          armorLevel: botArmorLv,
          weaponId,
          alive: true,
          koTimer: 0,
          fireCooldown: 1.0 + Math.random() * 1.1,
          stateTimer: 1 + Math.random() * 2,
          strafeDir: Math.random() < 0.5 ? -1 : 1,
          patrolTargetX: (Math.random() - 0.5) * 90,
          patrolTargetZ: (Math.random() - 0.5) * 90,
          flashTimer: 0,
          stridePhase: Math.random() * 6,
          telegraphTimer: 0,
          laserLine,
          glooCooldown: 0,
          glooLeft: arch === 'tactical' ? 2 : 1,
          lastFiringTime: -10,
          hasToken: false,
          lastAttackerId: -1,
          airState: 'ground',
          dropDelay: 0,
          dropTargetX: sp.x,
          dropTargetZ: sp.z,
          characterId,
          skillState: { phase: 'cooldown', timer: 3 + Math.random() * 6 },
          skillAuraAccum: 0,
          medkitLeft: 2,
          healingTimer: 0,
          skinLevel,
          skinId: botSkinDef.id,
          primaryWeaponId: weaponId,
          secondaryWeaponId,
          magAmmo: WEAPONS[weaponId].magSize,
          reloadTimer: 0,
          burstShotsLeft: 0,
          vy: 0,
          grounded: true,
          jumpCooldown: 1.2 + Math.random() * 2.5,
          isCrouching: false,
          crouchTimer: 0,
          recoilKick: 0,
          stuckTimer: 0,
          lastCheckX: sp.x,
          lastCheckZ: sp.z,
        });
      }
    }
  }

  private spawnClashSquadBots(): void {
    const allyNames = ['Bão Lửa', 'Hổ Trắng', 'Ưng Xanh'];
    const allySpawns = [
      { x: -4.2, z: 18.5, arch: 'tactical' as BotArchetype, weapon: 'ak47' as WeaponId, char: 'iron' as CharacterId },
      { x: 4.2, z: 18.5, arch: 'rusher' as BotArchetype, weapon: 'mp40' as WeaponId, char: 'flash' as CharacterId },
      { x: 0.4, z: 16.0, arch: 'tactical' as BotArchetype, weapon: 'm1887' as WeaponId, char: 'medic' as CharacterId },
    ];
    const enemyNames = ['Bóng Đêm', 'Sói Đỏ', 'Rắn Độc', 'Cáo Đen'];
    const enemySpawns = [
      { x: -4.5, z: -17.5, arch: 'rusher' as BotArchetype, weapon: 'mp40' as WeaponId, char: 'flash' as CharacterId },
      { x: 4.5, z: -17.5, arch: 'tactical' as BotArchetype, weapon: 'ak47' as WeaponId, char: 'medic' as CharacterId },
      { x: -2.0, z: -21.0, arch: 'sniper' as BotArchetype, weapon: 'awm' as WeaponId, char: 'hawkeye' as CharacterId },
      { x: 2.0, z: -21.0, arch: 'rusher' as BotArchetype, weapon: 'm1887' as WeaponId, char: 'iron' as CharacterId },
    ];

    let idCounter = 0;
    const spawn = (
      name: string,
      team: 'ally' | 'enemy',
      sp: { x: number; z: number; arch: BotArchetype; weapon: WeaponId; char: CharacterId }
    ) => {
      const charDef = getCharacterById(sp.char);
      const skinRoll = Math.random();
      const skinLevel = skinRoll < 0.3 ? 0 : skinRoll < 0.58 ? 2 : skinRoll < 0.84 ? 3 : 4;
      const pool = getSkinsForWeapon(sp.weapon);
      const botSkinDef = pool[Math.floor(Math.random() * pool.length)];
      const rig = createSoldierMesh(false, sp.arch, this.textures.contactShadowMap, sp.weapon, team);
      this.swapRigWeapon(rig, sp.weapon, false, skinLevel, botSkinDef);
      if (rig.auraRing) {
        (rig.auraRing.material as THREE.MeshBasicMaterial).color.setHex(charDef.auraHex);
        rig.auraRing.visible = false;
      }
      const y = groundHeightAt(sp.x, sp.z);
      rig.group.position.set(sp.x, y, sp.z);
      this.worldGroup.add(rig.group);

      let laserLine: THREE.Line | undefined;
      if (sp.arch === 'sniper' && team === 'enemy') {
        const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -10)]);
        const lm = new THREE.LineBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.85 });
        laserLine = new THREE.Line(lg, lm);
        laserLine.visible = false;
        this.scene.add(laserLine);
      }

      const secondaryWeaponId: WeaponId =
        sp.weapon === 'awm' ? 'mp40' : sp.weapon === 'm1887' ? 'ak47' : sp.weapon === 'mp40' ? 'ak47' : 'm1887';
      const armorLevel = sp.arch === 'tactical' ? 2 : 1;

      this.bots.push({
        id: idCounter++,
        name,
        team,
        archetype: sp.arch,
        rig,
        x: sp.x,
        y,
        z: sp.z,
        vx: 0,
        vz: 0,
        yaw: team === 'ally' ? 0 : Math.PI,
        hp: 150,
        maxHp: 150,
        armor: ARMOR_LEVELS[armorLevel].maxDurability,
        armorLevel,
        weaponId: sp.weapon,
        alive: true,
        koTimer: 0,
        fireCooldown: 0.7 + Math.random() * 0.6,
        stateTimer: 1 + Math.random() * 1.5,
        strafeDir: Math.random() < 0.5 ? -1 : 1,
        patrolTargetX: (Math.random() - 0.5) * 14,
        patrolTargetZ: team === 'ally' ? 2 : -2,
        flashTimer: 0,
        stridePhase: Math.random() * 6,
        telegraphTimer: 0,
        laserLine,
        glooCooldown: 0,
        glooLeft: sp.arch === 'tactical' ? 2 : 1,
        lastFiringTime: -10,
        hasToken: false,
        lastAttackerId: -1,
        airState: 'ground',
        dropDelay: 0,
        dropTargetX: sp.x,
        dropTargetZ: sp.z,
        characterId: sp.char,
        skillState: { phase: 'cooldown', timer: 3 + Math.random() * 5 },
        skillAuraAccum: 0,
        medkitLeft: 2,
        healingTimer: 0,
        skinLevel,
        skinId: botSkinDef.id,
        primaryWeaponId: sp.weapon,
        secondaryWeaponId,
        magAmmo: WEAPONS[sp.weapon].magSize,
        reloadTimer: 0,
        burstShotsLeft: 0,
        vy: 0,
        grounded: true,
        jumpCooldown: 1.0 + Math.random() * 2.0,
        isCrouching: false,
        crouchTimer: 0,
        recoilKick: 0,
        stuckTimer: 0,
        lastCheckX: sp.x,
        lastCheckZ: sp.z,
      });
    };

    allySpawns.forEach((sp, i) => spawn(allyNames[i], 'ally', sp));
    enemySpawns.forEach((sp, i) => spawn(enemyNames[i], 'enemy', sp));
  }

  private resetClashRound(): void {
    // Clear old gloo walls, loot meshes, and bot lasers
    this.glooEntities.forEach((g) => this.worldGroup.remove(g.mesh));
    this.glooEntities = [];
    this.lootMeshes.forEach((m) => this.worldGroup.remove(m));
    this.lootMeshes.clear();
    this.lootItems = createClashLoot();
    for (const item of this.lootItems) {
      const mesh = createLootMesh(item.kind, item.weaponId, item.armorLevel);
      mesh.position.set(item.x, groundHeightAt(item.x, item.z), item.z);
      this.lootMeshes.set(item.id, mesh);
      this.worldGroup.add(mesh);
    }

    this.bots.forEach((b) => {
      if (b.laserLine) this.scene.remove(b.laserLine);
      this.worldGroup.remove(b.rig.group);
    });
    this.bots = [];

    this.clashRoundResetTimer = 0;
    this.clashBanner = null;
    this.clashBuyTimer = CLASH_BUY_DURATION;
    if (this.clashAllyBarrier) this.clashAllyBarrier.visible = true;
    if (this.clashEnemyBarrier) this.clashEnemyBarrier.visible = true;

    this.safeZone = {
      phaseIndex: 1,
      currentX: 0,
      currentZ: 2,
      currentRadius: 34,
      startX: 0,
      startZ: 2,
      startRadius: 34,
      targetX: 0,
      targetZ: 0,
      targetRadius: 12,
      phaseState: 'waiting',
      timer: 26,
      damagePerSec: 6,
    };
    this.syncSafeZoneVisuals();

    this.playerX = 0;
    this.playerZ = 22;
    this.playerY = groundHeightAt(this.playerX, this.playerZ);
    this.playerVx = 0;
    this.playerVy = 0;
    this.playerVz = 0;
    this.playerYaw = 0;
    this.playerPitch = -0.05;
    this.playerHp = PLAYER_MAX_HP;
    this.playerEp = 60;
    this.playerArmor = Math.max(this.playerArmor, 75);
    this.playerArmorLevel = Math.max(this.playerArmorLevel, 2);
    this.glooCount = Math.max(this.glooCount, 3);
    this.medkitCount = Math.max(this.medkitCount, 2);
    this.healing = false;
    this.reloading = false;
    // Refill magazines for owned weapons between rounds
    for (const w of this.weapons) {
      w.ammo = this.getPlayerMagSize(w.id);
      w.reserve = Math.max(w.reserve, WEAPONS[w.id].magSize * 3);
    }
    this.swapRigWeapon(this.playerRig, this.weapons[this.activeSlot].id, true);
    this.spawnClashSquadBots();
    this.updateCameraInstant();
    this.emitHud();
  }

  private getPlayerMagSize(weaponId: WeaponId): number {
    const base = WEAPONS[weaponId].magSize;
    const lv = this.profile.skinLevels[weaponId] ?? 1;
    return base + getSkinLevelSpec(weaponId, lv).magBonus;
  }

  private swapRigWeapon(
    rig: SoldierRig,
    weaponId: WeaponId,
    isPlayer = false,
    overrideSkinLevel?: number,
    overrideSkinDef?: WeaponSkinDef
  ): void {
    rig.rightArmGroup.remove(rig.gunMesh);
    const skinLevel =
      overrideSkinLevel !== undefined ? overrideSkinLevel : isPlayer ? (this.profile.skinLevels[weaponId] ?? 1) : 0;
    const skinDef = overrideSkinDef ?? (isPlayer ? getEquippedSkinDef(this.profile, weaponId) : undefined);
    const next = createWeaponModel(weaponId, skinLevel, skinDef);
    next.position.set(-0.02, -0.04, -0.44);
    rig.rightArmGroup.add(next);
    rig.gunMesh = next;
  }

  public buyClashItem(
    itemId: 'mp40' | 'ak47' | 'm1887' | 'awm' | 'gloo' | 'medkit' | 'armor1' | 'armor2' | 'armor3'
  ): boolean {
    if (this.mode !== 'clash' || this.clashBuyTimer <= 0 || this.phase !== 'playing') return false;
    const costs: Record<typeof itemId, number> = {
      mp40: 400,
      m1887: 500,
      ak47: 600,
      awm: 1000,
      gloo: 200,
      medkit: 150,
      armor1: 150,
      armor2: 300,
      armor3: 450,
    };
    const cost = costs[itemId];
    if (this.clashCash < cost) return false;

    if (itemId === 'gloo') {
      if (this.glooCount >= MAX_GLOO_WALLS) return false;
      this.glooCount = Math.min(MAX_GLOO_WALLS, this.glooCount + 2);
    } else if (itemId === 'medkit') {
      if (this.medkitCount >= MAX_MEDKITS) return false;
      this.medkitCount = Math.min(MAX_MEDKITS, this.medkitCount + 1);
    } else if (itemId === 'armor1' || itemId === 'armor2' || itemId === 'armor3') {
      const targetLv = itemId === 'armor1' ? 1 : itemId === 'armor2' ? 2 : 3;
      const targetDur = ARMOR_LEVELS[targetLv].maxDurability;
      if (this.playerArmorLevel === targetLv && this.playerArmor >= targetDur) return false;
      if (this.playerArmorLevel > targetLv && this.playerArmor > 0) return false;
      this.playerArmorLevel = targetLv;
      this.playerArmor = targetDur;
    } else {
      const existingIdx = this.weapons.findIndex((w) => w.id === itemId);
      if (existingIdx >= 0) {
        this.weapons[existingIdx].ammo = this.getPlayerMagSize(itemId);
        this.weapons[existingIdx].reserve += WEAPONS[itemId].magSize * 2;
        this.activeSlot = existingIdx;
      } else if (this.weapons.length < 3) {
        this.weapons.push({
          id: itemId,
          ammo: this.getPlayerMagSize(itemId),
          reserve: WEAPONS[itemId].magSize * 4,
        });
        this.activeSlot = this.weapons.length - 1;
      } else {
        this.weapons[this.activeSlot] = {
          id: itemId,
          ammo: this.getPlayerMagSize(itemId),
          reserve: WEAPONS[itemId].magSize * 4,
        };
      }
      this.swapRigWeapon(this.playerRig, itemId, true);
    }

    this.clashCash -= cost;
    this.sound.playBuy();
    this.spawnParticles(this.playerX, this.playerY + 1.1, this.playerZ, 12, 0xfde047, 3.6, 0.14, -2);
    this.emitHud();
    return true;
  }

  public skipClashBuyPhase(): void {
    if (this.mode !== 'clash' || this.clashBuyTimer <= 0) return;
    this.clashBuyTimer = 0.01;
  }

  private setPhase(phase: GamePhase): void {
    this.phase = phase;
    const bodyState =
      phase === 'title'
        ? 'title'
        : phase === 'paused'
          ? 'paused'
          : phase === 'victory' || phase === 'defeat'
            ? 'gameover'
            : 'playing';
    document.body.dataset.state = bodyState;
  }

  // ===== Public controls called by React =====

  public startMatch(skipParachute = false, modeOverride?: GameMode): void {
    this.sound.unlock();
    this.keys.clear();
    this.mouseDown = false;
    this.rightMouseDown = false;
    this.adsToggled = false;
    if (modeOverride) {
      this.mode = modeOverride;
    }
    this.clashRound = 1;
    this.clashAllyScore = 0;
    this.clashEnemyScore = 0;
    this.clashBanner = null;
    this.clashRoundResetTimer = 0;
    this.armoryInspect = false;
    this.armoryGroup.visible = false;
    this.playerRig.group.visible = true;
    this.previewSkinLevelOverride = null;
    this.evoKillBanner = null;
    this.nearbyWeaponDrop = null;
    this.nearbyWeaponDropRef = null;
    this.killVfxList.forEach((v) => {
      this.scene.remove(v.group);
    });
    this.killVfxList = [];
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.setPhase(this.mode === 'clash' || skipParachute ? 'playing' : 'plane');
    this.setupInitialWorld();

    if (this.mode === 'clash' || skipParachute) {
      this.planeState.active = false;
      this.planeState.flying = false;
      this.planeState.view = 'exterior';
      this.planeState.cabinTimer = 0;
      this.crouchToggled = false;
      if (this.planeMesh) this.planeMesh.visible = false;
      if (this.planeCabinMesh) this.planeCabinMesh.visible = false;
      this.playerY = groundHeightAt(this.playerX, this.playerZ);
      this.playerRig.group.visible = true;
      this.playerRig.parachuteGroup.visible = false;
      this.playerRig.gunMesh.visible = true;
      this.playerRig.leftArm.rotation.set(0.72, 0, -0.22);
      this.setPhase('playing');
    } else {
      // Randomized diagonal flight path across the tropical island
      const angle = Math.random() * Math.PI * 2;
      const offsetPerp = (Math.random() - 0.5) * 26;
      const perpX = -Math.sin(angle);
      const perpZ = Math.cos(angle);
      const dist = 172;
      const startX = -Math.cos(angle) * dist + perpX * offsetPerp;
      const startZ = -Math.sin(angle) * dist + perpZ * offsetPerp;
      const endX = Math.cos(angle) * dist + perpX * offsetPerp;
      const endZ = Math.sin(angle) * dist + perpZ * offsetPerp;
      const heading = Math.atan2(-(endX - startX), -(endZ - startZ));

      this.crouchToggled = false;
      this.planeState = {
        active: true,
        flying: true,
        view: 'cabin',
        cabinTimer: 3.1,
        startX,
        startZ,
        endX,
        endZ,
        x: startX,
        y: 62,
        z: startZ,
        heading,
        elapsed: 0,
        duration: 14.5,
        introTimer: 0.9,
        lookYawOffset: 0,
        lookPitchOffset: -0.06,
      };
      if (this.planeMesh) {
        this.planeMesh.visible = false;
        this.planeMesh.position.set(startX, 62, startZ);
        this.planeMesh.rotation.set(0, heading, 0);
      }
      if (this.planeCabinMesh) {
        this.planeCabinMesh.visible = true;
        this.planeCabinMesh.position.set(0, 185, 0);
        this.planeCabinMesh.rotation.set(0, 0, 0);
      }

      // Hide player inside the airplane fuselage during flight
      this.playerX = startX;
      this.playerY = 62;
      this.playerZ = startZ;
      this.playerYaw = heading;
      this.playerPitch = -0.22;
      this.playerRig.group.visible = false;
      this.playerRig.parachuteGroup.visible = false;
      this.playerRig.gunMesh.visible = false;

      // Put all survival bots inside the plane with staggered parachute drop timings!
      this.bots.forEach((bot, idx) => {
        bot.airState = 'in_plane';
        // Spread drops nicely from 1.1s to 10.6s along the island crossing
        const baseDelay = 1.1 + (idx / Math.max(1, this.bots.length - 1)) * 9.0;
        bot.dropDelay = baseDelay + (Math.random() - 0.5) * 0.7;
        const targetAng = Math.random() * Math.PI * 2;
        const targetRad = 12 + Math.random() * 66;
        bot.dropTargetX = Math.cos(targetAng) * targetRad;
        bot.dropTargetZ = Math.sin(targetAng) * targetRad;
        bot.x = startX;
        bot.y = 62;
        bot.z = startZ;
        bot.rig.group.visible = false;
        bot.rig.parachuteGroup.visible = false;
        bot.rig.gunMesh.visible = false;
        if (bot.laserLine) bot.laserLine.visible = false;
      });

      this.setPhase('plane');
    }
    this.updateCameraInstant();
    this.emitHud();
  }

  public setMode(mode: GameMode): void {
    this.mode = mode;
    this.emitHud();
  }

  public setDifficulty(mode: DifficultyMode): void {
    this.difficulty = mode;
    this.emitHud();
  }

  public setSensitivity(sens: number): void {
    this.sensitivity = Math.max(0.5, Math.min(3.0, sens));
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    const dpr = window.devicePixelRatio || 1;
    if (quality === 'low') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      if (this.sunLight) this.sunLight.castShadow = false;
      if (this.dustPoints) this.dustPoints.visible = false;
      if (this.oceanMat) {
        this.oceanMat.bumpMap = null;
        this.oceanMat.needsUpdate = true;
      }
      this.cloudGroups.forEach((cg, idx) => {
        cg.visible = idx < 3;
      });
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.near = 68;
        this.scene.fog.far = 235;
      }
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(dpr, 1.5));
      if (!this.isSoftwareGl) {
        this.renderer.shadowMap.enabled = true;
        if (this.sunLight) {
          this.sunLight.castShadow = true;
          if (this.sunLight.shadow.mapSize.x !== 1024) {
            this.sunLight.shadow.mapSize.set(1024, 1024);
            this.sunLight.shadow.map?.dispose();
            this.sunLight.shadow.map = null;
          }
        }
      }
      if (this.dustPoints) this.dustPoints.visible = true;
      if (this.oceanMat && this.oceanWaveTex) {
        this.oceanMat.bumpMap = this.oceanWaveTex;
        this.oceanMat.bumpScale = 0.25;
        this.oceanMat.needsUpdate = true;
      }
      this.cloudGroups.forEach((cg, idx) => {
        cg.visible = idx < 5;
      });
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.near = 80;
        this.scene.fog.far = 285;
      }
    } else {
      this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(dpr, 2));
      if (!this.isSoftwareGl) {
        this.renderer.shadowMap.enabled = true;
        if (this.sunLight) {
          this.sunLight.castShadow = true;
          if (this.sunLight.shadow.mapSize.x !== 2048) {
            this.sunLight.shadow.mapSize.set(2048, 2048);
            this.sunLight.shadow.map?.dispose();
            this.sunLight.shadow.map = null;
          }
        }
      }
      if (this.dustPoints) this.dustPoints.visible = true;
      if (this.oceanMat && this.oceanWaveTex) {
        this.oceanMat.bumpMap = this.oceanWaveTex;
        this.oceanMat.bumpScale = 0.36;
        this.oceanMat.needsUpdate = true;
      }
      this.cloudGroups.forEach((cg) => {
        cg.visible = true;
      });
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.near = 90;
        this.scene.fog.far = 345;
      }
    }
    this.handleResize();
  }

  public setArmoryInspect(active: boolean): void {
    this.armoryInspect = active;
    if (active) {
      this.armoryYaw = 1.05;
      this.refreshArmoryShowcase();
      this.renderArmoryNow();
    } else {
      this.armoryGroup.visible = false;
      this.playerRig.group.visible = true;
      this.previewSkinLevelOverride = null;
    }
    this.emitHud();
  }

  public setPreviewSkinLevel(level: number | null): void {
    this.previewSkinLevelOverride = level;
    if (this.armoryInspect) {
      this.refreshArmoryShowcase();
      this.renderArmoryNow();
    }
    this.emitHud();
  }

  public rotateArmory(dx: number): void {
    this.armoryYaw += dx * 0.012;
    this.renderArmoryNow();
  }

  public setPreviewWeapon(weaponId: WeaponId): void {
    this.previewWeaponId = weaponId;
    if (this.phase === 'title') {
      this.swapRigWeapon(this.playerRig, weaponId, true);
      if (this.armoryInspect) {
        this.refreshArmoryShowcase();
        this.renderArmoryNow();
      }
    }
    this.emitHud();
  }

  private renderArmoryNow(): void {
    if (this.phase !== 'title' || !this.armoryInspect) return;
    this.stepTitleTour(0);
    if (this.armoryWeaponMesh) {
      updateWeaponVfx(this.armoryWeaponMesh, this.elapsedTime);
    }
    this.renderer.render(this.scene, this.camera);
  }

  private refreshArmoryShowcase(): void {
    while (this.armoryGroup.children.length > 0) {
      this.armoryGroup.remove(this.armoryGroup.children[0]);
    }
    const wid = this.previewWeaponId;
    const lv = this.previewSkinLevelOverride ?? (this.profile.skinLevels[wid] ?? 1);
    const skin = getEquippedSkinDef(this.profile, wid);
    const heroY = groundHeightAt(this.playerX, this.playerZ);

    const gun = createWeaponModel(wid, lv, skin);
    gun.scale.setScalar(wid === 'awm' ? 1.85 : 2.05);
    gun.position.set(0, 1.04, 0);
    gun.rotation.set(0.08, this.armoryYaw, 0.02);
    this.armoryWeaponMesh = gun;

    const pedestal = createArmoryPedestal(lv >= 2 ? skin.emissiveHex : skin.accentHex);
    pedestal.position.set(0, 0.02, 0);
    this.armoryPedestal = pedestal;

    // Position slightly left of camera lookAt axis (camera looks from -Z toward +Z, so -X is screen right!)
    this.armoryGroup.position.set(this.playerX - 0.18, heroY, this.playerZ);
    this.armoryGroup.add(pedestal, gun);
    this.armoryGroup.visible = true;
    this.playerRig.group.visible = false;
  }

  public equipSkin(weaponId: WeaponId, skinId: string): boolean {
    const next = equipWeaponSkin(this.profile, weaponId, skinId);
    this.profile = next;
    persistPlayerProfile(next);
    this.previewWeaponId = weaponId;
    this.sound.playPickup();
    const skin = getEquippedSkinDef(this.profile, weaponId);
    if (this.phase === 'title') {
      this.swapRigWeapon(this.playerRig, weaponId, true);
      if (this.armoryInspect) {
        this.refreshArmoryShowcase();
        this.spawnParticles(this.playerX + 0.35, this.playerY + 1.15, this.playerZ, 18, skin.emissiveHex, 3.6, 0.13, -1.2);
      } else {
        this.spawnParticles(this.playerX, this.playerY + 1.25, this.playerZ, 14, skin.emissiveHex, 3.2, 0.13, -1.5);
      }
    }
    this.emitHud();
    return true;
  }

  public upgradeSkin(weaponId: WeaponId): boolean {
    const { next, upgraded } = upgradeWeaponSkin(this.profile, weaponId);
    if (!upgraded) return false;
    this.profile = next;
    persistPlayerProfile(next);
    this.previewWeaponId = weaponId;
    this.previewSkinLevelOverride = null;
    this.sound.playSkillActivate(this.selectedCharacterId);
    if (this.phase === 'title') {
      this.swapRigWeapon(this.playerRig, weaponId, true);
      const skin = getEquippedSkinDef(this.profile, weaponId);
      if (this.armoryInspect) {
        this.refreshArmoryShowcase();
        this.spawnParticles(this.playerX + 0.35, this.playerY + 1.15, this.playerZ, 26, skin.emissiveHex, 4.4, 0.16, -1.5);
      } else {
        this.spawnParticles(this.playerX, this.playerY + 1.25, this.playerZ, 18, skin.emissiveHex, 3.8, 0.16, -2);
      }
    }
    this.emitHud();
    return true;
  }

  public setCharacter(id: CharacterId): void {
    this.selectedCharacterId = id;
    persistSelectedCharacterId(id);
    this.applyCharacterVisuals();
    this.emitHud();
  }

  public triggerSkill(): void {
    if (this.phase !== 'playing') return;
    const char = getCharacterById(this.selectedCharacterId);
    const { next, activated } = activateSkill(this.skillState, char);
    if (!activated) return;
    this.skillState = next;
    this.sound.playSkillActivate(char.id);
    this.spawnParticles(this.playerX, this.playerY + 1.0, this.playerZ, 16, char.auraHex, 4.5, 0.18, -3);
    this.emitHud();
  }

  private applyCharacterVisuals(): void {
    const char = getCharacterById(this.selectedCharacterId);
    this.playerRig.jacketMat.color.setHex(char.jacketHex);
    this.playerRig.vestMat.color.setHex(char.vestHex);
    this.playerRig.helmetMat.color.setHex(char.helmetHex);
    this.playerRig.visorMat.color.setHex(char.visorHex);
    this.playerRig.baseColors = this.playerRig.flashMaterials.map((m) => m.color.getHex());
    if (this.playerRig.auraRing) {
      (this.playerRig.auraRing.material as THREE.MeshBasicMaterial).color.setHex(char.auraHex);
      this.playerRig.auraRing.visible = this.skillState.phase === 'active';
    }
  }

  public togglePause(): void {
    if (this.phase === 'playing' || this.phase === 'dropping' || this.phase === 'plane') {
      this.exitPointerLock();
      this.keys.clear();
      this.mouseDown = false;
      this.setPhase('paused');
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.setPhase(
        this.planeState.active
          ? 'plane'
          : this.playerY > groundHeightAt(this.playerX, this.playerZ) + 2.2
            ? 'dropping'
            : 'playing'
      );
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    this.exitPointerLock();
    this.keys.clear();
    this.mouseDown = false;
    this.planeState.active = false;
    this.planeState.flying = false;
    if (this.planeMesh) this.planeMesh.visible = false;
    if (this.clashAllyBarrier) this.clashAllyBarrier.visible = false;
    if (this.clashEnemyBarrier) this.clashEnemyBarrier.visible = false;
    this.clashBuyTimer = 0;
    this.setPhase('title');
    this.setupInitialWorld();
    this.emitHud();
  }

  public toggleMute(): void {
    this.sound.unlock();
    this.sound.toggleMute();
    this.emitHud();
  }

  public toggleAds(): void {
    if (this.phase !== 'playing') return;
    const active = this.weapons[this.activeSlot];
    if (!active || (active.id !== 'ak47' && active.id !== 'awm')) {
      this.adsToggled = false;
      this.emitHud();
      return;
    }
    this.adsToggled = !this.adsToggled;
    this.emitHud();
  }

  public selectSlot(slotIndex: number): void {
    if (this.phase !== 'playing') return;
    if (slotIndex < 0 || slotIndex >= this.weapons.length) return;
    if (slotIndex === this.activeSlot) return;
    this.activeSlot = slotIndex;
    this.reloading = false;
    this.reloadTimer = 0;
    this.healing = false;
    this.healTimer = 0;
    const nextId = this.weapons[slotIndex].id;
    if (nextId !== 'ak47' && nextId !== 'awm') {
      this.adsToggled = false;
    }
    this.swapRigWeapon(this.playerRig, nextId, true);
    this.emitHud();
  }

  public triggerReload(): void {
    if (this.phase !== 'playing' || this.reloading) return;
    const slot = this.weapons[this.activeSlot];
    const spec = WEAPONS[slot.id];
    const skinLevel = this.profile.skinLevels[slot.id] ?? 1;
    const skinSpec = getSkinLevelSpec(slot.id, skinLevel);
    const maxMag = this.getPlayerMagSize(slot.id);
    if (slot.ammo >= maxMag || slot.reserve <= 0) return;
    this.reloading = true;
    this.adsToggled = false;
    this.reloadTimer = spec.reloadTime * skinSpec.reloadMult;
    this.healing = false;
    this.sound.playReload();
    this.emitHud();
  }

  public triggerGlooWall(): void {
    if (this.phase !== 'playing') return;
    if (this.glooCount <= 0) return;
    this.glooCount -= 1;
    const dist = 3.8;
    const gx = this.playerX - Math.sin(this.playerYaw) * dist;
    const gz = this.playerZ - Math.cos(this.playerYaw) * dist;
    this.placeGlooWall(gx, gz, this.playerYaw);
    this.sound.playGlooDeploy();
    this.emitHud();
  }

  public triggerMedkit(): void {
    if (this.phase !== 'playing' || this.healing) return;
    if (this.medkitCount <= 0 || this.playerHp >= PLAYER_MAX_HP) return;
    this.healing = true;
    this.healTimer = MEDKIT_CAST_TIME;
    this.sound.playHeal();
    this.emitHud();
  }

  public triggerJumpFromPlane(): void {
    if (this.phase !== 'plane') return;
    this.sound.unlock();
    // If tapped during seated cabin intro, jump straight out to exterior ramp view first
    if (this.planeState.view === 'cabin') {
      this.enterExteriorPlaneView();
      return;
    }
    this.planeState.active = false;
    if (this.planeCabinMesh) this.planeCabinMesh.visible = false;

    // Eject smoothly directly below the plane's rear ramp, clamped inside the playable island
    let px = this.planeState.x;
    let pz = this.planeState.z;
    const dist = Math.hypot(px, pz);
    if (dist > PLAYABLE_RADIUS - 10) {
      const s = (PLAYABLE_RADIUS - 10) / dist;
      px *= s;
      pz *= s;
    }

    this.playerX = px;
    this.playerZ = pz;
    this.playerY = Math.min(PARACHUTE_START_HEIGHT + 12, this.planeState.y - 4);
    this.playerYaw = this.planeState.heading + this.planeState.lookYawOffset;
    this.playerPitch = -0.34;
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.parachuteGroup.visible = true;
    this.playerRig.gunMesh.visible = false;
    this.playerRig.leftArm.rotation.set(2.55, 0, -0.38);
    this.playerRig.rightArmGroup.rotation.set(2.55, 0, 0.38);
    this.spawnParticles(px, this.playerY + 1, pz, 8, 0xffffff, 4.2, 0.28, 3);
    this.setPhase('dropping');
    this.emitHud();
  }

  private enterExteriorPlaneView(): void {
    const ps = this.planeState;
    ps.view = 'exterior';
    ps.cabinTimer = 0;
    ps.introTimer = 0.85;
    ps.lookYawOffset = 0;
    ps.lookPitchOffset = -0.2;
    if (this.planeCabinMesh) this.planeCabinMesh.visible = false;
    if (this.planeMesh) {
      this.planeMesh.visible = true;
      this.planeMesh.position.set(ps.x, ps.y, ps.z);
      this.planeMesh.rotation.set(0, ps.heading, 0);
    }
    this.cameraPosCurrent.set(
      ps.x + Math.sin(ps.heading) * 34,
      ps.y + 16,
      ps.z + Math.cos(ps.heading) * 34
    );
    this.cameraLookCurrent.set(ps.x, ps.y - 3, ps.z);
    this.emitHud();
  }

  public toggleCrouch(): void {
    if (this.phase !== 'playing') return;
    this.crouchToggled = !this.crouchToggled;
    this.emitHud();
  }

  public triggerJump(): void {
    if (this.phase === 'plane') {
      this.triggerJumpFromPlane();
      return;
    }
    if (this.phase === 'dropping') {
      // Fast release drop
      this.playerVy = -26;
      return;
    }
    if (this.phase !== 'playing') return;
    this.crouchToggled = false;
    this.jumpBufferTimer = 0.14;
  }

  public setMobileInput(patch: Partial<MobileControlState>): void {
    Object.assign(this.mobileInput, patch);
  }

  public rotateCameraByDelta(dx: number, dy: number): void {
    if (this.phase === 'plane') {
      const sens = 0.0048 * this.sensitivity;
      if (this.planeState.view === 'cabin') {
        this.planeState.lookYawOffset = Math.max(-0.55, Math.min(0.55, this.planeState.lookYawOffset - dx * sens));
        this.planeState.lookPitchOffset = Math.max(-0.24, Math.min(0.22, this.planeState.lookPitchOffset - dy * sens));
      } else {
        this.planeState.lookYawOffset -= dx * sens;
        this.planeState.lookPitchOffset = Math.max(-0.72, Math.min(0.28, this.planeState.lookPitchOffset - dy * sens));
      }
      return;
    }
    if (this.phase !== 'playing' && this.phase !== 'dropping') return;
    const sens = (this.isAdsActive() ? 0.0030 : 0.0052) * this.sensitivity;
    this.playerYaw -= dx * sens;
    this.playerPitch = Math.max(-0.85, Math.min(0.65, this.playerPitch - dy * sens));
  }

  private requestPointerLockSafe(): void {
    try {
      const fn = this.renderer.domElement.requestPointerLock;
      if (fn) {
        const res = fn.call(this.renderer.domElement) as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Sandbox iframes may disallow pointer lock; drag-aim fallback handles smoothly
    }
  }

  private exitPointerLock(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // ignore
    }
  }

  private placeGlooWall(x: number, z: number, yaw: number): void {
    const y0 = groundHeightAt(x, z);
    const mesh = createGlooWallMesh();
    mesh.position.set(x, y0, z);
    mesh.rotation.y = yaw;
    this.worldGroup.add(mesh);

    // Axis-aligned collision approximation oriented close to facing direction
    const cos = Math.abs(Math.cos(yaw));
    const sin = Math.abs(Math.sin(yaw));
    const hx = (GLOO_WALL_WIDTH * 0.5) * cos + (GLOO_WALL_DEPTH * 0.5) * sin;
    const hz = (GLOO_WALL_WIDTH * 0.5) * sin + (GLOO_WALL_DEPTH * 0.5) * cos;

    const collider: BoxCollider = {
      id: `gloo_${Date.now()}_${Math.random()}`,
      cx: x,
      cz: z,
      hx,
      hz,
      minY: y0,
      maxY: y0 + GLOO_WALL_HEIGHT,
      kind: 'gloo',
      destructible: true,
      hp: GLOO_WALL_HP,
      maxHp: GLOO_WALL_HP,
    };
    this.glooEntities.push({ collider, mesh, yaw });
    this.spawnParticles(x, y0 + 1.2, z, 12, 0x7dd3fc, 5.5, 0.2, 8);
  }

  private allColliders(): BoxCollider[] {
    if (this.glooEntities.length === 0) return this.staticColliders;
    const out = this.staticColliders.slice();
    for (const g of this.glooEntities) {
      if ((g.collider.hp ?? 0) > 0) out.push(g.collider);
    }
    return out;
  }

  // ===== Event Handlers =====

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }

    if (this.phase === 'title' && (code === 'Enter' || code === 'Space')) {
      this.startMatch(false);
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing' || this.phase === 'dropping' || this.phase === 'plane' || this.phase === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.phase === 'plane') {
      if (code === 'Space' || code === 'KeyF') {
        this.triggerJumpFromPlane();
      }
      return;
    }

    if (this.phase !== 'playing' && this.phase !== 'dropping') return;

    this.keys.add(code);

    if (code === 'Space') this.triggerJump();
    else if (code === 'KeyR') this.triggerReload();
    else if (code === 'KeyG' || code === 'KeyQ') this.triggerGlooWall();
    else if (code === 'KeyF') this.triggerMedkit();
    else if (code === 'KeyE') this.triggerSkill();
    else if (code === 'KeyZ') this.toggleAds();
    else if (code === 'KeyV' || code === 'KeyB') this.triggerPickupWeapon();
    else if (code === 'Digit1') this.selectSlot(0);
    else if (code === 'Digit2') this.selectSlot(1);
    else if (code === 'Digit3') this.selectSlot(2);
    else if (code === 'Digit4') this.triggerMedkit();
    else if (code === 'KeyC') {
      this.toggleCrouch();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing' && this.phase !== 'dropping' && this.phase !== 'plane') return;
    if (this.pointerLocked) {
      this.rotateCameraByDelta(e.movementX, e.movementY);
    } else if (this.dragActive) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.rotateCameraByDelta(dx, dy);
    }
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (this.phase !== 'playing' && this.phase !== 'dropping' && this.phase !== 'plane') return;
    if (e.target !== this.renderer.domElement) return;
    this.sound.unlock();
    if (e.button === 0) {
      this.mouseDown = this.phase !== 'plane';
      this.dragActive = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (this.phase === 'playing') {
        this.lastShotBlocked = false;
        if (!this.pointerLocked) {
          this.requestPointerLockSafe();
        }
      }
    } else if (e.button === 2) {
      this.rightMouseDown = true;
      this.dragActive = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.mouseDown = false;
      this.lastShotBlocked = false;
    } else if (e.button === 2) {
      this.rightMouseDown = false;
    }
    if (!this.mouseDown && !this.rightMouseDown) {
      this.dragActive = false;
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.phase !== 'playing') return;
    const dir = e.deltaY > 0 ? 1 : -1;
    const next = (this.activeSlot + dir + this.weapons.length) % this.weapons.length;
    this.selectSlot(next);
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.mouseDown = false;
    this.rightMouseDown = false;
    this.dragActive = false;
  };

  private handleResize = (): void => {
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('wheel', this.handleWheel, { passive: true });
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.handleResize);
      this.resizeObserver.observe(this.container);
    }
  }

  public dispose(): void {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    this.resizeObserver?.disconnect();
    this.exitPointerLock();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  // ===== Simulation Loop =====

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.isDisposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private tick = (): void => {
    if (this.isDisposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsedTime += dt;

    // Visual effects tick in real dt even during hitstop
    this.updateParticles(dt);
    this.updateTracers(dt);
    this.updateMuzzleLight(dt);
    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.9);
    this.hitmarkerAlpha = Math.max(0, this.hitmarkerAlpha - dt * 3.8);
    this.damageIndicatorAlpha = Math.max(0, this.damageIndicatorAlpha - dt * 1.6);

    for (let i = this.damagePops.length - 1; i >= 0; i--) {
      this.damagePops[i].age += dt;
      this.damagePops[i].worldY += dt * 1.4;
      if (this.damagePops[i].age > 0.72) {
        this.damagePops.splice(i, 1);
      }
    }

    if (this.evoKillBanner) {
      this.evoKillBanner.timer -= dt;
      if (this.evoKillBanner.timer <= 0) {
        this.evoKillBanner = null;
      }
    }

    // Update unique Evo kill spectacles (per-weapon animations)
    for (let i = this.killVfxList.length - 1; i >= 0; i--) {
      const v = this.killVfxList[i];
      v.life -= dt;
      const t = 1 - Math.max(0, v.life / v.maxLife);
      v.update(t);
      if (v.life <= 0) {
        this.scene.remove(v.group);
        this.killVfxList.splice(i, 1);
      }
    }

    if (this.phase === 'title') {
      this.stepTitleTour(dt);
    } else if (this.phase === 'plane' || this.phase === 'dropping' || this.phase === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        this.stepSimulation(dt);
      }
    }

    // Animate Evo gun glow cores, wings, ice crystals, and Lv4 halo ring
    updateWeaponVfx(this.playerRig.gunMesh, this.elapsedTime);
    if (this.armoryGroup.visible && this.armoryWeaponMesh) {
      updateWeaponVfx(this.armoryWeaponMesh, this.elapsedTime);
    }

    this.animateWorldProps(dt);
    this.renderer.render(this.scene, this.camera);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.085) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private stepTitleTour(dt: number): void {
    const heroY = groundHeightAt(this.playerX, this.playerZ);

    // Interactive 3D Evo Weapon Lab Turntable when Armory drawer is open!
    if (this.armoryInspect && this.armoryGroup.visible && this.armoryWeaponMesh) {
      this.armoryYaw += dt * 0.42;
      this.armoryWeaponMesh.rotation.y = this.armoryYaw;
      this.armoryWeaponMesh.position.y = 1.04 + Math.sin(this.elapsedTime * 2.1) * 0.05;
      if (this.armoryPedestal) {
        this.armoryPedestal.rotation.y = -this.elapsedTime * 0.45;
      }

      // Camera looks from -Z toward +Z (+X = screen LEFT, -X = screen RIGHT)
      // Shifting lookAt slightly +X puts the gun cleanly RIGHT of the left Armory drawer!
      const camX = this.playerX + 0.45;
      const camZ = this.playerZ - 4.75;
      const camY = heroY + 1.68;
      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(this.playerX + 0.35, heroY + 0.98, this.playerZ);
      return;
    }

    // Free Fire-style 3D Hero Lobby Showcase around the player character!
    this.armoryGroup.visible = false;
    this.playerRig.group.visible = true;
    const sway = Math.sin(this.elapsedTime * 0.42) * 0.42;
    const camDist = 4.6;
    const camX = this.playerX + Math.sin(sway + 0.25) * camDist;
    const camZ = this.playerZ - Math.cos(sway + 0.25) * camDist;
    const camY = heroY + 1.58 + Math.sin(this.elapsedTime * 0.65) * 0.08;
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(this.playerX + 0.15, heroY + 1.12, this.playerZ);

    // Subtle idle breathing & weapon stance for the showcased hero
    this.playerRig.group.position.set(this.playerX, heroY, this.playerZ);
    this.playerRig.group.rotation.y = Math.sin(this.elapsedTime * 0.35) * 0.12;
    this.playerRig.bodyGroup.position.y = Math.sin(this.elapsedTime * 1.9) * 0.025;
    this.playerRig.leftLeg.rotation.x = 0.06;
    this.playerRig.rightLeg.rotation.x = -0.06;
    this.playerRig.rightArmGroup.rotation.x = 0.08;

    // Gentle motion for distant bots in background
    for (const bot of this.bots) {
      bot.stridePhase += dt * 2.0;
      bot.rig.leftLeg.rotation.x = Math.sin(bot.stridePhase) * 0.25;
      bot.rig.rightLeg.rotation.x = -Math.sin(bot.stridePhase) * 0.25;
    }
  }

  private stepSimulation(dt: number): void {
    this.survivalTime += dt;

    // Clash Squad round reset delay
    if (this.mode === 'clash' && this.clashRoundResetTimer > 0) {
      this.clashRoundResetTimer -= dt;
      this.updateGameplayCamera(dt);
      if (this.clashRoundResetTimer <= 0) {
        this.clashRound += 1;
        this.resetClashRound();
      }
      return;
    }

    // Clash Squad 10s safe-zone buy phase countdown
    if (this.mode === 'clash' && this.clashBuyTimer > 0) {
      this.clashBuyTimer -= dt;
      if (this.clashAllyBarrier) {
        (this.clashAllyBarrier.material as THREE.MeshBasicMaterial).opacity =
          0.2 + Math.sin(this.elapsedTime * 5.0) * 0.06;
      }
      if (this.clashEnemyBarrier) {
        (this.clashEnemyBarrier.material as THREE.MeshBasicMaterial).opacity =
          0.2 + Math.sin(this.elapsedTime * 5.0 + 1.5) * 0.06;
      }
      if (this.clashBuyTimer <= 0) {
        this.clashBuyTimer = 0;
        if (this.clashAllyBarrier) this.clashAllyBarrier.visible = false;
        if (this.clashEnemyBarrier) this.clashEnemyBarrier.visible = false;
        this.clashBanner = 'BẮT ĐẦU GIAO TRANH!';
        this.sound.playRoundGo();
        window.setTimeout(() => {
          if (this.clashBanner === 'BẮT ĐẦU GIAO TRANH!') {
            this.clashBanner = null;
            this.emitHud();
          }
        }, 1600);
        this.emitHud();
      }
    }

    // 1. Safe Zone progression (paused while Clash buy phase barriers are active)
    if (this.clashBuyTimer <= 0) {
      this.safeZone = stepSafeZone(this.safeZone, dt);
      this.syncSafeZoneVisuals();
    }

    // Spawn iconic Airdrop after 22s (survival only)
    if (this.mode === 'survival' && !this.airdropSpawned && this.survivalTime > 22) {
      this.spawnAirdrop();
    }

    // 1b. Update flying transport airplane (keeps crossing overhead even after jumping!)
    if (this.planeState.flying) {
      this.stepPlaneFlight(dt);
    }

    // 2. Player movement & actions
    if (this.phase === 'plane') {
      this.playerX = this.planeState.x;
      this.playerY = this.planeState.y;
      this.playerZ = this.planeState.z;
    } else if (this.phase === 'dropping') {
      this.stepParachuteDrop(dt);
    } else {
      this.stepPlayer(dt);
    }

    // 3. Loot hover & pickup in ALL game modes (Survival + Clash Squad!)
    this.stepLoot(dt);

    // 4. AI Bots (with crowd attack token pool)
    this.stepBots(dt);

    // 5. Storm damage to player
    if (this.phase === 'playing' && isOutsideSafeZone(this.playerX, this.playerZ, this.safeZone)) {
      this.playerHp = Math.max(0, this.playerHp - this.safeZone.damagePerSec * dt);
      this.stormPingTimer -= dt;
      if (this.stormPingTimer <= 0) {
        this.stormPingTimer = 1.4;
        this.sound.playZonePing();
      }
      if (this.playerHp <= 0) {
        if (this.mode === 'clash') {
          this.handleClashRoundEnd(false);
        } else {
          this.finishMatch(false);
        }
        return;
      }
    }

    // 6. Check victory / round condition
    if (this.mode === 'clash') {
      const enemyAlive = this.bots.filter((b) => b.alive && b.team === 'enemy').length;
      if (enemyAlive === 0 && this.playerHp > 0 && this.phase === 'playing') {
        this.handleClashRoundEnd(true);
        return;
      }
    } else {
      const aliveBots = this.bots.filter((b) => b.alive).length;
      this.rank = aliveBots + 1;
      if (aliveBots === 0 && this.playerHp > 0 && (this.phase === 'playing' || this.phase === 'dropping')) {
        this.finishMatch(true);
        return;
      }
    }

    // 7. Update damped third-person camera
    this.updateGameplayCamera(dt);
  }

  private handleClashRoundEnd(allyWon: boolean): void {
    if (allyWon) {
      this.clashAllyScore += 1;
      this.clashCash += 1500;
      this.clashBanner = 'THẮNG HIỆP! +$1500';
      this.sound.playVictory();
    } else {
      this.clashEnemyScore += 1;
      this.clashCash += 1100;
      this.clashBanner = 'THUA HIỆP! +$1100';
      this.sound.playDefeat();
    }

    if (this.clashAllyScore >= 3) {
      this.finishMatch(true);
      return;
    }
    if (this.clashEnemyScore >= 3) {
      this.finishMatch(false);
      return;
    }
    this.clashRoundResetTimer = 2.2;
    this.emitHud();
  }

  private stepPlaneFlight(dt: number): void {
    const ps = this.planeState;

    // Seated inside-cabin intro phase before swooping out to exterior plane over the island!
    if (ps.view === 'cabin') {
      ps.cabinTimer -= dt;
      if (this.planeCabinMesh) {
        this.planeCabinMesh.position.y = 185 + Math.sin(this.elapsedTime * 14) * 0.04;
        this.planeCabinMesh.rotation.z = Math.sin(this.elapsedTime * 2.1) * 0.018;
        const signalMat = this.planeCabinMesh.userData.signalMat as THREE.MeshBasicMaterial | undefined;
        if (signalMat) {
          signalMat.color.setHex(ps.cabinTimer <= 0.9 ? 0x22c55e : 0xef4444);
        }
        const seated = this.planeCabinMesh.userData.seatedFigures as THREE.Group[] | undefined;
        if (seated) {
          for (let i = 0; i < seated.length; i++) {
            seated[i].position.y = Math.sin(this.elapsedTime * 5.2 + i * 1.3) * 0.015;
          }
        }
      }
      if (ps.cabinTimer <= 0) {
        this.enterExteriorPlaneView();
      }
      return;
    }

    ps.elapsed += dt;
    if (ps.introTimer > 0) {
      ps.introTimer = Math.max(0, ps.introTimer - dt);
    }
    const t = ps.elapsed / ps.duration;
    ps.x = ps.startX + (ps.endX - ps.startX) * t;
    ps.z = ps.startZ + (ps.endZ - ps.startZ) * t;
    ps.y = 62 + Math.sin(this.elapsedTime * 0.9) * 0.55;

    if (this.planeMesh) {
      this.planeMesh.position.set(ps.x, ps.y, ps.z);
      this.planeMesh.rotation.set(
        Math.sin(this.elapsedTime * 0.7) * 0.015,
        ps.heading,
        Math.sin(this.elapsedTime * 0.55) * 0.028
      );
      const props = this.planeMesh.userData.props as THREE.Group[] | undefined;
      if (props) {
        for (let i = 0; i < props.length; i++) {
          props[i].rotation.z += dt * 34;
        }
      }
      const beacon = this.planeMesh.userData.beacon as THREE.Mesh | undefined;
      if (beacon) {
        beacon.visible = Math.floor(this.elapsedTime * 3.2) % 2 === 0;
      }
    }

    // Eject bots whose staggered dropDelay has arrived!
    for (const bot of this.bots) {
      if (bot.alive && bot.airState === 'in_plane' && ps.elapsed >= bot.dropDelay) {
        bot.airState = 'dropping';
        const jitterX = (Math.random() - 0.5) * 3.5;
        const jitterZ = (Math.random() - 0.5) * 3.5;
        bot.x = Math.max(-52, Math.min(52, ps.x + jitterX));
        bot.z = Math.max(-52, Math.min(52, ps.z + jitterZ));
        bot.y = ps.y - 3.5;
        bot.rig.group.visible = true;
        bot.rig.group.position.set(bot.x, bot.y, bot.z);
        bot.rig.parachuteGroup.visible = true;
        bot.rig.gunMesh.visible = false;
        bot.rig.leftArm.rotation.set(2.55, 0, -0.36);
        bot.rig.rightArmGroup.rotation.set(2.55, 0, 0.36);
      }
    }

    // Auto-eject player when plane finishes crossing the island
    if (this.phase === 'plane' && t >= 0.88) {
      this.triggerJumpFromPlane();
    }

    // Hide plane once it flies far off-island
    if (t >= 1.35) {
      ps.flying = false;
      if (this.planeMesh) this.planeMesh.visible = false;
    }
  }

  private stepParachuteDrop(dt: number): void {
    let moveFwd = 0;
    let moveRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveFwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveFwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;
    moveRight += this.mobileInput.moveX;
    moveFwd -= this.mobileInput.moveY;

    const dive = this.keys.has('Space');
    const descentRate = dive ? 22 : 12.5;
    const glideSpeed = 16;

    const fwdX = -Math.sin(this.playerYaw);
    const fwdZ = -Math.cos(this.playerYaw);
    const rightX = Math.cos(this.playerYaw);
    const rightZ = -Math.sin(this.playerYaw);

    this.playerX += (fwdX * moveFwd + rightX * moveRight) * glideSpeed * dt;
    this.playerZ += (fwdZ * moveFwd + rightZ * moveRight) * glideSpeed * dt;
    const dist = Math.hypot(this.playerX, this.playerZ);
    if (dist > PLAYABLE_RADIUS - 8) {
      const s = (PLAYABLE_RADIUS - 8) / dist;
      this.playerX *= s;
      this.playerZ *= s;
    }

    this.playerY -= descentRate * dt;
    const groundY = groundHeightAt(this.playerX, this.playerZ);
    if (this.playerY <= groundY) {
      this.playerY = groundY;
      this.grounded = true;
      this.playerRig.parachuteGroup.visible = false;
      this.playerRig.gunMesh.visible = true;
      this.playerRig.leftArm.rotation.set(0.72, 0, -0.22);
      this.playerRig.rightArmGroup.rotation.set(this.playerPitch * 0.7, 0, 0);
      this.playerPitch = -0.05;
      this.spawnParticles(this.playerX, groundY + 0.2, this.playerZ, 10, 0xd6c7a9, 3.6, 0.22, 6);
      this.setPhase('playing');
      this.emitHud();
    } else {
      // Keep hands empty and gripping parachute canopy lines while dropping
      this.playerRig.gunMesh.visible = false;
      this.playerRig.leftArm.rotation.set(2.55 + moveFwd * 0.14, 0, -0.36 - moveRight * 0.1);
      this.playerRig.rightArmGroup.rotation.set(2.55 + moveFwd * 0.14, 0, 0.36 - moveRight * 0.1);
    }

    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.playerRig.bodyGroup.rotation.x = moveFwd * 0.24;
    this.playerRig.bodyGroup.rotation.z = -moveRight * 0.22;
  }

  private stepPlayer(dt: number): void {
    const activeChar = getCharacterById(this.selectedCharacterId);
    this.skillState = stepSkillState(this.skillState, activeChar, dt);
    const skillMods = getActiveModifiers(this.skillState, activeChar);

    // Skill aura ring & continuous heal/trail particles
    if (this.playerRig.auraRing) {
      const active = this.skillState.phase === 'active';
      this.playerRig.auraRing.visible = active;
      if (active) {
        const pulse = 1 + Math.sin(this.elapsedTime * 7.5) * 0.12;
        this.playerRig.auraRing.scale.set(pulse, pulse, 1);
      }
    }
    if (skillMods.healPerSec > 0 && this.playerHp > 0 && this.playerHp < PLAYER_MAX_HP) {
      this.playerHp = Math.min(PLAYER_MAX_HP, this.playerHp + skillMods.healPerSec * dt);
    }
    if (this.skillState.phase === 'active') {
      this.skillParticleAccum += dt;
      if (this.skillParticleAccum >= 0.16) {
        this.skillParticleAccum = 0;
        this.spawnParticles(this.playerX, this.playerY + 0.65, this.playerZ, 2, activeChar.auraHex, 2.2, 0.12, -2);
      }
    }

    // Passive EP -> HP conversion
    const conv = convertEpToHp(this.playerHp, this.playerEp, dt, PLAYER_MAX_HP);
    this.playerHp = conv.hp;
    this.playerEp = conv.ep;

    // Input direction
    let moveFwd = 0;
    let moveRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveFwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveFwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;
    moveRight += this.mobileInput.moveX;
    moveFwd -= this.mobileInput.moveY;

    const inputLen = Math.hypot(moveFwd, moveRight);
    if (inputLen > 1) {
      moveFwd /= inputLen;
      moveRight /= inputLen;
    }

    if ((this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && inputLen > 0.2) {
      this.crouchToggled = false;
    }
    const isCrouch = this.crouchToggled;
    const isSprint = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && inputLen > 0.1 && !isCrouch && !this.isAdsActive() && !this.healing;
    const weapon = WEAPONS[this.weapons[this.activeSlot].id];

    let speed = isCrouch ? CROUCH_SPEED : isSprint ? SPRINT_SPEED : WALK_SPEED;
    speed *= weapon.moveSpeedMult * skillMods.speedMult;
    if (this.healing) speed *= 0.42;
    if (this.isAdsActive()) speed *= 0.72;

    const fwdX = -Math.sin(this.playerYaw);
    const fwdZ = -Math.cos(this.playerYaw);
    const rightX = Math.cos(this.playerYaw);
    const rightZ = -Math.sin(this.playerYaw);

    const targetVx = (fwdX * moveFwd + rightX * moveRight) * speed;
    const targetVz = (fwdZ * moveFwd + rightZ * moveRight) * speed;
    const accel = 1 - Math.exp(-15 * dt);
    this.playerVx += (targetVx - this.playerVx) * accel;
    this.playerVz += (targetVz - this.playerVz) * accel;

    this.playerX += this.playerVx * dt;
    this.playerZ += this.playerVz * dt;

    // Island shoreline boundary clamp
    const radial = Math.hypot(this.playerX, this.playerZ);
    if (radial > PLAYABLE_RADIUS) {
      const s = PLAYABLE_RADIUS / radial;
      this.playerX *= s;
      this.playerZ *= s;
    }

    // Clash Squad 10s safe-zone confinement clamp
    if (this.mode === 'clash' && this.clashBuyTimer > 0) {
      const dx = this.playerX - 0;
      const dz = this.playerZ - 19.5;
      const d = Math.hypot(dx, dz);
      if (d > 8.6) {
        const s = 8.6 / d;
        this.playerX = dx * s;
        this.playerZ = 19.5 + dz * s;
      }
    }

    // Resolve horizontal collisions vs buildings/crates/gloo walls
    const colliders = this.allColliders();
    const resolved = resolveCircleVsAabbs(this.playerX, this.playerZ, this.playerY, PLAYER_RADIUS, PLAYER_HEIGHT, colliders);
    this.playerX = resolved.x;
    this.playerZ = resolved.z;

    // Vertical physics with Coyote Time & Jump Buffer
    if (this.grounded) {
      this.coyoteTimer = 0.12;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.playerVy = JUMP_VELOCITY;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
    }

    const groundY = groundHeightAt(this.playerX, this.playerZ);
    this.playerVy -= GRAVITY * dt;
    this.playerY += this.playerVy * dt;
    if (this.playerY <= groundY) {
      this.playerY = groundY;
      this.playerVy = 0;
      this.grounded = true;
    }

    // Reload timer
    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const slot = this.weapons[this.activeSlot];
        const maxMag = this.getPlayerMagSize(slot.id);
        const needed = maxMag - slot.ammo;
        const take = Math.min(needed, slot.reserve);
        slot.ammo += take;
        slot.reserve -= take;
        this.reloading = false;
        this.emitHud();
      }
    }

    // Medkit channel timer
    if (this.healing) {
      this.healTimer -= dt;
      if (this.healTimer <= 0) {
        this.healing = false;
        if (this.medkitCount > 0) {
          this.medkitCount -= 1;
          this.playerHp = Math.min(PLAYER_MAX_HP, this.playerHp + MEDKIT_HEAL_AMOUNT);
          this.spawnParticles(this.playerX, this.playerY + 1.0, this.playerZ, 12, 0x22c55e, 3.2, 0.16, -2);
        }
        this.emitHud();
      }
    }

    // Firing + Moderate Free Fire-style soft aim-assist while actively shooting (blocked during Clash buy phase)
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    const wantsFire = (this.mouseDown || this.mobileInput.firing) && this.clashBuyTimer <= 0;
    if (wantsFire && !this.reloading && !this.healing) {
      this.applySoftAimAssist(dt, colliders, weapon.range);
    }
    if (wantsFire && !this.reloading && !this.healing && this.fireCooldown <= 0) {
      if (weapon.auto || !this.lastShotBlocked) {
        this.firePlayerWeapon();
        if (!weapon.auto) this.lastShotBlocked = true;
      }
    }

    // Recover recoil smoothly
    this.recoilPitch *= Math.exp(-12 * dt);

    // Hit flash reset on player
    if (this.playerFlashTimer > 0) {
      this.playerFlashTimer -= dt;
      this.applyFlash(this.playerRig, this.playerFlashTimer > 0);
    }

    // Animate player rig (distance-synced stride + crouch knee pose)
    const moveSpeed = Math.hypot(this.playerVx, this.playerVz);
    this.playerStride += moveSpeed * dt * 1.65;
    const legSwing = Math.sin(this.playerStride) * Math.min(0.65, moveSpeed * 0.065);
    this.playerRig.leftLeg.rotation.x = isCrouch ? -0.52 + legSwing * 0.45 : legSwing;
    this.playerRig.rightLeg.rotation.x = isCrouch ? -0.52 - legSwing * 0.45 : -legSwing;
    this.playerRig.bodyGroup.position.y = isCrouch ? -0.44 : Math.abs(Math.sin(this.playerStride)) * (moveSpeed > 0.5 ? 0.055 : 0);
    this.playerRig.bodyGroup.rotation.set(isCrouch ? 0.14 : 0, 0, 0);
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.playerRig.rightArmGroup.rotation.x = this.playerPitch * 0.7;
  }

  /**
   * Moderate Free Fire-style soft aim-assist active ONLY while firing.
   * Gently magnetizes toward the nearest visible enemy chest inside a fair cone (~12° hip / ~8.5° ADS).
   */
  private applySoftAimAssist(dt: number, colliders: BoxCollider[], maxRange: number): void {
    const isAds = this.isAdsActive();
    const maxCone = isAds ? 0.15 : 0.21;
    const origin = { x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z };

    let bestScore = maxCone;
    let bestYawDelta = 0;
    let bestPitchDelta = 0;
    let found = false;

    for (const bot of this.bots) {
      if (!bot.alive || bot.team === 'ally' || bot.airState === 'in_plane') continue;
      const dx = bot.x - this.playerX;
      const dz = bot.z - this.playerZ;
      const horiz = Math.hypot(dx, dz);
      if (horiz < 1.2 || horiz > maxRange) continue;

      const targetY = bot.y + 1.18; // chest height (moderate — preserves drag-headshot skill!)
      const desiredYaw = Math.atan2(-dx, -dz);
      const desiredPitch = Math.atan2(targetY - (this.playerY + 1.55), horiz);
      const dYaw = angleDiff(this.playerYaw, desiredYaw);
      const dPitch = desiredPitch - this.playerPitch;
      const ang = Math.hypot(dYaw, dPitch);
      if (ang >= bestScore) continue;

      // Ensure clear line-of-sight (never lock through buildings/gloo walls)
      const rayDir = {
        x: (bot.x - origin.x),
        y: (targetY - origin.y),
        z: (bot.z - origin.z),
      };
      const rLen = Math.hypot(rayDir.x, rayDir.y, rayDir.z) || 1;
      rayDir.x /= rLen;
      rayDir.y /= rLen;
      rayDir.z /= rLen;
      let blocked = false;
      for (const box of colliders) {
        const hit = rayIntersectAabb(origin, rayDir, box, rLen - 0.55);
        if (hit !== null) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      bestScore = ang;
      bestYawDelta = dYaw;
      bestPitchDelta = dPitch;
      found = true;
    }

    if (!found) return;
    // Smooth capped pull rate ("hỗ trợ aim vừa phải", never jerky or instant-snap)
    const pullFactor = Math.min(1, 5.4 * dt);
    const maxStep = 0.026;
    const stepYaw = Math.max(-maxStep, Math.min(maxStep, bestYawDelta * pullFactor));
    const stepPitch = Math.max(-maxStep * 0.7, Math.min(maxStep * 0.7, bestPitchDelta * pullFactor * 0.85));
    this.playerYaw += stepYaw;
    this.playerPitch = Math.max(-0.85, Math.min(0.65, this.playerPitch + stepPitch));
  }

  private firePlayerWeapon(): void {
    const slot = this.weapons[this.activeSlot];
    const spec = WEAPONS[slot.id];
    const skinDef = getEquippedSkinDef(this.profile, slot.id);
    const skinLevel = this.profile.skinLevels[slot.id] ?? 1;
    const skinSpec = getSkinLevelSpec(slot.id, skinLevel);

    if (slot.ammo <= 0) {
      this.triggerReload();
      return;
    }

    slot.ammo -= 1;
    this.fireCooldown = 1 / (spec.fireRate * skinSpec.fireRateMult);
    this.recoilPitch = Math.min(0.14, this.recoilPitch + spec.recoilKick);
    this.cameraTrauma = Math.min(1, this.cameraTrauma + (spec.id === 'awm' || spec.id === 'm1887' ? 0.42 : 0.16));
    this.sound.playShot(spec.id, 1);

    // Muzzle world position for tracer & light
    this.playerRig.muzzlePoint.getWorldPosition(_v1);
    this.muzzleLight.position.copy(_v1);
    this.muzzleLight.intensity = 3.2;
    this.muzzleLightTimer = 0.05;

    // Camera center ray
    this.camera.getWorldDirection(_camDir).normalize();
    const origin = { x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z };
    const colliders = this.allColliders();

    const activeChar = getCharacterById(this.selectedCharacterId);
    const skillMods = getActiveModifiers(this.skillState, activeChar);
    const spreadAngle = (this.isAdsActive() ? spec.adsSpread : spec.spread) * skillMods.spreadMult;
    const tracerHex = skinLevel >= 2 ? skinDef.tracerColor : spec.tracerColor;
    let bestHitEnemy = false;
    let anyHeadshot = false;
    let anyKill = false;

    for (let p = 0; p < spec.pellets; p++) {
      const sx = (Math.random() - 0.5) * 2 * spreadAngle;
      const sy = (Math.random() - 0.5) * 2 * spreadAngle;
      _v2.copy(_camDir);
      _v2.x += sx;
      _v2.y += sy;
      _v2.normalize();

      const dir = { x: _v2.x, y: _v2.y, z: _v2.z };
      let nearestT = spec.range;
      let hitBot: BotEntity | null = null;
      let isHead = false;
      let hitGloo: GlooEntity | null = null;

      // Test static & gloo colliders
      for (const box of colliders) {
        const t = rayIntersectAabb(origin, dir, box, nearestT);
        if (t !== null && t < nearestT) {
          nearestT = t;
          hitBot = null;
          hitGloo = box.kind === 'gloo' ? this.glooEntities.find((g) => g.collider.id === box.id) ?? null : null;
        }
      }

      // Test enemy bots (skip teammates in Clash Squad and bots still inside the plane!)
      for (const bot of this.bots) {
        if (!bot.alive || bot.team === 'ally' || bot.airState === 'in_plane') continue;
        // Head sphere
        const th = rayIntersectSphere(origin, dir, { x: bot.x, y: bot.y + 1.66, z: bot.z }, 0.36, nearestT);
        if (th !== null && th < nearestT) {
          nearestT = th;
          hitBot = bot;
          isHead = true;
          hitGloo = null;
        } else {
          // Body upper
          const tb = rayIntersectSphere(origin, dir, { x: bot.x, y: bot.y + 1.05, z: bot.z }, 0.52, nearestT);
          if (tb !== null && tb < nearestT) {
            nearestT = tb;
            hitBot = bot;
            isHead = false;
            hitGloo = null;
          }
        }
      }

      const endX = origin.x + dir.x * nearestT;
      const endY = origin.y + dir.y * nearestT;
      const endZ = origin.z + dir.z * nearestT;
      _v3.set(endX, endY, endZ);
      this.spawnTracer(_v1, _v3, tracerHex);

      if (hitBot) {
        const dist = Math.hypot(hitBot.x - this.playerX, hitBot.z - this.playerZ);
        const penMult = hitBot.armor > 0 ? 1 + skinSpec.armorPen : 1;
        const botChar = getCharacterById(hitBot.characterId);
        const botSkillMods = getActiveModifiers(hitBot.skillState, botChar);
        const raw = Math.max(
          1,
          Math.round(
            calculateWeaponDamage(
              spec.id,
              dist,
              isHead,
              skillMods.weaponDamageMult * skinSpec.damageMult * penMult
            ) * botSkillMods.damageTakenMult
          )
        );
        const res = applyDamageWithArmor(hitBot.hp, hitBot.armor, hitBot.armorLevel, raw, isHead);
        hitBot.hp = res.newHp;
        hitBot.armor = res.newArmor;
        hitBot.armorLevel = res.newArmorLevel;
        hitBot.flashTimer = 0.08;
        hitBot.lastAttackerId = -1;
        this.damageDealt += res.hpDamage;
        bestHitEnemy = true;
        if (isHead) anyHeadshot = true;

        // Lv3+ Evo Hit Effect burst using skin's signature energy color
        const hitColor = skinSpec.hitEffect ? skinDef.emissiveHex : isHead ? 0xfacc15 : 0xef4444;
        this.spawnParticles(
          endX,
          endY,
          endZ,
          skinSpec.hitEffect ? 16 : isHead ? 12 : 7,
          hitColor,
          skinSpec.hitEffect ? 6.0 : 5.2,
          skinSpec.hitEffect ? 0.16 : 0.14,
          skinSpec.hitEffect ? 4 : 14
        );
        this.damagePops.push({
          id: this.popIdCounter++,
          amount: res.hpDamage,
          worldX: hitBot.x + (Math.random() - 0.5) * 0.4,
          worldY: hitBot.y + (isHead ? 2.1 : 1.55),
          worldZ: hitBot.z + (Math.random() - 0.5) * 0.4,
          isHeadshot: isHead,
          isKill: res.killed,
          age: 0,
        });

        if (hitBot.rig.hpBarGroup && hitBot.rig.hpBarFill) {
          hitBot.rig.hpBarGroup.visible = true;
          const pct = Math.max(0.02, hitBot.hp / hitBot.maxHp);
          hitBot.rig.hpBarFill.scale.x = pct;
          hitBot.rig.hpBarFill.position.x = -(1 - pct) * 0.43;
        }

        if (res.killed) {
          anyKill = true;
          if (skinSpec.killEffect || skinLevel >= 3) {
            this.spawnEvoKillEffect(
              spec.id,
              hitBot.x,
              hitBot.y,
              hitBot.z,
              skinDef.emissiveHex,
              skinDef.accentHex,
              skinLevel >= 4 ? 1.15 : 0.72
            );
          }
          if (skinSpec.killBanner) {
            this.evoKillBanner = {
              title: skinDef.killBannerText,
              weaponId: spec.id,
              weaponName: skinDef.name,
              victim: hitBot.name,
              accent: skinDef.uiAccent,
              level: skinLevel,
              timer: 2.8,
            };
          }
          this.eliminateBot(
            hitBot,
            'Bạn',
            skinLevel >= 3 ? skinDef.shortTitle : spec.name,
            isHead,
            true,
            skinLevel >= 3 ? skinDef.name : undefined,
            skinLevel >= 3 ? skinDef.uiAccent : undefined
          );
        }
      } else if (hitGloo) {
        hitGloo.collider.hp = Math.max(0, (hitGloo.collider.hp ?? GLOO_WALL_HP) - spec.damage);
        this.spawnParticles(endX, endY, endZ, 6, 0x7dd3fc, 4.2, 0.14, 12);
        if (hitGloo.collider.hp <= 0) {
          this.destroyGlooWall(hitGloo);
        }
      } else {
        this.spawnParticles(endX, endY, endZ, 4, 0xd6c7a9, 3.2, 0.1, 14);
      }
    }

    if (bestHitEnemy) {
      this.hitmarkerAlpha = 1;
      this.hitmarkerType = anyKill ? 'kill' : anyHeadshot ? 'headshot' : 'normal';
      this.sound.playHit(anyHeadshot, anyKill);
      if (anyKill || anyHeadshot) {
        this.hitstopTimer = anyKill ? 0.048 : 0.028;
      }
    }

    if (slot.ammo <= 0 && slot.reserve > 0) {
      this.triggerReload();
    }
    this.emitHud();
  }

  private destroyGlooWall(entity: GlooEntity): void {
    this.worldGroup.remove(entity.mesh);
    this.spawnParticles(entity.collider.cx, entity.collider.minY + 1.2, entity.collider.cz, 18, 0x7dd3fc, 6.2, 0.22, 12);
    const idx = this.glooEntities.indexOf(entity);
    if (idx >= 0) this.glooEntities.splice(idx, 1);
  }

  private spawnEvoKillEffect(
    weaponId: WeaponId,
    x: number,
    y: number,
    z: number,
    emissiveHex: number,
    accentHex: number,
    scale = 1
  ): void {
    const vfx = createEvoKillVfx(weaponId, emissiveHex, accentHex, scale);
    vfx.group.position.set(x, y, z);
    this.scene.add(vfx.group);
    this.killVfxList.push(vfx);
    this.spawnParticles(x, y + 1.2, z, Math.round(24 * scale), emissiveHex, 7.2, 0.2, -3.5);
    this.spawnParticles(x, y + 1.0, z, Math.round(14 * scale), accentHex, 5.6, 0.16, -2.5);
  }

  private eliminateBot(
    bot: BotEntity,
    killerName: string,
    weaponName: string,
    isHeadshot: boolean,
    byPlayer: boolean,
    skinName?: string,
    skinAccent?: string
  ): void {
    bot.alive = false;
    bot.koTimer = 0.55;
    if (bot.laserLine) bot.laserLine.visible = false;
    if (bot.rig.hpBarGroup) bot.rig.hpBarGroup.visible = false;
    this.applyFlash(bot.rig, false);

    if (byPlayer) {
      this.kills += 1;
      if (isHeadshot) this.headshots += 1;
      if (this.mode === 'clash') this.clashCash += 250;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.35);
    }

    this.killFeed.unshift({
      id: this.feedIdCounter++,
      killer: killerName,
      victim: bot.name,
      weapon: weaponName,
      isHeadshot,
      isPlayerInvolved: byPlayer,
      skinName,
      skinAccent,
      timestamp: this.elapsedTime,
    });
    if (this.killFeed.length > 4) this.killFeed.pop();

    // Drop the defeated enemy's weapon (retaining their skin level if they had one!)
    const weaponDrop: LootDef = {
      id: `wdrop_${bot.id}_${Date.now()}`,
      kind: 'weapon',
      weaponId: bot.weaponId,
      skinLevel: bot.skinLevel,
      amount: WEAPONS[bot.weaponId].magSize,
      x: bot.x - 0.55,
      z: bot.z + 0.35,
      collected: false,
    };
    this.lootItems.push(weaponDrop);
    const wm = createLootMesh('weapon', bot.weaponId);
    wm.position.set(weaponDrop.x, groundHeightAt(weaponDrop.x, weaponDrop.z), weaponDrop.z);
    this.lootMeshes.set(weaponDrop.id, wm);
    this.worldGroup.add(wm);

    // Drop consumable pack (medkit, gloo, or the bot's ballistic armor vest!)
    const roll = Math.random();
    const dropArmorLv = Math.max(1, Math.min(3, bot.armorLevel || 1));
    const dropLoot: LootDef =
      roll < 0.36
        ? {
            id: `drop_${bot.id}_${Date.now()}`,
            kind: 'armor',
            armorLevel: dropArmorLv,
            amount: ARMOR_LEVELS[dropArmorLv].maxDurability,
            x: bot.x + 0.55,
            z: bot.z - 0.25,
            collected: false,
          }
        : {
            id: `drop_${bot.id}_${Date.now()}`,
            kind: roll < 0.7 ? 'gloo' : 'medkit',
            amount: 1,
            x: bot.x + 0.55,
            z: bot.z - 0.25,
            collected: false,
          };
    this.lootItems.push(dropLoot);
    const lm = createLootMesh(dropLoot.kind, undefined, dropLoot.armorLevel);
    lm.position.set(dropLoot.x, groundHeightAt(dropLoot.x, dropLoot.z), dropLoot.z);
    this.lootMeshes.set(dropLoot.id, lm);
    this.worldGroup.add(lm);
  }

  private spawnAirdrop(): void {
    this.airdropSpawned = true;
    const ax = this.safeZone.targetX + (Math.random() - 0.5) * 10;
    const az = this.safeZone.targetZ + (Math.random() - 0.5) * 10;
    this.airdropPos = { x: ax, z: az };
    const crate = createAirdropCrate();
    crate.position.set(ax, groundHeightAt(ax, az), az);
    this.airdropMesh = crate;
    this.worldGroup.add(crate);

    // Put golden AWM + Lv3 armor right next to the airdrop
    const awmDrop: LootDef = {
      id: 'airdrop_awm',
      kind: 'weapon',
      weaponId: 'awm',
      amount: 10,
      x: ax + 1.8,
      z: az + 1.2,
      collected: false,
      isAirdrop: true,
    };
    this.lootItems.push(awmDrop);
    const mesh = createLootMesh('weapon', 'awm');
    mesh.position.set(awmDrop.x, groundHeightAt(awmDrop.x, awmDrop.z), awmDrop.z);
    this.lootMeshes.set(awmDrop.id, mesh);
    this.worldGroup.add(mesh);

    const lv3Drop: LootDef = {
      id: 'airdrop_armor3',
      kind: 'armor',
      armorLevel: 3,
      amount: ARMOR_LEVELS[3].maxDurability,
      x: ax - 1.6,
      z: az + 1.1,
      collected: false,
      isAirdrop: true,
    };
    this.lootItems.push(lv3Drop);
    const armorMesh = createLootMesh('armor', undefined, 3);
    armorMesh.position.set(lv3Drop.x, groundHeightAt(lv3Drop.x, lv3Drop.z), lv3Drop.z);
    this.lootMeshes.set(lv3Drop.id, armorMesh);
    this.worldGroup.add(armorMesh);
  }

  public triggerPickupWeapon(): boolean {
    if (this.phase !== 'playing' || !this.nearbyWeaponDropRef) return false;
    const item = this.nearbyWeaponDropRef;
    if (item.collected || item.kind !== 'weapon' || !item.weaponId) return false;

    const newWid = item.weaponId;
    const existingIdx = this.weapons.findIndex((w) => w.id === newWid);
    if (existingIdx >= 0) {
      // Already own this gun -> refill ammo reserve & equip it
      this.weapons[existingIdx].reserve += WEAPONS[newWid].magSize * 2;
      this.activeSlot = existingIdx;
      this.swapRigWeapon(this.playerRig, newWid, true);
    } else if (this.weapons.length < 3) {
      // Open slot -> pick up & equip
      this.weapons.push({
        id: newWid,
        ammo: this.getPlayerMagSize(newWid),
        reserve: WEAPONS[newWid].magSize * 3,
      });
      this.activeSlot = this.weapons.length - 1;
      this.swapRigWeapon(this.playerRig, newWid, true);
    } else {
      // All 3 slots full -> swap active gun and drop old gun onto the ground!
      const oldSlot = this.weapons[this.activeSlot];
      const oldDrop: LootDef = {
        id: `swap_${oldSlot.id}_${Date.now()}`,
        kind: 'weapon',
        weaponId: oldSlot.id,
        amount: oldSlot.ammo,
        x: this.playerX + Math.sin(this.playerYaw) * 0.8,
        z: this.playerZ + Math.cos(this.playerYaw) * 0.8,
        collected: false,
      };
      this.lootItems.push(oldDrop);
      const oldMesh = createLootMesh('weapon', oldSlot.id);
      oldMesh.position.set(oldDrop.x, groundHeightAt(oldDrop.x, oldDrop.z), oldDrop.z);
      this.lootMeshes.set(oldDrop.id, oldMesh);
      this.worldGroup.add(oldMesh);

      this.weapons[this.activeSlot] = {
        id: newWid,
        ammo: this.getPlayerMagSize(newWid),
        reserve: WEAPONS[newWid].magSize * 3,
      };
      this.swapRigWeapon(this.playerRig, newWid, true);
    }

    item.collected = true;
    const mesh = this.lootMeshes.get(item.id);
    if (mesh) {
      this.worldGroup.remove(mesh);
      this.lootMeshes.delete(item.id);
    }
    this.nearbyWeaponDrop = null;
    this.nearbyWeaponDropRef = null;
    this.sound.playPickup();
    this.spawnParticles(this.playerX, this.playerY + 0.9, this.playerZ, 12, 0xfde047, 3.8, 0.14, 2);
    this.emitHud();
    return true;
  }

  private stepLoot(dt: number): void {
    this.nearbyLootLabel = null;
    this.nearbyWeaponDrop = null;
    this.nearbyWeaponDropRef = null;
    let closestWeaponDist = 3.9;

    for (const item of this.lootItems) {
      if (item.collected) continue;
      const mesh = this.lootMeshes.get(item.id);
      if (mesh) {
        const floatItem = mesh.userData.floatItem as THREE.Group | undefined;
        if (floatItem) {
          floatItem.rotation.y += dt * 1.8;
          floatItem.position.y = 0.65 + Math.sin(this.elapsedTime * 3.2 + item.x) * 0.1;
        }
      }

      if (this.phase !== 'playing') continue;
      const d = Math.hypot(this.playerX - item.x, this.playerZ - item.z);

      // Weapons require manual Pickup/Swap [V] so players intentionally pick up & swap enemy guns!
      if (item.kind === 'weapon' && item.weaponId) {
        if (d < closestWeaponDist) {
          closestWeaponDist = d;
          this.nearbyWeaponDropRef = item;
          const existing = this.weapons.find((w) => w.id === item.weaponId);
          const action: 'pickup' | 'swap' | 'ammo' = existing
            ? 'ammo'
            : this.weapons.length < 3
              ? 'pickup'
              : 'swap';
          this.nearbyWeaponDrop = {
            id: item.id,
            weaponId: item.weaponId,
            name: WEAPONS[item.weaponId].name,
            action,
            replaceName: action === 'swap' ? WEAPONS[this.weapons[this.activeSlot].id].name : undefined,
          };
          this.nearbyLootLabel = WEAPONS[item.weaponId].name;
        }
        continue;
      }

      // Auto-collect consumables & ammo
      if (d < 2.25) {
        const picked = this.collectLoot(item);
        if (picked) {
          item.collected = true;
          if (mesh) {
            this.worldGroup.remove(mesh);
            this.lootMeshes.delete(item.id);
          }
          this.sound.playPickup();
          this.emitHud();
        }
      } else if (d < 4.5 && !this.nearbyLootLabel) {
        this.nearbyLootLabel =
          item.kind === 'medkit'
            ? 'Túi cứu thương'
            : item.kind === 'gloo'
              ? 'Bom keo'
              : item.kind === 'armor'
                ? `Giáp Lv${item.armorLevel ?? 2} (-${Math.round(getArmorReduction(item.armorLevel ?? 2) * 100)}%)`
                : item.kind === 'mushroom'
                  ? 'Nấm EP'
                  : 'Đạn dược';
      }
    }
  }

  private collectLoot(item: LootDef): boolean {
    if (item.kind === 'weapon' && item.weaponId) {
      const existing = this.weapons.find((w) => w.id === item.weaponId);
      if (existing) {
        existing.reserve += WEAPONS[item.weaponId].magSize * 2;
        return true;
      }
      if (this.weapons.length < 3) {
        this.weapons.push({
          id: item.weaponId,
          ammo: WEAPONS[item.weaponId].magSize,
          reserve: WEAPONS[item.weaponId].magSize * 3,
        });
      } else {
        // Replace active slot (keep player upgraded!)
        this.weapons[this.activeSlot] = {
          id: item.weaponId,
          ammo: WEAPONS[item.weaponId].magSize,
          reserve: WEAPONS[item.weaponId].magSize * 3,
        };
        this.swapRigWeapon(this.playerRig, item.weaponId, true);
      }
      return true;
    }
    if (item.kind === 'ammo') {
      for (const w of this.weapons) {
        w.reserve += Math.round(WEAPONS[w.id].magSize * 1.2);
      }
      return true;
    }
    if (item.kind === 'medkit') {
      if (this.medkitCount >= MAX_MEDKITS) return false;
      this.medkitCount = Math.min(MAX_MEDKITS, this.medkitCount + item.amount);
      return true;
    }
    if (item.kind === 'gloo') {
      if (this.glooCount >= MAX_GLOO_WALLS) return false;
      this.glooCount = Math.min(MAX_GLOO_WALLS, this.glooCount + item.amount);
      return true;
    }
    if (item.kind === 'armor') {
      const lv = Math.max(1, Math.min(3, item.armorLevel ?? 2));
      const dur = ARMOR_LEVELS[lv].maxDurability;
      if (lv > this.playerArmorLevel || this.playerArmor < Math.min(100, item.amount || dur)) {
        if (lv >= this.playerArmorLevel) {
          this.playerArmorLevel = lv;
          this.playerArmor = Math.min(100, Math.max(this.playerArmor, item.amount || dur));
        } else {
          // Repair current higher-level armor partially when picking lower vest
          this.playerArmor = Math.min(100, Math.max(this.playerArmor, item.amount || dur));
        }
        return true;
      }
      return false;
    }
    if (item.kind === 'mushroom') {
      if (this.playerEp >= PLAYER_MAX_EP) return false;
      this.playerEp = Math.min(PLAYER_MAX_EP, this.playerEp + item.amount);
      return true;
    }
    return false;
  }

  private stepBots(dt: number): void {
    const tuning = DIFFICULTY_TUNING[this.difficulty];
    const colliders = this.allColliders();
    let activePlayerAttackers = 0;

    for (const bot of this.bots) {
      if (!bot.alive) {
        if (bot.koTimer > 0) {
          bot.koTimer -= dt;
          const progress = 1 - Math.max(0, bot.koTimer / 0.55);
          bot.rig.bodyGroup.rotation.x = progress * (Math.PI / 2);
          bot.rig.bodyGroup.position.y = -progress * 0.2;
          if (bot.koTimer <= 0) {
            bot.rig.group.visible = false;
          }
        }
        continue;
      }

      // Bots still inside the airplane are invisible & immune until dropDelay
      if (bot.airState === 'in_plane') {
        continue;
      }

      // Enemy bots parachuting down to their chosen landing landmark!
      if (bot.airState === 'dropping') {
        const toX = bot.dropTargetX - bot.x;
        const toZ = bot.dropTargetZ - bot.z;
        const d = Math.hypot(toX, toZ);
        const glideSpeed = Math.min(12.5, d * 0.8);
        if (d > 0.6) {
          bot.x += (toX / d) * glideSpeed * dt;
          bot.z += (toZ / d) * glideSpeed * dt;
          bot.yaw = Math.atan2(-toX, -toZ);
        }
        bot.y -= (10.5 + (bot.id % 3) * 1.1) * dt;
        const gy = groundHeightAt(bot.x, bot.z);
        if (bot.y <= gy) {
          bot.y = gy;
          bot.airState = 'ground';
          bot.rig.parachuteGroup.visible = false;
          bot.rig.gunMesh.visible = true;
          bot.rig.leftArm.rotation.set(0.72, 0, -0.22);
          bot.rig.rightArmGroup.rotation.set(0, 0, 0);
          bot.rig.bodyGroup.rotation.set(0, 0, 0);
          this.spawnParticles(bot.x, gy + 0.2, bot.z, 5, 0xd6c7a9, 2.8, 0.18, 5);
        } else {
          bot.rig.group.position.set(bot.x, bot.y, bot.z);
          bot.rig.group.rotation.y = bot.yaw;
          bot.rig.bodyGroup.rotation.x = 0.18;
          bot.rig.bodyGroup.rotation.z = Math.sin(this.elapsedTime * 1.8 + bot.id) * 0.08;
        }
        if (bot.rig.hpBarGroup) bot.rig.hpBarGroup.visible = false;
        continue;
      }

      if (bot.rig.hpBarGroup) bot.rig.hpBarGroup.visible = true;

      if (bot.flashTimer > 0) {
        bot.flashTimer -= dt;
        this.applyFlash(bot.rig, bot.flashTimer > 0);
      }

      // Billboard HP bar toward camera & animate bot gun Evo VFX
      if (bot.rig.hpBarGroup && bot.rig.hpBarGroup.visible) {
        bot.rig.hpBarGroup.lookAt(this.camera.position);
      }
      if (bot.skinLevel >= 2) {
        updateWeaponVfx(bot.rig.gunMesh, this.elapsedTime + bot.id * 0.7);
      }

      // Hold bots inside spawn safe zones during Clash Squad 10s Buy Phase
      if (this.mode === 'clash' && this.clashBuyTimer > 0) {
        if (bot.laserLine) bot.laserLine.visible = false;
        bot.rig.group.position.set(bot.x, bot.y, bot.z);
        bot.rig.group.rotation.y = bot.yaw;
        continue;
      }

      // Bot Character Active Skill AI (flash speed, medic heal aura, iron shield, hawkeye aim!)
      const botChar = getCharacterById(bot.characterId);
      bot.skillState = stepSkillState(bot.skillState, botChar, dt);
      const botSkillMods = getActiveModifiers(bot.skillState, botChar);
      if (bot.rig.auraRing) {
        const sActive = bot.skillState.phase === 'active';
        bot.rig.auraRing.visible = sActive;
        if (sActive) {
          const p = 1 + Math.sin(this.elapsedTime * 7.5 + bot.id) * 0.14;
          bot.rig.auraRing.scale.set(p, p, 1);
        }
      }
      if (botSkillMods.healPerSec > 0 && bot.hp < bot.maxHp) {
        bot.hp = Math.min(bot.maxHp, bot.hp + botSkillMods.healPerSec * dt);
        if (bot.rig.hpBarFill) {
          const pct = Math.max(0.02, bot.hp / bot.maxHp);
          bot.rig.hpBarFill.scale.x = pct;
          bot.rig.hpBarFill.position.x = -(1 - pct) * 0.43;
        }
      }
      if (bot.skillState.phase === 'active') {
        bot.skillAuraAccum += dt;
        if (bot.skillAuraAccum >= 0.25) {
          bot.skillAuraAccum = 0;
          this.spawnParticles(bot.x, bot.y + 0.7, bot.z, 2, botChar.auraHex, 2.0, 0.12, -2);
        }
      }

      // Bot Tactical Self-Heal (uses medkit when hurt < 55% HP)
      if (bot.healingTimer > 0) {
        bot.healingTimer -= dt;
        if (Math.random() < dt * 8) {
          this.spawnParticles(bot.x, bot.y + 1.1, bot.z, 1, 0x22c55e, 1.8, 0.14, -2.2);
        }
        if (bot.healingTimer <= 0) {
          bot.hp = Math.min(bot.maxHp, bot.hp + 65);
          if (bot.rig.hpBarFill) {
            const pct = Math.max(0.02, bot.hp / bot.maxHp);
            bot.rig.hpBarFill.scale.x = pct;
            bot.rig.hpBarFill.position.x = -(1 - pct) * 0.43;
          }
          this.spawnParticles(bot.x, bot.y + 1.1, bot.z, 8, 0x22c55e, 3.0, 0.15, -2.5);
        }
      } else if (bot.hp < bot.maxHp * 0.55 && bot.medkitLeft > 0) {
        bot.medkitLeft -= 1;
        bot.healingTimer = 1.9;
        // Also trigger medic/iron skill defensively when hurt if ready!
        if (bot.skillState.phase === 'ready' && (bot.characterId === 'medic' || bot.characterId === 'iron')) {
          bot.skillState = activateSkill(bot.skillState, botChar).next;
        }
      }

      // Decay bot recoil kick & manage reload cycle
      bot.recoilKick *= Math.exp(-13 * dt);
      if (bot.reloadTimer > 0) {
        bot.reloadTimer -= dt;
        if (bot.reloadTimer <= 0) {
          bot.magAmmo = WEAPONS[bot.weaponId].magSize;
          bot.burstShotsLeft = 0;
        }
      }

      // Storm damage to bots
      if (isOutsideSafeZone(bot.x, bot.z, this.safeZone)) {
        bot.hp -= this.safeZone.damagePerSec * 0.65 * dt;
        if (bot.hp <= 0) {
          this.eliminateBot(bot, 'Vòng Bo', 'Bão', false, false);
          continue;
        }
      }

      // Bots scavenge nearby ground loot (armor Lv1-Lv3, medkits, gloo) just like real players!
      if (this.phase === 'playing' && this.clashBuyTimer <= 0) {
        for (const item of this.lootItems) {
          if (item.collected) continue;
          const ld = Math.hypot(bot.x - item.x, bot.z - item.z);
          if (ld > 2.3) continue;
          let botTook = false;
          if (item.kind === 'armor') {
            const lv = Math.max(1, Math.min(3, item.armorLevel ?? 2));
            if (lv > bot.armorLevel || (lv === bot.armorLevel && bot.armor < ARMOR_LEVELS[lv].maxDurability * 0.7)) {
              bot.armorLevel = Math.max(bot.armorLevel, lv);
              bot.armor = ARMOR_LEVELS[bot.armorLevel].maxDurability;
              botTook = true;
            }
          } else if (item.kind === 'medkit' && bot.medkitLeft < 3) {
            bot.medkitLeft += 1;
            botTook = true;
          } else if (item.kind === 'gloo' && bot.glooLeft < 3) {
            bot.glooLeft += 1;
            botTook = true;
          }
          if (botTook) {
            item.collected = true;
            const lm = this.lootMeshes.get(item.id);
            if (lm) {
              this.worldGroup.remove(lm);
              this.lootMeshes.delete(item.id);
            }
            this.spawnParticles(bot.x, bot.y + 0.9, bot.z, 6, 0x38bdf8, 2.8, 0.12, 2);
            break;
          }
        }
      }

      bot.glooCooldown = Math.max(0, bot.glooCooldown - dt);
      bot.fireCooldown = Math.max(0, bot.fireCooldown - dt);
      bot.jumpCooldown = Math.max(0, bot.jumpCooldown - dt);
      bot.crouchTimer -= dt;
      bot.stateTimer -= dt;
      if (bot.stateTimer <= 0) {
        bot.stateTimer = 0.85 + Math.random() * 1.45; // snappy human-like AD-strafe changes
        bot.strafeDir = -bot.strafeDir;
        // Free-roam navigation: 50% choose a real island landmark POI, 50% random point in safe zone
        if (this.mode === 'survival' && Math.random() < 0.5) {
          const lm = LANDMARKS[Math.floor(Math.random() * LANDMARKS.length)];
          const spreadR = 6 + Math.random() * 12;
          const ang = Math.random() * Math.PI * 2;
          const candX = lm.x + Math.cos(ang) * spreadR;
          const candZ = lm.z + Math.sin(ang) * spreadR;
          if (Math.hypot(candX - this.safeZone.targetX, candZ - this.safeZone.targetZ) <= Math.max(14, this.safeZone.currentRadius * 0.92)) {
            bot.patrolTargetX = candX;
            bot.patrolTargetZ = candZ;
          } else {
            const a = Math.random() * Math.PI * 2;
            const r = Math.random() * Math.max(10, this.safeZone.targetRadius * 0.9);
            bot.patrolTargetX = this.safeZone.targetX + Math.cos(a) * r;
            bot.patrolTargetZ = this.safeZone.targetZ + Math.sin(a) * r;
          }
        } else {
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * Math.max(10, this.safeZone.targetRadius * 0.9);
          bot.patrolTargetX = this.safeZone.targetX + Math.cos(a) * r;
          bot.patrolTargetZ = this.safeZone.targetZ + Math.sin(a) * r;
        }
      }

      // Find nearest opposing actor across wide player-like awareness radius
      let targetX = this.playerX;
      let targetZ = this.playerZ;
      let targetY = this.playerY + 1.1;
      let targetDist = Math.hypot(this.playerX - bot.x, this.playerZ - bot.z);
      let targetBot: BotEntity | null = null;
      let targetingPlayer = bot.team === 'enemy' && this.phase === 'playing' && this.playerHp > 0;

      if (bot.team === 'ally') {
        targetDist = Infinity;
        for (const other of this.bots) {
          if (!other.alive || other.team === 'ally' || other.airState !== 'ground') continue;
          const d = Math.hypot(other.x - bot.x, other.z - bot.z);
          if (d < targetDist) {
            targetDist = d;
            targetX = other.x;
            targetZ = other.z;
            targetY = other.y + (other.isCrouching ? 0.85 : 1.1);
            targetBot = other;
          }
        }
      } else {
        for (const other of this.bots) {
          if (!other.alive || other.id === bot.id || other.airState !== 'ground') continue;
          if (this.mode === 'clash' && other.team === 'enemy') continue;
          const d = Math.hypot(other.x - bot.x, other.z - bot.z);
          if (d < 46 && (!targetingPlayer || d < targetDist * 0.92)) {
            targetDist = d;
            targetX = other.x;
            targetZ = other.z;
            targetY = other.y + (other.isCrouching ? 0.85 : 1.1);
            targetBot = other;
            targetingPlayer = false;
          }
        }
      }

      const detectRange = bot.archetype === 'sniper' ? 56 : bot.archetype === 'tactical' ? 44 : 38;
      const dx = targetX - bot.x;
      const dz = targetZ - bot.z;
      const engage = targetDist < detectRange && (targetingPlayer || targetBot !== null);

      // Player-like dynamic weapon switching based on engagement distance!
      if (engage && bot.reloadTimer <= 0) {
        const preferred = chooseBotWeaponForRange(bot.primaryWeaponId, bot.secondaryWeaponId, targetDist);
        if (preferred !== bot.weaponId) {
          bot.weaponId = preferred;
          bot.magAmmo = WEAPONS[preferred].magSize;
          bot.burstShotsLeft = 0;
          bot.fireCooldown = Math.max(bot.fireCooldown, 0.28);
          this.swapRigWeapon(bot.rig, preferred, false, bot.skinLevel, getSkinById(preferred, bot.skinId));
        }
      }

      // Dynamic crouch-peeking vs standing movement (just like real players!)
      if (bot.crouchTimer <= 0) {
        if (bot.healingTimer > 0) {
          bot.isCrouching = true;
          bot.crouchTimer = 0.6;
        } else if (engage && targetDist > 16 && (bot.weaponId === 'ak47' || bot.weaponId === 'awm') && Math.random() < 0.35) {
          bot.isCrouching = true;
          bot.crouchTimer = 1.1 + Math.random() * 1.1;
        } else {
          bot.isCrouching = false;
          bot.crouchTimer = 0.9 + Math.random() * 1.3;
        }
      }

      const outOfZone = Math.hypot(bot.x - this.safeZone.targetX, bot.z - this.safeZone.targetZ) > this.safeZone.targetRadius * 0.92;
      let desiredMoveX = 0;
      let desiredMoveZ = 0;

      if (outOfZone) {
        bot.isCrouching = false;
        const zx = this.safeZone.targetX - bot.x;
        const zz = this.safeZone.targetZ - bot.z;
        const zl = Math.hypot(zx, zz) || 1;
        desiredMoveX = zx / zl;
        desiredMoveZ = zz / zl;
      } else if (engage) {
        const dirX = dx / (targetDist || 1);
        const dirZ = dz / (targetDist || 1);
        const perpX = -dirZ * bot.strafeDir;
        const perpZ = dirX * bot.strafeDir;

        // Deploy Bom Keo defensively & step back to heal/reload when under half HP
        if (bot.hp < bot.maxHp * 0.56 && bot.glooLeft > 0 && bot.glooCooldown <= 0 && targetDist < 34) {
          bot.glooLeft -= 1;
          bot.glooCooldown = 8.5;
          const gyaw = Math.atan2(-dx, -dz);
          this.placeGlooWall(bot.x + dirX * 2.9, bot.z + dirZ * 2.9, gyaw);
        }

        if (bot.healingTimer > 0 || bot.reloadTimer > 0) {
          // Strafe & retreat slightly like a real player resetting a duel
          desiredMoveX = -dirX * 0.45 + perpX * 0.85;
          desiredMoveZ = -dirZ * 0.45 + perpZ * 0.85;
        } else if (bot.weaponId === 'm1887' || bot.archetype === 'rusher') {
          const push = targetDist > 11 ? 0.92 : targetDist < 5.5 ? -0.35 : 0.15;
          desiredMoveX = dirX * push + perpX * 0.78;
          desiredMoveZ = dirZ * push + perpZ * 0.78;
          // Player-like jump-shot in close-range duels!
          if (bot.grounded && bot.jumpCooldown <= 0 && targetDist < 17 && Math.random() < dt * 1.45) {
            bot.vy = JUMP_VELOCITY * 0.86;
            bot.grounded = false;
            bot.isCrouching = false;
            bot.jumpCooldown = 1.9 + Math.random() * 1.8;
          }
        } else if (bot.weaponId === 'awm' || bot.archetype === 'sniper') {
          const back = targetDist < 18 ? -0.78 : targetDist > 38 ? 0.45 : 0;
          desiredMoveX = dirX * back + perpX * 0.7;
          desiredMoveZ = dirZ * back + perpZ * 0.7;
        } else {
          // Versatile tactical rifle skirmish (weave & flank)
          const approach = targetDist > 24 ? 0.6 : targetDist < 11 ? -0.45 : 0.1;
          desiredMoveX = dirX * approach + perpX * 0.88;
          desiredMoveZ = dirZ * approach + perpZ * 0.88;
          if (bot.grounded && bot.jumpCooldown <= 0 && targetDist < 22 && Math.random() < dt * 0.5) {
            bot.vy = JUMP_VELOCITY * 0.82;
            bot.grounded = false;
            bot.isCrouching = false;
            bot.jumpCooldown = 3.0 + Math.random() * 2.2;
          }
        }
      } else {
        const px = bot.patrolTargetX - bot.x;
        const pz = bot.patrolTargetZ - bot.z;
        const pl = Math.hypot(px, pz) || 1;
        if (pl > 2.5) {
          desiredMoveX = px / pl;
          desiredMoveZ = pz / pl;
        } else {
          bot.stateTimer = 0; // arrived at waypoint, immediately pick next free-roam POI
        }
      }

      // Trigger offensive/mobility skill on engagement!
      if (engage && bot.skillState.phase === 'ready') {
        bot.skillState = activateSkill(bot.skillState, botChar).next;
      }

      // Whisker obstacle avoidance steering so bots smoothly curve around buildings & rocks
      const dLen = Math.hypot(desiredMoveX, desiredMoveZ);
      if (dLen > 0.05) {
        const ndx = desiredMoveX / dLen;
        const ndz = desiredMoveZ / dLen;
        const probeOrigin = { x: bot.x, y: bot.y + 1.0, z: bot.z };
        const probeDir = { x: ndx, y: 0, z: ndz };
        let aheadBlocked = false;
        for (const box of colliders) {
          if (rayIntersectAabb(probeOrigin, probeDir, box, 2.5) !== null) {
            aheadBlocked = true;
            break;
          }
        }
        if (aheadBlocked) {
          const sx = -ndz * bot.strafeDir;
          const sz = ndx * bot.strafeDir;
          desiredMoveX = sx * 0.92 + ndx * 0.25;
          desiredMoveZ = sz * 0.92 + ndz * 0.25;
        }
      }

      const len = Math.hypot(desiredMoveX, desiredMoveZ);
      const baseSpeed =
        bot.isCrouching
          ? CROUCH_SPEED * 0.85
          : bot.archetype === 'rusher'
            ? 4.3
            : bot.archetype === 'sniper'
              ? 3.4
              : 3.8;
      const speed = baseSpeed * botSkillMods.speedMult * (bot.healingTimer > 0 ? 0.42 : 1);
      if (len > 0.01) {
        const tvx = (desiredMoveX / len) * speed;
        const tvz = (desiredMoveZ / len) * speed;
        const accel = 1 - Math.exp(-11 * dt);
        bot.vx += (tvx - bot.vx) * accel;
        bot.vz += (tvz - bot.vz) * accel;
      } else {
        bot.vx *= Math.exp(-10 * dt);
        bot.vz *= Math.exp(-10 * dt);
      }

      bot.x += bot.vx * dt;
      bot.z += bot.vz * dt;
      const radial = Math.hypot(bot.x, bot.z);
      if (radial > PLAYABLE_RADIUS - 2) {
        const s = (PLAYABLE_RADIUS - 2) / radial;
        bot.x *= s;
        bot.z *= s;
      }
      const res = resolveCircleVsAabbs(bot.x, bot.z, bot.y, PLAYER_RADIUS, PLAYER_HEIGHT, colliders);
      bot.x = res.x;
      bot.z = res.z;

      // Vertical jump & landing physics
      const gy = groundHeightAt(bot.x, bot.z);
      if (!bot.grounded || bot.vy > 0) {
        bot.vy -= GRAVITY * dt;
        bot.y += bot.vy * dt;
        if (bot.y <= gy) {
          bot.y = gy;
          bot.vy = 0;
          bot.grounded = true;
        }
      } else {
        bot.y = gy;
      }

      // Unstuck detector: if blocked while trying to walk, flip strafe & reroute
      bot.stuckTimer += dt;
      if (bot.stuckTimer >= 0.75) {
        const moved = Math.hypot(bot.x - bot.lastCheckX, bot.z - bot.lastCheckZ);
        if (moved < 0.45 && len > 0.3 && bot.healingTimer <= 0) {
          bot.strafeDir = -bot.strafeDir;
          const a = Math.random() * Math.PI * 2;
          bot.patrolTargetX = bot.x + Math.cos(a) * 14;
          bot.patrolTargetZ = bot.z + Math.sin(a) * 14;
        }
        bot.lastCheckX = bot.x;
        bot.lastCheckZ = bot.z;
        bot.stuckTimer = 0;
      }

      // Facing yaw
      const targetYaw = engage ? Math.atan2(-dx, -dz) : Math.atan2(-bot.vx, -bot.vz);
      if (engage || len > 0.1) {
        bot.yaw += angleDiff(bot.yaw, targetYaw) * Math.min(1, dt * 11);
      }

      // Line-of-sight check & player-like burst shooting with reloads
      if (bot.laserLine) bot.laserLine.visible = false;
      if (engage && this.phase === 'playing') {
        const origin = { x: bot.x, y: bot.y + (bot.isCrouching ? 1.05 : 1.38), z: bot.z };
        const dirV = _v1.set(targetX - origin.x, targetY - origin.y, targetZ - origin.z).normalize();
        const dir = { x: dirV.x, y: dirV.y, z: dirV.z };
        let blocked = false;
        let hitGloo: GlooEntity | null = null;
        for (const box of colliders) {
          const t = rayIntersectAabb(origin, dir, box, targetDist - 0.6);
          if (t !== null) {
            blocked = true;
            if (box.kind === 'gloo') {
              hitGloo = this.glooEntities.find((g) => g.collider.id === box.id) ?? null;
            }
            break;
          }
        }

        const canAttackPlayer = !targetingPlayer || activePlayerAttackers < MAX_SIMULTANEOUS_ATTACKERS;
        if ((!blocked || hitGloo) && canAttackPlayer) {
          if (targetingPlayer) activePlayerAttackers += 1;

          // Sniper laser sight telegraph before high-damage AWM shot
          if (bot.weaponId === 'awm' && bot.reloadTimer <= 0 && bot.fireCooldown <= 0.6 && bot.fireCooldown > 0) {
            if (bot.laserLine) {
              bot.laserLine.visible = true;
              const attr = bot.laserLine.geometry.attributes.position as THREE.BufferAttribute;
              attr.setXYZ(0, origin.x, origin.y, origin.z);
              attr.setXYZ(1, targetX, targetY, targetZ);
              attr.needsUpdate = true;
            }
            if (bot.telegraphTimer <= 0) {
              bot.telegraphTimer = 1.0;
              if (targetingPlayer) this.sound.playSniperTelegraph();
            }
          }

          if (bot.reloadTimer <= 0 && bot.fireCooldown <= 0) {
            bot.telegraphTimer = 0;
            this.fireBotWeapon(bot, origin, dirV, targetDist, targetingPlayer, targetBot, hitGloo, tuning);
          }
        }
      }

      // Smooth player-like rig animations (stride, crouch knee drop, airborne jump pose, firing recoil!)
      const bSpeed = Math.hypot(bot.vx, bot.vz);
      bot.stridePhase += bSpeed * dt * 1.65;
      const swing = Math.sin(bot.stridePhase) * Math.min(0.62, bSpeed * 0.08);
      if (!bot.grounded) {
        bot.rig.leftLeg.rotation.x = 0.42;
        bot.rig.rightLeg.rotation.x = -0.35;
        bot.rig.bodyGroup.position.y = 0;
        bot.rig.bodyGroup.rotation.x = 0.08;
      } else if (bot.isCrouching) {
        bot.rig.leftLeg.rotation.x = -0.52 + swing * 0.45;
        bot.rig.rightLeg.rotation.x = -0.52 - swing * 0.45;
        bot.rig.bodyGroup.position.y = -0.4;
        bot.rig.bodyGroup.rotation.x = 0.14;
      } else {
        bot.rig.leftLeg.rotation.x = swing;
        bot.rig.rightLeg.rotation.x = -swing;
        bot.rig.bodyGroup.position.y = Math.abs(Math.sin(bot.stridePhase)) * (bSpeed > 0.6 ? 0.05 : 0);
        bot.rig.bodyGroup.rotation.x = 0;
      }
      bot.rig.rightArmGroup.rotation.x = -bot.recoilKick;
      bot.rig.group.position.set(bot.x, bot.y, bot.z);
      bot.rig.group.rotation.y = bot.yaw;
    }
  }

  private fireBotWeapon(
    bot: BotEntity,
    origin: Vec3,
    dir: THREE.Vector3,
    dist: number,
    targetingPlayer: boolean,
    targetBot: BotEntity | null,
    hitGloo: GlooEntity | null,
    tuning: { botDamageMult: number; botAccuracyMult: number; botReactionMult: number }
  ): void {
    const spec = WEAPONS[bot.weaponId];
    const botChar = getCharacterById(bot.characterId);
    const botSkillMods = getActiveModifiers(bot.skillState, botChar);
    const botSkinDef = getSkinById(bot.weaponId, bot.skinId);
    const botHasSkin = bot.skinLevel >= 2;
    bot.lastFiringTime = this.elapsedTime;
    bot.recoilKick = spec.id === 'awm' || spec.id === 'm1887' ? 0.28 : 0.12;

    // Magazine consumption & player-like burst cadence!
    bot.magAmmo = Math.max(0, bot.magAmmo - 1);
    if (bot.magAmmo <= 0) {
      bot.reloadTimer = spec.reloadTime * (0.95 + Math.random() * 0.2);
      bot.burstShotsLeft = 0;
      bot.fireCooldown = 0.2;
    } else {
      if (bot.burstShotsLeft <= 0) {
        bot.burstShotsLeft =
          bot.weaponId === 'mp40'
            ? 3 + Math.floor(Math.random() * 4)
            : bot.weaponId === 'ak47'
              ? 2 + Math.floor(Math.random() * 3)
              : bot.weaponId === 'm1887'
                ? 2 // iconic double-tap!
                : 1;
      }
      bot.burstShotsLeft -= 1;
      const intraBurst =
        bot.weaponId === 'mp40'
          ? 0.12
          : bot.weaponId === 'ak47'
            ? 0.18
            : bot.weaponId === 'm1887'
              ? 0.42
              : 1.95;
      const betweenBurst =
        bot.weaponId === 'mp40'
          ? 0.48
          : bot.weaponId === 'ak47'
            ? 0.62
            : bot.weaponId === 'm1887'
              ? 1.15
              : 2.25;
      bot.fireCooldown =
        (bot.burstShotsLeft > 0 ? intraBurst : betweenBurst * tuning.botReactionMult) *
        (0.88 + Math.random() * 0.24);
    }

    const distVol = Math.max(0.1, 1 - Math.hypot(bot.x - this.playerX, bot.z - this.playerZ) / 92);
    this.sound.playShot(bot.weaponId, distVol * 0.52);

    const crouchAccBonus = bot.isCrouching ? 0.72 : 1.0;
    const spread = (0.075 / tuning.botAccuracyMult) * botSkillMods.spreadMult * crouchAccBonus;
    _v2.set(origin.x, origin.y, origin.z);
    const traceCount = bot.weaponId === 'm1887' ? 3 : 1;
    for (let i = 0; i < traceCount; i++) {
      _v3
        .copy(dir)
        .add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread))
        .normalize()
        .multiplyScalar(Math.min(dist, spec.range))
        .add(_v2);
      this.spawnTracer(_v2, _v3, botHasSkin ? botSkinDef.tracerColor : spec.tracerColor);
    }

    if (hitGloo) {
      hitGloo.collider.hp = Math.max(0, (hitGloo.collider.hp ?? GLOO_WALL_HP) - spec.damage * 0.75);
      this.spawnParticles(_v3.x, _v3.y, _v3.z, 5, 0x7dd3fc, 3.8, 0.14, 10);
      if (hitGloo.collider.hp <= 0) this.destroyGlooWall(hitGloo);
      return;
    }

    const distancePenalty = dist * (bot.weaponId === 'awm' ? 0.004 : bot.weaponId === 'm1887' ? 0.022 : 0.0085);
    const hitChance = Math.min(0.84, Math.max(0.16, (0.64 - distancePenalty) * tuning.botAccuracyMult * (bot.isCrouching ? 1.12 : 1)));
    const isBotHeadshot = Math.random() < (bot.weaponId === 'awm' ? 0.24 : bot.characterId === 'hawkeye' ? 0.18 : 0.11);

    if (Math.random() < hitChance) {
      if (targetingPlayer && this.phase === 'playing') {
        const activeChar = getCharacterById(this.selectedCharacterId);
        const skillMods = getActiveModifiers(this.skillState, activeChar);
        const pelletsHit = bot.weaponId === 'm1887' ? Math.max(2, Math.round(5 * (1 - dist / 28))) : 1;
        const raw = Math.max(
          1,
          Math.round(
            spec.damage *
              pelletsHit *
              (isBotHeadshot ? 1.45 : 1.0) *
              0.46 *
              tuning.botDamageMult *
              skillMods.damageTakenMult *
              botSkillMods.weaponDamageMult
          )
        );
        const res = applyDamageWithArmor(this.playerHp, this.playerArmor, this.playerArmorLevel, raw, isBotHeadshot);
        this.playerHp = res.newHp;
        this.playerArmor = res.newArmor;
        this.playerArmorLevel = res.newArmorLevel;
        this.playerFlashTimer = 0.09;
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.25);
        this.damageIndicatorAngle = Math.atan2(bot.x - this.playerX, bot.z - this.playerZ) - this.playerYaw;
        this.damageIndicatorAlpha = 1.0;
        this.sound.playHurt();
        if (res.killed) {
          this.killFeed.unshift({
            id: this.feedIdCounter++,
            killer: bot.name,
            victim: 'Bạn',
            weapon: spec.name,
            isHeadshot: isBotHeadshot,
            isPlayerInvolved: true,
            timestamp: this.elapsedTime,
          });
          if (this.mode === 'clash') {
            this.handleClashRoundEnd(false);
          } else {
            this.finishMatch(false);
          }
        }
      } else if (targetBot && targetBot.alive) {
        const targetChar = getCharacterById(targetBot.characterId);
        const targetSkillMods = getActiveModifiers(targetBot.skillState, targetChar);
        const pelletsHit = bot.weaponId === 'm1887' ? 3 : 1;
        const raw = Math.max(
          1,
          Math.round(
            spec.damage *
              pelletsHit *
              (isBotHeadshot ? 1.4 : 1.0) *
              0.52 *
              botSkillMods.weaponDamageMult *
              targetSkillMods.damageTakenMult
          )
        );
        const res = applyDamageWithArmor(targetBot.hp, targetBot.armor, targetBot.armorLevel, raw, isBotHeadshot);
        targetBot.hp = res.newHp;
        targetBot.armor = res.newArmor;
        targetBot.armorLevel = res.newArmorLevel;
        targetBot.flashTimer = 0.07;
        targetBot.lastAttackerId = bot.id;
        if (targetBot.rig.hpBarFill) {
          const pct = Math.max(0.02, targetBot.hp / targetBot.maxHp);
          targetBot.rig.hpBarFill.scale.x = pct;
          targetBot.rig.hpBarFill.position.x = -(1 - pct) * 0.43;
        }
        if (res.killed) {
          this.eliminateBot(targetBot, bot.name, spec.name, isBotHeadshot, false);
        }
      }
    }
  }

  private finishMatch(won: boolean): void {
    this.exitPointerLock();
    this.keys.clear();
    this.mouseDown = false;
    this.rightMouseDown = false;
    this.adsToggled = false;
    const aliveBots = this.bots.filter((b) => b.alive && b.team === 'enemy').length;
    this.rank = won ? 1 : aliveBots + 1;

    const { summary, updated } = createRunSummary(
      won,
      this.rank,
      this.kills,
      this.headshots,
      this.damageDealt,
      this.survivalTime,
      this.savedStats,
      this.mode
    );
    this.savedStats = updated;
    this.endSnapshot = summary;
    persistSavedStats(updated);

    // Award free Vàng earned in match to profile for Evo skin upgrades
    this.profile = {
      ...this.profile,
      gold: this.profile.gold + summary.goldEarned,
    };
    persistPlayerProfile(this.profile);

    if (won) this.sound.playVictory();
    else this.sound.playDefeat();

    this.setPhase(won ? 'victory' : 'defeat');
    this.emitHud();
  }

  private applyFlash(rig: SoldierRig, on: boolean): void {
    for (let i = 0; i < rig.flashMaterials.length; i++) {
      rig.flashMaterials[i].emissive.setHex(on ? 0xffffff : 0x000000);
      rig.flashMaterials[i].emissiveIntensity = on ? 0.65 : 0;
    }
  }

  private isAdsActive(): boolean {
    return this.phase === 'playing' && (this.rightMouseDown || this.adsToggled || this.mobileInput.ads);
  }

  private updateCameraInstant(): void {
    this.smoothYaw = this.playerYaw;
    this.smoothPitch = this.playerPitch;
    if (this.phase === 'plane') {
      const ps = this.planeState;
      if (ps.view === 'cabin') {
        this.cameraPosCurrent.set(0, 186.62, -3.75);
        this.cameraLookCurrent.set(0, 186.25, 8.0);
      } else {
        this.cameraPosCurrent.set(
          ps.x + Math.sin(ps.heading) * 34,
          ps.y + 18,
          ps.z + Math.cos(ps.heading) * 34
        );
        this.cameraLookCurrent.set(ps.x, ps.y - 4, ps.z);
      }
      this.camera.position.copy(this.cameraPosCurrent);
      this.camera.lookAt(this.cameraLookCurrent);
      return;
    }
    this.cameraPosCurrent.set(
      this.playerX + Math.sin(this.playerYaw) * 6,
      this.playerY + (this.phase === 'dropping' ? 6 : 3.2),
      this.playerZ + Math.cos(this.playerYaw) * 6
    );
    this.cameraLookCurrent.set(this.playerX, this.playerY + 1.6, this.playerZ - 4);
  }

  private updateGameplayCamera(dt: number): void {
    // Cinematic seated cabin interior OR exterior chase view behind the flying airplane
    if (this.phase === 'plane') {
      const ps = this.planeState;
      if (ps.view === 'cabin') {
        const targetFov = 70;
        this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 8);
        if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
          this.camera.fov = this.currentFov;
          this.camera.updateProjectionMatrix();
        }
        const bobY = Math.sin(this.elapsedTime * 14) * 0.032;
        const bobX = Math.sin(this.elapsedTime * 2.1) * 0.06;
        const lookX = Math.sin(ps.lookYawOffset) * 7.5;
        const lookY = 186.25 + Math.sin(ps.lookPitchOffset) * 5.0;
        this.cameraPosCurrent.set(bobX, 186.58 + bobY, -3.7);
        this.cameraLookCurrent.set(lookX, lookY, 8.2);
        this.camera.position.copy(this.cameraPosCurrent);
        this.camera.lookAt(this.cameraLookCurrent);
        return;
      }

      const targetFov = 68;
      this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 8);
      if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }
      const viewYaw = ps.heading + ps.lookYawOffset;
      const viewPitch = ps.lookPitchOffset;
      const dist = ps.introTimer > 0 ? 34 - (1 - ps.introTimer / 0.85) * 9 : 25;
      const cosP = Math.cos(viewPitch);
      const desiredX = ps.x + Math.sin(viewYaw) * cosP * dist;
      const desiredY = ps.y - Math.sin(viewPitch) * dist + 4.8;
      const desiredZ = ps.z + Math.cos(viewYaw) * cosP * dist;
      const damp = 1 - Math.exp(-9 * dt);
      this.cameraPosCurrent.lerp(_v2.set(desiredX, desiredY, desiredZ), damp);
      this.cameraLookCurrent.lerp(_v3.set(ps.x, ps.y - 3.2, ps.z), 1 - Math.exp(-12 * dt));
      this.camera.position.copy(this.cameraPosCurrent);
      this.camera.lookAt(this.cameraLookCurrent);
      return;
    }

    const isAds = this.isAdsActive();
    const spec = WEAPONS[this.weapons[this.activeSlot].id];
    const isScopeAds = isAds && (spec.id === 'awm' || spec.id === 'ak47');
    const isSprint = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && !isAds && !this.crouchToggled;

    // Dynamic FOV kick
    const targetFov = isAds ? spec.zoomFov : isSprint ? 68 : 62;
    this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 12);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Smooth exponential look damping for silky aiming (fast enough for crisp flicks, zero jitter)
    const lookLerp = 1 - Math.exp(-32 * dt);
    this.smoothYaw += angleDiff(this.smoothYaw, this.playerYaw) * lookLerp;
    this.smoothPitch += (this.playerPitch - this.smoothPitch) * lookLerp;

    const totalPitch = Math.max(-0.85, Math.min(0.65, this.smoothPitch + this.recoilPitch));
    const crouchDrop = this.crouchToggled && this.phase === 'playing' ? 0.42 : 0;
    const back = this.phase === 'dropping' ? 9.5 : isScopeAds ? 0.25 : isAds ? 2.6 : 5.4;
    const rightOff = this.phase === 'dropping' ? 0 : isScopeAds ? 0.0 : isAds ? 0.68 : 1.02;
    const upOff = (this.phase === 'dropping' ? 4.4 : isScopeAds ? 1.62 : isAds ? 1.85 : 2.18) - crouchDrop;

    const sinY = Math.sin(this.smoothYaw);
    const cosY = Math.cos(this.smoothYaw);
    const cosP = Math.cos(totalPitch);
    const sinP = Math.sin(totalPitch);

    // Pivot at player's right shoulder
    const pivotX = this.playerX + cosY * rightOff;
    const pivotY = this.playerY + upOff;
    const pivotZ = this.playerZ - sinY * rightOff;

    // Desired camera behind shoulder
    let desiredX = pivotX + sinY * cosP * back;
    let desiredY = pivotY - sinP * back;
    let desiredZ = pivotZ + cosY * cosP * back;

    // Pull camera inward if occluded by building wall
    if (!isScopeAds && this.phase === 'playing') {
      _v1.set(desiredX - pivotX, desiredY - pivotY, desiredZ - pivotZ);
      const len = _v1.length();
      if (len > 0.2) {
        _v1.divideScalar(len);
        let safeDist = len;
        for (const box of this.staticColliders) {
          const t = rayIntersectAabb(
            { x: pivotX, y: pivotY, z: pivotZ },
            { x: _v1.x, y: _v1.y, z: _v1.z },
            box,
            safeDist
          );
          if (t !== null && t < safeDist) {
            safeDist = Math.max(0.7, t - 0.35);
          }
        }
        desiredX = pivotX + _v1.x * safeDist;
        desiredY = pivotY + _v1.y * safeDist;
        desiredZ = pivotZ + _v1.z * safeDist;
      }
    }

    const groundAtCam = groundHeightAt(desiredX, desiredZ) + 0.55;
    if (desiredY < groundAtCam) desiredY = groundAtCam;

    // Hide player rig during scoped ADS (both 2X AK47 & 8X AWM) for crystal-clear sightline
    this.playerRig.group.visible = !isScopeAds;

    const damp = 1 - Math.exp(-16 * dt);
    this.cameraPosCurrent.lerp(_v2.set(desiredX, desiredY, desiredZ), damp);

    const lookDist = 36;
    const lookX = pivotX - sinY * cosP * lookDist;
    const lookY = pivotY + sinP * lookDist;
    const lookZ = pivotZ - cosY * cosP * lookDist;
    this.cameraLookCurrent.lerp(_v3.set(lookX, lookY, lookZ), 1 - Math.exp(-22 * dt));

    // Trauma shake
    const shake = this.cameraTrauma * this.cameraTrauma * 0.28;
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;

    this.camera.position.set(this.cameraPosCurrent.x + sx, this.cameraPosCurrent.y + sy, this.cameraPosCurrent.z);
    this.camera.lookAt(this.cameraLookCurrent);
  }

  private syncSafeZoneVisuals(): void {
    this.safeZoneMesh.position.set(this.safeZone.currentX, 14, this.safeZone.currentZ);
    this.safeZoneMesh.scale.set(this.safeZone.currentRadius, 1, this.safeZone.currentRadius);
    this.safeZoneCapRing.position.set(this.safeZone.currentX, 0.22, this.safeZone.currentZ);
    this.safeZoneCapRing.scale.set(this.safeZone.currentRadius, this.safeZone.currentRadius, 1);
  }

  private animateWorldProps(dt: number): void {
    if (this.airdropMesh) {
      const smoke = this.airdropMesh.children[2];
      if (smoke) smoke.rotation.y += dt * 0.9;
    }
    if (this.oceanWaveTex) {
      this.oceanWaveTex.offset.x += dt * 0.045;
      this.oceanWaveTex.offset.y += dt * 0.025;
    }
    if (this.dustPoints) {
      this.dustPoints.rotation.y += dt * 0.018;
      this.dustPoints.position.y = Math.sin(this.elapsedTime * 0.6) * 0.28;
    }
    for (let i = 0; i < this.cloudGroups.length; i++) {
      const c = this.cloudGroups[i];
      c.position.x += dt * (0.45 + (i % 3) * 0.16);
      if (c.position.x > 130) c.position.x = -130;
    }
  }

  private updateParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const ratio = p.life / p.maxLife;
      const s = p.size * ratio;
      _v1.set(p.x, p.y, p.z);
      _scale.set(s, s, s);
      _quat.identity();
      _mat4.compose(_v1, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(p.color));
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateTracers(dt: number): void {
    for (const t of this.tracers) {
      if (t.life <= 0) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.mesh.visible = false;
      } else {
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = t.life / t.maxLife;
      }
    }
  }

  private updateMuzzleLight(dt: number): void {
    if (this.muzzleLightTimer > 0) {
      this.muzzleLightTimer -= dt;
      if (this.muzzleLightTimer <= 0) {
        this.muzzleLight.intensity = 0;
      }
    }
  }

  private projectDamagePops(): DamagePop[] {
    if (this.damagePops.length === 0) return [];
    const w = this.renderer.domElement.clientWidth || window.innerWidth;
    const h = this.renderer.domElement.clientHeight || window.innerHeight;
    const out: DamagePop[] = [];
    for (const dp of this.damagePops) {
      _v1.set(dp.worldX, dp.worldY, dp.worldZ).project(this.camera);
      if (_v1.z >= -1 && _v1.z <= 1) {
        out.push({
          id: dp.id,
          amount: dp.amount,
          screenX: (_v1.x * 0.5 + 0.5) * w,
          screenY: (-_v1.y * 0.5 + 0.5) * h,
          isHeadshot: dp.isHeadshot,
          isKill: dp.isKill,
          age: dp.age,
        });
      }
    }
    return out;
  }

  private emitHud(): void {
    const aliveEnemies = this.bots.filter((b) => b.alive && b.team === 'enemy').length;
    const aliveAllies = (this.playerHp > 0 ? 1 : 0) + this.bots.filter((b) => b.alive && b.team === 'ally').length;
    const activeWeapon = this.weapons[this.activeSlot];
    const reloadSpec = activeWeapon ? WEAPONS[activeWeapon.id] : WEAPONS.mp40;

    // Trim old kill feed entries (>8s)
    const now = this.elapsedTime;
    while (this.killFeed.length > 0 && now - this.killFeed[this.killFeed.length - 1].timestamp > 8) {
      this.killFeed.pop();
    }

    const snap: HudSnapshot = {
      phase: this.phase,
      mode: this.mode,
      hp: Math.round(this.playerHp),
      maxHp: PLAYER_MAX_HP,
      ep: Math.round(this.playerEp),
      maxEp: PLAYER_MAX_EP,
      armor: Math.round(this.playerArmor),
      armorLevel: this.playerArmorLevel,
      alive: this.mode === 'clash' ? aliveAllies + aliveEnemies : (this.playerHp > 0 ? 1 : 0) + aliveEnemies,
      totalPlayers: this.mode === 'clash' ? 8 : TOTAL_COMBATANTS,
      kills: this.kills,
      damageDealt: Math.round(this.damageDealt),
      survivalTime: Math.round(this.survivalTime),
      rank: this.rank,
      activeSlot: this.activeSlot,
      weapons: this.weapons.map((w) => ({ ...w })),
      reloading: this.reloading,
      reloadProgress: this.reloading
        ? 1 -
          Math.max(
            0,
            this.reloadTimer /
              (reloadSpec.reloadTime *
                getSkinLevelSpec(activeWeapon?.id ?? 'mp40', this.profile.skinLevels[activeWeapon?.id ?? 'mp40'] ?? 1)
                  .reloadMult)
          )
        : 0,
      glooCount: this.glooCount,
      medkitCount: this.medkitCount,
      healing: this.healing,
      healProgress: this.healing ? 1 - Math.max(0, this.healTimer / MEDKIT_CAST_TIME) : 0,
      isAds: this.isAdsActive(),
      isSprinting: (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && !this.isAdsActive() && !this.crouchToggled,
      isCrouching: this.crouchToggled,
      inStorm: this.phase === 'playing' && isOutsideSafeZone(this.playerX, this.playerZ, this.safeZone),
      parachuteAlt: Math.max(0, Math.round(this.playerY - groundHeightAt(this.playerX, this.playerZ))),
      plane: this.planeState.flying
        ? {
            view: this.planeState.view,
            cabinTimeLeft: Math.max(0, Math.ceil(this.planeState.cabinTimer)),
            x: this.planeState.x,
            z: this.planeState.z,
            startX: this.planeState.startX,
            startZ: this.planeState.startZ,
            endX: this.planeState.endX,
            endZ: this.planeState.endZ,
            heading: this.planeState.heading,
            timeLeft: Math.max(0, Math.ceil(this.planeState.duration * 0.88 - this.planeState.elapsed)),
            totalDuration: Math.ceil(this.planeState.duration * 0.88),
            enemiesInPlane: this.bots.filter((b) => b.alive && b.airState === 'in_plane').length,
            enemiesDropping: this.bots.filter((b) => b.alive && b.airState === 'dropping').length,
          }
        : null,
      airborneEnemiesCount: this.bots.filter((b) => b.alive && b.airState === 'dropping').length,
      zonePhase: this.safeZone.phaseIndex + 1,
      zoneStatus: this.safeZone.phaseState,
      zoneTimer: Math.max(0, Math.ceil(this.safeZone.timer)),
      zoneCurrent: {
        x: this.safeZone.currentX,
        z: this.safeZone.currentZ,
        r: this.safeZone.currentRadius,
      },
      zoneTarget: {
        x: this.safeZone.targetX,
        z: this.safeZone.targetZ,
        r: this.safeZone.targetRadius,
      },
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      damageIndicatorAngle: this.damageIndicatorAngle,
      damageIndicatorAlpha: this.damageIndicatorAlpha,
      hitmarkerType: this.hitmarkerType,
      hitmarkerAlpha: this.hitmarkerAlpha,
      pointerLocked: this.pointerLocked,
      muted: this.sound.isMuted(),
      nearbyLootLabel: this.nearbyLootLabel,
      nearbyWeaponDrop: this.nearbyWeaponDrop,
      activeLandmark: nearestLandmarkName(this.playerX, this.playerZ),
      killFeed: [...this.killFeed],
      minimapEnemies: this.bots
        .filter(
          (b) =>
            b.alive &&
            b.airState !== 'in_plane' &&
            (b.team === 'ally' ||
              b.airState === 'dropping' ||
              this.elapsedTime - b.lastFiringTime < 2.2 ||
              Math.hypot(b.x - this.playerX, b.z - this.playerZ) < 24)
        )
        .map((b) => ({
          x: b.x,
          z: b.z,
          yaw: b.yaw,
          isPlayer: false,
          isAlly: b.team === 'ally',
          firing: this.elapsedTime - b.lastFiringTime < 1.2,
          isDropping: b.airState === 'dropping',
        })),
      glooWalls: this.glooEntities.map((g) => ({ x: g.collider.cx, z: g.collider.cz })),
      airdropPos: this.airdropPos,
      headshotCount: this.headshots,
      bestStats: this.savedStats,
      endSnapshot: this.endSnapshot,
      difficulty: this.difficulty,
      damagePops: this.projectDamagePops(),
      selectedCharacterId: this.selectedCharacterId,
      skillPhase: this.skillState.phase,
      skillTimer: this.skillState.timer,
      skillDuration: getCharacterById(this.selectedCharacterId).skill.duration,
      skillCooldown: getCharacterById(this.selectedCharacterId).skill.cooldown,
      profile: {
        gold: this.profile.gold,
        skinLevels: { ...this.profile.skinLevels },
        equippedSkins: this.profile.equippedSkins ? { ...this.profile.equippedSkins } : undefined,
      },
      clashRound: this.clashRound,
      clashAllyScore: this.clashAllyScore,
      clashEnemyScore: this.clashEnemyScore,
      clashAllyAlive: aliveAllies,
      clashEnemyAlive: aliveEnemies,
      clashBanner: this.clashBanner,
      clashBuyTimeLeft: this.mode === 'clash' ? Math.max(0, Math.ceil(this.clashBuyTimer)) : 0,
      clashCash: this.clashCash,
      evoKillBanner: this.evoKillBanner
        ? {
            title: this.evoKillBanner.title,
            weaponId: this.evoKillBanner.weaponId,
            weaponName: this.evoKillBanner.weaponName,
            victim: this.evoKillBanner.victim,
            accent: this.evoKillBanner.accent,
            level: this.evoKillBanner.level,
          }
        : null,
    };
    this.onHudUpdate(snap);
  }
}

// Keep unused scratch right vector reference clear in case of extensions
void _right;
