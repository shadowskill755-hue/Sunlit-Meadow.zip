import { useEffect, useRef, useState } from 'react';
import {
  Compass,
  DoorOpen,
  Eye,
  Feather,
  Home,
  Mountain,
  Pause,
  Play,
  Trees,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ForestEngine, type GamePhase, type HudSnapshot } from './world/ForestEngine';
import { SPAWN_CONFIG, getHeight } from './world/terrain';

const INITIAL_HUD: HudSnapshot = {
  posX: SPAWN_CONFIG.x,
  posZ: SPAWN_CONFIG.z,
  alt: getHeight(SPAWN_CONFIG.x, SPAWN_CONFIG.z),
  speed: 0,
  zone: 'Sunlit Meadow',
  nearDoor: false,
  doorOpen: false,
  cameraMode: '1st',
  flyMode: false,
  fpsCap: 60,
  muted: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const joyRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ForestEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' ? 'playing' : 'title';
  });
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const autostart = new URLSearchParams(window.location.search).get('autostart') === '1';
    document.body.dataset.state = autostart ? 'playing' : 'title';

    const engine = new ForestEngine(container, {
      onHudUpdate: (nextHud) => setHud(nextHud),
      onPhaseChange: (nextPhase) => setPhase(nextPhase),
      onWebglUnavailable: () => setWebglError(true),
    });
    engine.bindJoystickElements(joyRef.current, knobRef.current);
    engineRef.current = engine;

    if (autostart) {
      engine.startPlay();
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  if (webglError) {
    return (
      <main className="w-full h-full flex items-center justify-center bg-[#183424] text-[#f4fae8] p-6">
        <div className="max-w-md text-center space-y-3 bg-[#102419] border border-[#9be84d]/30 rounded-2xl p-8">
          <h1 className="font-display text-2xl font-bold">3D Viewport Unavailable</h1>
          <p className="text-sm text-[#cde6b5]">
            WebGL rendering could not be initialized in this browser environment. Enable hardware
            acceleration or try a modern WebGL2 browser to explore the Sunlit Meadow.
          </p>
        </div>
      </main>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* Dedicated WebGL Mount Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Virtual Touch Joystick Indicator */}
      <div
        ref={joyRef}
        aria-hidden="true"
        className="fixed left-0 top-0 w-32 h-32 -ml-16 -mt-16 rounded-full border-2 border-[#e5ffad]/45 bg-[#122417]/35 pointer-events-none opacity-0 transition-opacity duration-150 z-20"
      >
        <div
          ref={knobRef}
          className="absolute left-1/2 top-1/2 w-12 h-12 -ml-6 -mt-6 rounded-full bg-[#e8ffad]/90 shadow-lg"
        />
      </div>

      {/* Title Screen Overlay (Live World Camera Tour behind it) */}
      {phase === 'title' && (
        <div className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between p-5 md:p-8">
          <div className="max-w-md pointer-events-auto bg-[#0f2419]/84 border border-[#a8ee54]/30 rounded-2xl p-5 shadow-2xl">
            <svg
              viewBox="0 0 360 88"
              className="w-full max-w-[310px] h-auto mb-3"
              role="img"
              aria-label="Sunlit Meadow and Forest Cabin"
            >
              {/* Stylized Leaf + Cabin + Cascade Crest */}
              <g transform="translate(4, 10)">
                <circle cx="34" cy="34" r="32" fill="#184726" stroke="#9ef03c" strokeWidth="2.2" />
                <path
                  d="M14 48 L28 24 L38 38 L46 28 L56 48 Z"
                  fill="#4ea4f5"
                  opacity="0.85"
                />
                <path
                  d="M18 46 Q34 12 52 34 Q36 52 18 46 Z"
                  fill="#87e828"
                />
                <path d="M22 44 Q35 33 48 34" stroke="#15471a" strokeWidth="2" fill="none" />
              </g>
              <text
                x="82"
                y="38"
                fill="#f6ffe8"
                fontFamily="Outfit, sans-serif"
                fontWeight="800"
                fontSize="28"
                letterSpacing="-0.02em"
              >
                Sunlit Meadow
              </text>
              <text
                x="84"
                y="62"
                fill="#aee86b"
                fontFamily="Plus Jakarta Sans, sans-serif"
                fontWeight="600"
                fontSize="14"
                letterSpacing="0.14em"
              >
                FOREST CABIN &amp; CASCADE
              </text>
            </svg>

            <p className="text-sm text-[#d9ecc7] leading-relaxed mb-5">
              Wander across breezy sunlit grass tufts, lush leafy groves, and a timber cabin beside
              the rocky gorge waterfall.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={() => engineRef.current?.startPlay(true)}
                className="inline-flex items-center gap-2.5 px-6 py-3 rounded-xl bg-[#76d824] hover:bg-[#8be836] active:scale-95 text-[#0e2212] font-display font-bold text-base shadow-lg transition-transform cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                Explore World
              </button>
            </div>
          </div>

          <div className="self-center text-xs md:text-sm font-medium text-[#f4ffe4] bg-[#0e2015]/78 px-4 py-2 rounded-lg tracking-wide">
            WASD Move · Mouse Drag Look · Space Jump · F Open Door · V 1st/3rd Cam · G Fly
          </div>
        </div>
      )}

      {/* Active Gameplay HUD (>= 85% unobstructed center viewport, zero backdrop-blur) */}
      {phase === 'playing' && (
        <div className="fixed inset-0 z-20 pointer-events-none">
          {/* Top-Left Compact Location & Telemetry */}
          <div
            className="fixed top-3 left-3 md:top-4 md:left-4 bg-[#102418]/80 border border-[#a4eb52]/25 rounded-xl px-3.5 py-2.5 text-[#eef9df] shadow-lg"
            style={{ textShadow: '0 1px 2px rgba(0,0,0,0.65)' }}
          >
            <div className="flex items-center gap-2 text-xs font-display font-bold tracking-wide text-[#a8f04e] mb-1">
              <Compass className="w-3.5 h-3.5" />
              <span>{hud.zone}</span>
            </div>
            <div className="font-telemetry text-[11px] leading-relaxed grid grid-cols-[auto_1fr] gap-x-2.5 text-[#d7e9c7]">
              <span className="text-[#8ac478]">POS</span>
              <span className="text-white font-bold">
                {Math.round(hud.posX)}, {Math.round(hud.posZ)} m
              </span>
              <span className="text-[#8ac478]">ALT</span>
              <span className="text-white font-bold">{Math.round(hud.alt)} m</span>
              <span className="text-[#8ac478]">SPD</span>
              <span className="text-white font-bold">{Math.round(hud.speed)} m/s</span>
            </div>
          </div>

          {/* Top-Right Utility & View Controls */}
          <div className="fixed top-3 right-3 md:top-4 md:right-4 flex flex-wrap justify-end gap-2 pointer-events-auto max-w-[260px] md:max-w-none">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.toggleCameraMode();
              }}
              aria-label="Toggle camera perspective"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#102418]/82 hover:bg-[#193825] border border-[#a4eb52]/30 text-xs font-semibold text-[#eef9df] cursor-pointer whitespace-nowrap min-h-[40px]"
            >
              <Eye className="w-3.5 h-3.5 text-[#9ee845]" />
              <span>{hud.cameraMode === '1st' ? '1st Person' : '3rd Person'}</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.toggleFlyMode();
              }}
              aria-label="Toggle fly mode"
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap min-h-[40px] ${
                hud.flyMode
                  ? 'bg-[#64c924] border-[#d2ff8e] text-[#0c2010]'
                  : 'bg-[#102418]/82 hover:bg-[#193825] border-[#a4eb52]/30 text-[#eef9df]'
              }`}
            >
              <Feather className="w-3.5 h-3.5" />
              <span>{hud.flyMode ? 'Fly On' : 'Fly'}</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.toggleFpsCap();
              }}
              aria-label="Toggle frame rate and foliage density"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#102418]/82 hover:bg-[#193825] border border-[#a4eb52]/30 text-xs font-telemetry font-bold text-[#eef9df] cursor-pointer whitespace-nowrap min-h-[40px]"
            >
              <span>{hud.fpsCap} FPS</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.toggleMute();
              }}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#102418]/82 hover:bg-[#193825] border border-[#a4eb52]/30 text-[#eef9df] cursor-pointer"
            >
              {hud.muted ? <VolumeX className="w-4 h-4 text-[#f59e0b]" /> : <Volume2 className="w-4 h-4 text-[#9ee845]" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.setPhase('paused');
              }}
              aria-label="Pause game"
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#102418]/82 hover:bg-[#193825] border border-[#a4eb52]/30 text-[#eef9df] cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {/* Contextual Cabin Door Action Prompt */}
          {hud.nearDoor && (
            <div className="fixed bottom-20 left-1/2 -translate-x-1/2 pointer-events-auto">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current?.tryToggleDoor();
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#112619]/90 hover:bg-[#1c3d28] border border-[#a8f04e]/55 text-sm font-semibold text-[#f4ffe8] shadow-xl cursor-pointer whitespace-nowrap"
              >
                <DoorOpen className="w-4 h-4 text-[#a8f04e]" />
                <span>{hud.doorOpen ? 'Close Cabin Door [F]' : 'Open Cabin Door [F]'}</span>
              </button>
            </div>
          )}

          {/* Hold-to-Ascend Fly Control Button (Mobile & Mouse friendly) */}
          <button
            type="button"
            tabIndex={-1}
            aria-label="Hold to fly upward"
            onPointerDown={(e) => {
              e.preventDefault();
              engineRef.current?.setFlyHeld(true);
            }}
            onPointerUp={() => engineRef.current?.setFlyHeld(false)}
            onPointerLeave={() => engineRef.current?.setFlyHeld(false)}
            onPointerCancel={() => engineRef.current?.setFlyHeld(false)}
            className="fixed right-5 bottom-8 pointer-events-auto w-16 h-16 rounded-full bg-[#102418]/85 hover:bg-[#1c3d28] active:scale-95 border-2 border-[#a8f04e]/55 text-[#eef9df] flex flex-col items-center justify-center gap-0.5 shadow-xl cursor-pointer"
          >
            <span className="text-base leading-none text-[#a8f04e]">▲</span>
            <span className="text-[10px] font-bold tracking-wider">FLY</span>
          </button>
        </div>
      )}

      {/* Pause & Fast-Travel Modal */}
      {phase === 'paused' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#09150e]/65 p-4">
          <div className="w-full max-w-sm bg-[#12261a] border border-[#a4eb52]/35 rounded-2xl p-6 text-[#f4ffe8] shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold">Paused</h2>
              <span className="font-telemetry text-xs text-[#9ee845]">{hud.zone}</span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-[#0c1b12] rounded-xl p-3">
              <div>
                <div className="text-[10px] text-[#8ac478] uppercase">Position</div>
                <div className="font-telemetry text-xs font-bold text-white">
                  {Math.round(hud.posX)}, {Math.round(hud.posZ)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#8ac478] uppercase">Altitude</div>
                <div className="font-telemetry text-xs font-bold text-white">
                  {Math.round(hud.alt)} m
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#8ac478] uppercase">Camera</div>
                <div className="font-telemetry text-xs font-bold text-white">
                  {hud.cameraMode === '1st' ? '1st' : '3rd'}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => engineRef.current?.setPhase('playing')}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#76d824] hover:bg-[#8be836] text-[#0e2212] font-display font-bold text-sm cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Resume Exploring
              </button>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => engineRef.current?.teleportTo('meadow')}
                  className="flex flex-col items-center gap-1 py-2.5 px-2 rounded-xl bg-[#1a3525] hover:bg-[#234732] text-xs font-medium cursor-pointer"
                >
                  <Trees className="w-4 h-4 text-[#9ee845]" />
                  <span>Meadow</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.teleportTo('cabin')}
                  className="flex flex-col items-center gap-1 py-2.5 px-2 rounded-xl bg-[#1a3525] hover:bg-[#234732] text-xs font-medium cursor-pointer"
                >
                  <Home className="w-4 h-4 text-[#f5b952]" />
                  <span>Cabin</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.teleportTo('waterfall')}
                  className="flex flex-col items-center gap-1 py-2.5 px-2 rounded-xl bg-[#1a3525] hover:bg-[#234732] text-xs font-medium cursor-pointer"
                >
                  <Mountain className="w-4 h-4 text-[#5ae2ff]" />
                  <span>Waterfall</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => engineRef.current?.setPhase('title')}
                className="w-full py-2 px-4 rounded-xl border border-[#a4eb52]/25 hover:bg-[#1a3525] text-xs font-semibold text-[#cde6b5] cursor-pointer"
              >
                Return to Title
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
