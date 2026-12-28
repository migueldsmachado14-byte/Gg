import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  buildArena,
  BuiltArena,
  GOAL_DEPTH,
  GOAL_HEIGHT,
  GOAL_WIDTH,
  PITCH_LENGTH,
  PITCH_WIDTH,
} from './arenas';
import { gameAudio } from './audio';
import { BOT_NAMES, getSkin, getWeapon, getWeather } from './catalog';
import { buildPlayerModel, PlayerVisualRefs } from './models';
import { createContactShadowTexture, createFootballTextures, createNameSprite } from './textures';
import {
  ArenaId,
  GameSettings,
  Loadout,
  MatchHudSnapshot,
  MatchSize,
  PlayerRole,
  RoomMember,
  TeamSide,
  WeatherId,
} from './types';

// Reusable scratch math objects (zero GC inside tick loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _dummy = new THREE.Object3D();

const BALL_RADIUS = 0.72;
const MATCH_DURATION_SEC = 90;

const ColorGradingShader = {
  uniforms: {
    tDiffuse: { value: null },
    uBrightness: { value: 0.9 },
    uContrast: { value: 1.05 },
    uSaturation: { value: 1.05 },
    uTint: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uBrightness;
    uniform float uContrast;
    uniform float uSaturation;
    uniform vec3 uTint;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb * uBrightness;
      col = (col - 0.5) * uContrast + 0.5;
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, uSaturation);
      col *= uTint;
      // Gentle vignette for grounded realism
      vec2 d = vUv - 0.5;
      float vig = 1.0 - dot(d, d) * 0.34;
      col *= vig;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), texel.a);
    }
  `,
};

interface Actor {
  id: string;
  name: string;
  team: TeamSide;
  role: PlayerRole;
  isLocal: boolean;
  isBot: boolean;
  loadout: Loadout;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  pitch: number;
  grounded: boolean;
  volleyTimer: number; // active flying kick lunge
  volleyCooldown: number;
  fireCooldown: number;
  ammo: number;
  maxAmmo: number;
  reloadTimer: number;
  recoilOffset: number;
  walkPhase: number;
  visual: PlayerVisualRefs;
  shadow: THREE.Mesh;
  aiThinkTimer: number;
  aiStrafeSign: number;
  lastTouchAt: number;
}

interface Bullet {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  radius: number;
  impulse: number;
  team: TeamSide;
  ownerId: string;
  ownerName: string;
  life: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: MatchHudSnapshot) => void;
  onMatchEnded: (winner: TeamSide, blueScore: number, redScore: number) => void;
  onSendShot?: (shot: {
    px: number;
    py: number;
    pz: number;
    vx: number;
    vy: number;
    vz: number;
    radius: number;
    impulse: number;
    team: TeamSide;
  }) => void;
}

export interface MatchStartConfig {
  arenaId: ArenaId;
  weatherId: WeatherId;
  matchSize: MatchSize;
  localId: string;
  localName: string;
  localLoadout: Loadout;
  localRole: PlayerRole;
  members: RoomMember[];
}

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  private builtArena: BuiltArena | null = null;
  private currentArenaId: ArenaId = 'maracana_solar';
  private currentWeatherId: WeatherId = 'dia';

  // Lobby showcase preview avatar
  private showcaseGroup = new THREE.Group();
  private showcaseAvatar: PlayerVisualRefs | null = null;
  private showcaseLoadout: Loadout;
  private showcaseName = 'Jogador';
  private lobbyAngle = 0;

  // Match entities
  private actors: Actor[] = [];
  private bullets: Bullet[] = [];
  private particles: Particle[] = [];
  private ballMesh: THREE.Mesh;
  private ballShadow: THREE.Mesh;
  private ballPos = new THREE.Vector3(0, BALL_RADIUS + 0.05, 0);
  private ballVel = new THREE.Vector3(0, 0, 0);
  private ballSpin = new THREE.Vector3(0, 0, 0);
  private lastBallTouchName: string | null = null;
  private lastBallTouchTeam: TeamSide | null = null;
  private contactShadowTex: THREE.CanvasTexture;

  // Shared particle/bullet geometries
  private bulletGeo = new THREE.SphereGeometry(1, 14, 12);
  private particleGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);

  // Match state (strict single-goal lock prevents 12x1 bug!)
  private phase: MatchHudSnapshot['phase'] = 'lobby';
  private blueScore = 0;
  private redScore = 0;
  private timeRemaining = MATCH_DURATION_SEC;
  private isGoldenGoal = false;
  private bluePowerMult = 1.0;
  private redPowerMult = 1.0;
  private goalLocked = false;
  private goalResetTimer = 0;
  private countdownTimer = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private lastGoalTeam: TeamSide | null = null;
  private lastGoalScorer: string | null = null;
  private bannerText: string | null = null;
  private bannerTimer = 0;
  private winner: TeamSide | null = null;

  // Settings (REAL working FPS limit, resolution scale, brightness!)
  private settings: GameSettings;
  private currentFps = 60;
  private fpsFrameCount = 0;
  private fpsSampleTimer = 0;
  private lastRenderTime = 0;
  private renderScaleApplied = 1;

  // Input state
  private moveInput = { x: 0, y: 0 }; // joystick (-1..1)
  private keys = new Set<string>();
  private firingHeld = false;
  private sprintToggle = false;
  private jumpQueued = false;
  private volleyQueued = false;
  private yawOffset = 0;
  private pitchOffset = 0.06;

  // Loop handles
  private frameId = 0;
  private disposed = false;
  private lastTickTime = performance.now();
  private hudEmitTimer = 0;
  private resizeObserver: ResizeObserver;
  private onContextLostBound: (e: Event) => void;
  private onBlurBound: () => void;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    initialLoadout: Loadout,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.showcaseLoadout = { ...initialLoadout };
    this.callbacks = callbacks;

    // Detect software WebGL via GPU renderer string (never UA)
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);

    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x9fbcd8, 0.0045);

    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.12, 340);
    this.camera.position.set(0, 12, 26);

    // Mandatory studio environment map for PBR reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Balanced 3-point outdoor lighting rig
    this.hemiLight = new THREE.HemisphereLight(0xa8cef0, 0x3b5c36, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e0, 1.45);
    this.sunLight.position.set(34, 46, 26);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.left = -38;
    this.sunLight.shadow.camera.right = 38;
    this.sunLight.shadow.camera.top = 28;
    this.sunLight.shadow.camera.bottom = -28;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 130;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x7cc4fa, 0.45);
    this.rimLight.position.set(-32, 20, -28);
    this.scene.add(this.rimLight);

    // Ball (Classic black & white PBR leather texture)
    this.contactShadowTex = createContactShadowTexture();
    const ballTex = createFootballTextures(this.maxAnisotropy);
    const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 28, 20);
    const ballMat = new THREE.MeshStandardMaterial({
      map: ballTex.map,
      bumpMap: ballTex.bumpMap,
      bumpScale: 0.03,
      roughness: 0.42,
      metalness: 0.06,
    });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballMesh.castShadow = true;
    this.ballMesh.receiveShadow = true;
    this.scene.add(this.ballMesh);

    this.ballShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(BALL_RADIUS * 2.8, BALL_RADIUS * 2.8),
      new THREE.MeshBasicMaterial({
        map: this.contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      }),
    );
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.04;
    this.scene.add(this.ballShadow);

    // Lobby showcase group
    this.scene.add(this.showcaseGroup);

    // Post-processing: Selective subtle Bloom + Color Grading Shader (skipped on software GL)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(w, h),
        0.16, // Calibrated low strength (NOT overly bright!)
        0.35,
        0.92, // High threshold so grass & white lines don't glow!
      );
      this.composer.addPass(this.bloomPass);

      this.gradePass = new ShaderPass(ColorGradingShader);
      this.composer.addPass(this.gradePass);
    }

    this.applySettings(this.settings);
    this.setArenaAndWeather(this.currentArenaId, this.currentWeatherId);
    this.rebuildShowcaseAvatar(this.showcaseLoadout, this.showcaseName);

    // Handle container resize cleanly
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    this.handleResize();

    this.onContextLostBound = (e) => {
      e.preventDefault();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);

    this.onBlurBound = () => {
      this.keys.clear();
      this.firingHeld = false;
      this.moveInput.x = 0;
      this.moveInput.y = 0;
    };
    window.addEventListener('blur', this.onBlurBound);

    this.lastTickTime = performance.now();
    this.lastRenderTime = performance.now();
    this.tick();
  }

  private getTargetPixelRatio(): number {
    const baseDpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.isSoftwareGl) {
      return this.settings.resolutionTier === 'baixa' ? 0.5 : this.settings.resolutionTier === 'media' ? 0.72 : 1.0;
    }
    if (this.settings.resolutionTier === 'baixa') {
      return Math.max(0.45, baseDpr * 0.48);
    }
    if (this.settings.resolutionTier === 'media') {
      return Math.max(0.65, baseDpr * 0.72);
    }
    return baseDpr;
  }

  private getTargetFrameIntervalMs(): number {
    if (this.settings.fpsTier === 'baixa') return 1000 / 20; // Real 20 FPS cap
    if (this.settings.fpsTier === 'media') return 1000 / 30; // Real 30 FPS cap
    return 0; // Uncapped 60+ FPS
  }

  public applySettings(next: GameSettings) {
    this.settings = { ...next };
    gameAudio.enabled = next.sfxEnabled;

    // REAL Resolution update
    const pr = this.getTargetPixelRatio();
    this.renderScaleApplied = pr;
    this.renderer.setPixelRatio(pr);
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.floor(w * pr * 0.5), Math.floor(h * pr * 0.5));
    }

    // REAL Brightness & Weather Color Grading update
    const weather = getWeather(this.currentWeatherId);
    const clampedBright = THREE.MathUtils.clamp(next.brightness, 0.45, 1.35);
    this.renderer.toneMappingExposure = clampedBright * weather.exposureMult;
    if (this.bloomPass) {
      this.bloomPass.strength = weather.bloomStrength * THREE.MathUtils.clamp(clampedBright, 0.5, 1.2);
    }
    if (this.gradePass) {
      this.gradePass.uniforms.uBrightness.value = THREE.MathUtils.lerp(0.55, 1.22, (clampedBright - 0.45) / 0.9);
      this.gradePass.uniforms.uContrast.value = weather.gradeContrast;
      this.gradePass.uniforms.uSaturation.value = weather.gradeSaturation;
      this.gradePass.uniforms.uTint.value.set(
        weather.gradeTint[0],
        weather.gradeTint[1],
        weather.gradeTint[2],
      );
    }
  }

  /**
   * Immediately swaps the live 3D arena & weather in both Lobby and Match!
   * (Fixes bug where clicking a stadium did not change the stadium!)
   */
  public setArenaAndWeather(arenaId: ArenaId, weatherId: WeatherId) {
    if (
      this.builtArena &&
      this.currentArenaId === arenaId &&
      this.currentWeatherId === weatherId
    ) {
      return;
    }
    this.currentArenaId = arenaId;
    this.currentWeatherId = weatherId;

    if (this.builtArena) {
      this.scene.remove(this.builtArena.group);
      this.builtArena.dispose();
      this.builtArena = null;
    }

    this.builtArena = buildArena(arenaId, weatherId, this.maxAnisotropy, this.isSoftwareGl);
    this.scene.add(this.builtArena.group);

    const weather = getWeather(weatherId);
    this.scene.fog = new THREE.FogExp2(new THREE.Color(weather.fogColor).getHex(), weather.fogDensity);
    this.scene.background = new THREE.Color(weather.skyHorizon);

    this.hemiLight.color.set(weather.hemiSky);
    this.hemiLight.groundColor.set(weather.hemiGround);
    this.hemiLight.intensity = weather.hemiIntensity;

    this.sunLight.color.set(weather.sunColor);
    this.sunLight.intensity = weather.sunIntensity;
    if (weatherId === 'tarde') {
      this.sunLight.position.set(48, 22, 18);
    } else if (weatherId === 'noite') {
      this.sunLight.position.set(16, 48, 12);
    } else {
      this.sunLight.position.set(32, 46, 26);
    }

    // Re-apply brightness & color grading uniforms for the new weather
    this.applySettings(this.settings);
  }

  public updateLobbyAvatar(loadout: Loadout, name: string) {
    this.showcaseLoadout = { ...loadout };
    this.showcaseName = name;
    this.rebuildShowcaseAvatar(loadout, name);
  }

  private rebuildShowcaseAvatar(loadout: Loadout, _name: string) {
    this.showcaseGroup.clear();
    this.showcaseAvatar = buildPlayerModel('blue', 'field', loadout, this.maxAnisotropy);
    this.showcaseAvatar.root.position.set(-2.2, 0.04, 0.4);
    this.showcaseAvatar.root.rotation.y = -Math.PI * 0.25;
    this.showcaseGroup.add(this.showcaseAvatar.root);

    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 1.9),
      new THREE.MeshBasicMaterial({
        map: this.contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      }),
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(-2.2, 0.05, 0.4);
    this.showcaseGroup.add(sh);
  }

  public startMatch(config: MatchStartConfig) {
    this.setArenaAndWeather(config.arenaId, config.weatherId);
    this.clearMatchEntities();
    this.showcaseGroup.visible = false;

    this.blueScore = 0;
    this.redScore = 0;
    this.bluePowerMult = 1.0;
    this.redPowerMult = 1.0;
    this.timeRemaining = MATCH_DURATION_SEC;
    this.isGoldenGoal = false;
    this.goalLocked = false;
    this.goalResetTimer = 0;
    this.lastGoalTeam = null;
    this.lastGoalScorer = null;
    this.winner = null;
    this.bannerText = null;
    this.bannerTimer = 0;
    this.countdownTimer = 2.6;
    this.phase = 'countdown';

    // Assemble balanced teams of size matchSize (counting GK in all 2v2..5v5 cases!)
    const size = config.matchSize;
    const blueList: RoomMember[] = [];
    const redList: RoomMember[] = [];

    // Ensure local player is always present
    const localMember: RoomMember = {
      id: config.localId,
      name: config.localName || 'Você',
      team: 'blue',
      role: config.localRole,
      loadout: { ...config.localLoadout },
      isBot: false,
    };

    const others = config.members.filter((m) => m.id !== config.localId);
    const explicitLocal = config.members.find((m) => m.id === config.localId);
    if (explicitLocal) {
      localMember.team = explicitLocal.team;
      localMember.role = explicitLocal.role;
    }

    if (localMember.team === 'blue') blueList.push(localMember);
    else redList.push(localMember);

    for (const m of others) {
      if (m.team === 'blue' && blueList.length < size) blueList.push(m);
      else if (m.team === 'red' && redList.length < size) redList.push(m);
    }

    let botIdx = 0;
    const skinPool = ['classica', 'ouro', 'carbono', 'camuflagem', 'cromo', 'chama'];
    const weaponPool = ['carabina', 'escopeta', 'smg', 'sniper', 'bazuca'];
    const outfitPool = ['titular', 'listrado', 'blindado', 'urbano'];
    const accPool = ['nenhum', 'bone', 'capacete', 'oculos', 'headset'];

    const fillTeam = (list: RoomMember[], team: TeamSide) => {
      while (list.length < size) {
        const hasGk = list.some((m) => m.role === 'gk');
        const name = BOT_NAMES[botIdx % BOT_NAMES.length];
        botIdx++;
        list.push({
          id: `bot-${team}-${botIdx}`,
          name,
          team,
          role: hasGk ? 'field' : 'gk',
          isBot: true,
          loadout: {
            weaponId: weaponPool[botIdx % weaponPool.length],
            skinId: skinPool[botIdx % skinPool.length],
            outfitId: outfitPool[botIdx % outfitPool.length],
            accessoryId: accPool[botIdx % accPool.length],
            bootColor: team === 'blue' ? '#38bdf8' : '#f87171',
          },
        });
      }
      // Guarantee strictly one GK per team
      let foundGk = false;
      for (const m of list) {
        if (m.role === 'gk' && !foundGk) foundGk = true;
        else if (m.role === 'gk' && foundGk) m.role = 'field';
      }
      if (!foundGk && list.length > 0) list[list.length - 1].role = 'gk';
    };

    fillTeam(blueList, 'blue');
    fillTeam(redList, 'red');

    // Create 3D actors
    const spawnTeam = (list: RoomMember[], team: TeamSide) => {
      const sign = team === 'blue' ? -1 : 1;
      let fieldIdx = 0;
      for (const m of list) {
        const visual = buildPlayerModel(team, m.role, m.loadout, this.maxAnisotropy);
        // IN-MATCH: Show ONLY player's NAME, NEVER ID!
        const sprite = createNameSprite(m.name, team, m.role);
        sprite.position.set(0, 2.75, 0);
        visual.root.add(sprite);
        visual.nameSprite = sprite;
        this.scene.add(visual.root);

        const shadow = new THREE.Mesh(
          new THREE.PlaneGeometry(1.75, 1.75),
          new THREE.MeshBasicMaterial({
            map: this.contactShadowTex,
            transparent: true,
            depthWrite: false,
            opacity: 0.48,
          }),
        );
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.y = 0.04;
        this.scene.add(shadow);

        const wDef = getWeapon(m.loadout.weaponId);
        const actor: Actor = {
          id: m.id,
          name: m.name,
          team,
          role: m.role,
          isLocal: m.id === config.localId,
          isBot: Boolean(m.isBot),
          loadout: { ...m.loadout },
          pos: new THREE.Vector3(),
          vel: new THREE.Vector3(),
          yaw: team === 'blue' ? -Math.PI / 2 : Math.PI / 2,
          pitch: 0.04,
          grounded: true,
          volleyTimer: 0,
          volleyCooldown: 0,
          fireCooldown: 0,
          ammo: wDef.magSize,
          maxAmmo: wDef.magSize,
          reloadTimer: 0,
          recoilOffset: 0,
          walkPhase: Math.random() * Math.PI * 2,
          visual,
          shadow,
          aiThinkTimer: 0,
          aiStrafeSign: fieldIdx % 2 === 0 ? 1 : -1,
          lastTouchAt: 0,
        };
        this.placeActorForKickoff(actor, sign, fieldIdx);
        if (m.role === 'field') fieldIdx++;
        if (actor.isLocal) {
          this.yawOffset = actor.yaw;
          this.pitchOffset = 0.04;
        }
        this.actors.push(actor);
      }
    };

    spawnTeam(blueList, 'blue');
    spawnTeam(redList, 'red');
    this.resetBallToCenter();
    gameAudio.unlock();
    this.emitHud(true);
  }

  public returnToLobby() {
    this.clearMatchEntities();
    this.phase = 'lobby';
    this.showcaseGroup.visible = true;
    this.resetBallToCenter();
    this.ballPos.set(0.8, BALL_RADIUS + 0.04, 1.4);
    this.ballMesh.position.copy(this.ballPos);
    this.emitHud(true);
  }

  private clearMatchEntities() {
    for (const a of this.actors) {
      this.scene.remove(a.visual.root);
      this.scene.remove(a.shadow);
    }
    this.actors = [];
    for (const b of this.bullets) {
      this.scene.remove(b.mesh);
    }
    this.bullets = [];
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
    }
    this.particles = [];
  }

  private placeActorForKickoff(actor: Actor, sign: number, fieldIdx: number) {
    if (actor.role === 'gk') {
      actor.pos.set(sign * (PITCH_LENGTH / 2 - 2.4), 0, 0);
    } else {
      const zSpread = (fieldIdx - 1) * 5.2;
      const xOff = fieldIdx % 2 === 0 ? 7.5 : 13.5;
      actor.pos.set(sign * xOff, 0, THREE.MathUtils.clamp(zSpread, -11, 11));
    }
    actor.vel.set(0, 0, 0);
    actor.yaw = actor.team === 'blue' ? -Math.PI / 2 : Math.PI / 2;
    actor.grounded = true;
    actor.volleyTimer = 0;
    actor.visual.root.position.copy(actor.pos);
    actor.visual.root.rotation.set(0, actor.yaw, 0);
    actor.shadow.position.set(actor.pos.x, 0.04, actor.pos.z);
  }

  private resetPositionsAfterGoal() {
    for (const team of ['blue', 'red'] as TeamSide[]) {
      const sign = team === 'blue' ? -1 : 1;
      let fieldIdx = 0;
      for (const a of this.actors) {
        if (a.team !== team) continue;
        this.placeActorForKickoff(a, sign, fieldIdx);
        if (a.role === 'field') fieldIdx++;
        if (a.isLocal) {
          this.yawOffset = a.yaw;
        }
      }
    }
    this.resetBallToCenter();
  }

  private resetBallToCenter() {
    this.ballPos.set(0, BALL_RADIUS + 0.15, 0);
    this.ballVel.set(0, 0, 0);
    this.ballSpin.set(0, 0, 0);
    this.ballMesh.position.copy(this.ballPos);
    this.lastBallTouchName = null;
    this.lastBallTouchTeam = null;
  }

  /**
   * Mandatory rule: team that concedes a goal MUST swap its goalkeeper!
   */
  private rotateGoalkeeper(team: TeamSide): string | null {
    const teamActors = this.actors.filter((a) => a.team === team);
    if (teamActors.length < 2) return null;
    const currentGkIdx = teamActors.findIndex((a) => a.role === 'gk');
    const nextGkIdx = currentGkIdx === -1 ? 0 : (currentGkIdx + 1) % teamActors.length;
    teamActors.forEach((a, i) => {
      const newRole: PlayerRole = i === nextGkIdx ? 'gk' : 'field';
      if (a.role !== newRole) {
        a.role = newRole;
        // Rebuild overhead name tag with ONLY name (+ GOL marker)
        if (a.visual.nameSprite) {
          a.visual.root.remove(a.visual.nameSprite);
          (a.visual.nameSprite.material as THREE.SpriteMaterial).map?.dispose();
          (a.visual.nameSprite.material as THREE.SpriteMaterial).dispose();
        }
        const sprite = createNameSprite(a.name, a.team, newRole);
        sprite.position.set(0, 2.75, 0);
        a.visual.root.add(sprite);
        a.visual.nameSprite = sprite;
      }
    });
    return teamActors[nextGkIdx]?.name || null;
  }

  // Input control hooks for React mobile UI & desktop keyboard
  public setMoveJoystick(x: number, y: number) {
    this.moveInput.x = THREE.MathUtils.clamp(x, -1, 1);
    this.moveInput.y = THREE.MathUtils.clamp(y, -1, 1);
  }
  public addAimDelta(dx: number, dy: number) {
    this.yawOffset -= dx * 0.0055;
    this.pitchOffset = THREE.MathUtils.clamp(this.pitchOffset - dy * 0.004, -0.42, 0.55);
  }
  public setFiring(held: boolean) {
    this.firingHeld = held;
    if (held) gameAudio.unlock();
  }
  public triggerJump() {
    this.jumpQueued = true;
    gameAudio.unlock();
  }
  public triggerVolley() {
    this.volleyQueued = true;
    gameAudio.unlock();
  }
  public setSprintToggle(active: boolean) {
    this.sprintToggle = active;
  }
  public setKey(code: string, down: boolean) {
    if (down) {
      this.keys.add(code);
      if (code === 'Space') this.jumpQueued = true;
      if (code === 'KeyF' || code === 'KeyE') this.volleyQueued = true;
    } else {
      this.keys.delete(code);
    }
  }

  public spawnRemoteShot(shot: {
    px: number;
    py: number;
    pz: number;
    vx: number;
    vy: number;
    vz: number;
    radius: number;
    impulse: number;
    team: TeamSide;
    ownerName?: string;
  }) {
    const color = shot.team === 'blue' ? 0x60a5fa : 0xf87171;
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.5,
    });
    const mesh = new THREE.Mesh(this.bulletGeo, mat);
    mesh.scale.setScalar(shot.radius);
    mesh.position.set(shot.px, shot.py, shot.pz);
    this.scene.add(mesh);
    this.bullets.push({
      mesh,
      pos: new THREE.Vector3(shot.px, shot.py, shot.pz),
      vel: new THREE.Vector3(shot.vx, shot.vy, shot.vz),
      radius: shot.radius,
      impulse: shot.impulse,
      team: shot.team,
      ownerId: 'remote',
      ownerName: shot.ownerName || 'Aliado',
      life: 1.6,
    });
  }

  private fireActorWeapon(actor: Actor, dir: THREE.Vector3) {
    const wDef = getWeapon(actor.loadout.weaponId);
    const skin = getSkin(actor.loadout.skinId);
    if (actor.fireCooldown > 0 || actor.reloadTimer > 0) return;

    if (actor.ammo <= 0) {
      actor.reloadTimer = wDef.reloadTime;
      return;
    }

    actor.ammo--;
    if (actor.ammo === 0) {
      actor.reloadTimer = wDef.reloadTime;
    }
    actor.fireCooldown = 1 / wDef.fireRate;
    actor.recoilOffset = wDef.recoil * 3.0;

    // Power buff (+25% per scored goal!)
    const powerMult = actor.team === 'blue' ? this.bluePowerMult : this.redPowerMult;

    actor.visual.gunMuzzle.getWorldPosition(_v1);
    const bulletColor = new THREE.Color(actor.team === 'blue' ? '#60a5fa' : '#f87171').lerp(
      new THREE.Color(skin.emissiveColor),
      0.45,
    );

    for (let i = 0; i < wDef.pellets; i++) {
      const spreadX = (Math.random() - 0.5) * wDef.spread;
      const spreadY = (Math.random() - 0.5) * wDef.spread;
      const bDir = _v2.copy(dir).normalize();
      bDir.x += spreadX;
      bDir.y += spreadY;
      bDir.z += spreadX * 0.6;
      bDir.normalize();

      const mat = new THREE.MeshStandardMaterial({
        color: bulletColor,
        emissive: bulletColor,
        emissiveIntensity: 1.55,
        metalness: 0.55,
        roughness: 0.22,
      });
      const mesh = new THREE.Mesh(this.bulletGeo, mat);
      mesh.scale.setScalar(wDef.bulletRadius); // LARGE visible bullets!
      mesh.position.copy(_v1);
      mesh.castShadow = !this.isSoftwareGl;
      this.scene.add(mesh);

      const speed = wDef.bulletSpeed;
      const bVel = bDir.clone().multiplyScalar(speed);
      this.bullets.push({
        mesh,
        pos: _v1.clone(),
        vel: bVel,
        radius: wDef.bulletRadius,
        impulse: wDef.impulse * powerMult,
        team: actor.team,
        ownerId: actor.id,
        ownerName: actor.name,
        life: 1.8,
      });

      if (actor.isLocal && this.callbacks.onSendShot) {
        this.callbacks.onSendShot({
          px: _v1.x,
          py: _v1.y,
          pz: _v1.z,
          vx: bVel.x,
          vy: bVel.y,
          vz: bVel.z,
          radius: wDef.bulletRadius,
          impulse: wDef.impulse * powerMult,
          team: actor.team,
        });
      }
    }

    // Muzzle burst particles
    this.spawnBurst(_v1, bulletColor.getHex(), 4, 8);
    if (actor.isLocal) {
      gameAudio.playShot(wDef.id, powerMult);
      this.shakeIntensity = Math.min(0.45, this.shakeIntensity + wDef.recoil * 1.4);
    }
  }

  private spawnBurst(origin: THREE.Vector3, colorHex: number, count: number, speed: number) {
    if (this.particles.length > 90) return;
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.copy(origin);
      m.scale.setScalar(0.55 + Math.random() * 0.75);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * speed,
          1.5 + Math.random() * speed * 0.6,
          (Math.random() - 0.5) * speed,
        ),
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      });
    }
  }

  /**
   * Flying Kick (Voadora) — triggers when the ball is bouncing/airborne!
   */
  private performVolleyKick(actor: Actor) {
    if (actor.volleyCooldown > 0) return;
    const distToBall = actor.pos.distanceTo(this.ballPos);
    const isBallBouncing = this.ballPos.y > 0.76;

    // Lunge forward dynamically
    _v1.set(-Math.sin(actor.yaw), 0, -Math.cos(actor.yaw)).normalize();
    actor.vel.x = _v1.x * 16.5;
    actor.vel.z = _v1.z * 16.5;
    if (actor.grounded) {
      actor.vel.y = 6.2;
      actor.grounded = false;
    }
    actor.volleyTimer = 0.42;
    actor.volleyCooldown = 1.1;

    if (actor.isLocal) gameAudio.playVolleyKick();

    if (distToBall < 4.4 && isBallBouncing) {
      const powerMult = actor.team === 'blue' ? this.bluePowerMult : this.redPowerMult;
      const aimX = _v1.x;
      const aimZ = _v1.z;
      this.ballVel.set(aimX * 26 * powerMult, 7.5, aimZ * 26 * powerMult);
      this.ballSpin.set(aimZ * 10, 0, -aimX * 10);
      this.lastBallTouchName = actor.name;
      this.lastBallTouchTeam = actor.team;
      this.spawnBurst(this.ballPos, 0xfacc15, 10, 14);
      this.hitstopTimer = 0.045;
      this.shakeIntensity = 0.32;
      if (actor.isLocal) gameAudio.playBallHit(1.7);
    }
  }

  private handleGoalScored(scoringTeam: TeamSide) {
    // STRICT SINGLE-GOAL GUARD (fixes 12x1 multi-increment bug!)
    if (this.goalLocked || this.phase !== 'playing') return;
    this.goalLocked = true;

    if (scoringTeam === 'blue') {
      this.blueScore += 1;
      this.bluePowerMult = Number((this.bluePowerMult + 0.25).toFixed(2));
    } else {
      this.redScore += 1;
      this.redPowerMult = Number((this.redPowerMult + 0.25).toFixed(2));
    }

    const concededTeam: TeamSide = scoringTeam === 'blue' ? 'red' : 'blue';
    const newGkName = this.rotateGoalkeeper(concededTeam);

    this.lastGoalTeam = scoringTeam;
    this.lastGoalScorer =
      this.lastBallTouchTeam === scoringTeam ? this.lastBallTouchName : scoringTeam === 'blue' ? 'Time Azul' : 'Time Vermelho';

    gameAudio.playGoalHorn();
    this.spawnBurst(this.ballPos, scoringTeam === 'blue' ? 0x3b82f6 : 0xef4444, 24, 18);
    this.shakeIntensity = 0.45;

    // Golden Goal: VERY FIRST +1 goal ends the match immediately with exact score!
    if (this.isGoldenGoal) {
      this.phase = 'ended';
      this.winner = scoringTeam;
      this.bannerText = `GOL DE OURO! Vitória do ${scoringTeam === 'blue' ? 'Time Azul' : 'Time Vermelho'}!`;
      this.bannerTimer = 4.0;
      gameAudio.playVictoryFanfare();
      this.emitHud(true);
      this.callbacks.onMatchEnded(scoringTeam, this.blueScore, this.redScore);
      return;
    }

    this.phase = 'goal';
    this.goalResetTimer = 2.6;
    const pct = Math.round(((scoringTeam === 'blue' ? this.bluePowerMult : this.redPowerMult) - 1) * 100);
    this.bannerText = `GOL! Força +${pct}%${newGkName ? ` · Novo GOL: ${newGkName}` : ''}`;
    this.bannerTimer = 2.6;
    this.emitHud(true);
  }

  private updateActor(actor: Actor, dt: number) {
    actor.fireCooldown = Math.max(0, actor.fireCooldown - dt);
    actor.volleyCooldown = Math.max(0, actor.volleyCooldown - dt);
    actor.recoilOffset = THREE.MathUtils.damp(actor.recoilOffset, 0, 14, dt);

    if (actor.reloadTimer > 0) {
      actor.reloadTimer -= dt;
      if (actor.reloadTimer <= 0) {
        actor.ammo = actor.maxAmmo;
      }
    }

    if (actor.volleyTimer > 0) {
      actor.volleyTimer -= dt;
    }

    if (this.phase === 'playing') {
      if (actor.isLocal) {
        this.updateLocalControl(actor, dt);
      } else if (actor.isBot) {
        this.updateBotAI(actor, dt);
      }
    } else {
      actor.vel.x *= Math.pow(0.05, dt);
      actor.vel.z *= Math.pow(0.05, dt);
    }

    // Gravity & floor collision
    actor.vel.y -= 24 * dt;
    actor.pos.addScaledVector(actor.vel, dt);

    if (actor.pos.y <= 0) {
      actor.pos.y = 0;
      actor.vel.y = 0;
      actor.grounded = true;
    }

    // Pitch bounds
    const maxX = PITCH_LENGTH / 2 + 1.2;
    const maxZ = PITCH_WIDTH / 2 + 1.2;
    actor.pos.x = THREE.MathUtils.clamp(actor.pos.x, -maxX, maxX);
    actor.pos.z = THREE.MathUtils.clamp(actor.pos.z, -maxZ, maxZ);

    // Visual animation (walk/run leg swing & voadora kick pose!)
    const horizSpeed = Math.hypot(actor.vel.x, actor.vel.z);
    if (actor.volleyTimer > 0) {
      actor.visual.bodyGroup.rotation.x = THREE.MathUtils.damp(
        actor.visual.bodyGroup.rotation.x,
        -0.95,
        16,
        dt,
      );
      actor.visual.leftLeg.rotation.x = -0.5;
      actor.visual.rightLeg.rotation.x = 1.15;
    } else {
      actor.visual.bodyGroup.rotation.x = THREE.MathUtils.damp(
        actor.visual.bodyGroup.rotation.x,
        0,
        12,
        dt,
      );
      if (horizSpeed > 0.6 && actor.grounded) {
        actor.walkPhase += dt * (4.5 + horizSpeed * 0.65);
        actor.visual.leftLeg.rotation.x = Math.sin(actor.walkPhase) * 0.62;
        actor.visual.rightLeg.rotation.x = -Math.sin(actor.walkPhase) * 0.62;
      } else {
        actor.visual.leftLeg.rotation.x = THREE.MathUtils.damp(actor.visual.leftLeg.rotation.x, 0, 10, dt);
        actor.visual.rightLeg.rotation.x = THREE.MathUtils.damp(actor.visual.rightLeg.rotation.x, 0, 10, dt);
      }
    }

    // Gun recoil & pitch
    actor.visual.gunPivot.position.z = -0.38 + actor.recoilOffset;
    actor.visual.gunPivot.rotation.x = THREE.MathUtils.clamp(actor.pitch * 0.65, -0.35, 0.35);

    if (actor.visual.capeMesh) {
      actor.visual.capeMesh.rotation.x = 0.12 + Math.min(0.75, horizSpeed * 0.045);
    }

    actor.visual.root.position.copy(actor.pos);
    actor.visual.root.rotation.y = actor.yaw;
    actor.shadow.position.set(actor.pos.x, 0.04, actor.pos.z);
    const sc = THREE.MathUtils.clamp(1 - actor.pos.y * 0.08, 0.55, 1.0);
    actor.shadow.scale.setScalar(sc);

    // Light body-to-ball dribble bump
    const dBall = actor.pos.distanceTo(this.ballPos);
    if (dBall < 1.35 && this.ballPos.y < 1.8 && this.phase === 'playing') {
      _v1.subVectors(this.ballPos, actor.pos).setY(0).normalize();
      this.ballVel.x += _v1.x * 8 * dt + actor.vel.x * 0.14;
      this.ballVel.z += _v1.z * 8 * dt + actor.vel.z * 0.14;
      this.lastBallTouchName = actor.name;
      this.lastBallTouchTeam = actor.team;
    }
  }

  private updateLocalControl(actor: Actor, dt: number) {
    actor.yaw = this.yawOffset;
    actor.pitch = this.pitchOffset;

    let fwd = this.moveInput.y;
    let right = this.moveInput.x;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;

    const mag = Math.min(1, Math.hypot(fwd, right));
    const isSprinting =
      this.sprintToggle ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      mag > 0.85;

    const maxSpeed = isSprinting ? 12.2 : 7.4;

    if (actor.volleyTimer <= 0) {
      if (mag > 0.05) {
        const dirFwdX = -Math.sin(actor.yaw);
        const dirFwdZ = -Math.cos(actor.yaw);
        const dirRightX = Math.cos(actor.yaw);
        const dirRightZ = -Math.sin(actor.yaw);
        const wx = dirFwdX * fwd + dirRightX * right;
        const wz = dirFwdZ * fwd + dirRightZ * right;
        const len = Math.hypot(wx, wz) || 1;
        const targetVx = (wx / len) * maxSpeed * mag;
        const targetVz = (wz / len) * maxSpeed * mag;
        actor.vel.x = THREE.MathUtils.damp(actor.vel.x, targetVx, 11, dt);
        actor.vel.z = THREE.MathUtils.damp(actor.vel.z, targetVz, 11, dt);
      } else {
        actor.vel.x = THREE.MathUtils.damp(actor.vel.x, 0, 12, dt);
        actor.vel.z = THREE.MathUtils.damp(actor.vel.z, 0, 12, dt);
      }
    }

    if (this.jumpQueued) {
      this.jumpQueued = false;
      if (actor.grounded) {
        actor.vel.y = 10.6;
        actor.grounded = false;
        gameAudio.playJump();
      }
    }

    if (this.volleyQueued) {
      this.volleyQueued = false;
      this.performVolleyKick(actor);
    }

    if (this.firingHeld || this.keys.has('KeyJ')) {
      const aimDir = _v3.set(
        -Math.sin(actor.yaw) * Math.cos(actor.pitch),
        Math.sin(actor.pitch),
        -Math.cos(actor.yaw) * Math.cos(actor.pitch),
      );
      this.fireActorWeapon(actor, aimDir);
    }
  }

  private updateBotAI(actor: Actor, dt: number) {
    const enemyGoalX = actor.team === 'blue' ? PITCH_LENGTH / 2 : -PITCH_LENGTH / 2;
    const ownGoalX = -enemyGoalX;
    const ball = this.ballPos;

    if (actor.role === 'gk') {
      // Goalkeeper guards goal line & shoots clear when ball approaches
      const guardX = ownGoalX + (actor.team === 'blue' ? 3.1 : -3.1);
      const targetZ = THREE.MathUtils.clamp(ball.z, -GOAL_WIDTH * 0.48, GOAL_WIDTH * 0.48);
      const dx = guardX - actor.pos.x;
      const dz = targetZ - actor.pos.z;
      actor.vel.x = THREE.MathUtils.clamp(dx * 3.5, -9, 9);
      actor.vel.z = THREE.MathUtils.clamp(dz * 3.8, -9.5, 9.5);

      const toBall = _v1.subVectors(ball, actor.pos);
      actor.yaw = Math.atan2(-toBall.x, -toBall.z);
      if (toBall.length() < 16 && actor.fireCooldown <= 0) {
        actor.pitch = 0.14;
        this.fireActorWeapon(actor, toBall.normalize());
      }
      return;
    }

    // Field Bot: positions behind the ball relative to enemy goal and shoots it in!
    const attackDir = actor.team === 'blue' ? 1 : -1;
    const targetX = ball.x - attackDir * 4.5;
    const targetZ = ball.z + Math.sin(performance.now() * 0.001 + actor.walkPhase) * 1.4;
    const dx = targetX - actor.pos.x;
    const dz = targetZ - actor.pos.z;
    const dist = Math.hypot(dx, dz);

    if (actor.volleyTimer <= 0) {
      if (dist > 1.2) {
        const sp = 8.4;
        actor.vel.x = THREE.MathUtils.damp(actor.vel.x, (dx / dist) * sp, 7, dt);
        actor.vel.z = THREE.MathUtils.damp(actor.vel.z, (dz / dist) * sp, 7, dt);
      } else {
        actor.vel.x = THREE.MathUtils.damp(actor.vel.x, 0, 8, dt);
        actor.vel.z = THREE.MathUtils.damp(actor.vel.z, 0, 8, dt);
      }
    }

    const toBall = _v1.subVectors(ball, actor.pos);
    const ballDist = toBall.length();
    actor.yaw = Math.atan2(-toBall.x, -toBall.z);

    if (ballDist < 22 && actor.fireCooldown <= 0 && Math.random() < 0.09) {
      // Aim slightly toward enemy goal side of ball
      const aimPos = _v2.copy(ball);
      aimPos.x -= attackDir * 0.35;
      aimPos.y += 0.25;
      const aimDir = aimPos.sub(actor.pos).normalize();
      actor.pitch = THREE.MathUtils.clamp(aimDir.y, -0.25, 0.35);
      this.fireActorWeapon(actor, aimDir);
    }

    // Bots also do flying kicks (voadora) on bouncing balls!
    if (ballDist < 3.6 && ball.y > 0.9 && actor.volleyCooldown <= 0 && Math.random() < 0.03) {
      this.performVolleyKick(actor);
    }
  }

  private updateBall(dt: number) {
    if (this.phase === 'lobby') {
      this.ballMesh.rotation.y += dt * 0.35;
      this.ballShadow.position.set(this.ballPos.x, 0.04, this.ballPos.z);
      return;
    }

    this.ballVel.y -= 17.5 * dt;
    this.ballPos.addScaledVector(this.ballVel, dt);

    // Grass drag
    const drag = this.ballPos.y <= BALL_RADIUS + 0.08 ? 0.42 : 0.08;
    this.ballVel.x *= Math.pow(drag, dt * 0.9);
    this.ballVel.z *= Math.pow(drag, dt * 0.9);

    // Ground bounce
    if (this.ballPos.y < BALL_RADIUS) {
      this.ballPos.y = BALL_RADIUS;
      if (Math.abs(this.ballVel.y) > 2.2) {
        this.ballVel.y = -this.ballVel.y * 0.66;
        gameAudio.playBallHit(Math.abs(this.ballVel.y) / 14);
      } else {
        this.ballVel.y = 0;
      }
    }

    // Sidewall bounce (Z axis)
    const halfW = PITCH_WIDTH / 2 - BALL_RADIUS;
    if (this.ballPos.z > halfW) {
      this.ballPos.z = halfW;
      this.ballVel.z = -Math.abs(this.ballVel.z) * 0.78;
    } else if (this.ballPos.z < -halfW) {
      this.ballPos.z = -halfW;
      this.ballVel.z = Math.abs(this.ballVel.z) * 0.78;
    }

    // Goal detection vs Endwall bounce (X axis)
    const halfL = PITCH_LENGTH / 2;
    const inGoalMouthZ = Math.abs(this.ballPos.z) < GOAL_WIDTH / 2 - BALL_RADIUS * 0.35;
    const inGoalMouthY = this.ballPos.y < GOAL_HEIGHT - BALL_RADIUS * 0.25;

    if (this.ballPos.x > halfL + BALL_RADIUS * 0.2) {
      if (inGoalMouthZ && inGoalMouthY) {
        // Ball inside RED goal -> BLUE team scores!
        this.handleGoalScored('blue');
        if (this.ballPos.x > halfL + GOAL_DEPTH - BALL_RADIUS) {
          this.ballPos.x = halfL + GOAL_DEPTH - BALL_RADIUS;
          this.ballVel.x *= -0.3;
        }
      } else {
        this.ballPos.x = halfL - BALL_RADIUS;
        this.ballVel.x = -Math.abs(this.ballVel.x) * 0.76;
      }
    } else if (this.ballPos.x < -halfL - BALL_RADIUS * 0.2) {
      if (inGoalMouthZ && inGoalMouthY) {
        // Ball inside BLUE goal -> RED team scores!
        this.handleGoalScored('red');
        if (this.ballPos.x < -halfL - GOAL_DEPTH + BALL_RADIUS) {
          this.ballPos.x = -halfL - GOAL_DEPTH + BALL_RADIUS;
          this.ballVel.x *= -0.3;
        }
      } else {
        this.ballPos.x = -halfL + BALL_RADIUS;
        this.ballVel.x = Math.abs(this.ballVel.x) * 0.76;
      }
    }

    // Spin & cap velocity
    const spd = this.ballVel.length();
    if (spd > 44) {
      this.ballVel.multiplyScalar(44 / spd);
    }
    this.ballMesh.rotation.z -= this.ballVel.x * dt * 0.85;
    this.ballMesh.rotation.x += this.ballVel.z * dt * 0.85;
    this.ballMesh.position.copy(this.ballPos);

    this.ballShadow.position.set(this.ballPos.x, 0.04, this.ballPos.z);
    const shScale = THREE.MathUtils.clamp(1.1 - (this.ballPos.y - BALL_RADIUS) * 0.08, 0.45, 1.15);
    this.ballShadow.scale.setScalar(shScale);
  }

  private updateBullets(dt: number) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      b.pos.addScaledVector(b.vel, dt);
      b.mesh.position.copy(b.pos);

      let remove = b.life <= 0 || b.pos.y < -0.5;

      // Bullet -> Ball physical collision (large bullets make moving the ball satisfying!)
      const dist = b.pos.distanceTo(this.ballPos);
      if (!remove && dist <= BALL_RADIUS + b.radius) {
        const hitDir = _v1.copy(b.vel).normalize();
        const power = b.impulse;
        this.ballVel.x += hitDir.x * power;
        this.ballVel.y += Math.max(2.2, hitDir.y * power * 0.65 + 2.4);
        this.ballVel.z += hitDir.z * power;
        this.lastBallTouchName = b.ownerName;
        this.lastBallTouchTeam = b.team;

        this.spawnBurst(b.pos, b.team === 'blue' ? 0x60a5fa : 0xf87171, 8, 12);
        gameAudio.playBallHit(power / 14);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.025);
        remove = true;
      }

      if (!remove && b.pos.y < 0.15) {
        this.spawnBurst(b.pos, 0xcbd5e1, 4, 6);
        remove = true;
      }

      if (remove) {
        this.scene.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
        this.bullets.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 16 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const ratio = Math.max(0, p.life / p.maxLife);
      p.mesh.scale.setScalar(ratio * 0.85);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  private updateRain(dt: number) {
    if (!this.builtArena || !this.builtArena.rainSystem) return;
    const data = this.builtArena.rainDummyData;
    const inst = this.builtArena.rainSystem;
    for (let i = 0; i < data.length; i++) {
      const d = data[i];
      d.y -= d.speed * dt;
      if (d.y < 0) d.y = 32;
      _dummy.position.set(d.x, d.y, d.z);
      _dummy.rotation.set(0, 0, 0.08);
      _dummy.updateMatrix();
      inst.setMatrixAt(i, _dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  }

  private updateCamera(dt: number) {
    if (this.phase === 'lobby') {
      this.lobbyAngle += dt * 0.14;
      const r = 8.4;
      this.camera.position.set(
        -2.2 + Math.sin(this.lobbyAngle) * 3.8,
        3.2,
        r * 0.85,
      );
      this.camera.lookAt(-1.2, 1.55, 0.2);
      return;
    }

    const local = this.actors.find((a) => a.isLocal) || this.actors[0];
    if (!local) return;

    const fwdX = -Math.sin(local.yaw);
    const fwdZ = -Math.cos(local.yaw);
    const rightX = Math.cos(local.yaw);
    const rightZ = -Math.sin(local.yaw);

    const shakeX = (Math.random() - 0.5) * this.shakeIntensity;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity;
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.8);

    const mode = this.settings.cameraMode;
    local.visual.bodyGroup.visible = mode !== '1p';

    if (mode === '1p') {
      // 1st person view inside head
      this.camera.position.set(
        local.pos.x + fwdX * 0.35 + shakeX * 0.5,
        local.pos.y + 1.98 + shakeY * 0.5,
        local.pos.z + fwdZ * 0.35,
      );
      const lookX = this.camera.position.x + fwdX * 16;
      const lookY = this.camera.position.y + Math.sin(local.pitch) * 16;
      const lookZ = this.camera.position.z + fwdZ * 16;
      this.camera.lookAt(lookX, lookY, lookZ);
    } else if (mode === '2p') {
      // 2nd person view (cinematic opposite side / broadcast angle looking back across player & ball)
      const midX = (local.pos.x + this.ballPos.x) * 0.5;
      const midZ = (local.pos.z + this.ballPos.z) * 0.5;
      const desiredX = midX;
      const desiredY = 12.5 + shakeY;
      const desiredZ = midZ + 22;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredX, 6, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredY, 6, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredZ, 6, dt);
      this.camera.lookAt(midX, 1.3, midZ);
    } else {
      // 3rd person over-shoulder tactical chase camera
      const dist = 7.4;
      const desiredX = local.pos.x - fwdX * dist + rightX * 1.35 + shakeX;
      const desiredY = local.pos.y + 3.65 - local.pitch * 2.2 + shakeY;
      const desiredZ = local.pos.z - fwdZ * dist + rightZ * 1.35;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, desiredX, 10, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, desiredY, 10, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, desiredZ, 10, dt);
      this.camera.lookAt(
        local.pos.x + fwdX * 10,
        local.pos.y + 1.5 + Math.sin(local.pitch) * 6,
        local.pos.z + fwdZ * 10,
      );
    }
  }

  private emitHud(force = false) {
    if (!force && this.hudEmitTimer < 0.08) return;
    this.hudEmitTimer = 0;

    const local = this.actors.find((a) => a.isLocal);
    const canVolley = Boolean(
      local && this.phase === 'playing' && this.ballPos.y > 0.76 && local.pos.distanceTo(this.ballPos) < 5.0,
    );

    this.callbacks.onHudUpdate({
      phase: this.phase,
      blueScore: this.blueScore,
      redScore: this.redScore,
      timeRemaining: Math.max(0, this.timeRemaining),
      isGoldenGoal: this.isGoldenGoal,
      bluePowerMult: this.bluePowerMult,
      redPowerMult: this.redPowerMult,
      lastGoalTeam: this.lastGoalTeam,
      lastGoalScorer: this.lastGoalScorer,
      localRole: local ? local.role : 'field',
      localTeam: local ? local.team : 'blue',
      ammo: local ? local.ammo : 0,
      maxAmmo: local ? local.maxAmmo : 0,
      reloading: Boolean(local && local.reloadTimer > 0),
      canVolley,
      isSprinting: Boolean(
        this.sprintToggle ||
          this.keys.has('ShiftLeft') ||
          this.keys.has('ShiftRight') ||
          Math.hypot(this.moveInput.x, this.moveInput.y) > 0.85,
      ),
      bannerText: this.bannerTimer > 0 ? this.bannerText : null,
      winner: this.winner,
      roster: this.actors.map((a) => ({
        id: a.id,
        name: a.name, // ONLY name, never ID!
        team: a.team,
        role: a.role,
        isLocal: a.isLocal,
      })),
      currentFps: this.currentFps,
      renderScale: this.renderScaleApplied,
      countdownValue: Math.ceil(this.countdownTimer),
    });
  }

  private scheduleNextFrame() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        if (!sync) {
          this.frameId = window.setTimeout(() => this.tick(), 85);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 6);
        } else {
          gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => this.tick(), 80);
        }
      };
      this.frameId = window.setTimeout(poll, 6);
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick() {
    if (this.disposed) return;
    const now = performance.now();

    // REAL FPS limiter enforcement (Alta = uncapped, Média = 30fps, Baixa = 20fps)
    const minInterval = this.getTargetFrameIntervalMs();
    if (!this.isSoftwareGl && minInterval > 0 && now - this.lastRenderTime < minInterval - 1.5) {
      this.frameId = requestAnimationFrame(() => this.tick());
      return;
    }

    const rawDt = (now - this.lastTickTime) / 1000;
    this.lastTickTime = now;
    this.lastRenderTime = now;
    const dt = Math.min(rawDt, 0.05);

    // Measure actual rendered FPS
    this.fpsFrameCount++;
    this.fpsSampleTimer += rawDt;
    if (this.fpsSampleTimer >= 0.5) {
      this.currentFps = Math.round(this.fpsFrameCount / this.fpsSampleTimer);
      this.fpsFrameCount = 0;
      this.fpsSampleTimer = 0;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
    }

    // Match state timers
    if (this.phase === 'countdown') {
      this.countdownTimer -= dt;
      if (this.countdownTimer <= 0) {
        this.phase = 'playing';
        this.bannerText = 'BOLA ROLANDO!';
        this.bannerTimer = 1.2;
        gameAudio.playWhistle();
      }
    } else if (this.phase === 'playing') {
      if (!this.isGoldenGoal) {
        this.timeRemaining -= dt;
        if (this.timeRemaining <= 0) {
          this.timeRemaining = 0;
          if (this.blueScore === this.redScore) {
            this.isGoldenGoal = true;
            this.bannerText = 'GOL DE OURO! Quem marcar vence!';
            this.bannerTimer = 3.0;
            gameAudio.playWhistle();
          } else {
            this.phase = 'ended';
            this.winner = this.blueScore > this.redScore ? 'blue' : 'red';
            gameAudio.playVictoryFanfare();
            this.callbacks.onMatchEnded(this.winner, this.blueScore, this.redScore);
          }
        }
      }
    } else if (this.phase === 'goal') {
      this.goalResetTimer -= dt;
      if (this.goalResetTimer <= 0) {
        this.goalLocked = false;
        this.resetPositionsAfterGoal();
        this.phase = 'countdown';
        this.countdownTimer = 1.8;
      }
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
    } else {
      if (this.phase !== 'lobby') {
        for (const a of this.actors) {
          this.updateActor(a, dt);
        }
        this.updateBullets(dt);
      }
      this.updateBall(dt);
    }

    this.updateParticles(dt);
    this.updateRain(dt);
    this.updateCamera(dt);

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.hudEmitTimer += dt;
    this.emitHud(false);
    this.scheduleNextFrame();
  }

  private handleResize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const pr = this.getTargetPixelRatio();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.floor(w * pr * 0.5), Math.floor(h * pr * 0.5));
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    window.removeEventListener('blur', this.onBlurBound);
    this.clearMatchEntities();
    if (this.builtArena) this.builtArena.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
