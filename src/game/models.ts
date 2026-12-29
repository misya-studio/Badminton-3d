import * as THREE from 'three';
import { CharacterDef } from './types';
import {
  COURT_HALF_L,
  COURT_W,
  NET_HEIGHT_CENTER,
  NET_HEIGHT_POST,
  createContactShadowTexture,
  createCourtBumpTexture,
  createCourtTexture,
  createFabricBumpTexture,
  createFloorTexture,
  createJerseyTexture,
  createLedBoardTexture,
  createNetTexture,
  createSkinBumpTexture,
} from './textures';

export interface PlayerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  pelvis: THREE.Bone;
  torso: THREE.Bone;
  head: THREE.Bone;
  leftArm: THREE.Bone;
  leftForearm: THREE.Bone;
  rightArm: THREE.Bone;
  rightForearm: THREE.Bone;
  racketWrist: THREE.Bone;
  leftLeg: THREE.Bone;
  leftKnee: THREE.Bone;
  leftAnkle: THREE.Bone;
  rightLeg: THREE.Bone;
  rightKnee: THREE.Bone;
  rightAnkle: THREE.Bone;
  hairTail: THREE.Object3D | null;
  headbandL: THREE.Object3D | null;
  headbandR: THREE.Object3D | null;
  racketGlow: THREE.Mesh;
  contactShadow: THREE.Mesh;
  auraRing: THREE.Mesh;
  readyRing: THREE.Mesh;
  isLeftHanded: boolean;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Builds a continuous anatomical tube geometry in bodyGroup rest coordinates
 * with smooth vertex skin weights blending cleanly across 2 or 3 bones.
 */
function buildSkinnedTube(
  profile: { y: number; rx: number; rz: number; zOff?: number }[],
  radialSegs: number,
  xCenter: number,
  weightFn: (y: number) => { indices: [number, number, number, number]; weights: [number, number, number, number] },
  thetaOffset = 0,
): THREE.BufferGeometry {
  const rings = profile.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];

  for (let r = 0; r < rings; r++) {
    const p = profile[r];
    const v = r / Math.max(1, rings - 1);
    const zOff = p.zOff ?? 0;
    const { indices: si, weights: sw } = weightFn(p.y);
    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const theta = u * Math.PI * 2 + thetaOffset;
      const x = xCenter + Math.sin(theta) * p.rx;
      const z = zOff + Math.cos(theta) * p.rz;
      positions.push(x, p.y, z);
      uvs.push(u, v);
      skinIndices.push(si[0], si[1], si[2], si[3]);
      skinWeights.push(sw[0], sw[1], sw[2], sw[3]);
    }
  }

  const stride = radialSegs + 1;
  for (let r = 0; r < rings - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createShuttlecock(): {
  group: THREE.Group;
  glowMesh: THREE.Mesh;
} {
  const group = new THREE.Group();

  // Cork base (LatheGeometry, rounded dome)
  const corkPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.024, 0.005),
    new THREE.Vector2(0.037, 0.019),
    new THREE.Vector2(0.04, 0.04),
    new THREE.Vector2(0.036, 0.062),
    new THREE.Vector2(0.0, 0.064),
  ];
  const cork = new THREE.Mesh(
    new THREE.LatheGeometry(corkPoints, 18),
    new THREE.MeshStandardMaterial({
      color: 0xf0dfbf,
      roughness: 0.68,
      metalness: 0.04,
    }),
  );
  cork.position.y = -0.025;
  cork.castShadow = true;
  group.add(cork);

  // Red collar ribbon tape around cork skirt junction
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.039, 0.0375, 0.015, 18),
    new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      roughness: 0.42,
      metalness: 0.12,
    }),
  );
  band.position.y = 0.031;
  group.add(band);

  // Outer feather cone skirt (warm crisp white)
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.092, 0.038, 0.138, 18, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0xfdfdfd,
      emissive: 0x334155,
      emissiveIntensity: 0.18,
      roughness: 0.55,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  skirt.position.y = 0.102;
  skirt.castShadow = true;
  group.add(skirt);

  // Thread binding rings
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
  [0.068, 0.098].forEach((ry) => {
    const r = ry === 0.068 ? 0.052 : 0.065;
    const thread = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0028, 6, 18), ringMat);
    thread.rotation.x = Math.PI / 2;
    thread.position.y = ry;
    group.add(thread);
  });

  // 16 individual feather quills for crisp silhouette
  const quillGeo = new THREE.BoxGeometry(0.006, 0.142, 0.003);
  const quillMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.38,
  });
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const rib = new THREE.Mesh(quillGeo, quillMat);
    rib.position.set(Math.cos(angle) * 0.066, 0.102, Math.sin(angle) * 0.066);
    rib.rotation.y = -angle;
    rib.rotation.z = -0.36;
    group.add(rib);
  }

  group.scale.setScalar(1.82);

  // Emissive energy halo shown during Smashes / Special shots
  const glowMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.125, 14, 14),
    new THREE.MeshBasicMaterial({
      color: 0xff6b2b,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glowMesh.position.y = 0.05;
  group.add(glowMesh);

  return { group, glowMesh };
}

function createRacket(accentColor: string): {
  group: THREE.Group;
  glow: THREE.Mesh;
} {
  const group = new THREE.Group();

  // Contoured grip handle + butt cap
  const buttCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.026, 0.022, 12),
    new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.4, metalness: 0.5 }),
  );
  buttCap.position.y = 0.011;
  group.add(buttCap);

  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.022, 0.22, 12),
    new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.9, metalness: 0.02 }),
  );
  grip.position.y = 0.125;
  group.add(grip);

  // Cone ferrule
  const ferrule = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.021, 0.068, 12),
    new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.28, metalness: 0.72 }),
  );
  ferrule.position.y = 0.265;
  group.add(ferrule);

  // Metallic carbon-weave shaft
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0075, 0.009, 0.39, 10),
    new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.22, metalness: 0.88 }),
  );
  shaft.position.y = 0.485;
  shaft.castShadow = true;
  group.add(shaft);

  // Sculpted T-joint
  const tJoint = new THREE.Mesh(
    new THREE.BoxGeometry(0.044, 0.036, 0.022),
    new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.24, metalness: 0.8 }),
  );
  tJoint.position.y = 0.685;
  group.add(tJoint);

  // Isometric tubular frame with metallic clearcoat feel
  const headFrame = new THREE.Mesh(
    new THREE.TorusGeometry(0.148, 0.0135, 10, 28),
    new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.2,
      metalness: 0.82,
    }),
  );
  headFrame.scale.set(0.84, 1.2, 0.92);
  headFrame.position.y = 0.855;
  headFrame.castShadow = true;
  group.add(headFrame);

  // Stringbed
  const stringBed = new THREE.Mesh(
    new THREE.CircleGeometry(0.14, 24),
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.48,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    }),
  );
  stringBed.scale.set(0.83, 1.19, 1);
  stringBed.position.y = 0.855;
  group.add(stringBed);

  // Subtle charge glow disk on racket head
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(0.178, 22),
    new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glow.scale.set(0.86, 1.2, 1);
  glow.position.y = 0.855;
  group.add(glow);

  return { group, glow };
}

export function createPlayerRig(
  char: CharacterDef,
  facingSign: 1 | -1, // -1 = faces -Z (away from camera, player side)
  shadowTex: THREE.CanvasTexture,
  maxAnisotropy: number,
  handOverride?: 'R' | 'L',
): PlayerRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  // Calibrate base rig (~1.93m) to real-world pro badminton heights (1.64m–1.89m vs 1.524m net & 13.4m x 6.1m court)
  bodyGroup.scale.setScalar(char.heightScale * 0.915);
  root.add(bodyGroup);

  // Shared procedural micro-textures (PBR fabric weave + soft organic skin)
  const fabricBump = createFabricBumpTexture();
  const skinBump = createSkinBumpTexture();
  const jerseyColorObj = new THREE.Color(char.jerseyColor);
  const skinColorObj = new THREE.Color(char.skinColor);
  const hairColorObj = new THREE.Color(char.hairColor);

  // Soft skin material (lightweight SSS-like sheen + micro grain, zero plastic gloss)
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: char.skinColor,
    bumpMap: skinBump,
    bumpScale: 0.0022,
    roughness: 0.56,
    metalness: 0.0,
    sheen: 0.28,
    sheenRoughness: 0.85,
    sheenColor: skinColorObj.clone().lerp(new THREE.Color(0xffbfa8), 0.35),
  });

  // Procedural jersey fabric texture with player name & number + polyester sheen!
  const jerseyTex = createJerseyTexture(
    char.jerseyColor,
    char.jerseySecondary,
    char.accentColor,
    char.shortName,
    char.jerseyNumber,
    maxAnisotropy,
  );
  const jerseyMat = new THREE.MeshPhysicalMaterial({
    map: jerseyTex,
    bumpMap: fabricBump,
    bumpScale: 0.006,
    roughness: 0.82,
    metalness: 0.0,
    sheen: 0.52,
    sheenRoughness: 0.72,
    sheenColor: jerseyColorObj.clone().lerp(new THREE.Color(0xffffff), 0.42),
  });
  const sleeveMat = new THREE.MeshPhysicalMaterial({
    color: char.jerseyColor,
    bumpMap: fabricBump,
    bumpScale: 0.0055,
    roughness: 0.82,
    metalness: 0.0,
    sheen: 0.48,
    sheenRoughness: 0.74,
    sheenColor: jerseyColorObj.clone().lerp(new THREE.Color(0xffffff), 0.38),
  });
  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: char.jerseySecondary,
    bumpMap: fabricBump,
    bumpScale: 0.004,
    roughness: 0.65,
    metalness: 0.04,
    sheen: 0.35,
    sheenRoughness: 0.65,
  });
  const shortsMat = new THREE.MeshPhysicalMaterial({
    color: char.shortsColor,
    bumpMap: fabricBump,
    bumpScale: 0.006,
    roughness: 0.86,
    metalness: 0.0,
    sheen: 0.42,
    sheenRoughness: 0.78,
  });
  const shoeMat = new THREE.MeshPhysicalMaterial({
    color: char.shoeColor,
    roughness: 0.36,
    metalness: 0.1,
    clearcoat: 0.34,
    clearcoatRoughness: 0.32,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0xe6ecea,
    roughness: 0.66,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: char.hairColor,
    roughness: 0.58,
    metalness: 0.04,
    sheen: 0.46,
    sheenRoughness: 0.44,
    sheenColor: hairColorObj.clone().lerp(new THREE.Color(0xe2e8f0), 0.35),
  });

  // Ground contact shadow
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.22, 1.0),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.6,
    }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.018;
  root.add(contactShadow);

  // Energy aura ring (subtle glow when Special reaches 100%)
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.49, 0.63, 40),
    new THREE.MeshBasicMaterial({
      color: char.specialColor,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.025;
  root.add(auraRing);

  // Sweet-spot hit ready ring
  const readyRing = new THREE.Mesh(
    new THREE.RingGeometry(0.65, 0.72, 40),
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  readyRing.rotation.x = -Math.PI / 2;
  readyRing.position.y = 0.028;
  root.add(readyRing);

  // ---------------- TRUE THREE.Bone SKELETON HIERARCHY ----------------
  const isLeft = (handOverride ?? char.hand) === 'L';
  const racketSide = isLeft ? -1 : 1;

  // Pelvis root bone (hipY = 0.88 rest height so sneaker soles sit exactly at y = 0)
  const pelvis = new THREE.Bone();
  pelvis.position.set(0, 0.88, 0);
  bodyGroup.add(pelvis);

  const torso = new THREE.Bone();
  torso.position.set(0, 0.08, 0); // rest world Y = 0.96
  pelvis.add(torso);

  const head = new THREE.Bone();
  head.position.set(0, 0.58, 0); // rest world Y = 1.54
  torso.add(head);

  // Non-racket balance arm bones
  const leftArm = new THREE.Bone();
  leftArm.position.set(-racketSide * 0.285, 0.48, 0); // rest Y = 1.44
  torso.add(leftArm);

  const leftForearm = new THREE.Bone();
  leftForearm.position.set(0, -0.3, 0); // rest Y = 1.14
  leftArm.add(leftForearm);

  // Racket arm bones
  const rightArm = new THREE.Bone();
  rightArm.position.set(racketSide * 0.285, 0.48, 0); // rest Y = 1.44
  torso.add(rightArm);

  const rightForearm = new THREE.Bone();
  rightForearm.position.set(0, -0.3, 0); // rest Y = 1.14
  rightArm.add(rightForearm);

  const racketWrist = new THREE.Bone();
  racketWrist.position.set(0, -0.275, 0.015); // rest Y = 0.865
  rightForearm.add(racketWrist);

  // Left leg bones (hip -> knee -> ankle)
  const leftLeg = new THREE.Bone();
  leftLeg.position.set(-0.145, -0.06, 0); // rest Y = 0.82
  pelvis.add(leftLeg);

  const leftKnee = new THREE.Bone();
  leftKnee.position.set(0, -0.4, 0); // rest Y = 0.42
  leftLeg.add(leftKnee);

  const leftAnkle = new THREE.Bone();
  leftAnkle.position.set(0, -0.36, 0); // rest Y = 0.06
  leftKnee.add(leftAnkle);

  // Right leg bones (hip -> knee -> ankle)
  const rightLeg = new THREE.Bone();
  rightLeg.position.set(0.145, -0.06, 0); // rest Y = 0.82
  pelvis.add(rightLeg);

  const rightKnee = new THREE.Bone();
  rightKnee.position.set(0, -0.4, 0); // rest Y = 0.42
  rightLeg.add(rightKnee);

  const rightAnkle = new THREE.Bone();
  rightAnkle.position.set(0, -0.36, 0); // rest Y = 0.06
  rightKnee.add(rightAnkle);

  // Compute exact rest-pose matrices before binding SkinnedMeshes!
  bodyGroup.updateMatrixWorld(true);

  // ---------------- SKINNED SCULPTED TORSO (14-ring athletic V-taper + spine curve) ----------------
  const torsoProfile = [
    { y: 0.89, rx: 0.19, rz: 0.128, zOff: -0.008 },
    { y: 0.94, rx: 0.193, rz: 0.132, zOff: -0.01 },
    { y: 1.0, rx: 0.198, rz: 0.136, zOff: -0.008 },
    { y: 1.07, rx: 0.207, rz: 0.144, zOff: -0.003 },
    { y: 1.15, rx: 0.222, rz: 0.155, zOff: 0.004 },
    { y: 1.24, rx: 0.241, rz: 0.168, zOff: 0.01 }, // lower rib / lats
    { y: 1.33, rx: 0.26, rz: 0.178, zOff: 0.014 }, // chest / pectorals
    { y: 1.4, rx: 0.268, rz: 0.176, zOff: 0.01 }, // shoulder breadth
    { y: 1.46, rx: 0.258, rz: 0.162, zOff: 0.002 },
    { y: 1.5, rx: 0.22, rz: 0.138, zOff: -0.004 }, // trapezius slope
    { y: 1.535, rx: 0.152, rz: 0.106, zOff: -0.006 },
    { y: 1.555, rx: 0.095, rz: 0.086, zOff: -0.006 },
  ];
  const torsoGeo = buildSkinnedTube(
    torsoProfile,
    32,
    0,
    (y) => {
      const wChest = smoothstep(0.91, 1.19, y);
      return { indices: [0, 1, 0, 0], weights: [1 - wChest, wChest, 0, 0] };
    },
    Math.PI, // align printed back name/number (u = 0.5) cleanly to local -Z
  );
  const torsoSkeleton = new THREE.Skeleton([pelvis, torso]);
  const torsoSkinned = new THREE.SkinnedMesh(torsoGeo, jerseyMat);
  torsoSkinned.castShadow = true;
  torsoSkinned.frustumCulled = false;
  torsoSkinned.bind(torsoSkeleton);
  bodyGroup.add(torsoSkinned);

  // Sculpted rounded athletic shorts pelvis (replaces blocky CylinderGeometry!)
  const pelvisPts = [
    new THREE.Vector2(0.0, -0.115),
    new THREE.Vector2(0.155, -0.115),
    new THREE.Vector2(0.205, -0.095),
    new THREE.Vector2(0.224, -0.04),
    new THREE.Vector2(0.218, 0.04),
    new THREE.Vector2(0.205, 0.095),
    new THREE.Vector2(0.194, 0.118),
    new THREE.Vector2(0.0, 0.118),
  ];
  const hipGeo = new THREE.LatheGeometry(pelvisPts, 28);
  hipGeo.scale(1.08, 1, 0.78);
  const hipBlock = new THREE.Mesh(hipGeo, shortsMat);
  hipBlock.castShadow = true;
  pelvis.add(hipBlock);

  // Rounded elastic waistband trim
  const beltTrim = new THREE.Mesh(
    new THREE.TorusGeometry(0.198, 0.015, 10, 28),
    secondaryMat,
  );
  beltTrim.scale.set(1.08, 0.78, 1);
  beltTrim.rotation.x = Math.PI / 2;
  beltTrim.position.y = 0.1;
  pelvis.add(beltTrim);

  // Smooth rounded athletic collar ribbing
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.102, 0.018, 12, 28),
    secondaryMat,
  );
  collar.rotation.x = Math.PI / 2 + 0.12;
  collar.position.set(0, 0.568, 0.008);
  torso.add(collar);

  // Prebuild smooth rounded athletic sneaker outsole shape (zero BoxGeometry!)
  const soleShape = new THREE.Shape();
  soleShape.moveTo(-0.056, -0.13);
  soleShape.quadraticCurveTo(-0.074, -0.05, -0.072, 0.06);
  soleShape.quadraticCurveTo(-0.068, 0.155, 0.0, 0.162);
  soleShape.quadraticCurveTo(0.068, 0.155, 0.072, 0.06);
  soleShape.quadraticCurveTo(0.074, -0.05, 0.056, -0.13);
  soleShape.quadraticCurveTo(0.0, -0.152, -0.056, -0.13);

  const midsoleGeo = new THREE.ExtrudeGeometry(soleShape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 3,
    curveSegments: 14,
  });
  midsoleGeo.rotateX(Math.PI / 2);

  const outsoleGeo = new THREE.ExtrudeGeometry(soleShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 14,
  });
  outsoleGeo.rotateX(Math.PI / 2);

  // ---------------- SKINNED CONTINUOUS LEGS (smooth 16-ring organic contour + rounded sneakers!) ----------------
  const attachSkinnedLeg = (
    xOff: number,
    hip: THREE.Bone,
    knee: THREE.Bone,
    ankle: THREE.Bone,
  ) => {
    // Smooth tapered shorts leg cuff (LatheGeometry with rounded hem)
    const cuffPts = [
      new THREE.Vector2(0.095, -0.2),
      new THREE.Vector2(0.116, -0.19),
      new THREE.Vector2(0.121, -0.12),
      new THREE.Vector2(0.119, -0.04),
      new THREE.Vector2(0.106, 0.02),
    ];
    const cuffGeo = new THREE.LatheGeometry(cuffPts, 24);
    const cuff = new THREE.Mesh(cuffGeo, shortsMat);
    cuff.castShadow = true;
    hip.add(cuff);

    // Curved tubular side piping along shorts (replaces BoxGeometry stripe!)
    const sideDir = xOff > 0 ? 1 : -1;
    const stripeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sideDir * 0.108, -0.01, 0),
      new THREE.Vector3(sideDir * 0.121, -0.095, 0.005),
      new THREE.Vector3(sideDir * 0.118, -0.185, 0.006),
    ]);
    const stripe = new THREE.Mesh(
      new THREE.TubeGeometry(stripeCurve, 12, 0.011, 8, false),
      secondaryMat,
    );
    hip.add(stripe);

    // Continuous anatomical leg skin mesh (14 rings × 20 radial)
    const legProfile = [
      { y: 0.76, rx: 0.098, rz: 0.104, zOff: 0.002 },
      { y: 0.67, rx: 0.094, rz: 0.10, zOff: 0.008 }, // quad sweep
      { y: 0.58, rx: 0.086, rz: 0.091, zOff: 0.006 },
      { y: 0.50, rx: 0.077, rz: 0.082, zOff: 0.004 },
      { y: 0.455, rx: 0.073, rz: 0.08, zOff: 0.014 }, // patella
      { y: 0.42, rx: 0.071, rz: 0.077, zOff: 0.015 }, // knee center
      { y: 0.375, rx: 0.068, rz: 0.072, zOff: 0.005 },
      { y: 0.31, rx: 0.074, rz: 0.082, zOff: -0.011 }, // upper calf
      { y: 0.25, rx: 0.076, rz: 0.084, zOff: -0.016 }, // calf peak
      { y: 0.185, rx: 0.067, rz: 0.072, zOff: -0.01 },
      { y: 0.125, rx: 0.058, rz: 0.061, zOff: -0.004 }, // Achilles taper
      { y: 0.075, rx: 0.054, rz: 0.057, zOff: 0.0 },
      { y: 0.05, rx: 0.053, rz: 0.056, zOff: 0.0 },
    ];
    const legGeo = buildSkinnedTube(legProfile, 20, xOff, (y) => {
      const wLower = smoothstep(0.50, 0.34, y);
      const wFoot = smoothstep(0.12, 0.05, y);
      const w0 = 1 - wLower;
      const w1 = wLower * (1 - wFoot);
      const w2 = wLower * wFoot;
      return { indices: [0, 1, 2, 0], weights: [w0, w1, w2, 0] };
    });
    const legSkel = new THREE.Skeleton([hip, knee, ankle]);
    const legSkinned = new THREE.SkinnedMesh(legGeo, skinMat);
    legSkinned.castShadow = true;
    legSkinned.frustumCulled = false;
    legSkinned.bind(legSkel);
    bodyGroup.add(legSkinned);

    // Tapered athletic crew sock with rolled cuff torus
    const sockPts = [
      new THREE.Vector2(0.058, -0.36),
      new THREE.Vector2(0.061, -0.3),
      new THREE.Vector2(0.067, -0.245),
      new THREE.Vector2(0.071, -0.228),
    ];
    const sock = new THREE.Mesh(new THREE.LatheGeometry(sockPts, 20), soleMat);
    knee.add(sock);
    const sockBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.069, 0.011, 8, 22),
      new THREE.MeshStandardMaterial({ color: char.accentColor, roughness: 0.6 }),
    );
    sockBand.rotation.x = Math.PI / 2;
    sockBand.position.y = -0.236;
    knee.add(sockBand);

    // Fully contoured organic court sneaker (ZERO BoxGeometry!)
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.008, 0.04);

    // Sculpted upper shell dome
    const upper = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.064, 0.145, 10, 18),
      shoeMat,
    );
    upper.rotation.x = Math.PI / 2;
    upper.scale.set(1.06, 1.0, 0.72);
    upper.position.set(0, 0.02, 0.018);
    upper.castShadow = true;
    shoeGroup.add(upper);

    // Curved heel counter stabilizer
    const heelCup = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
      new THREE.MeshStandardMaterial({ color: char.accentColor, roughness: 0.42 }),
    );
    heelCup.scale.set(1.0, 0.85, 0.92);
    heelCup.position.set(0, 0.01, -0.088);
    shoeGroup.add(heelCup);

    // Rounded athletic tongue
    const tongue = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.036, 0.04, 8, 12),
      soleMat,
    );
    tongue.scale.set(1.15, 0.95, 0.55);
    tongue.position.set(0, 0.056, -0.02);
    tongue.rotation.x = -0.36;
    shoeGroup.add(tongue);

    // Rounded beveled midsole + grip rubber outsole
    const midsole = new THREE.Mesh(midsoleGeo, soleMat);
    midsole.position.set(0, 0.006, 0.004);
    midsole.castShadow = true;
    shoeGroup.add(midsole);

    const outsole = new THREE.Mesh(
      outsoleGeo,
      new THREE.MeshStandardMaterial({ color: char.accentColor, roughness: 0.58 }),
    );
    outsole.position.set(0, -0.026, 0.004);
    shoeGroup.add(outsole);

    ankle.add(shoeGroup);
  };

  attachSkinnedLeg(-0.145, leftLeg, leftKnee, leftAnkle);
  attachSkinnedLeg(0.145, rightLeg, rightKnee, rightAnkle);

  // ---------------- SKINNED CONTINUOUS ARMS (sculpted raglan sleeve + smooth elbow!) ----------------
  const attachSkinnedArm = (
    xOff: number,
    shoulder: THREE.Bone,
    elbow: THREE.Bone,
    wristColor: string,
  ) => {
    // Organic rounded raglan deltoid sleeve cap
    const sleevePts = [
      new THREE.Vector2(0.068, -0.155),
      new THREE.Vector2(0.075, -0.125),
      new THREE.Vector2(0.084, -0.065),
      new THREE.Vector2(0.09, -0.01),
      new THREE.Vector2(0.074, 0.055),
      new THREE.Vector2(0.0, 0.082),
    ];
    const sleeveGeo = new THREE.LatheGeometry(sleevePts, 22);
    const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
    sleeve.scale.set(1.02, 1.0, 0.96);
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    // Rolled sleeve cuff accent ring
    const sleeveTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.069, 0.0085, 8, 22),
      secondaryMat,
    );
    sleeveTrim.rotation.x = Math.PI / 2;
    sleeveTrim.position.y = -0.152;
    shoulder.add(sleeveTrim);

    // Continuous anatomical arm skin mesh (10 rings × 18 radial)
    const armProfile = [
      { y: 1.36, rx: 0.063, rz: 0.066 },
      { y: 1.29, rx: 0.061, rz: 0.065, zOff: 0.006 }, // bicep peak
      { y: 1.22, rx: 0.056, rz: 0.059 },
      { y: 1.17, rx: 0.052, rz: 0.055 },
      { y: 1.14, rx: 0.051, rz: 0.054, zOff: -0.007 }, // elbow joint
      { y: 1.09, rx: 0.053, rz: 0.056, zOff: 0.003 }, // forearm muscle
      { y: 1.02, rx: 0.049, rz: 0.051 },
      { y: 0.95, rx: 0.044, rz: 0.045 },
      { y: 0.89, rx: 0.039, rz: 0.041 },
    ];
    const armGeo = buildSkinnedTube(armProfile, 18, xOff, (y) => {
      const wElbow = smoothstep(1.2, 1.08, y);
      return { indices: [0, 1, 0, 0], weights: [1 - wElbow, wElbow, 0, 0] };
    });
    const armSkel = new THREE.Skeleton([shoulder, elbow]);
    const armSkinned = new THREE.SkinnedMesh(armGeo, skinMat);
    armSkinned.castShadow = true;
    armSkinned.frustumCulled = false;
    armSkinned.bind(armSkel);
    bodyGroup.add(armSkinned);

    // Rounded knit wristband
    const wristMat = new THREE.MeshPhysicalMaterial({
      color: wristColor,
      bumpMap: fabricBump,
      bumpScale: 0.004,
      roughness: 0.82,
      sheen: 0.45,
    });
    const wristband = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.048, 0.025, 8, 16),
      wristMat,
    );
    wristband.scale.set(1.06, 1.0, 1.06);
    wristband.position.y = -0.228;
    elbow.add(wristband);
  };

  attachSkinnedArm(-racketSide * 0.285, leftArm, leftForearm, char.jerseySecondary);
  attachSkinnedArm(racketSide * 0.285, rightArm, rightForearm, char.accentColor);

  // Sculpted mitten/hand silhouette
  const lHand = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.04, 8, 14), skinMat);
  lHand.scale.set(0.95, 1.0, 0.72);
  lHand.position.y = -0.285;
  leftForearm.add(lHand);

  const rHand = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.04, 8, 14), skinMat);
  rHand.scale.set(0.95, 1.0, 0.72);
  racketWrist.add(rHand);
  const { group: racket, glow: racketGlow } = createRacket(char.accentColor);
  racket.scale.setScalar(0.84);
  racket.rotation.x = Math.PI * 0.44;
  racketWrist.add(racket);

  // ---------------- SCULPTED ANATOMICAL HEAD & FACE ----------------
  const neckPts = [
    new THREE.Vector2(0.088, -0.02),
    new THREE.Vector2(0.072, 0.02),
    new THREE.Vector2(0.064, 0.085),
    new THREE.Vector2(0.069, 0.125),
  ];
  const neck = new THREE.Mesh(new THREE.LatheGeometry(neckPts, 20), skinMat);
  neck.castShadow = true;
  head.add(neck);

  // Sculpted jawline/cheek/cranium profile (tapers naturally at chin instead of plain sphere!)
  const headPts = [
    new THREE.Vector2(0.0, 0.072), // chin tip
    new THREE.Vector2(0.056, 0.086), // jawline
    new THREE.Vector2(0.105, 0.12), // jaw angle
    new THREE.Vector2(0.138, 0.172), // cheekbones
    new THREE.Vector2(0.148, 0.225), // temples
    new THREE.Vector2(0.144, 0.288), // forehead
    new THREE.Vector2(0.118, 0.342), // upper skull
    new THREE.Vector2(0.068, 0.376), // crown
    new THREE.Vector2(0.0, 0.386),
  ];
  const headGeo = new THREE.LatheGeometry(headPts, 28);
  headGeo.scale(0.94, 1.0, 1.04);
  const cranium = new THREE.Mesh(headGeo, skinMat);
  cranium.castShadow = true;
  head.add(cranium);

  // Rounded cupped ears
  [-0.138, 0.138].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), skinMat);
    ear.scale.set(0.5, 1.02, 0.78);
    ear.position.set(ex, 0.205, -0.012);
    head.add(ear);
  });

  // Sculpted rounded nose bridge
  const noseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.232, 0.145),
    new THREE.Vector3(0, 0.2, 0.166),
    new THREE.Vector3(0, 0.184, 0.154),
  ]);
  const nose = new THREE.Mesh(new THREE.TubeGeometry(noseCurve, 8, 0.015, 8, false), skinMat);
  head.add(nose);
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), skinMat);
  noseTip.position.set(0, 0.194, 0.165);
  head.add(noseTip);

  // Subtle sculpted mouth curve
  const lipMat = new THREE.MeshStandardMaterial({
    color: skinColorObj.clone().lerp(new THREE.Color(0x9a4848), 0.55),
    roughness: 0.52,
  });
  const mouthCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.032, 0.146, 0.128),
    new THREE.Vector3(0, 0.14, 0.138),
    new THREE.Vector3(0.032, 0.146, 0.128),
  ]);
  head.add(new THREE.Mesh(new THREE.TubeGeometry(mouthCurve, 10, 0.0055, 6, false), lipMat));

  // Expressive glossy eyes & curved organic brows (zero BoxGeometry!)
  const eyeWhiteMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2f5f8,
    roughness: 0.16,
    clearcoat: 0.7,
    clearcoatRoughness: 0.1,
  });
  const pupilMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    clearcoat: 0.9,
    clearcoatRoughness: 0.05,
  });
  [-0.048, 0.048].forEach((ex) => {
    const s = ex < 0 ? -1 : 1;
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 10), eyeWhiteMat);
    sclera.scale.set(1.08, 0.85, 0.75);
    sclera.position.set(ex, 0.228, 0.135);
    head.add(sclera);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 10, 10), pupilMat);
    pupil.position.set(ex, 0.228, 0.147);
    head.add(pupil);
    // Curved brow arch
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ex - s * 0.022, 0.258, 0.138),
      new THREE.Vector3(ex, 0.267, 0.145),
      new THREE.Vector3(ex + s * 0.024, 0.256, 0.133),
    ]);
    head.add(new THREE.Mesh(new THREE.TubeGeometry(browCurve, 8, 0.0068, 6, false), hairMat));
  });

  // Layered smooth organic hair base volume
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.162, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hairCap.scale.set(0.96, 1.05, 1.08);
  hairCap.position.set(0, 0.236, -0.012);
  hairCap.rotation.x = -0.22;
  hairCap.castShadow = true;
  head.add(hairCap);

  // Subtle tapered hair lock helper
  const makeStrand = (pts: THREE.Vector3[], radius: number): THREE.Mesh => {
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.Mesh(new THREE.TubeGeometry(curve, 12, radius, 8, false), hairMat);
  };

  let hairTail: THREE.Object3D | null = null;
  let headbandL: THREE.Object3D | null = null;
  let headbandR: THREE.Object3D | null = null;

  if (char.hairStyle === 'spiky') {
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.04;
      const hOff = -Math.abs(i) * 0.014;
      const strand = makeStrand(
        [
          new THREE.Vector3(x * 0.7, 0.34 + hOff, -0.02),
          new THREE.Vector3(x * 0.95, 0.4 + hOff, 0.06),
          new THREE.Vector3(x * 1.15, 0.43 + hOff, 0.135),
        ],
        0.024,
      );
      strand.castShadow = true;
      head.add(strand);
    }
  } else if (char.hairStyle === 'ponytail') {
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.245, -0.148);
    // Multi-strand flowing ponytail!
    [
      { x: 0, r: 0.036, len: 0.28 },
      { x: -0.026, r: 0.022, len: 0.24 },
      { x: 0.026, r: 0.022, len: 0.24 },
    ].forEach((s) => {
      const lock = makeStrand(
        [
          new THREE.Vector3(s.x * 0.5, 0.0, 0.0),
          new THREE.Vector3(s.x, -0.08, -0.07),
          new THREE.Vector3(s.x * 1.2, -s.len * 0.72, -0.12),
          new THREE.Vector3(s.x * 0.8, -s.len, -0.09),
        ],
        s.r,
      );
      lock.castShadow = true;
      tailPivot.add(lock);
    });
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.05, 0.014, 10, 20),
      new THREE.MeshPhysicalMaterial({ color: char.accentColor, roughness: 0.5, sheen: 0.4 }),
    );
    band.rotation.x = 0.85;
    tailPivot.add(band);
    head.add(tailPivot);
    hairTail = tailPivot;
  } else if (char.hairStyle === 'headband') {
    const hb = new THREE.Mesh(
      new THREE.TorusGeometry(0.156, 0.022, 12, 32),
      new THREE.MeshPhysicalMaterial({
        color: char.accentColor,
        bumpMap: fabricBump,
        bumpScale: 0.004,
        roughness: 0.78,
        sheen: 0.5,
      }),
    );
    hb.rotation.x = Math.PI / 2 - 0.1;
    hb.position.set(0, 0.282, 0);
    head.add(hb);
    // Smooth flowing curved ribbons (replaces BoxGeometry strips!)
    const ribMat = new THREE.MeshPhysicalMaterial({
      color: char.accentColor,
      roughness: 0.72,
      sheen: 0.45,
    });
    const makeRibbon = (xDir: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(xDir * 0.026, 0.265, -0.165);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(xDir * 0.015, -0.06, -0.035),
        new THREE.Vector3(xDir * 0.03, -0.135, -0.05),
      ]);
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.012, 8, false), ribMat);
      mesh.scale.set(1.25, 1.0, 0.45);
      pivot.add(mesh);
      return pivot;
    };
    const tlPivot = makeRibbon(-1);
    const trPivot = makeRibbon(1);
    head.add(tlPivot, trPivot);
    headbandL = tlPivot;
    headbandR = trPivot;
  } else if (char.hairStyle === 'swept') {
    for (let i = 0; i < 3; i++) {
      head.add(
        makeStrand(
          [
            new THREE.Vector3(-0.07, 0.345 + i * 0.012, 0.01 + i * 0.03),
            new THREE.Vector3(0.01, 0.382 + i * 0.01, 0.06 + i * 0.028),
            new THREE.Vector3(0.085, 0.345 + i * 0.01, 0.02 + i * 0.02),
          ],
          0.028 - i * 0.004,
        ),
      );
    }
  } else if (char.hairStyle === 'bob') {
    [-1, 1].forEach((s) => {
      head.add(
        makeStrand(
          [
            new THREE.Vector3(s * 0.125, 0.3, -0.01),
            new THREE.Vector3(s * 0.155, 0.21, -0.02),
            new THREE.Vector3(s * 0.132, 0.125, 0.02),
          ],
          0.036,
        ),
      );
    });
    head.add(
      makeStrand(
        [
          new THREE.Vector3(-0.09, 0.31, -0.1),
          new THREE.Vector3(0, 0.22, -0.16),
          new THREE.Vector3(0.09, 0.31, -0.1),
        ],
        0.044,
      ),
    );
  } else {
    // Sleek layered athletic fade crop
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.118, 18, 14), hairMat);
    crown.scale.set(1.25, 0.72, 1.18);
    crown.position.set(0, 0.358, 0.018);
    head.add(crown);
  }

  // Face towards opponent (facingSign = -1 => look -Z)
  bodyGroup.rotation.y = facingSign === -1 ? Math.PI : 0;

  return {
    root,
    bodyGroup,
    pelvis,
    torso,
    head,
    leftArm,
    leftForearm,
    rightArm,
    rightForearm,
    racketWrist,
    leftLeg,
    leftKnee,
    leftAnkle,
    rightLeg,
    rightKnee,
    rightAnkle,
    hairTail,
    headbandL,
    headbandR,
    racketGlow,
    contactShadow,
    auraRing,
    readyRing,
    isLeftHanded: isLeft,
  };
}

export interface StadiumRefs {
  group: THREE.Group;
  crowdMesh: THREE.InstancedMesh;
  crowdBaseYs: Float32Array;
  crowdPhases: Float32Array;
  netMesh: THREE.Mesh;
  netTape: THREE.Mesh;
}

export function buildStadium(maxAnisotropy: number): StadiumRefs {
  const group = new THREE.Group();

  // Outer arena concrete/tile floor extending generously
  const floorTex = createFloorTexture(maxAnisotropy);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(72, 72),
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.84,
      metalness: 0.05,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.026;
  floor.receiveShadow = true;
  group.add(floor);

  // Regulation BWF Championship PVC Mat with micro-grain bumpMap!
  const courtTex = createCourtTexture(maxAnisotropy);
  const courtBump = createCourtBumpTexture();
  const courtMat = new THREE.MeshStandardMaterial({
    map: courtTex,
    bumpMap: courtBump,
    bumpScale: 0.006,
    roughness: 0.78,
    metalness: 0.02,
  });
  const court = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 19.6), courtMat);
  court.rotation.x = -Math.PI / 2;
  court.position.y = 0.0;
  court.receiveShadow = true;
  group.add(court);

  // Metallic mat bevel frame
  const borderMat = new THREE.MeshStandardMaterial({
    color: 0x0b1622,
    roughness: 0.44,
    metalness: 0.48,
  });
  const borderFrame = new THREE.Mesh(new THREE.BoxGeometry(10.84, 0.02, 19.84), borderMat);
  borderFrame.position.y = -0.011;
  borderFrame.receiveShadow = true;
  group.add(borderFrame);

  // Net Posts
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.24,
    metalness: 0.88,
  });
  const accentMetal = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.22,
    metalness: 0.78,
  });
  const postOffsetX = COURT_W / 2 + 0.08;
  [-1, 1].forEach((side) => {
    const postGroup = new THREE.Group();
    postGroup.position.set(side * postOffsetX, 0, 0);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.52), postMat);
    base.position.set(side * 0.14, 0.07, 0);
    base.castShadow = true;
    postGroup.add(base);

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.04, NET_HEIGHT_POST + 0.04, 14),
      postMat,
    );
    shaft.position.y = (NET_HEIGHT_POST + 0.04) / 2;
    shaft.castShadow = true;
    postGroup.add(shaft);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.042, 0.06, 14),
      accentMetal,
    );
    cap.position.y = NET_HEIGHT_POST + 0.04;
    postGroup.add(cap);

    group.add(postGroup);
  });

  // Woven Badminton Net with realistic sag curve
  const netTex = createNetTexture(maxAnisotropy);
  const netGeo = new THREE.PlaneGeometry(postOffsetX * 2, 0.76, 20, 4);
  const posAttr = netGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const norm = Math.abs(x) / postOffsetX;
    const sag = (1 - norm * norm) * (NET_HEIGHT_POST - NET_HEIGHT_CENTER);
    posAttr.setY(i, posAttr.getY(i) - sag);
  }
  netGeo.computeVertexNormals();
  const netMesh = new THREE.Mesh(
    netGeo,
    new THREE.MeshStandardMaterial({
      map: netTex,
      transparent: true,
      alphaTest: 0.15,
      side: THREE.DoubleSide,
      roughness: 0.72,
    }),
  );
  netMesh.position.y = NET_HEIGHT_POST - 0.38;
  group.add(netMesh);

  const tapeCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-postOffsetX, NET_HEIGHT_POST, 0),
    new THREE.Vector3(0, NET_HEIGHT_CENTER - 0.015, 0),
    new THREE.Vector3(postOffsetX, NET_HEIGHT_POST, 0),
  );
  const netTape = new THREE.Mesh(
    new THREE.TubeGeometry(tapeCurve, 24, 0.025, 8, false),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }),
  );
  group.add(netTape);

  // Umpire Elevated Chair
  const chairGroup = new THREE.Group();
  chairGroup.position.set(-postOffsetX - 1.18, 0, 0);
  const chairMetal = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.32,
    metalness: 0.84,
  });
  [
    [-0.28, -0.28],
    [0.28, -0.28],
    [-0.28, 0.28],
    [0.28, 0.28],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 1.55, 8), chairMetal);
    leg.position.set(lx, 0.775, lz);
    leg.castShadow = true;
    chairGroup.add(leg);
  });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.58), borderMat);
  seat.position.set(0, 1.55, 0);
  seat.castShadow = true;
  chairGroup.add(seat);
  const back = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.52, 0.58),
    new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.55 }),
  );
  back.position.set(-0.27, 1.84, 0);
  chairGroup.add(back);
  const umpBody = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.14, 0.32, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 }),
  );
  umpBody.position.set(-0.04, 1.88, 0);
  chairGroup.add(umpBody);
  const umpHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.115, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xd9a882, roughness: 0.65 }),
  );
  umpHead.position.set(-0.02, 2.24, 0);
  chairGroup.add(umpHead);
  group.add(chairGroup);

  // Crisp LED Perimeter Boards (catches selective Bloom!)
  const boardTexA = createLedBoardTexture('SHUTTLESTRIKE 3D   •   CHAMPIONSHIP ARENA', '#f59e0b', maxAnisotropy);
  const boardTexB = createLedBoardTexture('SMASH FASTER   •   GRAND OPEN SERIES', '#06b6d4', maxAnisotropy);
  const boardMatA = new THREE.MeshStandardMaterial({
    map: boardTexA,
    emissive: 0xffffff,
    emissiveMap: boardTexA,
    emissiveIntensity: 0.26,
    roughness: 0.55,
  });
  const boardMatB = new THREE.MeshStandardMaterial({
    map: boardTexB,
    emissive: 0xffffff,
    emissiveMap: boardTexB,
    emissiveIntensity: 0.24,
    roughness: 0.55,
  });

  const backBoard = new THREE.Mesh(new THREE.BoxGeometry(16.5, 1.05, 0.18), boardMatA);
  backBoard.position.set(0, 0.525, -COURT_HALF_L - 3.6);
  group.add(backBoard);
  const leftBoard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.0, 18.5), boardMatB);
  leftBoard.position.set(-7.6, 0.5, 0);
  group.add(leftBoard);
  const rightBoard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.0, 18.5), boardMatB);
  rightBoard.position.set(7.6, 0.5, 0);
  group.add(rightBoard);

  // Tiered Arena Bleachers
  const standMat = new THREE.MeshStandardMaterial({
    color: 0x0f1826,
    roughness: 0.88,
    metalness: 0.1,
  });
  const seatStripMat = new THREE.MeshStandardMaterial({
    color: 0x162436,
    roughness: 0.7,
    metalness: 0.14,
  });

  const spectatorPositions: { x: number; y: number; z: number; ry: number }[] = [];
  const addStand = (
    cx: number,
    cz: number,
    length: number,
    tiers: number,
    rotY: number,
    dirX: number,
    dirZ: number,
  ) => {
    for (let t = 0; t < tiers; t++) {
      const dist = t * 1.15;
      const h = 0.75 + t * 0.68;
      const bx = cx + dirX * dist;
      const bz = cz + dirZ * dist;
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(rotY === 0 ? length : 1.08, h, rotY === 0 ? 1.08 : length),
        t % 2 === 0 ? standMat : seatStripMat,
      );
      step.position.set(bx, h / 2 - 0.02, bz);
      step.receiveShadow = true;
      group.add(step);

      const slots = Math.floor(length / 0.88);
      for (let s = 0; s < slots; s++) {
        if ((s * 7 + t * 13) % 5 === 0) continue;
        const offset = (s - (slots - 1) / 2) * 0.88 + ((t % 2) * 0.25 - 0.12);
        const sx = rotY === 0 ? bx + offset : bx;
        const sz = rotY === 0 ? bz : bz + offset;
        spectatorPositions.push({ x: sx, y: h + 0.34, z: sz, ry: rotY });
      }
    }
  };

  addStand(0, -COURT_HALF_L - 5.2, 22, 7, 0, 0, -1);
  addStand(-9.2, -1.2, 22, 6, Math.PI / 2, -1, 0);
  addStand(9.2, -1.2, 22, 6, -Math.PI / 2, 1, 0);

  const specGeo = new THREE.CapsuleGeometry(0.18, 0.38, 4, 6);
  const specMat = new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0.05 });
  const crowdMesh = new THREE.InstancedMesh(specGeo, specMat, spectatorPositions.length);
  const crowdBaseYs = new Float32Array(spectatorPositions.length);
  const crowdPhases = new Float32Array(spectatorPositions.length);
  const dummy = new THREE.Object3D();
  const palette = [0x1e3a5f, 0x9f1239, 0x0f766e, 0xd97706, 0x334155, 0x4338ca, 0xe2e8f0, 0x7c2d12];
  const color = new THREE.Color();

  spectatorPositions.forEach((p, idx) => {
    const scaleJitter = 0.88 + ((idx * 17) % 10) * 0.028;
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.ry, 0);
    dummy.scale.set(scaleJitter, scaleJitter, scaleJitter);
    dummy.updateMatrix();
    crowdMesh.setMatrixAt(idx, dummy.matrix);
    crowdBaseYs[idx] = p.y;
    crowdPhases[idx] = (idx * 0.73) % (Math.PI * 2);
    color.setHex(palette[idx % palette.length]);
    color.offsetHSL(0, 0, ((idx % 5) - 2) * 0.025);
    crowdMesh.setColorAt(idx, color);
  });
  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  crowdMesh.computeBoundingSphere();
  group.add(crowdMesh);

  // Arena walls enclosing upper bowl
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x060c14,
    roughness: 0.94,
    side: THREE.DoubleSide,
  });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(54, 24), wallMat);
  backWall.position.set(0, 12, -20.5);
  group.add(backWall);
  const sideWallL = new THREE.Mesh(new THREE.PlaneGeometry(54, 24), wallMat);
  sideWallL.rotation.y = Math.PI / 2;
  sideWallL.position.set(-18.5, 12, 0);
  group.add(sideWallL);
  const sideWallR = new THREE.Mesh(new THREE.PlaneGeometry(54, 24), wallMat);
  sideWallR.rotation.y = -Math.PI / 2;
  sideWallR.position.set(18.5, 12, 0);
  group.add(sideWallR);

  // Overhead steel lighting truss + glowing LED stadium lamps + subtle volumetric light cones!
  const trussMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.86,
  });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1 });
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xbfdbfe,
    transparent: true,
    opacity: 0.01,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const beamGeo = new THREE.ConeGeometry(4.6, 11.5, 20, 1, true);

  [-4.4, 4.4].forEach((tx) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 22), trussMat);
    beam.position.set(tx, 11.2, 0);
    group.add(beam);
    for (let lz = -7; lz <= 7; lz += 3.5) {
      const fixture = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.48), lampMat);
      fixture.position.set(tx, 11.02, lz);
      group.add(fixture);
    }
    // Subtle volumetric arena light shaft angled gently toward center court
    const shaft = new THREE.Mesh(beamGeo, beamMat);
    shaft.position.set(tx * 0.65, 5.4, -1.5);
    shaft.rotation.z = tx > 0 ? -0.22 : 0.22;
    group.add(shaft);
  });

  [-6.5, 0, 6.5].forEach((tz) => {
    const cross = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.2, 0.2), trussMat);
    cross.position.set(0, 11.2, tz);
    group.add(cross);
  });

  // Elevated arena scoreboard ribbon
  const ribbonTex = createLedBoardTexture('INDONESIA  •  SHUTTLESTRIKE GRAND OPEN  •  LIVE', '#f59e0b', maxAnisotropy);
  const ribbonBoard = new THREE.Mesh(
    new THREE.BoxGeometry(14, 1.35, 0.22),
    new THREE.MeshStandardMaterial({
      map: ribbonTex,
      emissive: 0xffffff,
      emissiveMap: ribbonTex,
      emissiveIntensity: 0.28,
      roughness: 0.5,
    }),
  );
  ribbonBoard.position.set(0, 7.6, -15.5);
  group.add(ribbonBoard);

  return { group, crowdMesh, crowdBaseYs, crowdPhases, netMesh, netTape };
}
