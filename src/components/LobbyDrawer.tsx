import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  Send,
  Shield,
  Shirt,
  Swords,
  Trash2,
  UserPlus,
  Users,
  Crosshair,
} from 'lucide-react';
import {
  ACCESSORIES,
  ARENAS,
  BOOT_COLORS,
  OUTFITS,
  WEAPONS,
  WEAPON_SKINS,
  WEATHERS,
} from '../game/catalog';
import {
  ArenaId,
  ChatMessage,
  FriendEntry,
  Loadout,
  MatchSize,
  MatchType,
  OpponentMode,
  PlayerRole,
  RoomMember,
  WeatherId,
} from '../game/types';

type LobbyTab = 'jogar' | 'arsenal' | 'visual' | 'arenas' | 'amigos' | 'chat';

interface LobbyDrawerProps {
  playerId: string;
  playerName: string;
  onNameChange: (name: string) => void;
  loadout: Loadout;
  onLoadoutChange: (next: Loadout) => void;
  matchSize: MatchSize;
  onMatchSizeChange: (size: MatchSize) => void;
  matchType: MatchType;
  onMatchTypeChange: (t: MatchType) => void;
  opponentMode: OpponentMode;
  onOpponentModeChange: (m: OpponentMode) => void;
  startRole: PlayerRole;
  onStartRoleChange: (r: PlayerRole) => void;
  arenaId: ArenaId;
  onArenaChange: (id: ArenaId) => void;
  weatherId: WeatherId;
  onWeatherChange: (id: WeatherId) => void;
  friends: FriendEntry[];
  friendError: string | null;
  onAddFriend: (id: string) => void;
  onRemoveFriend: (id: string) => void;
  onInviteFriend: (id: string) => void;
  roomMembers: RoomMember[];
  chatMessages: ChatMessage[];
  onSendChat: (channel: 'team' | 'all', text: string) => void;
  voiceEnabled: boolean;
  micActive: boolean;
  onToggleMic: () => void;
  onlineCount: number;
}

const TABS: { id: LobbyTab; label: string; icon: typeof Swords }[] = [
  { id: 'jogar', label: 'Jogar', icon: Swords },
  { id: 'arsenal', label: 'Armas', icon: Crosshair },
  { id: 'visual', label: 'Visual', icon: Shirt },
  { id: 'arenas', label: 'Arenas', icon: MapPin },
  { id: 'amigos', label: 'Amigos', icon: Users },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
];

export function LobbyDrawer({
  playerId,
  playerName,
  onNameChange,
  loadout,
  onLoadoutChange,
  matchSize,
  onMatchSizeChange,
  matchType,
  onMatchTypeChange,
  opponentMode,
  onOpponentModeChange,
  startRole,
  onStartRoleChange,
  arenaId,
  onArenaChange,
  weatherId,
  onWeatherChange,
  friends,
  friendError,
  onAddFriend,
  onRemoveFriend,
  onInviteFriend,
  roomMembers,
  chatMessages,
  onSendChat,
  voiceEnabled,
  micActive,
  onToggleMic,
  onlineCount,
}: LobbyDrawerProps) {
  const [tab, setTab] = useState<LobbyTab>('jogar');
  const [collapsed, setCollapsed] = useState(false);
  const [friendIdInput, setFriendIdInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [chatChannel, setChatChannel] = useState<'team' | 'all'>('all');
  const [chatInput, setChatInput] = useState('');

  const handleCopyId = () => {
    navigator.clipboard?.writeText(playerId).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleAddFriendSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = friendIdInput.trim().toUpperCase();
    if (!cleaned) return;
    onAddFriend(cleaned);
    setFriendIdInput('');
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatChannel, chatInput.trim());
    setChatInput('');
  };

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-20 flex flex-col items-start pointer-events-none pb-safe"
    >
      {/* Collapse/Expand Drawer Toggle */}
      <button
        onClick={() => setCollapsed((c) => !c)}
        className={`ml-3 min-h-[34px] px-3 rounded-t-xl bg-[#0d1526]/95 border border-b-0 border-slate-700/80 text-xs font-semibold text-slate-200 flex items-center gap-1.5 pointer-events-auto ${
          collapsed ? 'mb-4 rounded-b-xl border-b' : 'mb-1'
        }`}
      >
        {collapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        <span>{collapsed ? 'Abrir Menu' : 'Ocultar Menu'}</span>
      </button>

      {!collapsed && (
        <div className="ml-2 sm:ml-3 mb-[76px] sm:mb-2 w-[calc(100vw-16px)] sm:w-[min(640px,calc(100vw-220px))] rounded-2xl border border-slate-700/90 bg-[#0d1526]/94 shadow-2xl overflow-hidden pointer-events-auto">
          {/* Compact Icon+Label Tab Strip */}
          <div className="flex items-center gap-1 p-1.5 bg-[#090f1c] border-b border-slate-800 overflow-x-auto custom-scroll">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`min-h-[40px] px-3 rounded-xl flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Scrollable Body (bounded height so Title Bar is NEVER covered!) */}
          <div className="p-3 sm:p-4 max-h-[38vh] sm:max-h-[42vh] overflow-y-auto custom-scroll text-slate-100">
            {tab === 'jogar' && (
              <div className="space-y-3">
                {/* Identity strip (LOBBY shows Name AND Unique ID) */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      value={playerName}
                      onChange={(e) => onNameChange(e.target.value.slice(0, 18))}
                      placeholder="Seu nome"
                      aria-label="Seu nome"
                      className="w-36 sm:w-44 rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-white focus:outline-none focus:border-sky-400"
                    />
                    <button
                      onClick={handleCopyId}
                      title="Copiar seu ID único"
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/90 border border-slate-700 text-[11px] font-mono font-bold text-amber-300 hover:bg-slate-700 whitespace-nowrap"
                    >
                      <span>{playerId}</span>
                      {copied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {onlineCount} online agora
                  </span>
                </div>

                {/* Match Size (2v2, 3v3, 4v4, 5v5 counting GK) */}
                <div>
                  <div className="text-[11px] font-semibold text-slate-400 mb-1.5">
                    Tamanho da partida (com goleiro)
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {([2, 3, 4, 5] as MatchSize[]).map((sz) => (
                      <button
                        key={sz}
                        onClick={() => onMatchSizeChange(sz)}
                        className={`min-h-[40px] rounded-xl text-xs font-bold border transition-colors ${
                          matchSize === sz
                            ? 'bg-sky-500 border-sky-300 text-slate-950'
                            : 'bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        {sz}v{sz}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Match Type + Opponent Mode + Start Role */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-400 mb-1">Tipo</div>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        onClick={() => onMatchTypeChange('amistoso')}
                        className={`min-h-[38px] rounded-xl text-[11px] font-bold border ${
                          matchType === 'amistoso'
                            ? 'bg-amber-400 border-amber-300 text-slate-950'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        Amistoso
                      </button>
                      <button
                        onClick={() => onMatchTypeChange('torneio')}
                        className={`min-h-[38px] rounded-xl text-[11px] font-bold border ${
                          matchType === 'torneio'
                            ? 'bg-amber-400 border-amber-300 text-slate-950'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        Torneio
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-semibold text-slate-400 mb-1">Modo</div>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        onClick={() => onOpponentModeChange('online')}
                        className={`min-h-[38px] rounded-xl text-[11px] font-bold border ${
                          opponentMode === 'online'
                            ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        Online
                      </button>
                      <button
                        onClick={() => onOpponentModeChange('bots')}
                        className={`min-h-[38px] rounded-xl text-[11px] font-bold border ${
                          opponentMode === 'bots'
                            ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        Robôs
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-semibold text-slate-400 mb-1">Sua posição</div>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        onClick={() => onStartRoleChange('field')}
                        className={`min-h-[38px] rounded-xl text-[11px] font-bold border ${
                          startRole === 'field'
                            ? 'bg-blue-600 border-blue-400 text-white'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        Linha
                      </button>
                      <button
                        onClick={() => onStartRoleChange('gk')}
                        className={`min-h-[38px] rounded-xl text-[11px] font-bold border flex items-center justify-center gap-1 ${
                          startRole === 'gk'
                            ? 'bg-blue-600 border-blue-400 text-white'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        <Shield className="w-3 h-3" />
                        <span>Gol</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Room Members preview (Shows Name + ID in Lobby!) */}
                {roomMembers.length > 0 && (
                  <div className="pt-1 border-t border-slate-800">
                    <div className="text-[11px] font-semibold text-slate-400 mb-1">
                      Na sala ({roomMembers.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {roomMembers.map((m) => (
                        <div
                          key={m.id}
                          className={`px-2.5 py-1 rounded-lg text-[11px] border ${
                            m.team === 'blue'
                              ? 'bg-blue-950/60 border-blue-600/60 text-blue-200'
                              : 'bg-red-950/60 border-red-600/60 text-red-200'
                          }`}
                        >
                          <span className="font-bold">{m.name}</span>
                          <span className="text-slate-400 ml-1 font-mono text-[10px]">
                            ({m.id})
                          </span>
                          <span className="ml-1 text-[10px]">
                            · {m.role === 'gk' ? 'GOL' : 'Linha'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'arsenal' && (
              <div className="space-y-3">
                <div>
                  <div className="text-[11px] font-semibold text-slate-400 mb-1.5">
                    Escolha sua arma (balas grandes de impacto)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {WEAPONS.map((w) => {
                      const active = loadout.weaponId === w.id;
                      return (
                        <button
                          key={w.id}
                          onClick={() => onLoadoutChange({ ...loadout, weaponId: w.id })}
                          className={`text-left px-3 py-2 rounded-xl border transition-colors ${
                            active
                              ? 'bg-sky-500/20 border-sky-400 text-white'
                              : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold">{w.name}</span>
                            <span className="text-[10px] text-amber-300">{w.tag}</span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                            Força {Math.round(w.impulse * w.pellets)} · Bala {Math.round(w.bulletRadius * 100)}% · Pente {w.magSize}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-slate-400 mb-1.5">
                    Skins da arma
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {WEAPON_SKINS.map((s) => {
                      const active = loadout.skinId === s.id;
                      return (
                        <button
                          key={s.id}
                          onClick={() => onLoadoutChange({ ...loadout, skinId: s.id })}
                          className={`min-h-[42px] px-2.5 py-2 rounded-xl border flex items-center gap-2 text-xs font-semibold ${
                            active
                              ? 'bg-slate-700 border-amber-400 text-white'
                              : 'bg-slate-800/80 border-slate-700 text-slate-300'
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-full shrink-0 border border-white/30"
                            style={{ backgroundColor: s.primaryColor }}
                          />
                          <span className="truncate">{s.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {tab === 'visual' && (
              <div className="space-y-3">
                <div>
                  <div className="text-[11px] font-semibold text-slate-400 mb-1.5">
                    Roupas e uniformes
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {OUTFITS.map((o) => {
                      const active = loadout.outfitId === o.id;
                      return (
                        <button
                          key={o.id}
                          onClick={() => onLoadoutChange({ ...loadout, outfitId: o.id })}
                          className={`min-h-[42px] px-3 py-2 rounded-xl border text-left text-xs font-semibold ${
                            active
                              ? 'bg-sky-500/20 border-sky-400 text-white'
                              : 'bg-slate-800/80 border-slate-700 text-slate-300'
                          }`}
                        >
                          {o.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-slate-400 mb-1.5">
                    Acessórios de cabeça
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {ACCESSORIES.map((a) => {
                      const active = loadout.accessoryId === a.id;
                      return (
                        <button
                          key={a.id}
                          onClick={() => onLoadoutChange({ ...loadout, accessoryId: a.id })}
                          className={`min-h-[42px] px-2.5 py-2 rounded-xl border flex items-center gap-2 text-xs font-semibold ${
                            active
                              ? 'bg-amber-400/20 border-amber-400 text-white'
                              : 'bg-slate-800/80 border-slate-700 text-slate-300'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/25"
                            style={{ backgroundColor: a.color }}
                          />
                          <span className="truncate">{a.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-slate-400 mb-1.5">
                    Cor das chuteiras
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {BOOT_COLORS.map((bc) => {
                      const active = loadout.bootColor === bc.id;
                      return (
                        <button
                          key={bc.id}
                          onClick={() => onLoadoutChange({ ...loadout, bootColor: bc.id })}
                          title={bc.name}
                          className={`w-9 h-9 rounded-full border-2 ${
                            active ? 'border-white scale-110' : 'border-slate-600'
                          }`}
                          style={{ backgroundColor: bc.id }}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {tab === 'arenas' && (
              <div className="space-y-3">
                <div>
                  <div className="text-[11px] font-semibold text-slate-400 mb-1.5">
                    Selecione o estádio (muda ao vivo no fundo!)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {ARENAS.map((a) => {
                      const active = arenaId === a.id;
                      return (
                        <button
                          key={a.id}
                          onClick={() => onArenaChange(a.id)}
                          className={`text-left px-3 py-2.5 rounded-xl border transition-colors ${
                            active
                              ? 'bg-sky-500/20 border-sky-400 text-white'
                              : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          <div className="text-xs font-bold">{a.name}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{a.subtitle}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-slate-400 mb-1.5">
                    Clima da partida
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {WEATHERS.map((w) => {
                      const active = weatherId === w.id;
                      return (
                        <button
                          key={w.id}
                          onClick={() => onWeatherChange(w.id)}
                          className={`min-h-[42px] rounded-xl text-xs font-bold border transition-colors ${
                            active
                              ? 'bg-amber-400 border-amber-300 text-slate-950'
                              : 'bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-700'
                          }`}
                        >
                          {w.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {tab === 'amigos' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between bg-slate-900/70 rounded-xl px-3 py-2 border border-slate-800">
                  <div>
                    <div className="text-[10px] text-slate-400">Seu Nome e ID único</div>
                    <div className="text-xs font-bold text-white">
                      {playerName} <span className="text-amber-300 font-mono ml-1">{playerId}</span>
                    </div>
                  </div>
                  <button
                    onClick={handleCopyId}
                    className="min-h-[36px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>

                <form onSubmit={handleAddFriendSubmit} className="flex gap-1.5">
                  <input
                    value={friendIdInput}
                    onChange={(e) => setFriendIdInput(e.target.value)}
                    placeholder="ID exato do amigo (ex: ABG-X7K2P9)"
                    className="flex-1 min-w-0 rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-white font-mono uppercase focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs flex items-center gap-1 whitespace-nowrap"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Adicionar</span>
                  </button>
                </form>

                {friendError && (
                  <div className="text-xs text-red-300 bg-red-950/50 border border-red-700/60 rounded-lg px-3 py-1.5">
                    {friendError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-400">
                    Lista de amigos ({friends.length} · sem limite)
                  </div>
                  {friends.length === 0 ? (
                    <div className="text-xs text-slate-500 py-3 text-center">
                      Adicione amigos usando o ID único deles acima.
                    </div>
                  ) : (
                    friends.map((f) => (
                      <div
                        key={f.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-800/75 border border-slate-700/80"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {f.name}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {f.id} ·{' '}
                            <span className={f.online ? 'text-emerald-400 font-sans font-semibold' : 'text-slate-500 font-sans'}>
                              {f.online ? 'Online' : 'Offline'}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => onInviteFriend(f.id)}
                            className="min-h-[34px] px-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold"
                          >
                            Convidar
                          </button>
                          <button
                            onClick={() => onRemoveFriend(f.id)}
                            aria-label={`Remover ${f.name}`}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-slate-900 text-slate-400 hover:text-red-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {tab === 'chat' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => setChatChannel('team')}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                        chatChannel === 'team' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      Equipe
                    </button>
                    <button
                      onClick={() => setChatChannel('all')}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                        chatChannel === 'all' ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      Todos
                    </button>
                  </div>

                  {voiceEnabled ? (
                    <button
                      onClick={onToggleMic}
                      className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border ${
                        micActive
                          ? 'bg-emerald-600 border-emerald-400 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      {micActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                      <span>{micActive ? 'Voz Ligada' : 'Ativar Voz'}</span>
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-500">Voz desativada nas opções</span>
                  )}
                </div>

                <div className="h-28 overflow-y-auto custom-scroll bg-slate-900/70 rounded-xl border border-slate-800 p-2.5 space-y-1 text-xs">
                  {chatMessages.length === 0 ? (
                    <div className="text-slate-500 text-center py-6">
                      Converse com sua equipe ou adversários!
                    </div>
                  ) : (
                    chatMessages.slice(-30).map((m) => (
                      <div key={m.id}>
                        <span
                          className={`font-bold ${
                            m.team === 'blue' ? 'text-blue-400' : 'text-red-400'
                          }`}
                        >
                          {m.senderName}
                        </span>
                        <span className="text-slate-500 text-[10px] ml-1">
                          [{m.channel === 'team' ? 'Equipe' : 'Todos'}]
                        </span>
                        <span className="text-slate-200 ml-1">{m.text}</span>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleChatSubmit} className="flex gap-1.5">
                  <input
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Escreva uma mensagem..."
                    maxLength={140}
                    className="flex-1 min-w-0 rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] px-3 rounded-xl bg-sky-500 text-slate-950 font-bold"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
