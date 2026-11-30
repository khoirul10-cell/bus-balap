import * as THREE from 'three';

export interface ProceduralTextureSet {
  readonly asphaltMap: THREE.CanvasTexture;
  readonly liverySideMap: THREE.CanvasTexture;
  readonly destinationLedMap: THREE.CanvasTexture;
  readonly licensePlateMap: THREE.CanvasTexture;
  readonly buildingFacadeMap: THREE.CanvasTexture;
  readonly contactShadowMap: THREE.CanvasTexture;
  readonly groundGridMap: THREE.CanvasTexture;
  dispose: () => void;
}

function configureColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(
  maxAnisotropy: number,
  lowResTextures = false,
): ProceduralTextureSet {
  const scale = lowResTextures ? 0.5 : 1;
  const makeScaledCanvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const c = document.createElement('canvas');
    c.width = Math.max(64, Math.round(w * scale));
    c.height = Math.max(32, Math.round(h * scale));
    const ctx = c.getContext('2d')!;
    if (scale !== 1) {
      ctx.scale(scale, scale);
    }
    return [c, ctx];
  };

  // 1. Asphalt Road Surface (grainy aggregate + subtle tire wear + edge shoulders)
  const [asphaltCanvas, aCtx] = makeScaledCanvas(512, 512);
  aCtx.fillStyle = '#1E2024';
  aCtx.fillRect(0, 0, 512, 512);

  // Micro-aggregate stone grain (reduced iterations on 2 GB RAM devices)
  const grainCount = lowResTextures ? 3200 : 16000;
  for (let i = 0; i < grainCount; i++) {
    const x = (i * 73) % 512;
    const y = (i * 197 + Math.floor(i / 512) * 37) % 512;
    const v = 24 + ((i * 29) % 26);
    aCtx.fillStyle = `rgb(${v}, ${v + 1}, ${v + 3})`;
    aCtx.fillRect(x, y, 2, 2);
  }

  // Subtle darker tire track lanes
  const laneGradL = aCtx.createLinearGradient(85, 0, 195, 0);
  laneGradL.addColorStop(0, 'rgba(0,0,0,0)');
  laneGradL.addColorStop(0.5, 'rgba(8,8,10,0.28)');
  laneGradL.addColorStop(1, 'rgba(0,0,0,0)');
  aCtx.fillStyle = laneGradL;
  aCtx.fillRect(85, 0, 110, 512);

  const laneGradR = aCtx.createLinearGradient(317, 0, 427, 0);
  laneGradR.addColorStop(0, 'rgba(0,0,0,0)');
  laneGradR.addColorStop(0.5, 'rgba(8,8,10,0.28)');
  laneGradR.addColorStop(1, 'rgba(0,0,0,0)');
  aCtx.fillStyle = laneGradR;
  aCtx.fillRect(317, 0, 110, 512);

  // Solid edge shoulder lines
  aCtx.fillStyle = '#D4D4D8';
  aCtx.fillRect(16, 0, 10, 512);
  aCtx.fillRect(486, 0, 10, 512);

  // Crisp dashed center divider
  aCtx.fillStyle = '#F59E0B';
  aCtx.fillRect(251, 24, 10, 180);
  aCtx.fillRect(251, 280, 10, 180);

  const asphaltMap = configureColorTexture(asphaltCanvas, maxAnisotropy, 1, 1);
  asphaltMap.wrapS = THREE.ClampToEdgeWrapping;
  asphaltMap.wrapT = THREE.RepeatWrapping;

  // 2. Executive Coach Side Livery Texture
  const [liveryCanvas, lCtx] = makeScaledCanvas(1024, 512);
  const bodyGrad = lCtx.createLinearGradient(0, 0, 0, 512);
  bodyGrad.addColorStop(0, '#18181D');
  bodyGrad.addColorStop(0.55, '#111115');
  bodyGrad.addColorStop(1, '#09090C');
  lCtx.fillStyle = bodyGrad;
  lCtx.fillRect(0, 0, 1024, 512);

  // Dynamic sweeping metallic silver + emerald coach livery stripe
  lCtx.fillStyle = '#E4E4E7';
  lCtx.beginPath();
  lCtx.moveTo(0, 328);
  lCtx.lineTo(1024, 285);
  lCtx.lineTo(1024, 304);
  lCtx.lineTo(0, 348);
  lCtx.closePath();
  lCtx.fill();

  lCtx.fillStyle = '#10B981';
  lCtx.beginPath();
  lCtx.moveTo(0, 352);
  lCtx.lineTo(1024, 308);
  lCtx.lineTo(1024, 319);
  lCtx.lineTo(0, 364);
  lCtx.closePath();
  lCtx.fill();

  // Luggage bay panel seams
  lCtx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  lCtx.lineWidth = 2;
  for (const x of [240, 410, 580, 750]) {
    lCtx.strokeRect(x, 370, 155, 112);
    lCtx.fillStyle = '#27272A';
    lCtx.fillRect(x + 68, 464, 20, 6);
  }

  // Rear engine intake louvers
  lCtx.fillStyle = '#050507';
  for (let i = 0; i < 6; i++) {
    lCtx.fillRect(46, 360 + i * 16, 128, 7);
  }

  // Crisp livery typography
  lCtx.fillStyle = '#FAFAFA';
  lCtx.font = '700 32px "Plus Jakarta Sans", sans-serif';
  lCtx.fillText('KING RONI', 260, 294);
  lCtx.fillStyle = '#A1A1AA';
  lCtx.font = '600 15px "JetBrains Mono", monospace';
  lCtx.fillText('EXECUTIVE COACH · ESP32-CAM TELEOPERATION', 262, 318);

  const liverySideMap = configureColorTexture(liveryCanvas, maxAnisotropy);

  // 3. Front Destination LED Sign
  const [ledCanvas, dCtx] = makeScaledCanvas(512, 128);
  dCtx.fillStyle = '#050507';
  dCtx.fillRect(0, 0, 512, 128);
  dCtx.strokeStyle = '#27272A';
  dCtx.lineWidth = 4;
  dCtx.strokeRect(4, 4, 504, 120);
  dCtx.fillStyle = '#F59E0B';
  dCtx.font = '700 34px "JetBrains Mono", monospace';
  dCtx.textAlign = 'center';
  dCtx.fillText('01 · KING RONI EXPRESS', 256, 58);
  dCtx.fillStyle = '#10B981';
  dCtx.font = '600 22px "JetBrains Mono", monospace';
  dCtx.fillText('TERMINAL INDUK -> PESISIR', 256, 98);

  const destinationLedMap = configureColorTexture(ledCanvas, maxAnisotropy);

  // 4. Indonesian License Plate
  const [plateCanvas, pCtx] = makeScaledCanvas(256, 64);
  pCtx.fillStyle = '#09090B';
  pCtx.fillRect(0, 0, 256, 64);
  pCtx.strokeStyle = '#FAFAFA';
  pCtx.lineWidth = 3;
  pCtx.strokeRect(3, 3, 250, 58);
  pCtx.fillStyle = '#FAFAFA';
  pCtx.font = '700 28px "JetBrains Mono", monospace';
  pCtx.textAlign = 'center';
  pCtx.fillText('B 7124 KRN', 128, 39);
  pCtx.fillStyle = '#A1A1AA';
  pCtx.font = '600 11px "JetBrains Mono", monospace';
  pCtx.fillText('11 · 29', 128, 56);

  const licensePlateMap = configureColorTexture(plateCanvas, maxAnisotropy);

  // 5. Urban Building Window Facade
  const [bldgCanvas, bCtx] = makeScaledCanvas(256, 512);
  bCtx.fillStyle = '#24262D';
  bCtx.fillRect(0, 0, 256, 512);
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 6; col++) {
      const lit = (row * 7 + col * 13) % 5 === 0;
      bCtx.fillStyle = lit ? '#FDE68A' : '#14161B';
      bCtx.fillRect(18 + col * 38, 16 + row * 30, 24, 18);
    }
  }
  const buildingFacadeMap = configureColorTexture(bldgCanvas, maxAnisotropy, 1, 2);

  // 6. Soft Radial Contact Shadow Texture
  const [shadowCanvas, sCtx] = makeScaledCanvas(256, 256);
  const radGrad = sCtx.createRadialGradient(128, 128, 18, 128, 128, 124);
  radGrad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  radGrad.addColorStop(0.58, 'rgba(0, 0, 0, 0.45)');
  radGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sCtx.fillStyle = radGrad;
  sCtx.fillRect(0, 0, 256, 256);
  const contactShadowMap = configureColorTexture(shadowCanvas, maxAnisotropy);

  // 7. Subtle Ground Grid & Grass Soil Texture
  const [groundCanvas, gCtx] = makeScaledCanvas(512, 512);
  gCtx.fillStyle = '#202621';
  gCtx.fillRect(0, 0, 512, 512);
  const soilGrainCount = lowResTextures ? 1400 : 6500;
  for (let i = 0; i < soilGrainCount; i++) {
    const x = (i * 89) % 512;
    const y = (i * 233) % 512;
    const g = 34 + ((i * 17) % 16);
    gCtx.fillStyle = `rgb(${g - 4}, ${g + 4}, ${g - 5})`;
    gCtx.fillRect(x, y, 3, 3);
  }
  gCtx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
  gCtx.lineWidth = 1;
  for (let p = 0; p < 512; p += 64) {
    gCtx.beginPath();
    gCtx.moveTo(p, 0);
    gCtx.lineTo(p, 512);
    gCtx.moveTo(0, p);
    gCtx.lineTo(512, p);
    gCtx.stroke();
  }
  const groundGridMap = configureColorTexture(groundCanvas, maxAnisotropy, 36, 36);

  return {
    asphaltMap,
    liverySideMap,
    destinationLedMap,
    licensePlateMap,
    buildingFacadeMap,
    contactShadowMap,
    groundGridMap,
    dispose: (): void => {
      asphaltMap.dispose();
      liverySideMap.dispose();
      destinationLedMap.dispose();
      licensePlateMap.dispose();
      buildingFacadeMap.dispose();
      contactShadowMap.dispose();
      groundGridMap.dispose();
    },
  };
}
