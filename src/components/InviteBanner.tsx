import { useState } from 'react';
import { Bell, Check, X } from 'lucide-react';
import { getArena } from '../game/catalog';
import { PendingInvite } from '../game/types';

interface InviteBannerProps {
  invite: PendingInvite | null;
  onRespond: (
    inviteId: string,
    accepted: boolean,
    side: 'ally' | 'enemy',
    role: 'gk' | 'field',
  ) => void;
}

export function InviteBanner({ invite, onRespond }: InviteBannerProps) {
  const [side, setSide] = useState<'ally' | 'enemy'>('ally');
  const [role, setRole] = useState<'gk' | 'field'>('field');

  if (!invite) return null;
  const arena = getArena(invite.arenaId);

  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[94vw] max-w-md rounded-2xl border border-amber-400/70 bg-[#101827] shadow-2xl p-4 text-slate-100">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-white">
              Convite de {invite.fromName}
            </div>
            <div className="text-xs text-slate-400">
              {invite.matchSize}v{invite.matchSize} · {invite.matchType === 'torneio' ? 'Torneio' : 'Amistoso'} · {arena.name}
            </div>
          </div>
        </div>
        <button
          onClick={() => onRespond(invite.id, false, side, role)}
          aria-label="Recusar convite"
          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Choose side (with friend or against friend) */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          onClick={() => setSide('ally')}
          className={`min-h-[42px] rounded-xl text-xs font-semibold border transition-colors ${
            side === 'ally'
              ? 'bg-blue-600 border-blue-400 text-white'
              : 'bg-slate-800 border-slate-700 text-slate-300'
          }`}
        >
          Com {invite.fromName}
        </button>
        <button
          onClick={() => setSide('enemy')}
          className={`min-h-[42px] rounded-xl text-xs font-semibold border transition-colors ${
            side === 'enemy'
              ? 'bg-red-600 border-red-400 text-white'
              : 'bg-slate-800 border-slate-700 text-slate-300'
          }`}
        >
          Contra {invite.fromName}
        </button>
      </div>

      {/* Choose starting role (Goalkeeper or Field) */}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          onClick={() => setRole('field')}
          className={`min-h-[42px] rounded-xl text-xs font-semibold border transition-colors ${
            role === 'field'
              ? 'bg-sky-500 border-sky-300 text-slate-950'
              : 'bg-slate-800 border-slate-700 text-slate-300'
          }`}
        >
          Começar na linha
        </button>
        <button
          onClick={() => setRole('gk')}
          className={`min-h-[42px] rounded-xl text-xs font-semibold border transition-colors ${
            role === 'gk'
              ? 'bg-amber-400 border-amber-300 text-slate-950'
              : 'bg-slate-800 border-slate-700 text-slate-300'
          }`}
        >
          Começar no gol
        </button>
      </div>

      <button
        onClick={() => onRespond(invite.id, true, side, role)}
        className="mt-3 w-full min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2"
      >
        <Check className="w-4 h-4" />
        Aceitar Convite
      </button>
    </div>
  );
}
