import { Camera, Mic, MicOff, Monitor, Sun, Volume2, VolumeX, X } from 'lucide-react';
import { CameraMode, GameSettings, QualityTier } from '../game/types';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  liveFps: number;
  liveScale: number;
}

const TIERS: { id: QualityTier; label: string; detail: string }[] = [
  { id: 'baixa', label: 'Baixa', detail: 'Leve' },
  { id: 'media', label: 'Média', detail: 'Equilibrada' },
  { id: 'alta', label: 'Alta', detail: 'Máxima' },
];

const CAMERAS: { id: CameraMode; label: string }[] = [
  { id: '1p', label: '1ª Pessoa' },
  { id: '2p', label: '2ª Pessoa' },
  { id: '3p', label: '3ª Pessoa' },
];

export function SettingsModal({
  open,
  onClose,
  settings,
  onChange,
  liveFps,
  liveScale,
}: SettingsModalProps) {
  if (!open) return null;

  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const brightnessPct = Math.round(((settings.brightness - 0.45) / (1.35 - 0.45)) * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(5, 9, 18, 0.78)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#101827] text-slate-100 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">
            Configurações
          </h2>
          <button
            onClick={onClose}
            aria-label="Fechar configurações"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto custom-scroll">
          {/* FPS Rate */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-slate-200">Taxa de FPS</span>
              <span className="text-xs text-slate-400 tabular-nums">
                Atual: {liveFps} fps
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {TIERS.map((t) => {
                const active = settings.fpsTier === t.id;
                const cap = t.id === 'alta' ? '60+ FPS' : t.id === 'media' ? '30 FPS' : '20 FPS';
                return (
                  <button
                    key={t.id}
                    onClick={() => update('fpsTier', t.id)}
                    className={`min-h-[46px] rounded-xl px-2 py-2 text-xs font-semibold transition-colors border ${
                      active
                        ? 'bg-sky-500 border-sky-400 text-slate-950'
                        : 'bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    <div>{t.label}</div>
                    <div className={`text-[10px] ${active ? 'text-slate-900' : 'text-slate-400'}`}>
                      {cap}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Resolution */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-slate-200 flex items-center gap-1.5">
                <Monitor className="w-4 h-4 text-sky-400" />
                Resolução
              </span>
              <span className="text-xs text-slate-400 tabular-nums">
                Escala {Math.round(liveScale * 100)}%
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {TIERS.map((t) => {
                const active = settings.resolutionTier === t.id;
                const scaleLabel = t.id === 'alta' ? '100%' : t.id === 'media' ? '72%' : '48%';
                return (
                  <button
                    key={t.id}
                    onClick={() => update('resolutionTier', t.id)}
                    className={`min-h-[46px] rounded-xl px-2 py-2 text-xs font-semibold transition-colors border ${
                      active
                        ? 'bg-sky-500 border-sky-400 text-slate-950'
                        : 'bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    <div>{t.label}</div>
                    <div className={`text-[10px] ${active ? 'text-slate-900' : 'text-slate-400'}`}>
                      {scaleLabel}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Brightness slider */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-slate-200 flex items-center gap-1.5">
                <Sun className="w-4 h-4 text-amber-400" />
                Brilho da Imagem
              </span>
              <span className="text-xs font-semibold text-amber-300 tabular-nums">
                {brightnessPct}%
              </span>
            </div>
            <input
              type="range"
              min={0.45}
              max={1.35}
              step={0.01}
              value={settings.brightness}
              onChange={(e) => update('brightness', Number(e.target.value))}
              className="w-full h-2.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-amber-400"
            />
            <div className="flex justify-between text-[11px] text-slate-400 mt-1">
              <span>Escuro</span>
              <span>Equilibrado</span>
              <span>Claro</span>
            </div>
          </div>

          {/* Camera mode */}
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-sm font-semibold text-slate-200">
              <Camera className="w-4 h-4 text-sky-400" />
              Câmera da Partida
            </div>
            <div className="grid grid-cols-3 gap-2">
              {CAMERAS.map((c) => {
                const active = settings.cameraMode === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => update('cameraMode', c.id)}
                    className={`min-h-[44px] rounded-xl px-2 py-2 text-xs font-semibold transition-colors border ${
                      active
                        ? 'bg-amber-400 border-amber-300 text-slate-950'
                        : 'bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Voice chat & SFX toggles */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              onClick={() => update('voiceEnabled', !settings.voiceEnabled)}
              className={`min-h-[48px] flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold border transition-colors ${
                settings.voiceEnabled
                  ? 'bg-emerald-600/25 border-emerald-500/70 text-emerald-200'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              {settings.voiceEnabled ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              <span>Voz {settings.voiceEnabled ? 'Ativa' : 'Desativada'}</span>
            </button>
            <button
              onClick={() => update('sfxEnabled', !settings.sfxEnabled)}
              className={`min-h-[48px] flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold border transition-colors ${
                settings.sfxEnabled
                  ? 'bg-sky-600/25 border-sky-500/70 text-sky-200'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              {settings.sfxEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span>Sons {settings.sfxEnabled ? 'Ativos' : 'Mudos'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
