import * as THREE from 'three';

export const COURT_W = 6.1; // Doubles outer width (singles is 5.18m)
export const SINGLES_HALF_W = 2.59;
export const COURT_L = 13.4; // Full court length
export const COURT_HALF_L = 6.7;
export const NET_HEIGHT_CENTER = 1.524;
export const NET_HEIGHT_POST = 1.55;
export const SHORT_SERVICE_Z = 1.98;

export function createCourtTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Plane covers 10.6m x 19.6m around the 6.1m x 13.4m court
  const planeW = 10.6;
  const planeL = 19.6;

  // Deep royal slate outer surround
  const outerGrad = ctx.createLinearGradient(0, 0, 0, h);
  outerGrad.addColorStop(0, '#0f2338');
  outerGrad.addColorStop(0.5, '#15314d');
  outerGrad.addColorStop(1, '#0f2338');
  ctx.fillStyle = outerGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle matte rubber noise grain across whole mat
  ctx.fillStyle = 'rgba(255,255,255,0.018)';
  for (let i = 0; i < 9000; i++) {
    const rx = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const ry = (Math.sin(i * 78.233) * 19341.123) % 1;
    ctx.fillRect(
      Math.abs(rx) * w,
      Math.abs(ry) * h,
      2,
      2,
    );
  }

  const toX = (mx: number) => ((mx + planeW / 2) / planeW) * w;
  const toY = (mz: number) => ((mz + planeL / 2) / planeL) * h;

  // Championship Emerald PVC Playing Surface (matte broadcast contrast, zero glare)
  const courtX0 = toX(-COURT_W / 2);
  const courtY0 = toY(-COURT_HALF_L);
  const courtPxW = toX(COURT_W / 2) - courtX0;
  const courtPxH = toY(COURT_HALF_L) - courtY0;

  const greenGrad = ctx.createLinearGradient(0, courtY0, 0, courtY0 + courtPxH);
  greenGrad.addColorStop(0, '#094f3b');
  greenGrad.addColorStop(0.5, '#0c6348');
  greenGrad.addColorStop(1, '#094f3b');
  ctx.fillStyle = greenGrad;
  ctx.fillRect(courtX0, courtY0, courtPxW, courtPxH);

  // Subtle shade on doubles side alleys so singles sidelines (OUT boundary) read instantly
  ctx.fillStyle = 'rgba(4, 20, 24, 0.28)';
  ctx.fillRect(toX(-COURT_W / 2), courtY0, toX(-SINGLES_HALF_W) - toX(-COURT_W / 2), courtPxH);
  ctx.fillRect(toX(SINGLES_HALF_W), courtY0, toX(COURT_W / 2) - toX(SINGLES_HALF_W), courtPxH);

  // Subtle longitudinal PVC roll seams
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    const sx = courtX0 + (courtPxW * i) / 4;
    ctx.beginPath();
    ctx.moveTo(sx, courtY0);
    ctx.lineTo(sx, courtY0 + courtPxH);
    ctx.stroke();
  }

  // Painted Championship branding in outer baseline zones
  ctx.save();
  ctx.fillStyle = 'rgba(220, 230, 228, 0.72)';
  ctx.font = '800 58px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SHUTTLESTRIKE OPEN', w / 2, toY(8.15));

  ctx.save();
  ctx.translate(w / 2, toY(-8.15));
  ctx.rotate(Math.PI);
  ctx.fillText('SHUTTLESTRIKE OPEN', 0, 0);
  ctx.restore();

  // Subtle side apron accents
  ctx.fillStyle = '#c47d0a';
  ctx.fillRect(toX(-COURT_W / 2 - 0.14), toY(-COURT_HALF_L - 0.14), 6, courtPxH + (toY(COURT_HALF_L + 0.14) - toY(COURT_HALF_L - 0.14)));
  ctx.fillRect(toX(COURT_W / 2 + 0.14) - 6, toY(-COURT_HALF_L - 0.14), 6, courtPxH + (toY(COURT_HALF_L + 0.14) - toY(COURT_HALF_L - 0.14)));
  ctx.restore();

  // Crisp regulation matte white court lines (0.04m wide, glare-free)
  const line = (x1: number, z1: number, x2: number, z2: number) => {
    ctx.beginPath();
    ctx.moveTo(toX(x1), toY(z1));
    ctx.lineTo(toX(x2), toY(z2));
    ctx.stroke();
  };

  ctx.strokeStyle = '#dde4e2';
  ctx.lineWidth = Math.max(4, (0.045 / planeW) * w);
  ctx.lineCap = 'square';

  // Outer doubles sidelines & baselines
  line(-COURT_W / 2, -COURT_HALF_L, COURT_W / 2, -COURT_HALF_L);
  line(-COURT_W / 2, COURT_HALF_L, COURT_W / 2, COURT_HALF_L);
  line(-COURT_W / 2, -COURT_HALF_L, -COURT_W / 2, COURT_HALF_L);
  line(COURT_W / 2, -COURT_HALF_L, COURT_W / 2, COURT_HALF_L);

  // Singles sidelines
  line(-SINGLES_HALF_W, -COURT_HALF_L, -SINGLES_HALF_W, COURT_HALF_L);
  line(SINGLES_HALF_W, -COURT_HALF_L, SINGLES_HALF_W, COURT_HALF_L);

  // Short service lines
  line(-COURT_W / 2, -SHORT_SERVICE_Z, COURT_W / 2, -SHORT_SERVICE_Z);
  line(-COURT_W / 2, SHORT_SERVICE_Z, COURT_W / 2, SHORT_SERVICE_Z);

  // Doubles long service lines (0.76m inside baseline)
  line(-COURT_W / 2, -COURT_HALF_L + 0.76, COURT_W / 2, -COURT_HALF_L + 0.76);
  line(-COURT_W / 2, COURT_HALF_L - 0.76, COURT_W / 2, COURT_HALF_L - 0.76);

  // Center lines (from short service line to baseline)
  line(0, -COURT_HALF_L, 0, -SHORT_SERVICE_Z);
  line(0, SHORT_SERVICE_Z, 0, COURT_HALF_L);

  // Subtle net center line on floor
  ctx.strokeStyle = 'rgba(244, 247, 246, 0.35)';
  ctx.lineWidth = 3;
  line(-COURT_W / 2, 0, COURT_W / 2, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createNetTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Woven dark nylon cord grid
  ctx.strokeStyle = 'rgba(18, 24, 30, 0.92)';
  ctx.lineWidth = 2.2;
  const step = 12;
  for (let x = 0; x <= w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Crisp bright white top tape band
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, w, 12);
  ctx.fillStyle = '#d4d9e0';
  ctx.fillRect(0, 12, w, 2);

  // Subtle bottom & side trim
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, h - 5, w, 5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createLedBoardTexture(
  label: string,
  accent: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const w = 1024;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#08121f');
  grad.addColorStop(0.5, '#0f2036');
  grad.addColorStop(1, '#08121f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Top/bottom LED accent rails
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, w, 6);
  ctx.fillRect(0, h - 6, w, 6);

  // Diagonal sport chevrons
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = -2; i < 16; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 90, 0);
    ctx.lineTo(i * 90 + 36, 0);
    ctx.lineTo(i * 90 + 8, h);
    ctx.lineTo(i * 90 - 28, h);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 54px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.06,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.25)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0e1621';
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural tile seams
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    const p = (i / 4) * size;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCourtBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 6500; i++) {
    const x = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = Math.abs(Math.sin(i * 78.233) * 19341.123) % 1;
    const shade = 112 + ((i * 29) % 36);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(x * size, y * size, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 18);
  return tex;
}

export function createJerseyTexture(
  primaryHex: string,
  secondaryHex: string,
  accentHex: string,
  shortName: string,
  jerseyNumber: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base jersey gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, primaryHex);
  grad.addColorStop(1, '#0d1420');
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical darker athletic side shade near bottom
  const bottomShade = ctx.createLinearGradient(0, h * 0.55, 0, h);
  bottomShade.addColorStop(0, 'rgba(0,0,0,0)');
  bottomShade.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = bottomShade;
  ctx.fillRect(0, 0, w, h);

  // Breathable jersey knit micro-dot pattern
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let y = 0; y < h; y += 8) {
    for (let x = (y % 16 === 0 ? 0 : 4); x < w; x += 8) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Dynamic athletic side panels & diagonal chevrons
  ctx.fillStyle = secondaryHex;
  ctx.globalAlpha = 0.88;
  ctx.beginPath();
  ctx.moveTo(0, 120);
  ctx.lineTo(130, 210);
  ctx.lineTo(130, 248);
  ctx.lineTo(0, 160);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(w, 120);
  ctx.lineTo(w - 130, 210);
  ctx.lineTo(w - 130, 248);
  ctx.lineTo(w, 160);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Accent piping stripe
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 390, w, 12);

  // Determine contrasting text color for light jerseys (e.g., Viktor white kit)
  const isLight = primaryHex.toLowerCase() === '#f1f5f9';
  const textColor = isLight ? '#0f172a' : '#f8fafc';

  // Cylinder UV wraps u=0.0 at back/side seamlessly — print name & number at BOTH front (u=0.25/0.75) and back (u=0.5)
  // UsingCylinderGeometry UV: theta=0 is +Z (front/back depending on rotation), so paint back center at u=0.5 and front at u=0
  const drawKitPrint = (cx: number) => {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = textColor;
    ctx.font = '800 40px "Barlow Condensed", sans-serif';
    ctx.fillText(shortName, cx, 152);

    ctx.font = '800 132px "Barlow Condensed", sans-serif';
    ctx.fillText(jerseyNumber, cx, 265);
    ctx.restore();
  };

  drawKitPrint(w * 0.5); // Back side printed bold & crisp for broadcast camera
  // Subtle chest crest mark on front (left/right seam wrapped)
  ctx.fillStyle = accentHex;
  ctx.fillRect(36, 125, 22, 22);
  ctx.fillStyle = textColor;
  ctx.font = '800 68px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(jerseyNumber, 0, 250);
  ctx.fillText(jerseyNumber, w, 250);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createFabricBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Breathable athletic polyester micro-weave grid
  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      const alt = ((x + y) / 4) % 2 === 0;
      ctx.fillStyle = alt ? '#969696' : '#6c6c6c';
      ctx.fillRect(x, y, 2, 2);
      ctx.fillStyle = alt ? '#707070' : '#929292';
      ctx.fillRect(x + 2, y + 2, 2, 2);
    }
  }
  // Soft vertical drape folds to break up flat specular shading
  const foldGrad = ctx.createLinearGradient(0, 0, size, 0);
  foldGrad.addColorStop(0.0, 'rgba(255,255,255,0.08)');
  foldGrad.addColorStop(0.25, 'rgba(0,0,0,0.09)');
  foldGrad.addColorStop(0.52, 'rgba(255,255,255,0.1)');
  foldGrad.addColorStop(0.78, 'rgba(0,0,0,0.08)');
  foldGrad.addColorStop(1.0, 'rgba(255,255,255,0.08)');
  ctx.fillStyle = foldGrad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

export function createSkinBumpTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const px = (i / 4) % size;
    const py = Math.floor(i / 4 / size);
    const n =
      Math.sin(px * 12.9898 + py * 78.233) * 43758.5453;
    const frac = n - Math.floor(n);
    const v = 114 + Math.floor(frac * 28);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

export function createSoftPuffTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    2,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.38)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


