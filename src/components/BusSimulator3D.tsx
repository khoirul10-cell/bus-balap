import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Camera as CameraIcon,
  ChevronDown,
  ChevronUp,
  Eye,
  Gauge,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { MotorCommand, ResolvedTheme } from '../types/rover';
import { createBusAudio } from '../sim/busAudio';
import { createRealisticBusModel } from '../sim/busModel';
import {
  type BusSimState,
  buildTrackSamples,
  createInitialBusState,
  getBusGear,
  getBusSpeedKmh,
  resolveDrivingInput,
  stepBusSimulation,
} from '../sim/busPhysics';
import { createProceduralTextures } from '../sim/proceduralTextures';
import { buildDrivingWorld } from '../sim/worldBuilder';
import { detectRuntimeLowMemory, getSimQualitySettings } from '../utils/devicePerf';

export type SimCameraMode = 'chase' | 'cockpit' | 'orbit';

export interface BusSimulator3DHandle {
  captureFrame: () => string | null;
}

export interface BusSimulator3DProps {
  readonly activeCommand: MotorCommand;
  readonly resolvedTheme: ResolvedTheme;
  readonly canControl?: boolean;
}

interface HudTelemetry {
  readonly speedKmh: number;
  readonly gear: 'D' | 'R' | 'N';
  readonly nextHalteCode: string;
  readonly nextHalteName: string;
  readonly checkpointsCollected: number;
  readonly totalCheckpoints: number;
  readonly laps: number;
  readonly score: number;
  readonly banner: string | null;
  readonly isOffRoad: boolean;
}

const _desiredCamPos = new THREE.Vector3();
const _desiredLookAt = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export const BusSimulator3D = forwardRef<BusSimulator3DHandle, BusSimulator3DProps>(
  ({ activeCommand, resolvedTheme, canControl = true }, ref) => {
    const mountRef = useRef<HTMLDivElement>(null);
    const activeCommandRef = useRef<MotorCommand>(activeCommand);
    const canControlRef = useRef<boolean>(canControl);
    const themeRef = useRef<ResolvedTheme>(resolvedTheme);

    const [cameraMode, setCameraMode] = useState<SimCameraMode>('chase');
    const cameraModeRef = useRef<SimCameraMode>('chase');

    const [audioEnabled, setAudioEnabled] = useState(false);
    const [hudCollapsed, setHudCollapsed] = useState(false);
    const [lowMemMode, setLowMemMode] = useState<boolean>(() => detectRuntimeLowMemory());

    const [hud, setHud] = useState<HudTelemetry>({
      speedKmh: 0,
      gear: 'N',
      nextHalteCode: 'H-01',
      nextHalteName: 'Terminal Induk',
      checkpointsCollected: 0,
      totalCheckpoints: 6,
      laps: 0,
      score: 0,
      banner: null,
      isOffRoad: false,
    });

    const busStateRef = useRef<BusSimState | null>(null);
    const resetTriggerRef = useRef<(() => void) | null>(null);
    const audioControllerRef = useRef<ReturnType<typeof createBusAudio> | null>(null);
    const worldThemeSetterRef = useRef<((isDark: boolean) => void) | null>(null);
    const busHeadlightSetterRef = useRef<((isDark: boolean) => void) | null>(null);
    const captureFnRef = useRef<(() => string | null) | null>(null);

    useEffect(() => {
      activeCommandRef.current = activeCommand;
    }, [activeCommand]);

    useEffect(() => {
      canControlRef.current = canControl;
    }, [canControl]);

    useEffect(() => {
      cameraModeRef.current = cameraMode;
    }, [cameraMode]);

    useEffect(() => {
      themeRef.current = resolvedTheme;
      const isDark = resolvedTheme === 'dark';
      worldThemeSetterRef.current?.(isDark);
      busHeadlightSetterRef.current?.(isDark);
    }, [resolvedTheme]);

    useImperativeHandle(
      ref,
      () => ({
        captureFrame: (): string | null => captureFnRef.current?.() ?? null,
      }),
      [],
    );

    // Keyboard H shortcut to toggle HUD visibility
    useEffect(() => {
      const onKey = (e: KeyboardEvent): void => {
        if (
          e.target instanceof HTMLElement &&
          ['input', 'textarea', 'select'].includes(e.target.tagName.toLowerCase())
        ) {
          return;
        }
        if (e.key.toLowerCase() === 'h' && !e.repeat) {
          setHudCollapsed((prev) => !prev);
        }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, []);

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareWebGL();
      const quality = getSimQualitySettings({ lowMemMode, isSoftwareGl });
      const renderer = new THREE.WebGLRenderer({
        antialias: !lowMemMode && !isSoftwareGl,
        powerPreference: lowMemMode ? 'default' : 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatioCap));
      renderer.shadowMap.enabled = quality.enableShadows;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const initW = Math.max(container.clientWidth, 320);
      const initH = Math.max(container.clientHeight, 220);
      renderer.setSize(initW, initH, false);
      renderer.domElement.className = 'w-full h-full block outline-none';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(54, initW / initH, 0.2, quality.cameraFar);

      // Studio environment reflections (PMREM + RoomEnvironment)
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;
      pmremGenerator.dispose();

      // Track, Textures, Realistic 3D Bus, Scenic Driving World & Audio
      const { samples, checkpoints } = buildTrackSamples(360);
      const maxAnisotropy = Math.min(
        renderer.capabilities.getMaxAnisotropy(),
        quality.maxAnisotropyCap,
      );
      const textures = createProceduralTextures(maxAnisotropy, quality.lowResTextures);
      const busRig = createRealisticBusModel(textures, !quality.enableTransmission);
      scene.add(busRig.rootGroup);

      const worldRig = buildDrivingWorld(
        scene,
        samples,
        checkpoints,
        textures,
        !quality.enableShadows,
      );
      const initialDark = themeRef.current === 'dark';
      worldRig.setThemeMode(initialDark);
      busRig.setHeadlightIntensity(initialDark);

      worldThemeSetterRef.current = worldRig.setThemeMode;
      busHeadlightSetterRef.current = busRig.setHeadlightIntensity;

      const busAudio = createBusAudio();
      audioControllerRef.current = busAudio;

      // Preserve driving state across Ringan/Detail mode switches
      let busState = busStateRef.current ?? createInitialBusState(samples);
      busStateRef.current = busState;
      busRig.rootGroup.position.set(busState.x, 0, busState.z);
      busRig.rootGroup.rotation.y = busState.heading;

      // Initial camera placement directly behind bus
      camera.position.set(
        busState.x - Math.sin(busState.heading) * 13.5,
        4.8,
        busState.z - Math.cos(busState.heading) * 13.5,
      );
      const currentLookAt = new THREE.Vector3(
        busState.x + Math.sin(busState.heading) * 5,
        1.6,
        busState.z + Math.cos(busState.heading) * 5,
      );
      camera.lookAt(currentLookAt);

      if (quality.precompileShaders) {
        renderer.compile(scene, camera);
      }

      // Reset helper
      resetTriggerRef.current = (): void => {
        busState = createInitialBusState(samples);
        busStateRef.current = busState;
        setHud({
          speedKmh: 0,
          gear: 'N',
          nextHalteCode: checkpoints[0]?.code ?? 'H-01',
          nextHalteName: checkpoints[0]?.name ?? 'Terminal Induk',
          checkpointsCollected: 0,
          totalCheckpoints: checkpoints.length,
          laps: 0,
          score: 0,
          banner: 'POSISI BUS DIRESET KE TERMINAL',
          isOffRoad: false,
        });
      };

      // Snapshot export helper
      captureFnRef.current = (): string | null => {
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL('image/png');
      };

      // Multi-key input tracking inside simulator
      const pressedKeys = new Set<string>();
      const isEditable = (target: EventTarget | null): boolean => {
        if (!(target instanceof HTMLElement)) return false;
        const tag = target.tagName.toLowerCase();
        return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
      };

      const onKeyDown = (e: KeyboardEvent): void => {
        if (isEditable(e.target)) return;
        const k = e.key.toLowerCase();
        if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
          pressedKeys.add(k);
        }
      };

      const onKeyUp = (e: KeyboardEvent): void => {
        pressedKeys.delete(e.key.toLowerCase());
      };

      const onBlur = (): void => {
        pressedKeys.clear();
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);

      // Orbit drag support in 'orbit' mode
      let orbitYaw = 0.65;
      let orbitPitch = 0.34;
      let dragging = false;
      let lastPointerX = 0;
      let lastPointerY = 0;

      const onPointerDown = (e: PointerEvent): void => {
        if (cameraModeRef.current !== 'orbit') return;
        dragging = true;
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
        renderer.domElement.setPointerCapture?.(e.pointerId);
      };

      const onPointerMove = (e: PointerEvent): void => {
        if (!dragging || cameraModeRef.current !== 'orbit') return;
        const dx = e.clientX - lastPointerX;
        const dy = e.clientY - lastPointerY;
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
        orbitYaw -= dx * 0.008;
        orbitPitch = THREE.MathUtils.clamp(orbitPitch + dy * 0.006, 0.12, 1.1);
      };

      const onPointerUp = (): void => {
        dragging = false;
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('pointercancel', onPointerUp);

      // ResizeObserver for responsive layout & fullscreen
      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.max(Math.floor(entry.contentRect.width), 100);
          const h = Math.max(Math.floor(entry.contentRect.height), 100);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h, false);
          renderer.render(scene, camera);
        }
      });
      resizeObserver.observe(container);

      // Animation loop with software WebGL afterDraw & 2 GB RAM 30fps pacing
      let disposed = false;
      let frameId = 0;
      let hudSyncAccum = 0;
      const startTimeMs = performance.now();
      let lastTimeMs = startTimeMs;
      let lastRenderMs = startTimeMs - quality.targetFrameMs;

      const afterDraw = (cb: () => void): void => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = (): void => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const tick = (): void => {
        if (disposed) return;

        const nowMs = performance.now();
        if (
          !isSoftwareGl &&
          quality.targetFrameMs > 0 &&
          nowMs - lastRenderMs < quality.targetFrameMs
        ) {
          frameId = window.requestAnimationFrame(tick);
          return;
        }
        lastRenderMs = nowMs;

        const dt = Math.min((nowMs - lastTimeMs) / 1000, 0.05);
        lastTimeMs = nowMs;
        const elapsed = (nowMs - startTimeMs) / 1000;

        const rawInput = canControlRef.current
          ? resolveDrivingInput(pressedKeys, activeCommandRef.current)
          : { throttle: 0, steer: 0, brake: true };

        const { checkpointCaptured } = stepBusSimulation(
          busState,
          rawInput,
          dt,
          samples,
          checkpoints,
        );

        if (checkpointCaptured) {
          busAudio.playCheckpointChime();
        }

        // Update 3D Bus transforms & dynamic lights
        busRig.rootGroup.position.set(busState.x, 0, busState.z);
        busRig.rootGroup.rotation.y = busState.heading;
        busRig.suspensionGroup.rotation.x = busState.bodyPitch;
        busRig.suspensionGroup.rotation.z = busState.bodyRoll;

        busRig.frontLeftSteer.rotation.y = busState.steerAngle;
        busRig.frontRightSteer.rotation.y = busState.steerAngle;

        for (const spinGroup of busRig.wheelSpinGroups) {
          spinGroup.rotation.x = busState.wheelSpin;
        }

        busRig.brakeLightMaterial.emissiveIntensity =
          busState.isBraking || Math.abs(busState.speed) < 0.2 ? 2.4 : 0.7;
        busRig.reverseLightMaterial.emissiveIntensity = busState.speed < -0.25 ? 2.2 : 0.0;

        // Update scenic world & moving shadow frustum
        worldRig.updateWorld(busState.x, busState.z, busState.nextCheckpointIndex, elapsed);

        // Update camera smoothly with exponential damping
        const sinH = Math.sin(busState.heading);
        const cosH = Math.cos(busState.heading);
        const mode = cameraModeRef.current;

        if (mode === 'cockpit') {
          _desiredCamPos.set(
            busState.x + sinH * 3.55 - cosH * 0.55,
            2.42,
            busState.z + cosH * 3.55 + sinH * 0.55,
          );
          _desiredLookAt.set(
            busState.x + sinH * 28,
            1.75,
            busState.z + cosH * 28,
          );
          camera.position.lerp(_desiredCamPos, 1 - Math.exp(-18 * dt));
          currentLookAt.lerp(_desiredLookAt, 1 - Math.exp(-18 * dt));
        } else if (mode === 'orbit') {
          const orbitDist = 17.5;
          const horiz = Math.cos(orbitPitch) * orbitDist;
          const camYaw = busState.heading + orbitYaw;
          _desiredCamPos.set(
            busState.x + Math.sin(camYaw) * horiz,
            1.4 + Math.sin(orbitPitch) * orbitDist,
            busState.z + Math.cos(camYaw) * horiz,
          );
          _desiredLookAt.set(busState.x, 1.65, busState.z);
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCamPos.x, 7, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCamPos.y, 7, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCamPos.z, 7, dt);
          currentLookAt.x = THREE.MathUtils.damp(currentLookAt.x, _desiredLookAt.x, 9, dt);
          currentLookAt.y = THREE.MathUtils.damp(currentLookAt.y, _desiredLookAt.y, 9, dt);
          currentLookAt.z = THREE.MathUtils.damp(currentLookAt.z, _desiredLookAt.z, 9, dt);
        } else {
          // Chase Cam: trails behind bus with subtle dynamic speed pull-back
          const speedBoost = Math.min(2.6, Math.abs(busState.speed) * 0.1);
          const followDist = 13.8 + speedBoost;
          const lateralSwing = busState.steerAngle * -2.2;
          _desiredCamPos.set(
            busState.x - sinH * followDist + cosH * lateralSwing,
            4.7 + speedBoost * 0.18,
            busState.z - cosH * followDist - sinH * lateralSwing,
          );
          _desiredLookAt.set(
            busState.x + sinH * 8.0,
            1.65,
            busState.z + cosH * 8.0,
          );
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCamPos.x, 6.2, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCamPos.y, 6.2, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCamPos.z, 6.2, dt);
          currentLookAt.x = THREE.MathUtils.damp(currentLookAt.x, _desiredLookAt.x, 8.5, dt);
          currentLookAt.y = THREE.MathUtils.damp(currentLookAt.y, _desiredLookAt.y, 8.5, dt);
          currentLookAt.z = THREE.MathUtils.damp(currentLookAt.z, _desiredLookAt.z, 8.5, dt);
        }
        camera.lookAt(currentLookAt);

        const speedKmh = getBusSpeedKmh(busState);
        busAudio.updateEngine(speedKmh, rawInput.throttle, busState.isBraking);

        // Throttle React HUD state updates (~10Hz) so React re-renders never cause frame jitter
        hudSyncAccum += dt;
        if (hudSyncAccum >= 0.1 || checkpointCaptured) {
          hudSyncAccum = 0;
          const nextCp = checkpoints[busState.nextCheckpointIndex];
          setHud({
            speedKmh,
            gear: getBusGear(busState),
            nextHalteCode: nextCp?.code ?? 'H-01',
            nextHalteName: nextCp?.name ?? 'Terminal Induk',
            checkpointsCollected: busState.checkpointsCollected,
            totalCheckpoints: checkpoints.length,
            laps: busState.laps,
            score: busState.score,
            banner: busState.lastCheckpointBanner,
            isOffRoad: busState.isOffRoad,
          });
        }

        renderer.render(scene, camera);

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = window.requestAnimationFrame(tick);
        }
      };

      if (isSoftwareGl) {
        frameId = window.setTimeout(tick, 16);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }

      return () => {
        disposed = true;
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        resizeObserver.disconnect();
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointercancel', onPointerUp);

        captureFnRef.current = null;
        resetTriggerRef.current = null;
        worldThemeSetterRef.current = null;
        busHeadlightSetterRef.current = null;
        audioControllerRef.current = null;

        busAudio.dispose();
        worldRig.dispose();
        busRig.dispose();
        textures.dispose();
        envTexture.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }, [lowMemMode]);

    const handleToggleAudio = (): void => {
      const next = !audioEnabled;
      setAudioEnabled(next);
      audioControllerRef.current?.setEnabled(next);
    };

    return (
      <div className="relative w-full h-full bg-[#09090B] select-none overflow-hidden">
        {/* Isolated WebGL Mount Container */}
        <div
          ref={mountRef}
          data-testid="simulation-canvas"
          className="w-full h-full"
          aria-label="Simulator mengemudi bus 3D"
        />

        {/* Minimal Top-Left Telemetry Strip (No backdrop-blur over WebGL, no pulsating dots) */}
        {!hudCollapsed && (
          <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2">
            <div className="rounded-md bg-[#09090B]/90 border border-[#222226] px-3 py-1.5 flex items-center gap-3 font-mono text-xs text-[#FAFAFA]">
              <span className="font-bold text-sm tabular-nums">{hud.speedKmh}</span>
              <span className="text-[10px] text-[#A1A1AA]">KM/H</span>
              <span className="text-[#323238]" aria-hidden="true">
                |
              </span>
              <span
                className="font-bold"
                style={{
                  color:
                    hud.gear === 'D'
                      ? '#10B981'
                      : hud.gear === 'R'
                        ? '#F59E0B'
                        : '#A1A1AA',
                }}
              >
                {hud.gear}
              </span>
              <span className="text-[#323238]" aria-hidden="true">
                |
              </span>
              <span className="text-[11px] text-[#E4E4E7]">
                {hud.nextHalteCode} · {hud.nextHalteName}
              </span>
            </div>

            <div className="hidden sm:flex rounded-md bg-[#09090B]/90 border border-[#222226] px-2.5 py-1.5 items-center gap-2.5 font-mono text-[11px] text-[#A1A1AA]">
              <span>
                LAP <strong className="text-[#FAFAFA] tabular-nums">{hud.laps + 1}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                SKOR <strong className="text-[#10B981] tabular-nums">{hud.score}</strong>
              </span>
            </div>

            {hud.isOffRoad && (
              <div className="rounded-md bg-[#09090B]/90 border border-[#F59E0B]/50 px-2.5 py-1 font-mono text-[11px] text-[#F59E0B]">
                BAHU JALAN
              </div>
            )}
          </div>
        )}

        {/* Checkpoint Capture Banner */}
        {!hudCollapsed && hud.banner && (
          <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-10 rounded-md bg-[#09090B]/95 border border-[#10B981]/60 px-3.5 py-1.5 font-mono text-xs font-semibold text-[#10B981] whitespace-nowrap">
            {hud.banner}
          </div>
        )}

        {/* Collapsible Unified Bottom Control Dock (Zero mid-viewport occlusion) */}
        <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-1.5 max-w-[94vw]">
          <button
            type="button"
            onClick={() => setHudCollapsed((prev) => !prev)}
            aria-label={hudCollapsed ? 'Tampilkan kontrol 3D' : 'Sembunyikan kontrol 3D'}
            className="px-2.5 py-0.5 rounded-md bg-[#09090B]/90 hover:bg-[#18181C] border border-[#222226] font-mono text-[10px] tracking-[0.02em] text-[#A1A1AA] hover:text-[#FAFAFA] inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            {hudCollapsed ? (
              <>
                <ChevronUp className="w-3 h-3" />
                <span>HUD</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3 h-3" />
                <span>Sembunyikan</span>
              </>
            )}
          </button>

          {!hudCollapsed && (
            <div className="rounded-md bg-[#09090B]/92 border border-[#222226] px-1.5 sm:px-2 py-1 sm:py-1.5 flex items-center gap-1 sm:gap-1.5 overflow-x-auto max-w-full">
              <div className="flex items-center gap-0.5 sm:gap-1 pr-1 sm:pr-1.5 border-r border-[#222226]">
                {(
                  [
                    { id: 'chase', label: 'Chase', icon: <Eye className="w-3 h-3" /> },
                    { id: 'cockpit', label: 'Kokpit', icon: <CameraIcon className="w-3 h-3" /> },
                    { id: 'orbit', label: 'Orbit', icon: <Eye className="w-3 h-3" /> },
                  ] as const
                ).map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => setCameraMode(cam.id)}
                    className={`px-1.5 sm:px-2.5 py-1 rounded text-[10px] sm:text-[11px] font-mono inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer ${
                      cameraMode === cam.id
                        ? 'bg-[#FAFAFA] text-[#09090B] font-semibold'
                        : 'text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#18181C]'
                    }`}
                  >
                    {cam.icon}
                    <span>{cam.label}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleToggleAudio}
                aria-label={audioEnabled ? 'Matikan suara mesin' : 'Aktifkan suara mesin'}
                className={`px-1.5 sm:px-2 py-1 rounded text-[10px] sm:text-[11px] font-mono inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer ${
                  audioEnabled
                    ? 'bg-[#10B981]/20 text-[#10B981]'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#18181C]'
                }`}
              >
                {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{audioEnabled ? 'Suara On' : 'Suara Off'}</span>
              </button>

              <button
                type="button"
                onClick={() => setLowMemMode((prev) => !prev)}
                data-testid="sim-quality-toggle"
                aria-label={
                  lowMemMode
                    ? 'Mode Ringan RAM 2 GB aktif, ketuk untuk Mode Detail'
                    : 'Mode Detail aktif, ketuk untuk Mode Ringan RAM 2 GB'
                }
                className={`px-1.5 sm:px-2 py-1 rounded text-[10px] sm:text-[11px] font-mono inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer ${
                  lowMemMode
                    ? 'bg-[#10B981]/20 text-[#10B981]'
                    : 'text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#18181C]'
                }`}
              >
                <Gauge className="w-3.5 h-3.5" />
                <span>{lowMemMode ? 'Ringan' : 'Detail'}</span>
              </button>

              <button
                type="button"
                onClick={() => resetTriggerRef.current?.()}
                aria-label="Reset posisi bus"
                className="px-1.5 sm:px-2 py-1 rounded text-[10px] sm:text-[11px] font-mono text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-[#18181C] inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  },
);

BusSimulator3D.displayName = 'BusSimulator3D';
