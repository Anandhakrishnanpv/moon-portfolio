import { CaveTransit } from '../components/CaveTransit'
import { FindCard } from '../components/FindCard'
import { CaveCaption } from '../components/CaveCaption'
import { Canvas } from '@react-three/fiber'
import { lazy, Suspense, useEffect } from 'react'
import { useProgress } from '@react-three/drei'
import * as THREE from 'three'
import './celShading' // (before any shader compiles: the world's light in three tones)
import { Experience } from '../experience/Experience'
import { Loader } from '../components/Loader'
import { Hud } from '../components/Hud'
import { WarmUi } from '../components/WarmUi'
import { Minimap, Objective } from '../components/Minimap'
import { WaypointMarker } from '../components/WaypointMarker'
import { MissionBanner, MissionDirector } from '../components/MissionBanner'
import { MuteButton } from '../components/MuteButton'
import { GameMenu } from '../components/GameMenu'
import { GameFrame } from '../components/GameFrame'
import { Callouts } from '../components/Callouts'
import { ProgressDirector } from '../components/ProgressDirector'
import { Coach, Finale } from '../components/Coach'
import { Letterbox } from '../components/Letterbox'
import { DevDashboard } from '../components/DevDashboard'
import { dashTarget } from './devStats'
import { InteractionPrompt, StationPanel } from '../components/StationUI'
import { PRESETS, useSettings } from '../stores/settings'
import { flag } from '../stores/profileFlags'
import { MobileScene } from './mobileScene'
import { FlightHud } from '../components/FlightHud'
import { OrbitCull } from '../experience/camera/OrbitCull'
import { RenderPipeline } from './RenderPipeline'
import { GPU } from './gpu'
import { attachMouse } from '../systems/input/mouse'
import { useReveal } from '../stores/reveal'
import { useMap } from '../systems/map/pauseMap'
import { PauseMap } from '../components/PauseMap'
import { SideHud } from '../components/SideHud'
import { CollectToast } from '../components/CollectToast'
import { PartyBanner } from '../components/PartyBanner'
import { PhotoMode, RadioToast } from '../components/PhotoMode'
import { Garage, RewardDirector } from '../components/Garage'
import { Shards } from '../components/Shards'
import { useShards } from '../systems/shards/shards'
import { useInteraction } from '../systems/interaction/interaction'
import { WorldBoundary } from './fallback'
import { watchContext } from './fallbackState'
import { useWorld } from '../stores/world'
import { RotateNotice } from '../components/RotateNotice'
import { useTouchDevice, waitingToTurn } from '../systems/input/touchDevice'
import { TouchControls } from '../components/TouchControls'
import { Tour } from '../components/Tour'
import { RadioCaptions } from '../components/RadioCaptions'
import { ModeEffects, SiteHeader } from '../components/SiteChrome'
import { useTour } from '../systems/tour/tour'
import { useWorkSite } from '../stores/workSite'

/** The performance overlay (debug only): its own chunk, never in a normal visit's download. */
const Perf = lazy(() => import('r3f-perf').then((m) => ({ default: m.Perf })))

/**
 * The pixel budget: the drawing buffer never exceeds ~2560×1440 on a dedicated GPU or ~1920×1080 on
 * integrated graphics (1440×810 there; 1280×720 on phones), whatever the screen (the browser scales it up). High-DPI laptops otherwise ask for
 * up to 4× the pixels, and several costs scale with the full buffer every frame.
 */
const PX_OVERRIDE = typeof location === 'undefined' ? 0 : Number(new URLSearchParams(location.search).get('px')) // (testing: ?px=2073600)
// (2026-12-08: one standard for every computer — the ceiling is high everywhere and the resolution controller lowers
// it only where frames are actually missed. Integrated graphics were held at 1440×810 and started at 90% without
// sharpening, so most laptops showed a soft, stretched picture; now at least a full 1080p, fast GPUs up to 3200×1800
// so a 4k screen stays crisp.)
const MAX_PIXELS = PX_OVERRIDE > 0 ? PX_OVERRIDE : GPU.dedicated ? 3200 * 1800 : GPU.mobile ? 1920 * 1080 : 1920 * 1200
const MAX_DPR =
  typeof window === 'undefined' ? 1 : Math.max(0.75, Math.min(window.devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / Math.max(1, innerWidth * innerHeight))))
/** MSAA only when the buffer is around 1080p or less: above that the pixel density already smooths edges. */
const BUFFER_PIXELS = typeof window === 'undefined' ? 0 : innerWidth * innerHeight * MAX_DPR * MAX_DPR
const MSAA_OK = BUFFER_PIXELS <= 1920 * 1200 * 1.1

/**
 * The game: one WebGL canvas, rendered by app/RenderPipeline.tsx (dynamic resolution, sharpening, ACES
 * tone mapping, sRGB output), and the HTML overlay above it (HUD, station panels, touch controls, the
 * loader). Loaded as its own chunk (App.tsx), while the start page plays. The canvas itself never
 * changes resolution after start: resizing it stalls the GPU.
 *
 * Depth: a plain 24-bit depth buffer with the near plane at 0.25 m. A logarithmic depth buffer would be
 * more precise but writes depth per fragment, which switches off the GPU's early depth test: 30% slower
 * on the reference GPU (docs/PERFORMANCE.md). Reversed-Z renders nothing on three r171 here. The near
 * plane gives a depth step of z²/(near·2²⁴): ~2 mm at 100 m, ~24 cm at 1 km. The far terrain never overlaps itself and
 * the sky is drawn first, so the coarser precision far away doesn't show.
 */
export default function Game() {
  const debug = useSettings((s) => s.debug)
  const quality = useSettings((s) => s.quality)
  const worldLoad = useReveal((s) => s.worldLoad)
  const mapOpen = useMap((s) => s.open)
  const mode = useTour((s) => s.mode)
  const started = useReveal((s) => s.started)
  const workOpen = useWorkSite((s) => s.open) // (the work page over it: the world rests)
  const shardsOpen = useShards((s) => s.open) // (Moon Shards over it: the same)
  // (upright on a phone, once it's playing: the game waits to be turned)
  const handed = useReveal((s) => s.stage === 'done')
  const waiting = useTouchDevice(waitingToTurn) && handed && mode === 'explore'
  return (
    <>
      <AssetProgress />
      {worldLoad && (
        <WorldBoundary>
          <Canvas
            key={quality}
            // (the 3D world is the picture: its content is in the page as text, components and the portfolio document)
            aria-hidden="true"
            // (paused behind the pause map: no frames drawn, the GPU idle)
            frameloop={mapOpen || waiting || workOpen || shardsOpen ? 'never' : 'always'}
            onCreated={({ gl, scene, camera }) => {
              if (import.meta.env.DEV) Object.assign(window, { __gl: gl, __scene: scene, __camera: camera }) // (QA scripts: renderer stats, scene)
              // Shader error checks only in development: in production they made the browser wait for each
              // shader to finish compiling, one at a time (getProgramInfoLog: ~7 s of loading on Direct3D).
              gl.debug.checkShaderErrors = import.meta.env.DEV
              dashTarget.gl = gl
              dashTarget.scene = scene
              // Clicking the game captures the mouse (look, aim, fire) once the world is handed over.
              attachMouse(gl.domElement, () => useReveal.getState().stage === 'done' && !useInteraction.getState().open && !useMap.getState().open)
              watchContext(gl.domElement)
            }}
            // Real-time shadows on dedicated GPUs; integrated graphics use the terrain's baked shadows and a
            // contact shadow under the rover (the shadow pass and sampling were a large share of their frame).
            shadows={flag('noshadow') || !GPU.dedicated ? false : { type: THREE.PCFSoftShadowMap }} // (soft: plain PCF showed stair-step teeth along shadow edges)
            dpr={flag('dpr1') ? 1 : MAX_DPR}
            gl={{
              antialias: false, // (anti-aliasing happens in the render pipeline's own buffer)
              logarithmicDepthBuffer: flag('logdepth'),
              powerPreference: 'high-performance',
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.2,
            }}
            camera={{ fov: 62, near: 0.25, far: 30000, position: [6, 2, 6] }}
          >
            <OrbitCull />
            <Experience />
            <MobileScene />
            {/* Renders every frame: stall-free dynamic resolution, sharpened upscale, quality fallback. */}
            <RenderPipeline msaa={PRESETS[quality].msaa && MSAA_OK && !flag('noaa') ? 4 : 0} initialScale={GPU.mobile ? 0.9 : 1} sharpen />
            {debug && !flag('noperf') && (
              <Suspense fallback={null}>
                <Perf position="top-left" minimal={false} showGraph />
              </Suspense>
            )}
          </Canvas>
        </WorldBoundary>
      )}
      {/* The game's overlay (hidden while the portfolio page is up: styles/site.css). */}
      <div className="game-ui">
        <TouchControls />
        <RotateNotice />
        <Letterbox />
        <DevDashboard />
        <Hud />
        <WarmUi />
        <Minimap />
        <Objective />
        <WaypointMarker />
        <PauseMap />
        <CollectToast />
        <PartyBanner />
        <PhotoMode />
        <Garage />
        <RewardDirector />
        <RadioToast />
        <MissionDirector />
        <MissionBanner />
        <SideHud />
        <RadioCaptions />
        <CaveTransit />
        <CaveCaption />
        <FindCard />
        <InteractionPrompt />
        <StationPanel />
      </div>
      {/* The rocket's instruments, or how to board it (components/FlightHud.tsx). */}
      <FlightHud />
      <ModeEffects />
      {/* (only while the start page is down: scrolled back up to it, the page left behind showed through it) */}
      {mode === 'work' && started && <Tour />}
      <SiteHeader />
      {/* (in the game the pause menu has sound and day/night: no buttons on screen; the work page keeps its sound switch) */}
      {mode === 'work' && <MuteButton />}
      {/* the viewfinder's edge and corner ticks, as on the start page (components/GameFrame.tsx) */}
      <GameFrame />
      {/* Esc: the pause menu, every action and setting (components/GameMenu.tsx) */}
      <GameMenu />
      {/* Moon Shards, the alignment puzzle (pause menu → Moon Shards: components/Shards.tsx) */}
      <Shards />
      {/* comic sound-effect words over the action (components/Callouts.tsx) */}
      <Callouts />
      {/* achievements: watched, announced (components/ProgressDirector.tsx) */}
      <ProgressDirector />
      {/* the first minute, guided; and the finale (components/Coach.tsx) */}
      <Coach />
      <Finale />
      <Loader />
    </>
  )
}

/** The models' and textures' loading progress, for the start page (which doesn't load the 3D libraries). */
function AssetProgress() {
  const { progress, active } = useProgress()
  useEffect(() => useWorld.getState().setAssets(progress, active), [progress, active])
  return null
}
