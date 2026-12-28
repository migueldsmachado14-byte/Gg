import { useRef, useState } from 'react';
import {
  Camera,
  Crosshair,
  MessageSquare,
  Mic,
  MicOff,
  Send,
  Settings,
  LogOut,
  Zap,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react';
import { CameraMode, ChatMessage, MatchHudSnapshot } from '../game/types';

interface MatchHUDProps {
  hud: MatchHudSnapshot;
  cameraMode: CameraMode;
  voiceEnabled: boolean;
  micActive: boolean;
  isFullscreen: boolean;
  chatMessages: ChatMessage[];
  onCycleCamera: () => void;
  onToggleFullscreen: () => void;
  onOpenSettings: () => void;
  onToggleMic: () => void;
  onLeaveMatch: () => void;
  onSendChat: (channel: 'team' | 'all', text: string) => void;
  onJoystickMove: (x: number, y: number) => void;
  onAimDelta: (dx: number, dy: number) => void;
  onFireChange: (held: boolean) => void;
  onJump: () => void;
  onVolley: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function MatchHUD({
  hud,
  cameraMode,
  voiceEnabled,
  micActive,
  isFullscreen,
  chatMessages,
  onCycleCamera,
  onToggleFullscreen,
  onOpenSettings,
  onToggleMic,
  onLeaveMatch,
  onSendChat,
  onJoystickMove,
  onAimDelta,
  onFireChange,
  onJump,
  onVolley,
}: MatchHUDProps) {
  const [chatOpen, setChatOpen] = useState(false);
  const [chatChannel, setChatChannel] = useState<'team' | 'all'>('all');
  const [chatInput, setChatInput] = useState('');
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const joyOrigin = useRef<{ id: number; cx: number; cy: number } | null>(null);
  const aimTouch = useRef<{ id: number; lx: number; ly: number } | null>(null);

  const bluePct = Math.round((hud.bluePowerMult - 1) * 100);
  const redPct = Math.round((hud.redPowerMult - 1) * 100);
  const camLabel = cameraMode === '1p' ? '1ª' : cameraMode === '2p' ? '2ª' : '3ª';

  const handleJoyStart = (e: React.TouchEvent | React.PointerEvent) => {
    e.stopPropagation();
    const target = e.currentTarget.getBoundingClientRect();
    const cx = target.left + target.width / 2;
    const cy = target.top + target.height / 2;
    const id = 'pointerId' in e ? e.pointerId : e.changedTouches[0].identifier;
    joyOrigin.current = { id, cx, cy };
    if ('setPointerCapture' in e.currentTarget && 'pointerId' in e) {
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }
  };

  const handleJoyMove = (e: React.PointerEvent) => {
    if (!joyOrigin.current || joyOrigin.current.id !== e.pointerId) return;
    e.stopPropagation();
    const maxR = 42;
    let dx = e.clientX - joyOrigin.current.cx;
    let dy = e.clientY - joyOrigin.current.cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    onJoystickMove(dx / maxR, -dy / maxR);
  };

  const handleJoyEnd = (e: React.PointerEvent) => {
    if (!joyOrigin.current || joyOrigin.current.id !== e.pointerId) return;
    joyOrigin.current = null;
    setJoyKnob({ x: 0, y: 0 });
    onJoystickMove(0, 0);
  };

  const handleAimStart = (e: React.PointerEvent) => {
    if (aimTouch.current) return;
    aimTouch.current = { id: e.pointerId, lx: e.clientX, ly: e.clientY };
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handleAimMove = (e: React.PointerEvent) => {
    if (!aimTouch.current || aimTouch.current.id !== e.pointerId) return;
    const dx = e.clientX - aimTouch.current.lx;
    const dy = e.clientY - aimTouch.current.ly;
    aimTouch.current.lx = e.clientX;
    aimTouch.current.ly = e.clientY;
    onAimDelta(dx, dy);
  };

  const handleAimEnd = (e: React.PointerEvent) => {
    if (aimTouch.current && aimTouch.current.id === e.pointerId) {
      aimTouch.current = null;
    }
  };

  const submitChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatChannel, chatInput.trim());
    setChatInput('');
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none overflow-hidden">
      {/* Touch-drag aim surface across center/right playfield */}
      <div
        className="absolute inset-0 pointer-events-auto"
        style={{ touchAction: 'none' }}
        onPointerDown={handleAimStart}
        onPointerMove={handleAimMove}
        onPointerUp={handleAimEnd}
        onPointerCancel={handleAimEnd}
      />

      {/* Minimal Center Crosshair */}
      <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none opacity-80">
        <Crosshair className="w-7 h-7 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]" />
      </div>

      {/* Top Scoreboard Bar (compact, zero backdrop-blur) */}
      <div className="fixed top-2 left-2 right-2 flex items-start justify-between gap-2 pointer-events-none pt-safe">
        {/* Left Quick Actions */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            onClick={onLeaveMatch}
            aria-label="Sair da partida"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-[#0b1220]/85 border border-slate-700/80 text-slate-200 hover:bg-slate-800"
          >
            <LogOut className="w-4 h-4" />
          </button>
          <button
            onClick={onCycleCamera}
            aria-label="Trocar câmera"
            className="min-h-[40px] px-2.5 flex items-center gap-1 rounded-xl bg-[#0b1220]/85 border border-slate-700/80 text-xs font-bold text-slate-100"
          >
            <Camera className="w-3.5 h-3.5 text-sky-400" />
            <span>{camLabel}</span>
          </button>
        </div>

        {/* Center Scoreboard */}
        <div className="flex flex-col items-center">
          <div className="flex items-center rounded-xl overflow-hidden border border-slate-700/90 bg-[#0b1220]/90 shadow-lg">
            <div className="px-3 py-1 bg-blue-600/90 text-white font-display text-2xl font-extrabold tabular-nums leading-none flex flex-col items-center min-w-[44px]">
              <span>{hud.blueScore}</span>
              {bluePct > 0 && (
                <span className="text-[9px] font-sans font-bold text-blue-100">+{bluePct}%</span>
              )}
            </div>
            <div className="px-3 py-1 text-center min-w-[68px]">
              {hud.isGoldenGoal ? (
                <div className="text-[10px] font-bold text-amber-300 leading-tight">
                  GOL DE OURO
                </div>
              ) : (
                <div className="font-display text-xl font-bold tabular-nums text-white leading-none">
                  {formatClock(hud.timeRemaining)}
                </div>
              )}
              <div className="text-[9px] text-slate-400 leading-tight mt-0.5">
                {hud.localRole === 'gk' ? 'Goleiro' : 'Linha'}
              </div>
            </div>
            <div className="px-3 py-1 bg-red-600/90 text-white font-display text-2xl font-extrabold tabular-nums leading-none flex flex-col items-center min-w-[44px]">
              <span>{hud.redScore}</span>
              {redPct > 0 && (
                <span className="text-[9px] font-sans font-bold text-red-100">+{redPct}%</span>
              )}
            </div>
          </div>

          {/* Match roster NAMES ONLY (never IDs!) */}
          <div className="hidden sm:flex items-center gap-2 mt-1 text-[10px] font-semibold px-2.5 py-0.5 rounded-lg bg-[#0b1220]/75 text-slate-200">
            <span className="text-blue-300">
              {hud.roster.filter((r) => r.team === 'blue').map((r) => r.name).join(' · ')}
            </span>
            <span className="text-slate-500">vs</span>
            <span className="text-red-300">
              {hud.roster.filter((r) => r.team === 'red').map((r) => r.name).join(' · ')}
            </span>
          </div>
        </div>

        {/* Right Utility Actions */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          {voiceEnabled && (
            <button
              onClick={onToggleMic}
              aria-label="Alternar microfone"
              className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border ${
                micActive
                  ? 'bg-emerald-600/90 border-emerald-400 text-white'
                  : 'bg-[#0b1220]/85 border-slate-700/80 text-slate-300'
              }`}
            >
              {micActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            </button>
          )}
          <button
            onClick={() => setChatOpen((v) => !v)}
            aria-label="Abrir chat"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-[#0b1220]/85 border border-slate-700/80 text-slate-200"
          >
            <MessageSquare className="w-4 h-4" />
          </button>
          <button
            onClick={onToggleFullscreen}
            aria-label="Tela cheia"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-[#0b1220]/85 border border-slate-700/80 text-slate-200"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            onClick={onOpenSettings}
            aria-label="Configurações"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-[#0b1220]/85 border border-slate-700/80 text-slate-200"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Countdown Overlay */}
      {hud.phase === 'countdown' && hud.countdownValue > 0 && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
          <div className="font-display text-8xl font-extrabold text-amber-300 drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)]">
            {hud.countdownValue}
          </div>
        </div>
      )}

      {/* Goal / Golden Goal / GK Rotation Notification Banner */}
      {hud.bannerText && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 pointer-events-none px-4 py-2 rounded-xl bg-[#0b1220]/90 border border-amber-400/70 text-amber-200 font-display text-xl sm:text-2xl font-bold tracking-wide text-center shadow-xl max-w-[92vw]">
          {hud.bannerText}
        </div>
      )}

      {/* Collapsible In-Match Text Chat */}
      {chatOpen && (
        <div className="fixed top-16 right-2 z-30 w-72 max-w-[88vw] rounded-2xl border border-slate-700 bg-[#0d1526]/95 p-3 pointer-events-auto shadow-2xl">
          <div className="flex items-center justify-between mb-2">
            <div className="flex gap-1">
              <button
                onClick={() => setChatChannel('team')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                  chatChannel === 'team' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                Equipe
              </button>
              <button
                onClick={() => setChatChannel('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                  chatChannel === 'all' ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                }`}
              >
                Todos
              </button>
            </div>
            <button
              onClick={() => setChatOpen(false)}
              className="p-1 text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="h-32 overflow-y-auto custom-scroll space-y-1.5 text-xs mb-2 pr-1">
            {chatMessages.length === 0 ? (
              <div className="text-slate-500 text-center py-6">Nenhuma mensagem ainda</div>
            ) : (
              chatMessages.slice(-24).map((m) => (
                <div key={m.id} className="leading-snug">
                  <span
                    className={`font-bold ${
                      m.team === 'blue' ? 'text-blue-400' : 'text-red-400'
                    }`}
                  >
                    {m.senderName}
                  </span>
                  <span className="text-slate-500 text-[10px] ml-1">
                    {m.channel === 'team' ? '(Equipe)' : '(Todos)'}
                  </span>
                  <span className="text-slate-200 ml-1">{m.text}</span>
                </div>
              ))
            )}
          </div>
          <form onSubmit={submitChat} className="flex gap-1.5">
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Mensagem..."
              maxLength={140}
              className="flex-1 min-w-0 rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              className="px-2.5 rounded-lg bg-sky-500 text-slate-950 font-bold"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Left Thumb Virtual Joystick (Walk / Full edge to Run) */}
      <div
        className="fixed bottom-5 left-5 w-28 h-28 rounded-full border-2 border-white/25 bg-[#0b1220]/55 pointer-events-auto flex items-center justify-center pb-safe"
        style={{ touchAction: 'none' }}
        onPointerDown={handleJoyStart}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyEnd}
        onPointerCancel={handleJoyEnd}
      >
        <div
          className="w-12 h-12 rounded-full bg-white/80 border-2 border-sky-400 shadow-lg"
          style={{
            transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
          }}
        />
        <span className="absolute -top-5 text-[10px] font-semibold text-white/80">
          {hud.isSprinting ? 'Correndo' : 'Andando'}
        </span>
      </div>

      {/* Right Thumb Mobile Action Buttons (Atirar, Pular, Voadora) */}
      <div className="fixed bottom-5 right-5 flex flex-col items-end gap-2.5 pointer-events-auto pb-safe">
        {/* Ammo compact readout */}
        <div className="px-2.5 py-0.5 rounded-lg bg-[#0b1220]/80 border border-slate-700 text-xs font-bold text-slate-100 tabular-nums">
          {hud.reloading ? 'Recarregando...' : `${hud.ammo} / ${hud.maxAmmo}`}
        </div>

        <div className="flex items-end gap-2.5">
          {/* Voadora (Flying Kick) — highlights when ball is bouncing! */}
          <button
            onPointerDown={(e) => {
              e.stopPropagation();
              onVolley();
            }}
            className={`w-14 h-14 rounded-2xl border-2 flex flex-col items-center justify-center text-[10px] font-bold shadow-lg active:scale-95 transition-transform ${
              hud.canVolley
                ? 'bg-amber-400 border-amber-200 text-slate-950'
                : 'bg-[#0b1220]/80 border-slate-600 text-slate-200'
            }`}
          >
            <Zap className="w-5 h-5" />
            <span>Voadora</span>
          </button>

          {/* Pular */}
          <button
            onPointerDown={(e) => {
              e.stopPropagation();
              onJump();
            }}
            className="w-14 h-14 rounded-2xl bg-[#0b1220]/80 border-2 border-slate-500 text-slate-100 flex items-center justify-center text-xs font-bold shadow-lg active:scale-95 transition-transform"
          >
            Pular
          </button>

          {/* Atirar (Primary big thumb trigger) */}
          <button
            onPointerDown={(e) => {
              e.stopPropagation();
              onFireChange(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onFireChange(false);
            }}
            onPointerCancel={() => onFireChange(false)}
            onPointerLeave={() => onFireChange(false)}
            className="w-20 h-20 rounded-full bg-red-600 active:bg-red-500 border-4 border-red-300/80 text-white font-display text-xl font-extrabold tracking-wide shadow-xl active:scale-95 transition-transform flex flex-col items-center justify-center"
          >
            <Crosshair className="w-6 h-6" />
            <span>ATIRAR</span>
          </button>
        </div>
      </div>
    </div>
  );
}
