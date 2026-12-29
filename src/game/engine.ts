import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SoundEngine } from './audio';
import {
  computePhysicsParams,
  createTournamentBracket,
  getCharacter,
  getFatigueFactor,
} from './characters';
import {
  PlayerRig,
  StadiumRefs,
  buildStadium,
  createPlayerRig,
  createShuttlecock,
} from './models';
import {
  COURT_HALF_L,
  NET_HEIGHT_CENTER,
  SHORT_SERVICE_Z,
  SINGLES_HALF_W,
  createContactShadowTexture,
  createSoftPuffTexture,
} from './textures';
import {
  CalloutEvent,
  CameraPreset,
  CharacterId,
  CharacterPhysicsParams,
  Difficulty,
  GameMode,
  GamePhase,
  HudSnapshot,
  MatchStats,
  SavedProgress,
  ShotType,
  TournamentMatch,
} from './types';

const STORAGE_KEY = 'shuttlestrike3d_progress_v1';
const GRAVITY = 9.81;
const AIR_DRAG = 0.092; // Calibrated feather shuttlecock aerodynamic drag (fast launch, smooth deceleration, accurate landings)
const SUBSTEPS = 4;
const LINE_TOL = 0.025; // Hairline cork radius (~2.5cm) for true BWF line calls
const TRAIL_POINTS = 24;
const SPARK_COUNT = 44;
const PUFF_COUNT = 24;

// Reusable module-scope math objects (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _dummy = new THREE.Object3D();

interface ActorState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  stamina: number;
  energy: number;
  energyWasFull: boolean;
  swingTimer: number;
  swingDuration: number;
  swingType: ShotType;
  swingBackhand: boolean;
  lungeTimer: number;
  lungeDx: number;
  lungeDz: number;
  walkPhase: number;
  celebrateTimer: number;
  landingSquash: number;
  prevVx: number;
  prevVz: number;
  secPitch: number;
  secRoll: number;
  secPitchVel: number;
  secRollVel: number;
  hipYaw: number;
  params: CharacterPhysicsParams;
}

interface SparkParticle {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  color: THREE.Color;
}

interface PuffParticle {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  baseScale: number;
}

function defaultProgress(): SavedProgress {
  return {
    bestSmashKmh: 0,
    totalWins: 0,
    totalMatches: 0,
    tournamentTitles: 0,
    muted: false,
    selectedPlayerId: 'raka',
    preferredHand: 'R',
    preferredCamera: 'broadcast',
    preferredPoints: 11,
  };
}

function loadProgress(): SavedProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProgress();
    return { ...defaultProgress(), ...JSON.parse(raw) };
  } catch {
    return defaultProgress();
  }
}

function saveProgress(p: SavedProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // ignore storage errors
  }
}

/**
 * Predicts shuttle landing coordinates using feather drag integration.
 */
function simulateShuttleStep(
  pos: THREE.Vector3,
  vel: THREE.Vector3,
  dt: number,
  drag = AIR_DRAG,
): void {
  const speed = vel.length();
  const dragFactor = drag * speed;
  vel.x -= vel.x * dragFactor * dt;
  vel.y -= (GRAVITY + vel.y * dragFactor) * dt;
  vel.z -= vel.z * dragFactor * dt;
  pos.x += vel.x * dt;
  pos.y += vel.y * dt;
  pos.z += vel.z * dt;
}

function predictLanding(
  start: THREE.Vector3,
  vel: THREE.Vector3,
  out: THREE.Vector3,
): number {
  const p = _v2.copy(start);
  const v = _v3.copy(vel);
  const dt = 0.02;
  let t = 0;
  for (let i = 0; i < 200; i++) {
    simulateShuttleStep(p, v, dt);
    t += dt;
    if (p.y <= 0.02) {
      out.set(p.x, 0.03, p.z);
      return t;
    }
  }
  out.set(p.x, 0.03, p.z);
  return t;
}

/**
 * Solves initial velocity vector (with drag) from start to target with a desired flight time.
 * Uses iterative shooting correction so every shot cleanly hits its intended zone!
 */
function solveShotVelocity(
  start: THREE.Vector3,
  targetX: number,
  targetY: number,
  targetZ: number,
  flightTime: number,
  outVel: THREE.Vector3,
): void {
  const T = Math.max(0.38, flightTime);
  let vx = (targetX - start.x) / T;
  let vy = (targetY - start.y + 0.5 * GRAVITY * T * T) / T;
  let vz = (targetZ - start.z) / T;

  const simPos = new THREE.Vector3();
  const simVel = new THREE.Vector3();
  const step = 0.016;
  const steps = Math.max(10, Math.round(T / step));
  const actualDt = T / steps;

  for (let iter = 0; iter < 10; iter++) {
    simPos.copy(start);
    simVel.set(vx, vy, vz);
    for (let s = 0; s < steps; s++) {
      simulateShuttleStep(simPos, simVel, actualDt);
    }
    const errX = targetX - simPos.x;
    const errY = targetY - simPos.y;
    const errZ = targetZ - simPos.z;
    vx += (errX / T) * 1.05;
    vy += (errY / T) * 1.05;
    vz += (errZ / T) * 1.05;
  }

  outVel.set(vx, vy, vz);
}

export class BadmintonEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private pmremGenerator!: THREE.PMREMGenerator;
  private shadowTex!: THREE.CanvasTexture;
  private puffTex!: THREE.CanvasTexture;
  private maxAniso = 1;
  private stadium!: StadiumRefs;

  private playerRig!: PlayerRig;
  private aiRig!: PlayerRig;
  private shuttleGroup!: THREE.Group;
  private shuttleGlow!: THREE.Mesh;
  private shuttleShadow!: THREE.Mesh;
  private landingRing!: THREE.Mesh;
  private landingInner!: THREE.Mesh;

  // Dynamic 3D volumetric ribbon trail behind shuttlecock
  private trailPositions!: Float32Array;
  private trailColors!: Float32Array;
  private trailRibbon!: THREE.Mesh;
  private trailHeadColor = new THREE.Color(0xffffff);
  private trailHistory: THREE.Vector3[] = [];
  private activeTrailColor = new THREE.Color(0xf8fafc);
  private activeTrailWidth = 0.08;

  // Impact spark pool (InstancedMesh)
  private sparkMesh!: THREE.InstancedMesh;
  private sparks: SparkParticle[] = [];

  // Foot dust / landing puff pool (Sprites)
  private puffSprites: THREE.Sprite[] = [];
  private puffs: PuffParticle[] = [];

  // Dual shockwave rings on smash/special
  private shockwaveRing!: THREE.Mesh;
  private shockwaveRing2!: THREE.Mesh;
  private shockwaveLife = 0;

  private sound = new SoundEngine();
  private progress: SavedProgress;

  // Match & phase state
  private phase: GamePhase = 'menu';
  private mode: GameMode = 'quick';
  private difficulty: Difficulty = 'medium';
  private targetPoints: 11 | 21 = 11;
  private cameraPreset: CameraPreset = 'broadcast';
  private playerId: CharacterId = 'raka';
  private playerHand: 'R' | 'L' = 'R';
  private aiId: CharacterId = 'sora';
  private tournamentBracket: TournamentMatch[] = [];
  private tournamentRound = 0;

  // Live scoring
  private playerScore = 0;
  private aiScore = 0;
  private playerSets = 0;
  private aiSets = 0;
  private server: 'player' | 'ai' = 'player';
  private rallyState: 'serving' | 'rally' | 'dead' = 'serving';
  private rallyCount = 0;
  private lastHitter: 'player' | 'ai' = 'player';
  private lastShotType: ShotType = 'serve';
  private pendingDefenseCallout: string | null = null;
  private lastShotSpeedKmh = 0;
  private lastShotLabel = '';
  private serveWaitTimer = 0;
  private pointEndTimer = 0;
  private hitCooldown = 0;

  // BWF singles diagonal serve rule state
  private serveInFlight = false;
  private serveSideServer: 'player' | 'ai' = 'player';
  private serveTargetSignX: -1 | 1 = -1;
  private pendingServeDepth: 'short' | 'normal' | 'high' = 'normal';
  private serveBoxFill!: THREE.Mesh;
  private serveBoxBorder!: THREE.LineLoop;

  // Actors
  private playerState!: ActorState;
  private aiState!: ActorState;

  // Shuttle kinematics
  private shuttlePos = new THREE.Vector3(0, 1.3, 4.6);
  private shuttleVel = new THREE.Vector3(0, 0, 0);
  private shuttleLanding = new THREE.Vector3(0, 0.03, -2);
  private shuttleSpin = 0;
  private netClippedThisFlight = false;
  private netRipple = 0;

  // Juice & Camera
  private hitstopTimer = 0;
  private shakeTimer = 0;
  private shakeStrength = 0;
  private fovKick = 0;
  private crowdExcite = 0;
  private elapsed = 0;
  private lastHudPush = 0;
  private calloutId = 0;
  private callout: CalloutEvent | null = null;
  private calloutExpireAt = 0;
  private bannerId = 0;
  private banner: HudSnapshot['banner'] = null;
  private bannerExpireAt = 0;

  // Match telemetry stats
  private matchFastestSmash = 0;
  private matchPlayerSmashes = 0;
  private matchPlayerSpecials = 0;
  private matchLongestRally = 0;
  private matchPerfectHits = 0;
  private matchBackhandHits = 0;
  private matchStats: MatchStats | null = null;

  // AI decision memory
  private aiTargetX = 0;
  private aiTargetZ = -3.8;
  private aiReactionTimer = 0;
  private aiPlannedShot: ShotType = 'clear';
  private aiWillMiss = false;

  // Input state
  private keys = new Set<string>();
  private touchMove = { x: 0, z: 0 };

  // Loop management
  private frameId = 0;
  private lastFrameTime = 0;
  private disposed = false;
  private webglError: string | null = null;

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundResize: () => void;
  private boundMouseDown: (e: MouseEvent) => void;
  private boundContextMenu: (e: MouseEvent) => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

  constructor(container: HTMLElement, onHudUpdate: (s: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.progress = loadProgress();
    this.playerId = this.progress.selectedPlayerId;
    this.playerHand = this.progress.preferredHand ?? getCharacter(this.playerId).hand;
    this.cameraPreset = this.progress.preferredCamera;
    this.targetPoints = this.progress.preferredPoints;
    this.sound.setMuted(this.progress.muted);
    this.aiId = this.pickDefaultRival(this.playerId);

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundResize = this.handleResize.bind(this);
    this.boundMouseDown = this.handleMouseDown.bind(this);
    this.boundContextMenu = (e: MouseEvent) => {
      if (this.phase === 'playing') e.preventDefault();
    };
    this.boundContextLost = (e: Event) => {
      e.preventDefault();
      this.webglError = 'Koneksi WebGL terputus. Memulihkan arena 3D...';
      this.emitHud(true);
    };
    this.boundContextRestored = () => {
      this.webglError = null;
      this.emitHud(true);
    };

    try {
      this.initScene();
      this.initActors();
      this.bindEvents();
      this.resetRallyPositions('player');
      this.emitHud(true);
      this.lastFrameTime = performance.now();
      this.scheduleNextFrame();
    } catch (err) {
      this.webglError =
        err instanceof Error
          ? err.message
          : 'WebGL tidak tersedia di perangkat ini.';
      this.emitHud(true);
    }
  }

  private pickDefaultRival(pid: CharacterId): CharacterId {
    const order: CharacterId[] = ['sora', 'raka', 'viktor', 'dara', 'arjun', 'meiling'];
    return order.find((id) => id !== pid) ?? 'sora';
  }

  private initScene(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.boundContextRestored);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x081018);
    this.scene.fog = new THREE.FogExp2(0x081018, 0.02);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    this.scene.environmentIntensity = 0.34;

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 100);
    this.camera.position.set(0, 5.2, 13.5);
    this.camera.lookAt(0, 1.1, -1.0);

    // Balanced, glare-free broadcast arena lighting rig
    const hemi = new THREE.HemisphereLight(0xa3c9e8, 0x0a2920, 0.54);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1da, 1.38);
    keyLight.position.set(7.5, 13.5, 6.5);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 34;
    keyLight.shadow.camera.left = -9;
    keyLight.shadow.camera.right = 9;
    keyLight.shadow.camera.top = 11;
    keyLight.shadow.camera.bottom = -11;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.44);
    rimLight.position.set(-6, 7.5, -10);
    this.scene.add(rimLight);

    // Gentle overhead fill (avoids hot white floor glare)
    const courtFill = new THREE.PointLight(0xf1f5f9, 5.2, 22, 1.8);
    courtFill.position.set(0, 8.5, 0);
    this.scene.add(courtFill);

    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.shadowTex = createContactShadowTexture();
    this.puffTex = createSoftPuffTexture();
    this.stadium = buildStadium(this.maxAniso);
    this.scene.add(this.stadium.group);

    // Shuttlecock & contact shadow
    const shuttleBuilt = createShuttlecock();
    this.shuttleGroup = shuttleBuilt.group;
    this.shuttleGlow = shuttleBuilt.glowMesh;
    this.scene.add(this.shuttleGroup);

    this.shuttleShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.65, 0.65),
      new THREE.MeshBasicMaterial({
        map: this.shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.52,
      }),
    );
    this.shuttleShadow.rotation.x = -Math.PI / 2;
    this.shuttleShadow.position.y = 0.016;
    this.scene.add(this.shuttleShadow);

    // Target landing zone ring on floor (for crisp 3D depth perception!)
    this.landingRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.42, 32),
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.landingRing.rotation.x = -Math.PI / 2;
    this.landingRing.position.y = 0.022;
    this.scene.add(this.landingRing);

    this.landingInner = new THREE.Mesh(
      new THREE.CircleGeometry(0.14, 20),
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.landingInner.rotation.x = -Math.PI / 2;
    this.landingInner.position.y = 0.024;
    this.scene.add(this.landingInner);

    // Subtle non-glaring diagonal service box indicator (visible while serving)
    const boxW = SINGLES_HALF_W;
    const boxL = COURT_HALF_L - SHORT_SERVICE_Z;
    this.serveBoxFill = new THREE.Mesh(
      new THREE.PlaneGeometry(boxW, boxL),
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      }),
    );
    this.serveBoxFill.rotation.x = -Math.PI / 2;
    this.serveBoxFill.position.y = 0.015;
    this.scene.add(this.serveBoxFill);

    const borderPts = [
      new THREE.Vector3(-boxW / 2, 0, -boxL / 2),
      new THREE.Vector3(boxW / 2, 0, -boxL / 2),
      new THREE.Vector3(boxW / 2, 0, boxL / 2),
      new THREE.Vector3(-boxW / 2, 0, boxL / 2),
    ];
    this.serveBoxBorder = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(borderPts),
      new THREE.LineBasicMaterial({
        color: 0x6ee7b7,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      }),
    );
    this.scene.add(this.serveBoxBorder);

    // Dynamic 3D volumetric ribbon trail behind shuttlecock
    this.trailPositions = new Float32Array(TRAIL_POINTS * 2 * 3);
    this.trailColors = new Float32Array(TRAIL_POINTS * 2 * 3);
    const trailIndices: number[] = [];
    for (let i = 0; i < TRAIL_POINTS; i++) {
      this.trailHistory.push(new THREE.Vector3(0, 1.3, 4.6));
      if (i < TRAIL_POINTS - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        trailIndices.push(a, b, c, b, d, c);
      }
    }
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(this.trailColors, 3));
    trailGeo.setIndex(trailIndices);
    const trailMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.trailRibbon = new THREE.Mesh(trailGeo, trailMat);
    this.trailRibbon.frustumCulled = false;
    this.scene.add(this.trailRibbon);

    // Dual shockwave rings for Smash / Special impacts
    const swGeo = new THREE.RingGeometry(0.2, 0.36, 36);
    this.shockwaveRing = new THREE.Mesh(
      swGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffa500,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.scene.add(this.shockwaveRing);

    this.shockwaveRing2 = new THREE.Mesh(
      new THREE.RingGeometry(0.14, 0.22, 36),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.scene.add(this.shockwaveRing2);

    // Spark particle pool
    const sparkGeo = new THREE.BoxGeometry(0.055, 0.055, 0.26);
    const sparkMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, SPARK_COUNT);
    this.sparkMesh.frustumCulled = false;
    this.scene.add(this.sparkMesh);
    for (let i = 0; i < SPARK_COUNT; i++) {
      this.sparks.push({
        active: false,
        life: 0,
        maxLife: 0.4,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        color: new THREE.Color(0xf59e0b),
      });
      _dummy.position.set(0, -10, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
      this.sparkMesh.setColorAt(i, new THREE.Color(0xf59e0b));
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;

    // Court dust / footwork puff sprite pool
    for (let i = 0; i < PUFF_COUNT; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.puffTex,
        color: 0xdbeafe,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(0, -10, 0);
      this.scene.add(sp);
      this.puffSprites.push(sp);
      this.puffs.push({
        active: false,
        life: 0,
        maxLife: 0.45,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        baseScale: 0.4,
      });
    }

    // Selective Arena Bloom Post-Processing (hardware GPUs only — skipped on software WebGL)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.14, // subtle anti-glare accent glow
        0.32,
        1.05, // only HDR energy & special effects bloom — never white lines or floor
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private initActors(): void {
    if (this.playerRig) this.scene.remove(this.playerRig.root);
    if (this.aiRig) this.scene.remove(this.aiRig.root);

    const pChar = getCharacter(this.playerId);
    const aChar = getCharacter(this.aiId);

    this.playerRig = createPlayerRig(pChar, -1, this.shadowTex, this.maxAniso, this.playerHand);
    this.aiRig = createPlayerRig(aChar, 1, this.shadowTex, this.maxAniso, aChar.hand);
    this.scene.add(this.playerRig.root);
    this.scene.add(this.aiRig.root);

    this.playerState = this.createActorState(pChar.id, 0, 4.1);
    this.aiState = this.createActorState(aChar.id, 0, -4.1);
    this.syncRigTransforms();
  }

  private createActorState(id: CharacterId, x: number, z: number): ActorState {
    return {
      x,
      y: 0,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      stamina: 100,
      energy: 0,
      energyWasFull: false,
      swingTimer: 0,
      swingDuration: 0.28,
      swingType: 'clear',
      swingBackhand: false,
      lungeTimer: 0,
      lungeDx: 0,
      lungeDz: 0,
      walkPhase: 0,
      celebrateTimer: 0,
      landingSquash: 0,
      prevVx: 0,
      prevVz: 0,
      secPitch: 0,
      secRoll: 0,
      secPitchVel: 0,
      secRollVel: 0,
      hipYaw: 0,
      params: computePhysicsParams(getCharacter(id)),
    };
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('resize', this.boundResize);
    this.renderer.domElement.addEventListener('mousedown', this.boundMouseDown);
    this.renderer.domElement.addEventListener('contextmenu', this.boundContextMenu);
  }

  // -------------------- Public Controls Called by UI --------------------

  public setPhase(phase: GamePhase): void {
    this.sound.unlock();
    this.sound.playUiClick();
    this.phase = phase;
    this.emitHud(true);
  }

  public selectPlayer(id: CharacterId): void {
    this.sound.unlock();
    this.sound.playUiClick();
    this.playerId = id;
    this.progress.selectedPlayerId = id;
    this.playerHand = getCharacter(id).hand;
    this.progress.preferredHand = this.playerHand;
    saveProgress(this.progress);
    if (this.aiId === id) {
      this.aiId = this.pickDefaultRival(id);
    }
    this.initActors();
    this.resetRallyPositions('player');
    this.emitHud(true);
  }

  public setPlayerHand(hand: 'R' | 'L'): void {
    this.sound.unlock();
    this.sound.playUiClick();
    this.playerHand = hand;
    this.progress.preferredHand = hand;
    saveProgress(this.progress);
    this.initActors();
    this.resetRallyPositions('player');
    this.emitHud(true);
  }

  public selectAi(id: CharacterId): void {
    this.sound.unlock();
    this.sound.playUiClick();
    if (id === this.playerId) return;
    this.aiId = id;
    this.initActors();
    this.resetRallyPositions('player');
    this.emitHud(true);
  }

  public setMode(mode: GameMode): void {
    this.sound.unlock();
    this.sound.playUiClick();
    this.mode = mode;
    this.emitHud(true);
  }

  public setDifficulty(diff: Difficulty): void {
    this.sound.unlock();
    this.sound.playUiClick();
    this.difficulty = diff;
    this.emitHud(true);
  }

  public setTargetPoints(pts: 11 | 21): void {
    this.sound.unlock();
    this.sound.playUiClick();
    this.targetPoints = pts;
    this.progress.preferredPoints = pts;
    saveProgress(this.progress);
    this.emitHud(true);
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.sound.unlock();
    this.sound.playUiClick();
    this.cameraPreset = preset;
    this.progress.preferredCamera = preset;
    saveProgress(this.progress);
    this.emitHud(true);
  }

  public toggleMute(): void {
    const next = !this.sound.muted;
    this.sound.setMuted(next);
    if (!next) this.sound.unlock();
    this.progress.muted = next;
    saveProgress(this.progress);
    this.emitHud(true);
  }

  public startNewMatch(overrideMode?: GameMode): void {
    this.sound.unlock();
    this.sound.playUiClick();
    if (overrideMode) this.mode = overrideMode;

    if (this.mode === 'tournament') {
      this.tournamentBracket = createTournamentBracket(this.playerId);
      this.tournamentRound = 0;
      this.aiId = this.tournamentBracket[0].opponentId;
      this.difficulty = 'easy';
    } else {
      this.tournamentBracket = [];
      this.tournamentRound = 0;
    }

    this.beginMatchRound();
  }

  public advanceTournamentRound(): void {
    this.sound.unlock();
    this.sound.playUiClick();
    if (this.tournamentRound < this.tournamentBracket.length - 1) {
      this.tournamentRound += 1;
      const nextMatch = this.tournamentBracket[this.tournamentRound];
      this.aiId = nextMatch.opponentId;
      this.difficulty =
        this.tournamentRound === 1 ? 'medium' : 'hard';
      this.beginMatchRound();
    } else {
      this.startNewMatch('tournament');
    }
  }

  public rematch(): void {
    this.sound.unlock();
    this.sound.playUiClick();
    this.beginMatchRound();
  }

  private beginMatchRound(): void {
    this.initActors();
    this.playerScore = 0;
    this.aiScore = 0;
    this.playerSets = 0;
    this.aiSets = 0;
    this.rallyCount = 0;
    this.matchFastestSmash = 0;
    this.matchPlayerSmashes = 0;
    this.matchPlayerSpecials = 0;
    this.matchLongestRally = 0;
    this.matchPerfectHits = 0;
    this.matchBackhandHits = 0;
    this.matchStats = null;
    this.lastShotSpeedKmh = 0;
    this.lastShotLabel = '';
    this.server = 'player';
    this.phase = 'playing';
    this.resetRallyPositions('player');

    if (this.mode === 'tournament') {
      const roundName = this.tournamentBracket[this.tournamentRound]?.roundName ?? '';
      this.showBanner(roundName.toUpperCase(), 'amber');
    } else if (this.mode === 'practice') {
      this.showBanner('MODE LATIHAN', 'cyan');
    } else {
      this.showBanner('MULAI PERTANDINGAN!', 'emerald');
    }
    this.emitHud(true);
  }

  public triggerPause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.keys.clear();
      this.emitHud(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastFrameTime = performance.now();
      this.emitHud(true);
    }
  }

  public setTouchMove(x: number, z: number): void {
    this.touchMove.x = x;
    this.touchMove.z = z;
  }

  public triggerPlayerShot(type: ShotType): void {
    this.sound.unlock();
    if (this.phase !== 'playing') return;
    this.attemptPlayerShot(type);
  }

  // -------------------- Input Listeners --------------------

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (
      [
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Space',
      ].includes(code)
    ) {
      e.preventDefault();
    }

    if (e.repeat) return;
    this.keys.add(code);

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.triggerPause();
      }
      return;
    }

    if (code === 'KeyC' && this.phase === 'playing') {
      const presets: CameraPreset[] = ['broadcast', 'behind', 'dynamic'];
      const next = presets[(presets.indexOf(this.cameraPreset) + 1) % presets.length];
      this.setCameraPreset(next);
      return;
    }

    if (this.phase !== 'playing') return;
    this.sound.unlock();

    if (code === 'KeyJ' || code === 'Space') {
      this.attemptPlayerShot('smash');
    } else if (code === 'KeyK') {
      this.attemptPlayerShot('clear');
    } else if (code === 'KeyL') {
      this.attemptPlayerShot('drop');
    } else if (code === 'KeyU') {
      this.attemptPlayerShot('net');
    } else if (code === 'KeyO') {
      this.attemptPlayerShot('lift');
    } else if (code === 'KeyI') {
      this.attemptPlayerShot('drive');
    } else if (code === 'KeyE' || code === 'ShiftLeft' || code === 'ShiftRight') {
      this.attemptPlayerShot('special');
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleMouseDown(e: MouseEvent): void {
    if (this.phase !== 'playing') return;
    this.sound.unlock();
    if (e.button === 0) {
      this.attemptPlayerShot('smash');
    } else if (e.button === 2) {
      this.attemptPlayerShot('clear');
    }
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) this.composer.setSize(w, h);
    if (this.bloomPass) this.bloomPass.resolution.set(w, h);
  }

  // -------------------- Rally & Scoring --------------------

  private getServeTargetSignX(server: 'player' | 'ai'): -1 | 1 {
    const serverScore = server === 'player' ? this.playerScore : this.aiScore;
    const rightSide = serverScore % 2 === 0;
    // Player faces -Z (own right = +X, AI own right = -X).
    // Even score => diagonal between own RIGHT courts; Odd => diagonal between own LEFT courts.
    if (server === 'player') {
      return rightSide ? -1 : 1;
    }
    return rightSide ? 1 : -1;
  }

  private resetRallyPositions(server: 'player' | 'ai'): void {
    this.server = server;
    this.rallyState = 'serving';
    this.serveInFlight = false;
    this.serveSideServer = server;
    this.serveTargetSignX = this.getServeTargetSignX(server);
    this.rallyCount = 0;
    this.netClippedThisFlight = false;
    this.hitCooldown = 0;
    this.serveWaitTimer = server === 'ai' ? 1.25 : 0;

    // True BWF diagonal singles alignment:
    // Even score => both players stand in their own RIGHT court (player +X, AI -X)
    // Odd score  => both players stand in their own LEFT court  (player -X, AI +X)
    const serverScore = server === 'player' ? this.playerScore : this.aiScore;
    const rightSide = serverScore % 2 === 0;

    const px = rightSide ? 1.15 : -1.15;
    const ax = rightSide ? -1.15 : 1.15;

    this.playerState.x = px;
    this.playerState.y = 0;
    this.playerState.z = server === 'player' ? 3.2 : 3.9;
    this.playerState.vx = 0;
    this.playerState.vy = 0;
    this.playerState.vz = 0;
    this.playerState.swingTimer = 0;
    this.playerState.lungeTimer = 0;

    this.aiState.x = ax;
    this.aiState.y = 0;
    this.aiState.z = server === 'ai' ? -3.2 : -3.9;
    this.aiState.vx = 0;
    this.aiState.vy = 0;
    this.aiState.vz = 0;
    this.aiState.swingTimer = 0;
    this.aiState.lungeTimer = 0;

    // Between-point breather: recover partial stamina based on each character's Stamina stat
    this.playerState.stamina = Math.min(
      100,
      this.playerState.stamina + 9 + this.playerState.params.staminaRegen * 0.9,
    );
    this.aiState.stamina = Math.min(
      100,
      this.aiState.stamina + 9 + this.aiState.params.staminaRegen * 0.9,
    );

    this.positionShuttleForServe();
    this.shuttleVel.set(0, 0, 0);
    this.resetTrail();
  }

  private positionShuttleForServe(): void {
    const actor = this.server === 'player' ? this.playerState : this.aiState;
    const dir = this.server === 'player' ? -1 : 1;
    const hand =
      this.server === 'player'
        ? this.playerHand
        : getCharacter(this.aiId).hand;
    const handX = hand === 'L' ? -0.36 : 0.36;
    this.shuttlePos.set(
      actor.x + (this.server === 'player' ? handX : -handX),
      1.18,
      actor.z + dir * 0.45,
    );
  }

  private resetTrail(): void {
    for (let i = 0; i < TRAIL_POINTS; i++) {
      this.trailHistory[i].copy(this.shuttlePos);
      const base = i * 6;
      this.trailPositions[base] = this.shuttlePos.x;
      this.trailPositions[base + 1] = this.shuttlePos.y;
      this.trailPositions[base + 2] = this.shuttlePos.z;
      this.trailPositions[base + 3] = this.shuttlePos.x;
      this.trailPositions[base + 4] = this.shuttlePos.y;
      this.trailPositions[base + 5] = this.shuttlePos.z;
    }
    this.trailRibbon.geometry.attributes.position.needsUpdate = true;
  }

  private awardPoint(winner: 'player' | 'ai', reason: string): void {
    if (this.rallyState === 'dead' || this.phase !== 'playing') return;
    this.rallyState = 'dead';
    this.pointEndTimer = 1.65;
    this.crowdExcite = 1.0;

    if (this.rallyCount > this.matchLongestRally) {
      this.matchLongestRally = this.rallyCount;
    }

    if (this.mode === 'practice') {
      this.showCallout(reason || 'LATIHAN LAGI', undefined, 'cyan');
      this.server = 'player';
      return;
    }

    if (winner === 'player') {
      this.playerScore += 1;
      this.playerState.celebrateTimer = 0.9;
      this.sound.playPointChime(true);
      this.sound.playCrowdCheer(0.85);
      const winLabel =
        reason === 'OUT SAMPING!' ||
        reason === 'OUT BELAKANG!' ||
        reason.startsWith('SERVIS')
          ? `${reason} — POIN!`
          : reason === 'OUT'
            ? 'BOLA KELUAR — POIN!'
            : 'POIN UNTUKMU!';
      this.showCallout(
        winLabel,
        `${this.playerScore} - ${this.aiScore}`,
        'emerald',
      );
    } else {
      this.aiScore += 1;
      this.aiState.celebrateTimer = 0.9;
      this.sound.playPointChime(false);
      this.sound.playCrowdCheer(0.45);
      this.showCallout(
        reason || 'POIN LAWAN',
        `${this.playerScore} - ${this.aiScore}`,
        'crimson',
      );
    }

    this.server = winner;
    this.emitHud(true);
  }

  private checkMatchWin(): boolean {
    if (this.mode === 'practice') return false;
    const cap = this.targetPoints === 11 ? 15 : 30;
    const pWin =
      (this.playerScore >= this.targetPoints && this.playerScore - this.aiScore >= 2) ||
      this.playerScore >= cap;
    const aWin =
      (this.aiScore >= this.targetPoints && this.aiScore - this.playerScore >= 2) ||
      this.aiScore >= cap;

    if (!pWin && !aWin) return false;

    const playerWon = pWin;
    this.playerSets = playerWon ? 1 : 0;
    this.aiSets = playerWon ? 0 : 1;

    this.progress.totalMatches += 1;
    if (playerWon) {
      this.progress.totalWins += 1;
      if (this.mode === 'tournament') {
        const cur = this.tournamentBracket[this.tournamentRound];
        if (cur) {
          cur.completed = true;
          cur.won = true;
          cur.scoreText = `${this.playerScore}–${this.aiScore}`;
        }
        if (this.tournamentRound === this.tournamentBracket.length - 1) {
          this.progress.tournamentTitles += 1;
        }
      }
    } else if (this.mode === 'tournament') {
      const cur = this.tournamentBracket[this.tournamentRound];
      if (cur) {
        cur.completed = true;
        cur.won = false;
        cur.scoreText = `${this.playerScore}–${this.aiScore}`;
      }
    }

    if (this.matchFastestSmash > this.progress.bestSmashKmh) {
      this.progress.bestSmashKmh = this.matchFastestSmash;
    }
    saveProgress(this.progress);

    this.matchStats = {
      playerScore: this.playerScore,
      aiScore: this.aiScore,
      playerSets: this.playerSets,
      aiSets: this.aiSets,
      fastestSmashKmh: this.matchFastestSmash,
      playerSmashes: this.matchPlayerSmashes,
      playerSpecials: this.matchPlayerSpecials,
      longestRally: this.matchLongestRally,
      perfectHits: this.matchPerfectHits,
      backhandHits: this.matchBackhandHits,
      playerWon,
    };

    this.phase = 'matchEnd';
    this.crowdExcite = 1.6;
    this.sound.playCrowdCheer(playerWon ? 1.2 : 0.6);
    this.emitHud(true);
    return true;
  }

  // -------------------- Shot Mechanics --------------------

  private getAimSteerX(): number {
    let steer = this.touchMove.x;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer += 1;
    return Math.max(-1, Math.min(1, steer));
  }

  private getMoveInput(): { x: number; z: number } {
    let x = this.touchMove.x;
    let z = this.touchMove.z;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1;
    const mag = Math.hypot(x, z);
    if (mag > 1) {
      x /= mag;
      z /= mag;
    }
    return { x, z };
  }

  private isBackhandSide(side: 'player' | 'ai'): boolean {
    const actor = side === 'player' ? this.playerState : this.aiState;
    const hand = side === 'player' ? this.playerHand : getCharacter(this.aiId).hand;
    const dx = this.shuttlePos.x - actor.x;
    if (side === 'player') {
      // Facing -Z: right-hander forehand is +X, backhand is -X
      return hand === 'R' ? dx < -0.18 : dx > 0.18;
    } else {
      // Facing +Z: right-hander forehand is -X, backhand is +X
      return hand === 'R' ? dx > 0.18 : dx < -0.18;
    }
  }

  private canPlayerHitShuttle(): boolean {
    if (this.rallyState === 'serving') return this.server === 'player';
    if (this.rallyState !== 'rally') return false;
    if (this.lastHitter === 'player' || this.hitCooldown > 0) return false;
    if (this.shuttlePos.z < -0.15) return false;
    const horizDist = Math.hypot(
      this.shuttlePos.x - this.playerState.x,
      this.shuttlePos.z - this.playerState.z,
    );
    const vertReach = this.playerState.y + 3.05;
    return horizDist < 2.25 && this.shuttlePos.y < vertReach && this.shuttlePos.y > 0.08;
  }

  private attemptPlayerShot(requested: ShotType): void {
    const pChar = getCharacter(this.playerId);

    // Handle serve! Always obeys diagonal singles service box rules
    if (this.rallyState === 'serving') {
      if (this.server !== 'player') return;
      const steer = this.getAimSteerX();
      this.pendingServeDepth =
        requested === 'clear'
          ? 'high'
          : requested === 'drop' || requested === 'net'
            ? 'short'
            : 'normal';
      this.executeShot('player', 'serve', steer, 'GOOD', false, false);
      this.rallyState = 'rally';
      this.showCallout(
        this.pendingServeDepth === 'high'
          ? 'SERVIS TINGGI SILANG'
          : this.pendingServeDepth === 'short'
            ? 'SERVIS PENDEK SILANG'
            : 'SERVIS SILANG!',
        undefined,
        'white',
      );
      return;
    }

    if (this.rallyState !== 'rally' || this.lastHitter === 'player' || this.hitCooldown > 0) {
      return;
    }

    // Play a quick visual swing whiff even if slightly early/out of range
    const isBackhand = this.isBackhandSide('player');
    const horizDist = Math.hypot(
      this.shuttlePos.x - this.playerState.x,
      this.shuttlePos.z - this.playerState.z,
    );
    const vertReach = this.playerState.y + 3.1;

    if (horizDist > 2.35 || this.shuttlePos.z < -0.15 || this.shuttlePos.y > vertReach) {
      this.playerState.swingTimer = 0.28;
      this.playerState.swingDuration = 0.28;
      this.playerState.swingType = requested;
      this.playerState.swingBackhand = isBackhand;
      return;
    }

    let finalType = requested;
    this.pendingDefenseCallout = null;
    if (requested === 'special') {
      if (this.playerState.energy < 99.5) {
        this.showCallout('ENERGI BELUM PENUH', `${Math.round(this.playerState.energy)}%`, 'amber');
        return;
      }
      finalType = 'special';
    } else {
      const resolved = this.resolveRealisticShot(
        requested,
        this.shuttlePos.y,
        Math.abs(this.shuttlePos.z),
        this.lastShotType,
      );
      finalType = resolved.type;
      this.pendingDefenseCallout = resolved.callout;
    }

    // Smooth athletic lunge step toward shuttle when reaching out (drains stamina!)
    if (horizDist > 0.65) {
      const lungeFrac = Math.min(0.62, (horizDist - 0.35) / horizDist);
      this.playerState.lungeDx = (this.shuttlePos.x - this.playerState.x) * lungeFrac;
      this.playerState.lungeDz = (this.shuttlePos.z - this.playerState.z) * lungeFrac;
      this.playerState.lungeTimer = 0.24;
      this.playerState.stamina = Math.max(
        5,
        this.playerState.stamina - 4.2 * this.playerState.params.staminaDrain,
      );
    }

    // Timing quality evaluation
    let quality: 'PERFECT' | 'GOOD' | 'EARLY' = 'GOOD';
    if (horizDist < 1.05 && this.shuttlePos.y > 0.85) {
      quality = 'PERFECT';
      this.matchPerfectHits += 1;
    } else if (horizDist > 1.75) {
      quality = 'EARLY';
    }

    // Jump Smash scales with stamina and requires at least 18% physical stamina
    const playerFatigue = getFatigueFactor(this.playerState.stamina);
    const shouldJump =
      this.playerState.stamina >= 18 &&
      ((finalType === 'smash' && this.shuttlePos.y > 1.55 && this.playerState.y < 0.15) ||
        (finalType === 'special' &&
          (pChar.id === 'raka' || pChar.id === 'arjun' || pChar.id === 'viktor') &&
          this.playerState.y < 0.15));

    if (shouldJump) {
      this.playerState.vy =
        this.playerState.params.jumpVelocity * (0.76 + 0.24 * playerFatigue.powerMult);
      this.playerState.stamina = Math.max(
        5,
        this.playerState.stamina - 9.5 * this.playerState.params.staminaDrain,
      );
      // Slight contact lift for airborne impact drama
      this.shuttlePos.y = Math.max(this.shuttlePos.y, 2.25);
    }

    if (isBackhand) this.matchBackhandHits += 1;

    const steer = this.getAimSteerX();
    this.executeShot('player', finalType, steer, quality, isBackhand, shouldJump);
  }

  /**
   * Enforces realistic badminton shot-response constraints based on incoming shot type,
   * shuttle height, and distance from the net (e.g., you cannot smash a smash back!).
   */
  private resolveRealisticShot(
    requested: ShotType,
    shuttleY: number,
    shuttleAbsZ: number,
    incomingType: ShotType,
  ): { type: ShotType; callout: string | null } {
    const incomingSmash = incomingType === 'smash' || incomingType === 'special';
    const incomingNet = incomingType === 'net';

    // 1. Defending an incoming SMASH / power special: max counter is Drive, Block Net, Lift, or Clear
    if (incomingSmash) {
      if (requested === 'smash') {
        if (shuttleAbsZ <= 2.35) {
          return { type: 'net', callout: 'BLOCK NET!' };
        }
        if (shuttleY >= 1.16) {
          return { type: 'drive', callout: 'COUNTER DRIVE!' };
        }
        return { type: 'lift', callout: 'DEFENSE LIFT!' };
      }
      if (requested === 'drop') {
        return shuttleAbsZ <= 2.6 || shuttleY < 1.38
          ? { type: 'net', callout: 'BLOCK NET!' }
          : { type: 'lift', callout: 'DEFENSE LIFT!' };
      }
      if (requested === 'clear' && shuttleY < 1.48) {
        return { type: 'lift', callout: 'DEFENSE LIFT!' };
      }
      return { type: requested, callout: null };
    }

    // 2. Defending a tight front-court NET shot or low underhand shuttle
    if (incomingNet || shuttleAbsZ < 2.35) {
      if (requested === 'smash' && shuttleY < 1.62) {
        return shuttleY < 1.28
          ? { type: 'net', callout: 'BALAS NET!' }
          : { type: 'drive', callout: 'NET PUSH!' };
      }
      if (requested === 'clear' && shuttleY < 1.48) {
        return { type: 'lift', callout: 'LIFT!' };
      }
      if (requested === 'drop' && shuttleY < 1.28) {
        return { type: 'net', callout: 'NET SHOT!' };
      }
    }

    // 3. Cannot overhead-smash or overhead-drop a waist/knee-low shuttle anywhere on court
    if (requested === 'smash' && shuttleY < 1.52) {
      if (shuttleY >= 1.14) {
        return { type: 'drive', callout: 'DRIVE DATAR!' };
      }
      return { type: 'lift', callout: 'LIFT!' };
    }
    if (requested === 'drop' && shuttleY < 1.22) {
      return { type: 'net', callout: null };
    }
    if (requested === 'clear' && shuttleY < 1.22) {
      return { type: 'lift', callout: null };
    }

    // 4. Flat incoming drive: keep fast waist-level response realistic
    if (incomingType === 'drive' && requested === 'smash' && shuttleY < 1.68) {
      return { type: 'drive', callout: 'COUNTER DRIVE!' };
    }

    return { type: requested, callout: null };
  }

  private executeShot(
    side: 'player' | 'ai',
    type: ShotType,
    steerX: number,
    quality: 'PERFECT' | 'GOOD' | 'EARLY',
    isBackhand: boolean,
    isJump: boolean,
  ): void {
    const actor = side === 'player' ? this.playerState : this.aiState;
    const opp = side === 'player' ? this.aiState : this.playerState;
    const char = getCharacter(side === 'player' ? this.playerId : this.aiId);
    const params = actor.params;
    const toDir = side === 'player' ? -1 : 1; // direction toward opponent court along Z

    // Update swing animation
    actor.swingType = type;
    actor.swingBackhand = isBackhand;
    actor.swingDuration = type === 'smash' || type === 'special' ? 0.36 : 0.3;
    actor.swingTimer = actor.swingDuration;

    // Reset net clip flag
    this.netClippedThisFlight = false;
    this.hitCooldown = 0.28;
    this.lastHitter = side;
    this.lastShotType = type;
    this.rallyCount += 1;

    // Compute stamina & energy scaled by character chart stats and physical fatigue
    const staminaCost =
      type === 'smash'
        ? isJump
          ? 8.5
          : 6.2
        : type === 'special'
          ? 6
          : type === 'drive'
            ? 3.8
            : type === 'clear' || type === 'lift'
              ? 3.2
              : 2.0;
    actor.stamina = Math.max(5, actor.stamina - staminaCost * params.staminaDrain);
    const fatigue = getFatigueFactor(actor.stamina);
    const staminaEff = fatigue.powerMult;
    const backhandEff = isBackhand ? params.backhandFactor : 1.0;
    const qualityEff = quality === 'PERFECT' ? 1.1 : quality === 'EARLY' ? 0.9 : 1.0;

    if (type === 'special') {
      actor.energy = 0;
      actor.energyWasFull = false;
      if (side === 'player') this.matchPlayerSpecials += 1;
      // Sora special instantly refreshes stamina!
      if (char.id === 'sora') {
        actor.stamina = 100;
      }
      // Arjun special drains opponent stamina!
      if (char.id === 'arjun') {
        opp.stamina = Math.max(10, opp.stamina - 32);
      }
    } else {
      const eGain =
        params.energyGain *
        (quality === 'PERFECT' ? 1.3 : 1.0) *
        (type === 'smash' ? 1.15 : 1.0);
      actor.energy = Math.min(100, actor.energy + eGain);
      if (actor.energy >= 99.5 && !actor.energyWasFull) {
        actor.energyWasFull = true;
        if (side === 'player') {
          this.sound.playEnergyReady();
          this.showBanner(`SPECIAL SIAP — ${char.specialName.toUpperCase()} [E]`, 'amber');
        }
      }
    }

    // Choose target landing coordinate on opponent side (fatigue slightly widens scatter!)
    const maxSafeX = SINGLES_HALF_W - 0.34;
    const fatigueScatterBoost = 1 + (1 - fatigue.accuracyMult) * 1.45;
    const scatter =
      (Math.random() - 0.5) *
      params.controlScatter *
      (isBackhand ? 1.25 : 0.9) *
      fatigueScatterBoost;
    let targetX = THREE.MathUtils.clamp(steerX * 2.05 + scatter, -maxSafeX, maxSafeX);
    let targetZ = 3.8 * toDir;
    let flightTime = 1.0;
    let trailHex = 0xf8fafc;
    let displayLabel = 'CLEAR';
    let speedMultiplier = 1.0;

    if (type === 'serve') {
      // Strict BWF diagonal singles service box targeting
      this.serveInFlight = true;
      this.serveSideServer = side;
      this.serveTargetSignX = this.getServeTargetSignX(side);
      const boxSign = this.serveTargetSignX;
      const boxCenterX = boxSign * (SINGLES_HALF_W * 0.5);
      const halfSpanX = SINGLES_HALF_W * 0.5 - 0.28;
      targetX = THREE.MathUtils.clamp(
        boxCenterX + steerX * halfSpanX,
        boxSign > 0 ? 0.28 : -SINGLES_HALF_W + 0.28,
        boxSign > 0 ? SINGLES_HALF_W - 0.28 : -0.28,
      );
      if (this.pendingServeDepth === 'short') {
        targetZ = (SHORT_SERVICE_Z + 0.34 + Math.random() * 0.38) * toDir;
        flightTime = 1.06;
        displayLabel = 'SERVIS PENDEK';
      } else if (this.pendingServeDepth === 'high') {
        targetZ = (5.25 + Math.random() * 0.85) * toDir;
        flightTime = 1.72;
        displayLabel = 'SERVIS TINGGI';
      } else {
        targetZ = (3.15 + Math.random() * 1.25) * toDir;
        flightTime = 1.28;
        displayLabel = 'SERVIS SILANG';
      }
      trailHex = 0xdbeafe;
    } else if (type === 'clear') {
      this.serveInFlight = false;
      targetZ = (5.45 + Math.random() * 0.65) * toDir;
      targetX = THREE.MathUtils.clamp(steerX * 1.9 + scatter * 0.8, -maxSafeX, maxSafeX);
      flightTime = 1.82 / (0.88 + 0.12 * staminaEff);
      displayLabel = isBackhand ? 'BACKHAND CLEAR' : 'CLEAR';
      trailHex = 0xbae6fd;
    } else if (type === 'drop') {
      this.serveInFlight = false;
      const tight = params.dropTightness;
      targetZ = (1.15 + (1 - tight) * 1.1 + Math.random() * 0.45) * toDir;
      targetX = THREE.MathUtils.clamp(
        steerX * 2.1 + (Math.abs(steerX) < 0.2 ? (opp.x > 0 ? -1.45 : 1.45) : 0) + scatter * 0.6,
        -maxSafeX,
        maxSafeX,
      );
      flightTime = 1.16 - (tight - 0.72) * 0.22;
      displayLabel = isBackhand ? 'BACKHAND DROP' : 'DROP SHOT';
      trailHex = 0x2dd4bf;
    } else if (type === 'net') {
      this.serveInFlight = false;
      const tight = params.dropTightness;
      targetZ = (0.72 + (1 - tight) * 0.55 + Math.random() * 0.22) * toDir;
      targetX = THREE.MathUtils.clamp(
        steerX * 1.85 + (Math.abs(steerX) < 0.2 ? -opp.x * 0.65 : 0),
        -2.05,
        2.05,
      );
      flightTime = 0.92;
      displayLabel = 'NET SHOT';
      trailHex = 0x5eead4;
    } else if (type === 'lift') {
      // High underhand front-court lob deep to opponent baseline
      this.serveInFlight = false;
      targetZ = (5.65 + Math.random() * 0.55) * toDir;
      targetX = THREE.MathUtils.clamp(
        steerX * 1.95 + (Math.abs(steerX) < 0.2 ? -opp.x * 0.45 : 0) + scatter * 0.85,
        -maxSafeX,
        maxSafeX,
      );
      flightTime = 1.92 / (0.86 + 0.14 * staminaEff);
      displayLabel = isBackhand ? 'BACKHAND LIFT' : 'LIFT LOB';
      trailHex = 0x818cf8;
    } else if (type === 'drive') {
      this.serveInFlight = false;
      // Flat, fast horizontal drive skimming straight over the net toward deep mid/back court
      targetZ = (4.25 + Math.random() * 1.15) * toDir;
      const straightX = actor.x * 0.65;
      const aimX = Math.abs(steerX) < 0.2 ? straightX : steerX * 2.15;
      targetX = THREE.MathUtils.clamp(aimX + scatter * 0.45, -maxSafeX, maxSafeX);
      flightTime = 0.64 / (qualityEff * backhandEff * staminaEff * 0.96);
      displayLabel = isBackhand ? 'BACKHAND DRIVE' : 'DRIVE';
      trailHex = 0x38bdf8;
      speedMultiplier = 1.24 * (0.86 + 0.14 * staminaEff);
    } else if (type === 'smash') {
      this.serveInFlight = false;
      if (side === 'player') this.matchPlayerSmashes += 1;
      // Steer sharp cross-court or aim away from opponent if neutral
      const autoAim = Math.abs(steerX) < 0.2 ? (opp.x >= 0 ? -1.55 : 1.55) : steerX * 2.2;
      targetX = THREE.MathUtils.clamp(autoAim + scatter * 0.55, -maxSafeX, maxSafeX);
      targetZ = (isJump ? 3.25 + Math.random() * 1.1 : 4.05 + Math.random() * 1.2) * toDir;
      const baseTime = isJump ? 0.5 : 0.59;
      const powerBoost = 0.8 + 0.28 * (char.stats.power / 100);
      flightTime = baseTime / (powerBoost * qualityEff * backhandEff * staminaEff);
      displayLabel = isJump ? 'JUMP SMASH' : isBackhand ? 'BACKHAND SMASH' : 'SMASH';
      trailHex = isJump ? 0xff521b : 0xf59e0b;
      speedMultiplier = isJump ? 1.48 : 1.34;
    } else if (type === 'special') {
      this.serveInFlight = false;
      trailHex = new THREE.Color(char.specialColor).getHex();
      displayLabel = char.specialName.toUpperCase();
      if (char.id === 'dara') {
        targetZ = 0.62 * toDir;
        targetX = opp.x >= 0 ? -1.75 : 1.75;
        flightTime = 0.86;
        speedMultiplier = 1.04;
      } else if (char.id === 'meiling') {
        targetZ = 1.25 * toDir;
        targetX = opp.x >= 0 ? -2.1 : 2.1;
        flightTime = 0.82;
        speedMultiplier = 1.16;
      } else if (char.id === 'sora') {
        targetZ = 4.9 * toDir;
        targetX = opp.x >= 0 ? -2.05 : 2.05;
        flightTime = 0.55;
        speedMultiplier = 1.42;
      } else if (char.id === 'viktor') {
        targetZ = 3.55 * toDir;
        targetX = opp.x >= 0 ? -2.3 : 2.3;
        flightTime = 0.49;
        speedMultiplier = 1.56;
      } else {
        // Raka & Arjun meteor/ironwall smash
        targetZ = (char.id === 'raka' ? 2.95 : 4.85) * toDir;
        targetX = opp.x >= 0 ? -1.85 : 1.85;
        flightTime = char.id === 'raka' ? 0.44 : 0.5;
        speedMultiplier = 1.66;
      }
    }

    // Ensure launch point clears the net nicely for defensive/serve shots
    const startPos = _v1.copy(this.shuttlePos);
    if (type === 'smash' || (type === 'special' && (char.id === 'raka' || char.id === 'arjun' || char.id === 'viktor'))) {
      startPos.y = Math.max(startPos.y, isJump ? 2.55 : 2.15);
      this.shuttlePos.y = startPos.y;
    } else if (type === 'net' || type === 'drop') {
      startPos.y = Math.max(startPos.y, 1.35);
      this.shuttlePos.y = startPos.y;
    } else if (type === 'lift') {
      startPos.y = Math.max(startPos.y, 1.05);
      this.shuttlePos.y = startPos.y;
    } else if (type === 'drive') {
      startPos.y = Math.max(startPos.y, 1.48);
      this.shuttlePos.y = startPos.y;
    }

    solveShotVelocity(startPos, targetX, 0.05, targetZ, flightTime, this.shuttleVel);

    // Guarantee mid-flight clears the net tape for non-risky shots
    const tToNet = Math.abs(startPos.z) / Math.max(1.5, Math.abs(this.shuttleVel.z));
    if (tToNet > 0 && tToNet < flightTime) {
      const yAtNet = startPos.y + this.shuttleVel.y * tToNet - 0.5 * GRAVITY * tToNet * tToNet;
      const minNetClear =
        type === 'net'
          ? NET_HEIGHT_CENTER + 0.14
          : type === 'drive'
            ? NET_HEIGHT_CENTER + 0.19
            : type === 'lift'
              ? NET_HEIGHT_CENTER + 0.68
              : NET_HEIGHT_CENTER + 0.32;
      if (yAtNet < minNetClear) {
        const extraVy = (minNetClear - yAtNet) / tToNet;
        this.shuttleVel.y += extraVy * (type === 'drive' ? 1.04 : 1.15);
      }
    }

    // Compute believable broadcast radar speed (km/h)
    const rawSpeed = this.shuttleVel.length();
    const radarKmh = Math.round(
      Math.min(
        428,
        Math.max(
          52,
          rawSpeed * 12.2 * speedMultiplier * (type === 'special' ? 1.1 : 1.0),
        ),
      ),
    );
    this.lastShotSpeedKmh = radarKmh;
    this.lastShotLabel = displayLabel;

    if (side === 'player' && (type === 'smash' || type === 'special') && radarKmh > this.matchFastestSmash) {
      this.matchFastestSmash = radarKmh;
    }

    // Trail color, ribbon width & bloom glow
    this.activeTrailColor.setHex(trailHex);
    this.activeTrailWidth =
      type === 'special' ? 0.24 : type === 'smash' ? (isJump ? 0.18 : 0.14) : type === 'drive' ? 0.1 : 0.065;
    (this.shuttleGlow.material as THREE.MeshBasicMaterial).color.setHex(trailHex);
    (this.shuttleGlow.material as THREE.MeshBasicMaterial).opacity =
      type === 'special' ? 0.65 : type === 'smash' ? 0.42 : type === 'drive' ? 0.24 : 0.0;

    // Audio, particles, hitstop & camera shake
    const isSmashLike = type === 'smash' || (type === 'special' && speedMultiplier >= 1.4);
    this.sound.playRacketHit(
      type === 'special' ? 1.35 : type === 'smash' ? (isJump ? 1.2 : 1.0) : 0.72,
      isSmashLike,
      type === 'special',
      isBackhand,
    );

    if (isJump) {
      this.spawnPuffs(actor.x, 0.12, actor.z, 4, 0.55);
    }
    if (actor.stamina < 30) {
      this.spawnPuffs(actor.x, 1.5, actor.z, 2, 0.22);
    }

    if (isSmashLike || type === 'special' || quality === 'PERFECT') {
      this.spawnSparks(
        this.shuttlePos,
        trailHex,
        type === 'special' ? 32 : type === 'smash' ? 18 : 10,
        type === 'special' ? 8.2 : 5.5,
      );
      this.triggerShockwave(this.shuttlePos, trailHex);
    }

    const tiredTag = fatigue.level === 'exhausted' ? ' · LELAH' : '';
    const defenseNote = side === 'player' ? this.pendingDefenseCallout : null;
    if (side === 'player') this.pendingDefenseCallout = null;

    if (defenseNote) {
      this.showCallout(
        defenseNote,
        type === 'drive'
          ? `${radarKmh} km/h${tiredTag}`
          : type === 'lift'
            ? `Bola Tinggi Belakang${tiredTag}`
            : `Tahan Tipis di Net${tiredTag}`,
        'cyan',
      );
    } else if (type === 'special') {
      this.hitstopTimer = 0.062;
      this.shakeTimer = 0.28;
      this.shakeStrength = 0.26;
      this.fovKick = 5.5;
      this.showCallout(`${char.specialName.toUpperCase()}!`, `${radarKmh} km/h`, 'amber');
    } else if (type === 'smash') {
      this.hitstopTimer = isJump ? 0.042 : 0.025;
      this.shakeTimer = isJump ? 0.18 : 0.11;
      this.shakeStrength = isJump ? 0.16 : 0.09;
      this.fovKick = isJump ? 3.8 : 2.0;
      if (side === 'player') {
        this.showCallout(
          isJump ? 'JUMP SMASH!' : 'SMASH!',
          `${radarKmh} km/h${isBackhand ? ' · BACKHAND' : ''}${tiredTag}`,
          'amber',
        );
      }
    } else if (type === 'drive') {
      this.shakeTimer = 0.06;
      this.shakeStrength = 0.04;
      this.fovKick = 1.1;
      if (side === 'player') {
        this.showCallout(
          isBackhand ? 'BACKHAND DRIVE!' : 'DRIVE!',
          `${radarKmh} km/h${tiredTag}`,
          'cyan',
        );
      }
    } else if (type === 'lift' && side === 'player') {
      this.showCallout(
        isBackhand ? 'BACKHAND LIFT!' : 'LIFT!',
        `Bola Tinggi Belakang${tiredTag}`,
        'cyan',
      );
    } else if (side === 'player' && quality === 'PERFECT') {
      this.showCallout(
        isBackhand ? 'BACKHAND PERFECT!' : 'PERFECT!',
        displayLabel,
        'emerald',
      );
    } else if (side === 'player' && isBackhand) {
      this.showCallout('BACKHAND', displayLabel, 'cyan');
    }

    // Update predicted landing & prepare AI reaction immediately
    predictLanding(this.shuttlePos, this.shuttleVel, this.shuttleLanding);
    if (side === 'player') {
      this.prepareAiResponse();
    }

    this.emitHud(true);
  }

  private prepareAiResponse(): void {
    const diff = this.difficulty;
    const aiChar = getCharacter(this.aiId);
    const statSpeed = aiChar.stats.speed / 100;
    const baseDelay =
      this.mode === 'practice'
        ? 0.15
        : diff === 'easy'
          ? 0.36
          : diff === 'medium'
            ? 0.24
            : 0.15;
    this.aiReactionTimer = Math.max(0.08, baseDelay - statSpeed * 0.06);

    // Slight realistic chance AI fails to chase down an ultra-fast special or corner smash
    const smashPressure =
      this.lastShotType === 'special'
        ? 0.34
        : this.lastShotType === 'smash'
          ? 0.15
          : 0.02;
    const diffResist =
      this.mode === 'practice'
        ? 0.0
        : diff === 'easy'
          ? 1.45
          : diff === 'medium'
            ? 0.85
            : 0.42;
    this.aiWillMiss = Math.random() < smashPressure * diffResist;

    const jitter = diff === 'easy' ? 0.45 : diff === 'medium' ? 0.22 : 0.08;
    this.aiTargetX = THREE.MathUtils.clamp(
      this.shuttleLanding.x + (Math.random() - 0.5) * jitter,
      -SINGLES_HALF_W + 0.15,
      SINGLES_HALF_W - 0.15,
    );
    this.aiTargetZ = THREE.MathUtils.clamp(
      this.shuttleLanding.z + (Math.random() - 0.5) * jitter,
      -COURT_HALF_L + 0.2,
      -0.65,
    );
    if (this.aiWillMiss) {
      // Lag behind slightly on the side opposite to the shuttle
      this.aiTargetX *= 0.55;
    }

    // Decide realistic tactical shot choice based on incoming shot & court zone
    const incomingSmash = this.lastShotType === 'smash' || this.lastShotType === 'special';
    if (this.mode === 'practice') {
      this.aiPlannedShot = incomingSmash
        ? Math.random() < 0.7 ? 'lift' : 'drive'
        : Math.random() < 0.65 ? 'clear' : 'drop';
    } else if (incomingSmash) {
      // Realistic smash defense: never smash back!
      const rs = Math.random();
      this.aiPlannedShot =
        rs < 0.42 ? 'lift' : rs < 0.68 ? 'net' : rs < 0.9 ? 'drive' : 'clear';
    } else if (this.aiState.energy >= 99.5 && diff !== 'easy' && Math.random() < 0.52) {
      this.aiPlannedShot = 'special';
    } else if (this.lastShotType === 'net' || this.shuttleLanding.z > -2.3) {
      const rf = Math.random();
      this.aiPlannedShot = rf < 0.42 ? 'net' : rf < 0.84 ? 'lift' : 'drive';
    } else if (this.lastShotType === 'drive') {
      const rd = Math.random();
      this.aiPlannedShot = rd < 0.46 ? 'drive' : rd < 0.72 ? 'lift' : rd < 0.88 ? 'net' : 'drop';
    } else if (this.shuttleLanding.z < -4.8) {
      this.aiPlannedShot = Math.random() < 0.58 ? 'clear' : 'drop';
    } else {
      const r = Math.random();
      this.aiPlannedShot =
        r < (diff === 'hard' ? 0.44 : diff === 'medium' ? 0.3 : 0.14)
          ? 'smash'
          : r < 0.64
            ? 'drop'
            : r < 0.82
              ? 'drive'
              : 'clear';
    }
  }

  // -------------------- VFX Pools --------------------

  private spawnSparks(
    origin: THREE.Vector3,
    colorHex: number,
    count: number,
    speed: number,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.sparks.length && spawned < count; i++) {
      const sp = this.sparks[i];
      if (!sp.active) {
        sp.active = true;
        sp.life = 0;
        sp.maxLife = 0.25 + Math.random() * 0.24;
        sp.x = origin.x;
        sp.y = origin.y;
        sp.z = origin.z;
        const theta = Math.random() * Math.PI * 2;
        const phi = (Math.random() - 0.3) * Math.PI;
        const spd = speed * (0.45 + Math.random() * 0.8);
        sp.vx = Math.cos(theta) * Math.cos(phi) * spd;
        sp.vy = Math.sin(phi) * spd + 1.5;
        sp.vz = Math.sin(theta) * Math.cos(phi) * spd;
        sp.color.setHex(colorHex);
        this.sparkMesh.setColorAt(i, sp.color);
        spawned++;
      }
    }
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
  }

  private spawnPuffs(
    x: number,
    y: number,
    z: number,
    count: number,
    scale: number,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.puffs.length && spawned < count; i++) {
      const pf = this.puffs[i];
      if (!pf.active) {
        pf.active = true;
        pf.life = 0;
        pf.maxLife = 0.35 + Math.random() * 0.2;
        const a = Math.random() * Math.PI * 2;
        pf.x = x + Math.cos(a) * 0.16;
        pf.y = y;
        pf.z = z + Math.sin(a) * 0.16;
        pf.vx = Math.cos(a) * (0.6 + Math.random() * 0.9);
        pf.vy = 0.35 + Math.random() * 0.4;
        pf.vz = Math.sin(a) * (0.6 + Math.random() * 0.9);
        pf.baseScale = scale * (0.75 + Math.random() * 0.5);
        spawned++;
      }
    }
  }

  private triggerShockwave(origin: THREE.Vector3, colorHex: number): void {
    this.shockwaveRing.position.copy(origin);
    this.shockwaveRing.lookAt(this.camera.position);
    (this.shockwaveRing.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
    this.shockwaveRing2.position.copy(origin);
    this.shockwaveRing2.lookAt(this.camera.position);
    this.shockwaveLife = 0.36;
  }

  private showCallout(
    label: string,
    sublabel: string | undefined,
    tone: CalloutEvent['tone'],
  ): void {
    this.calloutId += 1;
    this.callout = { id: this.calloutId, label, sublabel, tone };
    this.calloutExpireAt = this.elapsed + 1.05;
  }

  private showBanner(
    text: string,
    tone: 'emerald' | 'crimson' | 'amber' | 'cyan',
  ): void {
    this.bannerId += 1;
    this.banner = { id: this.bannerId, text, tone };
    this.bannerExpireAt = this.elapsed + 1.55;
  }

  // -------------------- Per-Frame Update --------------------

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (this.phase !== 'paused') {
      this.elapsed += dt;
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
      } else {
        this.stepSimulation(dt);
      }
    }

    this.updateVisuals(dt);
    this.updateCamera(dt);
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.elapsed - this.lastHudPush > 0.085) {
      this.emitHud(false);
    }

    this.scheduleNextFrame();
  }

  private stepSimulation(dt: number): void {
    if (this.phase !== 'playing') {
      // Gentle idle stadium ambiance during menu / select / matchEnd
      this.crowdExcite = Math.max(0.08, this.crowdExcite - dt * 0.4);
      this.shuttleSpin += dt * 2.5;
      return;
    }

    this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    this.crowdExcite = Math.max(0.06, this.crowdExcite - dt * 0.5);

    // 1. Update Player movement (affected by real physical fatigue!)
    const move = this.getMoveInput();
    const pFatigue = getFatigueFactor(this.playerState.stamina);
    const pSpeed = this.playerState.params.moveSpeed * pFatigue.speedMult;
    this.playerState.vx = THREE.MathUtils.damp(this.playerState.vx, move.x * pSpeed, 9.2, dt);
    this.playerState.vz = THREE.MathUtils.damp(this.playerState.vz, move.z * pSpeed, 9.2, dt);
    this.playerState.x += this.playerState.vx * dt;
    this.playerState.z += this.playerState.vz * dt;

    // Smooth lunge offset glide
    if (this.playerState.lungeTimer > 0) {
      this.playerState.lungeTimer -= dt;
      this.playerState.x += this.playerState.lungeDx * (dt / 0.24);
      this.playerState.z += this.playerState.lungeDz * (dt / 0.24);
    }

    // Clamp player strictly to legal service box while serving, or full court apron during rally
    if (this.rallyState === 'serving' && this.server === 'player') {
      const serverRight = this.playerScore % 2 === 0;
      const minX = serverRight ? 0.2 : -SINGLES_HALF_W + 0.2;
      const maxX = serverRight ? SINGLES_HALF_W - 0.2 : -0.2;
      this.playerState.x = THREE.MathUtils.clamp(this.playerState.x, minX, maxX);
      this.playerState.z = THREE.MathUtils.clamp(
        this.playerState.z,
        SHORT_SERVICE_Z + 0.22,
        COURT_HALF_L - 0.25,
      );
    } else {
      this.playerState.x = THREE.MathUtils.clamp(this.playerState.x, -3.7, 3.7);
      this.playerState.z = THREE.MathUtils.clamp(this.playerState.z, 0.58, COURT_HALF_L + 1.0);
    }

    // Active running drains physical stamina; standing/resting recovers it
    const pMoveMag = Math.hypot(this.playerState.vx, this.playerState.vz);
    if (this.rallyState === 'rally' && pMoveMag > 1.85) {
      const sprintFrac = Math.min(1, pMoveMag / Math.max(1, this.playerState.params.moveSpeed));
      this.playerState.stamina = Math.max(
        5,
        this.playerState.stamina - sprintFrac * 4.4 * this.playerState.params.staminaDrain * dt,
      );
    } else if (pMoveMag < 1.25) {
      this.playerState.stamina = Math.min(
        100,
        this.playerState.stamina + this.playerState.params.staminaRegen * dt,
      );
    }

    // Player gravity / jump arc + landing dust puff
    if (this.playerState.y > 0 || this.playerState.vy > 0) {
      this.playerState.y += this.playerState.vy * dt;
      this.playerState.vy -= 14.2 * dt;
      if (this.playerState.y <= 0) {
        this.playerState.y = 0;
        if (this.playerState.vy < -2.2) {
          this.playerState.landingSquash = Math.min(1.0, Math.abs(this.playerState.vy) / 6.2);
          this.spawnPuffs(this.playerState.x, 0.1, this.playerState.z, 5, 0.5);
        }
        this.playerState.vy = 0;
      }
    }

    // 2. Update AI movement & decision making
    this.stepAi(dt);

    // 3. Handle Rally States
    if (this.rallyState === 'serving') {
      this.positionShuttleForServe();
      if (this.server === 'ai') {
        this.serveWaitTimer -= dt;
        if (this.serveWaitTimer <= 0) {
          const r = Math.random();
          this.pendingServeDepth = r < 0.35 ? 'high' : r < 0.65 ? 'short' : 'normal';
          this.executeShot('ai', 'serve', (Math.random() - 0.5) * 1.4, 'GOOD', false, false);
          this.rallyState = 'rally';
        }
      }
    } else if (this.rallyState === 'rally') {
      const subDt = dt / SUBSTEPS;
      for (let s = 0; s < SUBSTEPS; s++) {
        const prevZ = this.shuttlePos.z;
        simulateShuttleStep(this.shuttlePos, this.shuttleVel, subDt);

        // Net tape crossing check
        if (prevZ * this.shuttlePos.z <= 0 && !this.netClippedThisFlight) {
          const frac = Math.abs(prevZ) / (Math.abs(prevZ) + Math.abs(this.shuttlePos.z) + 1e-6);
          const crossY = this.shuttlePos.y;
          const crossX = this.shuttlePos.x;
          if (Math.abs(crossX) < SINGLES_HALF_W + 0.55) {
            if (crossY < NET_HEIGHT_CENTER - 0.08) {
              // Hit into net mesh!
              this.netClippedThisFlight = true;
              this.netRipple = 1.0;
              this.sound.playNetTouch();
              this.shuttleVel.z *= -0.18;
              this.shuttleVel.x *= 0.35;
              this.shuttleVel.y = Math.min(this.shuttleVel.y, 0.5);
              this.shuttlePos.z = prevZ > 0 ? 0.08 : -0.08;
              if (frac >= 0) this.showCallout('SANGKUT NET!', undefined, 'crimson');
            } else if (crossY < NET_HEIGHT_CENTER + 0.06) {
              // Exciting net cord roll-over!
              this.netClippedThisFlight = true;
              this.netRipple = 0.7;
              this.sound.playNetTouch();
              this.shuttleVel.multiplyScalar(0.76);
              this.shuttleVel.y += 1.25;
              this.showCallout('NET CORD!', 'Bola Bergulir', 'amber');
            }
          }
        }

        // Floor contact -> point decided!
        if (this.shuttlePos.y <= 0.04) {
          this.shuttlePos.y = 0.04;
          this.shuttleVel.set(0, 0, 0);
          this.sound.playFloorHit();
          this.spawnSparks(this.shuttlePos, 0xf8fafc, 10, 2.8);
          this.spawnPuffs(this.shuttlePos.x, 0.08, this.shuttlePos.z, 3, 0.36);

          const sx = this.shuttlePos.x;
          const sz = this.shuttlePos.z;
          const onAiSide = sz < 0;
          const wideOut = Math.abs(sx) > SINGLES_HALF_W + LINE_TOL;
          const longOut = Math.abs(sz) > COURT_HALF_L + LINE_TOL;

          if (this.serveInFlight) {
            // Strict BWF singles diagonal service box rules
            const onReceiverSide = this.serveSideServer === 'player' ? sz < 0 : sz > 0;
            const shortFault = Math.abs(sz) < SHORT_SERVICE_Z - LINE_TOL;
            const wrongDiagonal =
              this.serveTargetSignX > 0 ? sx < -LINE_TOL : sx > LINE_TOL;

            if (!onReceiverSide) {
              this.awardPoint(this.serveSideServer === 'player' ? 'ai' : 'player', 'SERVIS SALAH!');
            } else if (shortFault) {
              this.awardPoint(this.serveSideServer === 'player' ? 'ai' : 'player', 'SERVIS PENDEK!');
            } else if (wideOut) {
              this.awardPoint(this.serveSideServer === 'player' ? 'ai' : 'player', 'SERVIS OUT SAMPING!');
            } else if (longOut) {
              this.awardPoint(this.serveSideServer === 'player' ? 'ai' : 'player', 'SERVIS OUT BELAKANG!');
            } else if (wrongDiagonal) {
              this.awardPoint(this.serveSideServer === 'player' ? 'ai' : 'player', 'SERVIS TIDAK SILANG!');
            } else {
              // Legal serve landed untouched inside diagonal box => ace!
              this.awardPoint(this.serveSideServer, 'ACE!');
            }
            this.serveInFlight = false;
          } else {
            // Standard singles rally lines: doubles side alley (|x| > 2.59) is OUT!
            if (wideOut) {
              this.awardPoint(this.lastHitter === 'player' ? 'ai' : 'player', 'OUT SAMPING!');
            } else if (longOut) {
              this.awardPoint(this.lastHitter === 'player' ? 'ai' : 'player', 'OUT BELAKANG!');
            } else {
              this.awardPoint(onAiSide ? 'player' : 'ai', onAiSide ? 'WINNER!' : 'POIN LAWAN');
            }
          }
          break;
        }
      }
    } else if (this.rallyState === 'dead') {
      this.pointEndTimer -= dt;
      if (this.pointEndTimer <= 0) {
        if (!this.checkMatchWin()) {
          this.resetRallyPositions(this.server);
          this.emitHud(true);
        }
      }
    }

    // Advance swing timers
    if (this.playerState.swingTimer > 0) {
      this.playerState.swingTimer = Math.max(0, this.playerState.swingTimer - dt);
    }
    if (this.aiState.swingTimer > 0) {
      this.aiState.swingTimer = Math.max(0, this.aiState.swingTimer - dt);
    }
    if (this.playerState.celebrateTimer > 0) this.playerState.celebrateTimer -= dt;
    if (this.aiState.celebrateTimer > 0) this.aiState.celebrateTimer -= dt;
  }

  private stepAi(dt: number): void {
    const ai = this.aiState;
    const diffMult =
      this.mode === 'practice'
        ? 0.92
        : this.difficulty === 'easy'
          ? 0.7
          : this.difficulty === 'medium'
            ? 0.86
            : 0.98;

    // Return to neutral base position when shuttle is flying away or serving
    let goalX = 0;
    let goalZ = -3.7;
    if (this.rallyState === 'rally' && this.lastHitter === 'player' && this.shuttlePos.z < 2.5) {
      if (this.aiReactionTimer > 0) {
        this.aiReactionTimer -= dt;
      } else {
        goalX = this.aiTargetX;
        goalZ = this.aiTargetZ;
      }
    } else if (this.rallyState === 'serving') {
      goalX = ai.x;
      goalZ = ai.z;
    }

    const dx = goalX - ai.x;
    const dz = goalZ - ai.z;
    const dist = Math.hypot(dx, dz);
    const aiFatigue = getFatigueFactor(ai.stamina);
    const maxSpd = ai.params.moveSpeed * diffMult * aiFatigue.speedMult;

    if (dist > 0.08) {
      const spd = Math.min(maxSpd, dist * 5.2);
      ai.vx = THREE.MathUtils.damp(ai.vx, (dx / dist) * spd, 8.4, dt);
      ai.vz = THREE.MathUtils.damp(ai.vz, (dz / dist) * spd, 8.4, dt);
    } else {
      ai.vx = THREE.MathUtils.damp(ai.vx, 0, 8.4, dt);
      ai.vz = THREE.MathUtils.damp(ai.vz, 0, 8.4, dt);
    }

    ai.x = THREE.MathUtils.clamp(ai.x + ai.vx * dt, -3.5, 3.5);
    ai.z = THREE.MathUtils.clamp(ai.z + ai.vz * dt, -COURT_HALF_L - 0.85, -0.58);

    const aiMoveMag = Math.hypot(ai.vx, ai.vz);
    if (this.rallyState === 'rally' && aiMoveMag > 1.85) {
      const aiSprintFrac = Math.min(1, aiMoveMag / Math.max(1, ai.params.moveSpeed));
      ai.stamina = Math.max(
        5,
        ai.stamina - aiSprintFrac * 4.2 * ai.params.staminaDrain * dt,
      );
    } else if (aiMoveMag < 1.25) {
      ai.stamina = Math.min(100, ai.stamina + ai.params.staminaRegen * dt);
    }

    if (ai.y > 0 || ai.vy > 0) {
      ai.y += ai.vy * dt;
      ai.vy -= 14.2 * dt;
      if (ai.y <= 0) {
        ai.y = 0;
        if (ai.vy < -2.2) {
          ai.landingSquash = Math.min(1.0, Math.abs(ai.vy) / 6.2);
          this.spawnPuffs(ai.x, 0.1, ai.z, 4, 0.44);
        }
        ai.vy = 0;
      }
    }

    // Check if AI can strike incoming shuttle
    if (
      this.rallyState === 'rally' &&
      this.lastHitter === 'player' &&
      this.hitCooldown <= 0 &&
      this.shuttlePos.z < -0.1 &&
      !this.aiWillMiss
    ) {
      const reachDist = Math.hypot(this.shuttlePos.x - ai.x, this.shuttlePos.z - ai.z);
      const lowEnough = this.shuttlePos.y < ai.y + 2.75 && this.shuttlePos.y > 0.25;
      const descendingOrNear = this.shuttleVel.y < 1.8 || this.shuttlePos.y < 1.5;
      if (reachDist < 1.65 && lowEnough && descendingOrNear) {
        const isBk = this.isBackhandSide('ai');
        let shot = this.aiPlannedShot;
        if (shot !== 'special') {
          shot = this.resolveRealisticShot(
            shot,
            this.shuttlePos.y,
            Math.abs(this.shuttlePos.z),
            this.lastShotType,
          ).type;
        } else if (this.lastShotType === 'smash' && this.shuttlePos.y < 1.35) {
          shot = 'lift';
        }
        const jumpSmash =
          shot === 'smash' &&
          this.shuttlePos.y > 1.85 &&
          ai.stamina >= 18 &&
          this.difficulty !== 'easy';
        if (jumpSmash) {
          ai.vy = ai.params.jumpVelocity * (0.76 + 0.24 * aiFatigue.powerMult);
        }
        // Smart horizontal aim away from player
        const aimSide = this.playerState.x >= 0 ? -1 : 1;
        const steer =
          this.mode === 'practice'
            ? (Math.random() - 0.5) * 1.1
            : aimSide * (0.45 + Math.random() * 0.45);
        this.executeShot('ai', shot, steer, 'GOOD', isBk, jumpSmash);
      }
    }
  }

  // -------------------- Visual Sync & Animation --------------------

  private updateVisuals(dt: number): void {
    this.syncRigTransforms();
    this.animateActor(this.playerRig, this.playerState, this.playerId, dt, true);
    this.animateActor(this.aiRig, this.aiState, this.aiId, dt, false);

    // Shuttle orientation pointing cork nose forward along velocity
    this.shuttleGroup.position.copy(this.shuttlePos);
    if (this.shuttleVel.lengthSq() > 0.2 && this.rallyState === 'rally') {
      _v1.copy(this.shuttleVel).normalize().negate();
      this.shuttleGroup.quaternion.setFromUnitVectors(_up, _v1);
      this.shuttleSpin += dt * 16;
      this.shuttleGroup.rotateY(this.shuttleSpin);
    } else {
      this.shuttleGroup.rotation.set(0.15, this.elapsed * 2, 0.2);
    }

    // Shuttle ground contact shadow
    const h = Math.max(0, this.shuttlePos.y);
    const sScale = Math.max(0.35, 1.0 - h * 0.12);
    this.shuttleShadow.position.set(this.shuttlePos.x, 0.016, this.shuttlePos.z);
    this.shuttleShadow.scale.setScalar(sScale);
    (this.shuttleShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.12, 0.52 - h * 0.08);

    // Landing prediction target ring (shows clearly where incoming shuttle drops!)
    const ringMat = this.landingRing.material as THREE.MeshBasicMaterial;
    const innerMat = this.landingInner.material as THREE.MeshBasicMaterial;
    if (this.phase === 'playing' && this.rallyState === 'rally') {
      this.landingRing.position.set(this.shuttleLanding.x, 0.022, this.shuttleLanding.z);
      this.landingInner.position.set(this.shuttleLanding.x, 0.024, this.shuttleLanding.z);
      const isIncoming = this.lastHitter === 'ai';
      const isDanger = isIncoming && (this.lastShotType === 'smash' || this.lastShotType === 'special');
      const col = isDanger ? 0xef4444 : isIncoming ? 0xf59e0b : 0x34d399;
      ringMat.color.setHex(col);
      innerMat.color.setHex(col);
      const distFactor = THREE.MathUtils.clamp(1.2 - this.shuttlePos.y * 0.14, 0.55, 1.15);
      this.landingRing.scale.setScalar(distFactor);
      ringMat.opacity = isIncoming ? 0.85 : 0.42;
      innerMat.opacity = isIncoming ? 0.48 : 0.2;
    } else {
      ringMat.opacity = 0;
      innerMat.opacity = 0;
    }

    // Show subtle diagonal target service box while serving
    const sFillMat = this.serveBoxFill.material as THREE.MeshBasicMaterial;
    const sBorderMat = this.serveBoxBorder.material as THREE.LineBasicMaterial;
    if (this.phase === 'playing' && this.rallyState === 'serving') {
      const boxSign = this.serveTargetSignX;
      const boxCenterX = boxSign * (SINGLES_HALF_W * 0.5);
      const zCenter =
        this.server === 'player'
          ? -(SHORT_SERVICE_Z + (COURT_HALF_L - SHORT_SERVICE_Z) * 0.5)
          : SHORT_SERVICE_Z + (COURT_HALF_L - SHORT_SERVICE_Z) * 0.5;
      this.serveBoxFill.position.set(boxCenterX, 0.015, zCenter);
      this.serveBoxBorder.position.set(boxCenterX, 0.02, zCenter);
      const col = this.server === 'player' ? 0x34d399 : 0x38bdf8;
      sFillMat.color.setHex(col);
      sBorderMat.color.setHex(col);
      const pulse = 0.09 + Math.sin(this.elapsed * 3.5) * 0.025;
      sFillMat.opacity = pulse;
      sBorderMat.opacity = 0.48;
    } else {
      sFillMat.opacity = 0;
      sBorderMat.opacity = 0;
    }

    // Dynamic 3D volumetric ribbon trail behind shuttlecock
    if (this.rallyState === 'rally') {
      for (let i = TRAIL_POINTS - 1; i > 0; i--) {
        this.trailHistory[i].copy(this.trailHistory[i - 1]);
      }
      this.trailHistory[0].copy(this.shuttlePos);
    }
    const posArr = this.trailPositions;
    const colArr = this.trailColors;
    for (let i = 0; i < TRAIL_POINTS; i++) {
      const pt = this.trailHistory[i];
      const nextPt = this.trailHistory[Math.min(TRAIL_POINTS - 1, i + 1)];
      const prevPt = this.trailHistory[Math.max(0, i - 1)];
      _v1.subVectors(prevPt, nextPt);
      if (_v1.lengthSq() < 1e-6) _v1.set(0, 0, 1);
      else _v1.normalize();
      _v2.subVectors(this.camera.position, pt).normalize();
      _v3.crossVectors(_v1, _v2).normalize();

      const t = i / (TRAIL_POINTS - 1);
      const halfWidth = this.rallyState === 'rally' ? this.activeTrailWidth * (1 - t * 0.92) : 0;
      const base = i * 6;
      posArr[base] = pt.x + _v3.x * halfWidth;
      posArr[base + 1] = pt.y + _v3.y * halfWidth;
      posArr[base + 2] = pt.z + _v3.z * halfWidth;
      posArr[base + 3] = pt.x - _v3.x * halfWidth;
      posArr[base + 4] = pt.y - _v3.y * halfWidth;
      posArr[base + 5] = pt.z - _v3.z * halfWidth;

      const fade = this.rallyState === 'rally' ? Math.pow(1 - t, 1.5) * 0.72 : 0;
      this.trailHeadColor.copy(this.activeTrailColor).multiplyScalar(fade);
      colArr[base] = this.trailHeadColor.r;
      colArr[base + 1] = this.trailHeadColor.g;
      colArr[base + 2] = this.trailHeadColor.b;
      colArr[base + 3] = this.trailHeadColor.r;
      colArr[base + 4] = this.trailHeadColor.g;
      colArr[base + 5] = this.trailHeadColor.b;
    }
    this.trailRibbon.geometry.attributes.position.needsUpdate = true;
    this.trailRibbon.geometry.attributes.color.needsUpdate = true;

    // Net ripple decay
    if (this.netRipple > 0) {
      this.netRipple = Math.max(0, this.netRipple - dt * 2.8);
      const sway = Math.sin(this.elapsed * 42) * this.netRipple * 0.06;
      this.stadium.netMesh.position.z = sway;
      this.stadium.netTape.position.z = sway;
    } else {
      this.stadium.netMesh.position.z = 0;
      this.stadium.netTape.position.z = 0;
    }

    // Dual shockwave rings expansion
    if (this.shockwaveLife > 0) {
      this.shockwaveLife = Math.max(0, this.shockwaveLife - dt);
      const progress = 1 - this.shockwaveLife / 0.36;
      this.shockwaveRing.scale.setScalar(1 + progress * 4.8);
      (this.shockwaveRing.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.52;
      this.shockwaveRing2.scale.setScalar(1 + progress * 2.9);
      (this.shockwaveRing2.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.38;
    } else {
      (this.shockwaveRing.material as THREE.MeshBasicMaterial).opacity = 0;
      (this.shockwaveRing2.material as THREE.MeshBasicMaterial).opacity = 0;
    }

    // Update impact sparks
    let anySpark = false;
    for (let i = 0; i < this.sparks.length; i++) {
      const sp = this.sparks[i];
      if (!sp.active) continue;
      anySpark = true;
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        sp.active = false;
        _dummy.position.set(0, -10, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      sp.vy -= 12 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.z += sp.vz * dt;
      const lifeRatio = 1 - sp.life / sp.maxLife;
      _dummy.position.set(sp.x, sp.y, sp.z);
      _dummy.lookAt(sp.x + sp.vx, sp.y + sp.vy, sp.z + sp.vz);
      _dummy.scale.set(lifeRatio, lifeRatio, lifeRatio * 2.4);
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (anySpark) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
    }

    // Update dust / footwork puffs
    for (let i = 0; i < this.puffs.length; i++) {
      const pf = this.puffs[i];
      if (!pf.active) continue;
      const sprite = this.puffSprites[i];
      pf.life += dt;
      if (pf.life >= pf.maxLife) {
        pf.active = false;
        (sprite.material as THREE.SpriteMaterial).opacity = 0;
        sprite.position.set(0, -10, 0);
        continue;
      }
      const p = pf.life / pf.maxLife;
      pf.x += pf.vx * dt;
      pf.y += pf.vy * dt;
      pf.z += pf.vz * dt;
      pf.vx *= 0.92;
      pf.vz *= 0.92;
      sprite.position.set(pf.x, pf.y, pf.z);
      sprite.scale.setScalar(pf.baseScale * (0.65 + p * 1.35));
      (sprite.material as THREE.SpriteMaterial).opacity = (1 - p) * 0.42;
    }

    // Subtle stadium crowd bobbing animation during cheers
    if (this.crowdExcite > 0.08 && !this.isSoftwareGl) {
      const mat = new THREE.Matrix4();
      const count = this.stadium.crowdBaseYs.length;
      const pos = new THREE.Vector3();
      const q = new THREE.Quaternion();
      const s = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        this.stadium.crowdMesh.getMatrixAt(i, mat);
        mat.decompose(pos, q, s);
        const hop = Math.abs(Math.sin(this.elapsed * 6.5 + this.stadium.crowdPhases[i])) * this.crowdExcite * 0.24;
        pos.y = this.stadium.crowdBaseYs[i] + hop;
        mat.compose(pos, q, s);
        this.stadium.crowdMesh.setMatrixAt(i, mat);
      }
      this.stadium.crowdMesh.instanceMatrix.needsUpdate = true;
    }

    // Expire callouts & banners cleanly
    if (this.callout && this.elapsed > this.calloutExpireAt) {
      this.callout = null;
      this.emitHud(true);
    }
    if (this.banner && this.elapsed > this.bannerExpireAt) {
      this.banner = null;
      this.emitHud(true);
    }
  }

  private syncRigTransforms(): void {
    this.playerRig.root.position.set(this.playerState.x, 0, this.playerState.z);
    this.playerRig.bodyGroup.position.y = this.playerState.y;
    const pShadowScale = Math.max(0.55, 1.0 - this.playerState.y * 0.2);
    this.playerRig.contactShadow.scale.setScalar(pShadowScale);

    this.aiRig.root.position.set(this.aiState.x, 0, this.aiState.z);
    this.aiRig.bodyGroup.position.y = this.aiState.y;
    const aShadowScale = Math.max(0.55, 1.0 - this.aiState.y * 0.2);
    this.aiRig.contactShadow.scale.setScalar(aShadowScale);
  }

  private animateActor(
    rig: PlayerRig,
    state: ActorState,
    _charId: CharacterId,
    dt: number,
    isPlayer: boolean,
  ): void {
    const moveSpeed = Math.hypot(state.vx, state.vz);
    const localForward = isPlayer ? -state.vz : state.vz;
    const localStrafe = isPlayer ? -state.vx : state.vx;
    const sideSign = rig.isLeftHanded ? -1 : 1;

    // Secondary Motion: damped spring driven by horizontal acceleration & braking
    const safeDt = Math.max(0.001, Math.min(0.05, dt));
    const accelForward = THREE.MathUtils.clamp(
      (localForward - (isPlayer ? -state.prevVz : state.prevVz)) / safeDt,
      -26,
      26,
    );
    const accelStrafe = THREE.MathUtils.clamp(
      (localStrafe - (isPlayer ? -state.prevVx : state.prevVx)) / safeDt,
      -26,
      26,
    );
    state.prevVx = state.vx;
    state.prevVz = state.vz;

    const kSpring = 72;
    const kDamp = 9.5;
    state.secPitchVel += (-accelForward * 0.012 - state.secPitch * kSpring - state.secPitchVel * kDamp) * safeDt;
    state.secRollVel += (accelStrafe * 0.013 - state.secRoll * kSpring - state.secRollVel * kDamp) * safeDt;
    state.secPitch = THREE.MathUtils.clamp(state.secPitch + state.secPitchVel * safeDt, -0.26, 0.26);
    state.secRoll = THREE.MathUtils.clamp(state.secRoll + state.secRollVel * safeDt, -0.26, 0.26);

    // Decay landing knee compression spring smoothly
    if (state.landingSquash > 0) {
      state.landingSquash = Math.max(0, state.landingSquash - dt * 3.8);
    }
    const squashDip = Math.sin(Math.min(1, state.landingSquash) * Math.PI * 0.5) * 0.22;

    // Shuttle coordinates in actor local space (facing +Z local)
    const dxShuttle = this.shuttlePos.x - state.x;
    const dzShuttle = this.shuttlePos.z - state.z;
    const localShuttleX = isPlayer ? -dxShuttle : dxShuttle;
    const localShuttleZ = isPlayer ? -dzShuttle : dzShuttle;
    const shuttleDist = Math.hypot(dxShuttle, dzShuttle);
    const isShuttleIncoming =
      this.rallyState === 'rally' &&
      this.lastHitter !== (isPlayer ? 'player' : 'ai') &&
      shuttleDist < 3.6;

    // 0. Celebration jump
    if (state.celebrateTimer > 0) {
      rig.bodyGroup.position.y = Math.max(
        rig.bodyGroup.position.y,
        Math.abs(Math.sin(this.elapsed * 14)) * 0.36,
      );
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -2.55, 14, dt);
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -2.55, 14, dt);
      rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, -0.3, 14, dt);
      rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, -0.3, 14, dt);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0.25, 12, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -0.25, 12, dt);
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, 0.45, 12, dt);
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, 0.45, 12, dt);
      rig.leftAnkle.rotation.x = THREE.MathUtils.damp(rig.leftAnkle.rotation.x, 0.32, 12, dt);
      rig.rightAnkle.rotation.x = THREE.MathUtils.damp(rig.rightAnkle.rotation.x, 0.32, 12, dt);
      return;
    }

    // 1. Multi-joint Locomotion Blending (Jump Smash, Lunge, Sprint/Shuffle, Anticipation Coil, Split-Step)
    let torsoPitchTarget = 0.14;
    let hipYawTarget = 0;

    if (state.y > 0.05) {
      // Airborne Jump Smash athletic scissor-kick & spine arch!
      const rise = state.vy > 0;
      const airPeak = THREE.MathUtils.clamp(1 - Math.abs(state.vy) / 6.5, 0, 1);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(
        rig.leftLeg.rotation.x,
        rise ? -0.48 : 0.56 * (0.65 + 0.35 * airPeak),
        13,
        dt,
      );
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(
        rig.rightLeg.rotation.x,
        rise ? 0.52 : -0.46 * (0.65 + 0.35 * airPeak),
        13,
        dt,
      );
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, rise ? 0.88 : 0.58, 13, dt);
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, rise ? 0.68 : 0.84, 13, dt);
      // Plantarflexion (athletic toes pointed downward while airborne)
      rig.leftAnkle.rotation.x = THREE.MathUtils.damp(rig.leftAnkle.rotation.x, 0.38, 14, dt);
      rig.rightAnkle.rotation.x = THREE.MathUtils.damp(rig.rightAnkle.rotation.x, 0.38, 14, dt);
      rig.pelvis.position.y = THREE.MathUtils.damp(rig.pelvis.position.y, 0.88, 14, dt);
      rig.pelvis.rotation.z = THREE.MathUtils.damp(rig.pelvis.rotation.z, 0, 12, dt);
      torsoPitchTarget = rise ? -0.28 : 0.28;
    } else if (state.lungeTimer > 0) {
      // Deep heroic forward lunge!
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -0.78, 18, dt);
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, 0.94, 18, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0.58, 18, dt);
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, 0.28, 18, dt);
      rig.pelvis.rotation.z = THREE.MathUtils.damp(rig.pelvis.rotation.z, -0.05 * sideSign, 14, dt);
      torsoPitchTarget = 0.36;
    } else if (moveSpeed > 0.3) {
      state.walkPhase += dt * (5.8 + moveSpeed * 1.25);
      const stride = Math.min(0.76, moveSpeed * 0.145);
      const legWave = Math.sin(state.walkPhase) * stride;
      const bounce = Math.abs(Math.cos(state.walkPhase)) * 0.042;
      const kneeExtra = squashDip * 2.2;

      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, legWave - squashDip * 1.4, 16, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -legWave - squashDip * 1.4, 16, dt);
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(
        rig.leftKnee.rotation.x,
        Math.max(0.14, -legWave * 0.92 + 0.28 + kneeExtra),
        16,
        dt,
      );
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(
        rig.rightKnee.rotation.x,
        Math.max(0.14, legWave * 0.92 + 0.28 + kneeExtra),
        16,
        dt,
      );
      torsoPitchTarget = THREE.MathUtils.clamp(localForward * 0.042 + 0.13, -0.08, 0.34);
      rig.pelvis.rotation.z = THREE.MathUtils.damp(
        rig.pelvis.rotation.z,
        THREE.MathUtils.clamp(-localStrafe * 0.036, -0.18, 0.18) + state.secRoll * 0.35,
        10,
        dt,
      );
      // Add subtle spring hop above Foot IK floor baseline
      hipYawTarget = Math.sin(state.walkPhase) * 0.08 * Math.min(1, moveSpeed / 5);
      rig.pelvis.rotation.y = THREE.MathUtils.damp(rig.pelvis.rotation.y, hipYawTarget, 12, dt);
      rig.bodyGroup.position.y = state.y + bounce * (1 - state.landingSquash);
    } else {
      // Dynamic split-step athletic ready bounce + landing compression + anticipation crouch!
      const breathe = Math.sin(this.elapsed * 3.4 + (isPlayer ? 0 : 1.7)) * 0.015;
      const coilDip = isShuttleIncoming ? 0.12 : 0;
      const totalHipDip = squashDip * 1.6 + coilDip;
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -0.18 - totalHipDip - breathe, 13, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0.16 - totalHipDip + breathe, 13, dt);
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, 0.36 + totalHipDip * 2.1, 13, dt);
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, 0.36 + totalHipDip * 2.1, 13, dt);
      rig.pelvis.rotation.z = THREE.MathUtils.damp(rig.pelvis.rotation.z, state.secRoll * 0.4, 10, dt);
      torsoPitchTarget = 0.14 + (isShuttleIncoming ? 0.12 : 0) + squashDip * 0.65;
    }

    // 2. Analytic Foot IK / Ground Clamping (grounded states only — soles stay flat at y = 0!)
    if (state.y <= 0.02) {
      const THIGH = 0.40;
      const CALF = 0.36;
      const SOLE_DROP = 0.055; // ankle center to rubber outsole bottom
      const HIP_OFFSET = 0.06;

      const lHipA = rig.leftLeg.rotation.x;
      const lKneeA = lHipA + rig.leftKnee.rotation.x;
      const lDrop = Math.cos(lHipA) * THIGH + Math.cos(lKneeA) * CALF + SOLE_DROP;

      const rHipA = rig.rightLeg.rotation.x;
      const rKneeA = rHipA + rig.rightKnee.rotation.x;
      const rDrop = Math.cos(rHipA) * THIGH + Math.cos(rKneeA) * CALF + SOLE_DROP;

      const footIkPelvisY = Math.max(0.56, Math.max(lDrop, rDrop) + HIP_OFFSET);
      rig.pelvis.position.y = THREE.MathUtils.damp(rig.pelvis.position.y, footIkPelvisY, 22, dt);

      // Keep both sneaker soles flush/level with the court floor!
      rig.leftAnkle.rotation.x = THREE.MathUtils.damp(rig.leftAnkle.rotation.x, -lKneeA, 22, dt);
      rig.rightAnkle.rotation.x = THREE.MathUtils.damp(rig.rightAnkle.rotation.x, -rKneeA, 22, dt);
    }

    // Visible physical fatigue: heavier panting heave & slightly slumped shoulders below 55% stamina
    const fatigueRatio = THREE.MathUtils.clamp((55 - state.stamina) / 45, 0, 1);
    const breathHeave =
      fatigueRatio > 0
        ? Math.sin(this.elapsed * (4.2 + fatigueRatio * 3.8)) * fatigueRatio * 0.065
        : 0;

    // Apply torso pitch with secondary spring inertia lag & fatigue slump
    rig.torso.rotation.x = THREE.MathUtils.damp(
      rig.torso.rotation.x,
      torsoPitchTarget + state.secPitch * 0.65 + fatigueRatio * 0.14 + breathHeave,
      12,
      dt,
    );

    // 3. Smooth Head Shuttle-Tracking (Look-At IK) + subtle secondary sway
    const yawWorld = Math.atan2(dxShuttle, dzShuttle);
    const bodyYaw = isPlayer ? Math.PI : 0;
    let relYaw = yawWorld - bodyYaw;
    while (relYaw > Math.PI) relYaw -= Math.PI * 2;
    while (relYaw < -Math.PI) relYaw += Math.PI * 2;
    rig.head.rotation.y = THREE.MathUtils.damp(
      rig.head.rotation.y,
      THREE.MathUtils.clamp(relYaw, -0.62, 0.62),
      11,
      dt,
    );
    const pitchUp = THREE.MathUtils.clamp((this.shuttlePos.y - 1.6) * -0.15, -0.48, 0.22);
    rig.head.rotation.x = THREE.MathUtils.damp(
      rig.head.rotation.x,
      pitchUp + state.secPitch * 0.45,
      11,
      dt,
    );
    rig.head.rotation.z = THREE.MathUtils.damp(rig.head.rotation.z, -state.secRoll * 0.4, 11, dt);

    // Secondary motion on ponytail & headband tails!
    if (rig.hairTail) {
      rig.hairTail.rotation.x = THREE.MathUtils.damp(
        rig.hairTail.rotation.x,
        -state.secPitch * 2.2 - Math.abs(localForward) * 0.06 - (state.vy < 0 ? 0.35 : 0),
        10,
        dt,
      );
      rig.hairTail.rotation.z = THREE.MathUtils.damp(
        rig.hairTail.rotation.z,
        state.secRoll * 2.6 + localStrafe * 0.04,
        10,
        dt,
      );
    }
    if (rig.headbandL && rig.headbandR) {
      const flutter = Math.sin(this.elapsed * 12) * Math.min(0.14, moveSpeed * 0.025);
      rig.headbandL.rotation.x = THREE.MathUtils.damp(
        rig.headbandL.rotation.x,
        -state.secPitch * 2.4 - moveSpeed * 0.07 + flutter,
        12,
        dt,
      );
      rig.headbandR.rotation.x = THREE.MathUtils.damp(
        rig.headbandR.rotation.x,
        -state.secPitch * 2.4 - moveSpeed * 0.07 - flutter,
        12,
        dt,
      );
      rig.headbandL.rotation.z = THREE.MathUtils.damp(rig.headbandL.rotation.z, state.secRoll * 2.4, 12, dt);
      rig.headbandR.rotation.z = THREE.MathUtils.damp(rig.headbandR.rotation.z, state.secRoll * 2.4, 12, dt);
    }

    // 4. Articulated Arm/Racket Aim IK + 3-Phase Kinetic Whip (Anticipation -> Snap -> Follow-Through)
    const shoulderRelY = this.shuttlePos.y - (state.y + 1.44);
    const ikPitchBias = THREE.MathUtils.clamp(-shoulderRelY * 0.42, -0.82, 0.52);
    const ikSideBias = THREE.MathUtils.clamp(localShuttleX * 0.24 * sideSign, -0.45, 0.45);

    if (state.swingTimer > 0) {
      const p = 1 - state.swingTimer / state.swingDuration;
      // 3-phase athletic curve: 0..0.22 coil anticipation, 0.22..0.55 explosive whip, 0.55..1.0 follow-through
      let whip: number;
      if (p < 0.22) {
        whip = -0.18 * Math.sin((p / 0.22) * Math.PI * 0.5);
      } else if (p < 0.55) {
        const t = (p - 0.22) / 0.33;
        whip = THREE.MathUtils.lerp(-0.18, 0.92, 1 - Math.pow(1 - t, 3));
      } else {
        const t = (p - 0.55) / 0.45;
        whip = THREE.MathUtils.lerp(0.92, 1.04, Math.sin(t * Math.PI * 0.5));
      }
      // Kinetic chain: hips lead shoulders slightly!
      const hipLead = THREE.MathUtils.clamp(whip + 0.14, -0.2, 1.0);

      if (state.swingType === 'smash' || state.swingType === 'special') {
        const arc = THREE.MathUtils.lerp(-2.98, 1.12, whip) + ikPitchBias * 0.2;
        rig.rightArm.rotation.set(
          arc,
          (state.swingBackhand ? -0.68 : 0.26) * sideSign + ikSideBias * 0.3,
          -0.28 * sideSign,
        );
        rig.rightForearm.rotation.x = THREE.MathUtils.lerp(-1.12, 0.16, Math.max(0, whip));
        rig.racketWrist.rotation.x = THREE.MathUtils.lerp(-0.58, 0.78, Math.max(0, whip));
        const hipRot = state.swingBackhand
          ? THREE.MathUtils.lerp(-0.22 * sideSign, 0.24 * sideSign, hipLead)
          : THREE.MathUtils.lerp(0.24 * sideSign, -0.24 * sideSign, hipLead);
        rig.pelvis.rotation.y = THREE.MathUtils.damp(rig.pelvis.rotation.y, hipRot, 20, dt);
        rig.torso.rotation.y = state.swingBackhand
          ? THREE.MathUtils.lerp(-0.54 * sideSign, 0.58 * sideSign, whip)
          : THREE.MathUtils.lerp(0.52 * sideSign, -0.52 * sideSign, whip);
        // Balance arm sweeps smoothly downward as counterweight
        rig.leftArm.rotation.set(THREE.MathUtils.lerp(-1.38, 0.48, whip), 0, 0.34 * sideSign);
        rig.leftForearm.rotation.x = THREE.MathUtils.lerp(-0.62, -0.24, Math.max(0, whip));
      } else if (state.swingType === 'net' || state.swingType === 'drop') {
        rig.rightArm.rotation.set(
          THREE.MathUtils.lerp(-0.28, -1.26, whip) + ikPitchBias * 0.48,
          (state.swingBackhand ? -0.62 : 0.24) * sideSign + ikSideBias * 0.55,
          -0.1 * sideSign,
        );
        rig.rightForearm.rotation.x = THREE.MathUtils.lerp(-0.24, -0.78, Math.max(0, whip));
        rig.racketWrist.rotation.x = THREE.MathUtils.lerp(-0.12, 0.44, Math.max(0, whip));
        rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, 0.34, 18, dt);
        rig.torso.rotation.y = state.swingBackhand ? -0.28 * sideSign : 0.22 * sideSign;
        rig.leftArm.rotation.set(0.32, 0, 0.42 * sideSign);
        rig.leftForearm.rotation.x = -0.35;
      } else if (state.swingType === 'drive') {
        // Crisp horizontal sidearm whip across chest height for flat straight drives
        const sweepY = state.swingBackhand
          ? THREE.MathUtils.lerp(0.68 * sideSign, -1.18 * sideSign, whip)
          : THREE.MathUtils.lerp(-0.92 * sideSign, 1.05 * sideSign, whip);
        rig.rightArm.rotation.set(
          THREE.MathUtils.lerp(-1.12, -1.48, whip) + ikPitchBias * 0.3,
          sweepY + ikSideBias * 0.25,
          (state.swingBackhand ? 0.85 : -1.18) * sideSign,
        );
        rig.rightForearm.rotation.x = THREE.MathUtils.lerp(-0.78, -0.14, Math.max(0, whip));
        rig.racketWrist.rotation.x = THREE.MathUtils.lerp(-0.32, 0.48, Math.max(0, whip));
        const hipRot = state.swingBackhand
          ? THREE.MathUtils.lerp(-0.24 * sideSign, 0.28 * sideSign, hipLead)
          : THREE.MathUtils.lerp(0.26 * sideSign, -0.26 * sideSign, hipLead);
        rig.pelvis.rotation.y = THREE.MathUtils.damp(rig.pelvis.rotation.y, hipRot, 20, dt);
        rig.torso.rotation.y = state.swingBackhand
          ? THREE.MathUtils.lerp(-0.48 * sideSign, 0.48 * sideSign, whip)
          : THREE.MathUtils.lerp(0.46 * sideSign, -0.46 * sideSign, whip);
        rig.leftArm.rotation.set(-0.62, 0, 0.48 * sideSign);
        rig.leftForearm.rotation.x = -0.58;
      } else if (state.swingType === 'lift') {
        // Underhand scoop lifting the shuttle high from near the net to the back baseline
        rig.rightArm.rotation.set(
          THREE.MathUtils.lerp(0.62, -1.78, whip) + ikPitchBias * 0.35,
          (state.swingBackhand ? -0.58 : 0.24) * sideSign + ikSideBias * 0.38,
          -0.14 * sideSign,
        );
        rig.rightForearm.rotation.x = THREE.MathUtils.lerp(-0.22, -0.58, Math.max(0, whip));
        rig.racketWrist.rotation.x = THREE.MathUtils.lerp(-0.45, 0.68, Math.max(0, whip));
        rig.torso.rotation.x = THREE.MathUtils.damp(
          rig.torso.rotation.x,
          THREE.MathUtils.lerp(0.36, 0.06, Math.max(0, whip)),
          16,
          dt,
        );
        rig.torso.rotation.y = state.swingBackhand
          ? THREE.MathUtils.lerp(-0.34 * sideSign, 0.3 * sideSign, whip)
          : THREE.MathUtils.lerp(0.3 * sideSign, -0.26 * sideSign, whip);
        rig.leftArm.rotation.set(0.18, 0, 0.38 * sideSign);
        rig.leftForearm.rotation.x = -0.45;
      } else {
        // Clear / serve crisp upward whip aimed via IK
        rig.rightArm.rotation.set(
          THREE.MathUtils.lerp(0.45, -2.28, whip) + ikPitchBias * 0.35,
          (state.swingBackhand ? -0.82 : 0.24) * sideSign + ikSideBias * 0.42,
          -0.18 * sideSign,
        );
        rig.rightForearm.rotation.x = THREE.MathUtils.lerp(-0.66, -0.06, Math.max(0, whip));
        rig.racketWrist.rotation.x = THREE.MathUtils.lerp(-0.38, 0.56, Math.max(0, whip));
        rig.torso.rotation.y = state.swingBackhand
          ? THREE.MathUtils.lerp(-0.46 * sideSign, 0.42 * sideSign, whip)
          : THREE.MathUtils.lerp(0.38 * sideSign, -0.32 * sideSign, whip);
        rig.leftArm.rotation.set(-0.45, 0, 0.28 * sideSign);
        rig.leftForearm.rotation.x = -0.52;
      }
    } else if (isShuttleIncoming) {
      // Anticipation Coil & Arm/Racket Aim IK tracking incoming shuttle!
      const isHigh = this.shuttlePos.y > 1.7;
      const aimX = isHigh ? -2.25 + ikPitchBias * 0.2 : -0.82 + ikPitchBias * 0.72;
      const isBk = localShuttleX * sideSign < -0.18;
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, aimX, 12, dt);
      rig.rightArm.rotation.y = THREE.MathUtils.damp(
        rig.rightArm.rotation.y,
        (isBk ? -0.52 : 0.28) * sideSign + ikSideBias * 0.45,
        12,
        dt,
      );
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, -0.28 * sideSign, 12, dt);
      rig.rightForearm.rotation.x = THREE.MathUtils.damp(
        rig.rightForearm.rotation.x,
        isHigh ? -1.05 : -0.68,
        12,
        dt,
      );
      rig.racketWrist.rotation.x = THREE.MathUtils.damp(rig.racketWrist.rotation.x, -0.28, 12, dt);
      // Coiled shoulder ready to unleash whip!
      rig.torso.rotation.y = THREE.MathUtils.damp(
        rig.torso.rotation.y,
        (isBk ? -0.34 : 0.32) * sideSign,
        10,
        dt,
      );
      // Non-racket arm points toward shuttle for authentic pro balance!
      rig.leftArm.rotation.x = THREE.MathUtils.damp(
        rig.leftArm.rotation.x,
        isHigh ? -1.25 : -0.58,
        12,
        dt,
      );
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0.32 * sideSign, 12, dt);
      rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, -0.45, 12, dt);
      rig.pelvis.rotation.y = THREE.MathUtils.damp(
        rig.pelvis.rotation.y,
        (isBk ? -0.14 : 0.14) * sideSign,
        10,
        dt,
      );
    } else {
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.72, 12, dt);
      rig.rightArm.rotation.y = THREE.MathUtils.damp(rig.rightArm.rotation.y, 0.14 * sideSign, 12, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, -0.22 * sideSign, 12, dt);
      rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, -0.62, 12, dt);
      rig.racketWrist.rotation.x = THREE.MathUtils.damp(rig.racketWrist.rotation.x, 0.0, 12, dt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.46, 12, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0.26 * sideSign, 12, dt);
      rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, -0.58, 12, dt);
      rig.torso.rotation.y = THREE.MathUtils.damp(rig.torso.rotation.y, 0, 10, dt);
      if (moveSpeed <= 0.35) {
        rig.pelvis.rotation.y = THREE.MathUtils.damp(rig.pelvis.rotation.y, 0, 10, dt);
      }
    }
    // Keep unused local variable quiet if shuttle behind
    void localShuttleZ;

    // Energy full aura ring & subtle racket glow (anti-glare)
    const energyReady = state.energy >= 99.5;
    const auraMat = rig.auraRing.material as THREE.MeshBasicMaterial;
    auraMat.opacity = THREE.MathUtils.damp(auraMat.opacity, energyReady ? 0.48 : 0.0, 8, dt);
    if (energyReady) {
      rig.auraRing.scale.setScalar(1 + Math.sin(this.elapsed * 8) * 0.06);
    }
    const rGlowMat = rig.racketGlow.material as THREE.MeshBasicMaterial;
    rGlowMat.opacity = THREE.MathUtils.damp(rGlowMat.opacity, energyReady ? 0.46 : 0.0, 8, dt);

    // Player sweet-spot ready ring when shuttle is in strike zone
    const readyMat = rig.readyRing.material as THREE.MeshBasicMaterial;
    const showReady = isPlayer && this.phase === 'playing' && this.canPlayerHitShuttle() && this.rallyState === 'rally';
    readyMat.opacity = THREE.MathUtils.damp(readyMat.opacity, showReady ? 0.78 : 0.0, 14, dt);
    if (showReady) {
      readyMat.color.setHex(this.isBackhandSide('player') ? 0x38bdf8 : 0x34d399);
    }
  }

  private updateCamera(dt: number): void {
    const aspect = Math.max(0.45, Math.min(2.6, this.camera.aspect || 16 / 9));
    // Keep court-to-player framing consistent across desktop 16:9, tall phone landscape, and portrait
    const portraitBoost = aspect < 1.25 ? (1.25 - aspect) : 0;
    const ultrawideTighten = aspect > 1.85 ? Math.min(0.45, aspect - 1.85) : 0;

    let targetX = 0;
    let targetY = 5.4;
    let targetZ = 12.6;
    let lookX = 0;
    let lookY = 1.05;
    let lookZ = -1.6;
    let targetFov = 46;

    if (this.phase === 'menu' || this.phase === 'select') {
      // Cinematic sweeping arena showcase
      const angle = Math.sin(this.elapsed * 0.22) * 0.48;
      const dist = 10.5 + portraitBoost * 3.4 - ultrawideTighten * 1.1;
      targetX = Math.sin(angle) * dist;
      targetZ = Math.cos(angle) * dist + 1.5;
      targetY = 4.6 + Math.sin(this.elapsed * 0.35) * 0.4 + portraitBoost * 0.9;
      lookX = 0;
      lookY = 1.25;
      lookZ = -0.8;
      targetFov = 44 + portraitBoost * 16 - ultrawideTighten * 3;
    } else if (this.cameraPreset === 'broadcast') {
      targetX = this.playerState.x * 0.28 + this.shuttlePos.x * 0.14;
      targetY = 5.6 + Math.max(0, this.shuttlePos.y - 2.5) * 0.2 + portraitBoost * 1.35 - ultrawideTighten * 0.32;
      targetZ = 12.75 + portraitBoost * 3.2 - ultrawideTighten * 1.15;
      lookX = this.shuttlePos.x * 0.22;
      lookY = 1.0 + Math.max(0, this.shuttlePos.y - 2.0) * 0.18;
      lookZ = -1.4;
      targetFov = 47 + portraitBoost * 19 - ultrawideTighten * 3.8;
    } else if (this.cameraPreset === 'behind') {
      targetX = this.playerState.x * 0.65;
      targetY = 3.25 + this.playerState.y * 0.45 + portraitBoost * 0.8;
      targetZ = this.playerState.z + 5.1 + portraitBoost * 1.9 - ultrawideTighten * 0.45;
      lookX = this.shuttlePos.x * 0.4;
      lookY = 1.3 + this.shuttlePos.y * 0.25;
      lookZ = -2.4;
      targetFov = 54 + portraitBoost * 15 - ultrawideTighten * 3.5;
    } else {
      // Dynamic dramatic camera
      targetX = this.playerState.x * 0.4 + this.shuttlePos.x * 0.26;
      targetY = 4.65 + Math.min(1.6, this.shuttlePos.y * 0.28) + portraitBoost * 1.05 - ultrawideTighten * 0.25;
      targetZ = 11.3 + this.playerState.z * 0.22 + portraitBoost * 2.6 - ultrawideTighten * 0.9;
      lookX = this.shuttlePos.x * 0.35;
      lookY = 1.1 + this.shuttlePos.y * 0.22;
      lookZ = this.shuttlePos.z * 0.3 - 1.2;
      targetFov = 48 + portraitBoost * 18 - ultrawideTighten * 3.5;
    }

    // FOV punch on jump smash & special
    this.fovKick = THREE.MathUtils.damp(this.fovKick, 0, 7.5, dt);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov + this.fovKick, 8, dt);
    this.camera.updateProjectionMatrix();

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetX, 6.2, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, targetY, 6.2, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetZ, 6.2, dt);

    // Micro screen shake on big hits
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeTimer / 0.28;
      this.camera.position.x += (Math.random() - 0.5) * this.shakeStrength * decay;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeStrength * decay;
    }

    this.camera.lookAt(lookX, lookY, lookZ);
  }

  private getGamePointLabel(): string {
    if (this.mode === 'practice') return 'LATIHAN BEBAS';
    const pNear = this.playerScore >= this.targetPoints - 1;
    const aNear = this.aiScore >= this.targetPoints - 1;
    if (pNear && aNear && this.playerScore === this.aiScore) return 'DEUCE';
    if (pNear && this.playerScore > this.aiScore) return 'MATCH POINT';
    if (aNear && this.aiScore > this.playerScore) return 'MATCH POINT LAWAN';
    return '';
  }

  private emitHud(force: boolean): void {
    if (!force && this.elapsed - this.lastHudPush < 0.08) return;
    this.lastHudPush = this.elapsed;

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      difficulty: this.difficulty,
      targetPoints: this.targetPoints,
      cameraPreset: this.cameraPreset,
      muted: this.sound.muted,
      playerId: this.playerId,
      playerHand: this.playerHand,
      aiId: this.aiId,
      playerScore: this.playerScore,
      aiScore: this.aiScore,
      playerSets: this.playerSets,
      aiSets: this.aiSets,
      server: this.server,
      rallyState: this.rallyState,
      rallyCount: this.rallyCount,
      playerStamina: Math.round(this.playerState.stamina),
      aiStamina: Math.round(this.aiState.stamina),
      playerEnergy: Math.round(this.playerState.energy),
      aiEnergy: Math.round(this.aiState.energy),
      playerCanHit: this.canPlayerHitShuttle(),
      playerNextIsBackhand: this.isBackhandSide('player'),
      playerInServe: this.rallyState === 'serving' && this.server === 'player',
      lastShotSpeedKmh: this.lastShotSpeedKmh,
      lastShotLabel: this.lastShotLabel,
      gamePointLabel: this.getGamePointLabel(),
      callout: this.callout,
      banner: this.banner,
      matchStats: this.matchStats,
      tournamentBracket: this.tournamentBracket.map((m) => ({ ...m })),
      tournamentRound: this.tournamentRound,
      bestSmashKmh: this.progress.bestSmashKmh,
      webglError: this.webglError,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('resize', this.boundResize);
    if (this.renderer?.domElement) {
      this.renderer.domElement.removeEventListener('mousedown', this.boundMouseDown);
      this.renderer.domElement.removeEventListener('contextmenu', this.boundContextMenu);
      this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.boundContextRestored);
      this.renderer.domElement.remove();
    }
    this.composer?.dispose();
    this.pmremGenerator?.dispose();
    this.renderer?.dispose();
  }
}
