import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Maximize2,
  Minimize2,
  Play,
  Search,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { InviteBanner } from './components/InviteBanner';
import { LobbyDrawer } from './components/LobbyDrawer';
import { MatchHUD } from './components/MatchHUD';
import { SettingsModal } from './components/SettingsModal';
import { TournamentModal } from './components/TournamentModal';
import {
  advanceTournamentRound,
  createTournamentBracket,
  DEFAULT_LOADOUT,
  getArena,
  getWeather,
} from './game/catalog';
import { GameEngine } from './game/engine';
import { GameNetClient } from './game/net';
import {
  ArenaId,
  CameraMode,
  ChatMessage,
  FriendEntry,
  GameSettings,
  Loadout,
  MatchHudSnapshot,
  MatchSize,
  MatchType,
  OpponentMode,
  PendingInvite,
  PlayerRole,
  RoomMember,
  RoomState,
  TeamSide,
  TournamentState,
  WeatherId,
} from './game/types';

const STORAGE_PLAYER_KEY = 'atire_bola_player_v1';
const STORAGE_SETTINGS_KEY = 'atire_bola_settings_v1';

const DEFAULT_SETTINGS: GameSettings = {
  fpsTier: 'alta',
  resolutionTier: 'alta',
  brightness: 0.88, // Balanced by default — never overly bright!
  voiceEnabled: true,
  sfxEnabled: true,
  cameraMode: '3p',
};

const INITIAL_HUD: MatchHudSnapshot = {
  phase: 'lobby',
  blueScore: 0,
  redScore: 0,
  timeRemaining: 90,
  isGoldenGoal: false,
  bluePowerMult: 1,
  redPowerMult: 1,
  lastGoalTeam: null,
  lastGoalScorer: null,
  localRole: 'field',
  localTeam: 'blue',
  ammo: 14,
  maxAmmo: 14,
  reloading: false,
  canVolley: false,
  isSprinting: false,
  bannerText: null,
  winner: null,
  roster: [],
  currentFps: 60,
  renderScale: 1,
  countdownValue: 0,
};

function readSavedPlayer(): { id: string | null; name: string; loadout: Loadout } {
  try {
    const raw = localStorage.getItem(STORAGE_PLAYER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        id: typeof parsed.id === 'string' ? parsed.id : null,
        name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name : 'Jogador',
        loadout: parsed.loadout ? { ...DEFAULT_LOADOUT, ...parsed.loadout } : { ...DEFAULT_LOADOUT },
      };
    }
  } catch {
    // Ignore storage error
  }
  return { id: null, name: 'Jogador', loadout: { ...DEFAULT_LOADOUT } };
}

function readSavedSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
  } catch {
    // Ignore storage error
  }
  return { ...DEFAULT_SETTINGS };
}

export default function App() {
  const savedPlayer = useRef(readSavedPlayer());
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const netRef = useRef<GameNetClient | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const matchSearchTimerRef = useRef<number | null>(null);

  const [playerId, setPlayerId] = useState<string>(savedPlayer.current.id || 'ABG-...');
  const [playerName, setPlayerName] = useState<string>(savedPlayer.current.name);
  const [loadout, setLoadout] = useState<Loadout>(savedPlayer.current.loadout);
  const [settings, setSettings] = useState<GameSettings>(readSavedSettings);

  // Lobby config state
  const [matchSize, setMatchSize] = useState<MatchSize>(2);
  const [matchType, setMatchType] = useState<MatchType>('amistoso');
  const [opponentMode, setOpponentMode] = useState<OpponentMode>('online');
  const [startRole, setStartRole] = useState<PlayerRole>('field');
  const [arenaId, setArenaId] = useState<ArenaId>('maracana_solar');
  const [weatherId, setWeatherId] = useState<WeatherId>('dia');

  // Social & Net state
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [friendError, setFriendError] = useState<string | null>(null);
  const [roomMembers, setRoomMembers] = useState<RoomMember[]>([]);
  const [pendingInvite, setPendingInvite] = useState<PendingInvite | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [toast, setToast] = useState<string | null>(null);

  // Match & Tournament state
  const [hud, setHud] = useState<MatchHudSnapshot>(INITIAL_HUD);
  const [searching, setSearching] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [tournament, setTournament] = useState<TournamentState | null>(null);
  const [matchEndedOpen, setMatchEndedOpen] = useState(false);
  const [finalResult, setFinalResult] = useState<{
    winner: TeamSide;
    blueScore: number;
    redScore: number;
  } | null>(null);

  // Keep fresh refs for callbacks inside engine/net
  const stateRef = useRef({
    playerId,
    playerName,
    loadout,
    matchSize,
    matchType,
    opponentMode,
    startRole,
    arenaId,
    weatherId,
    roomMembers,
    tournament,
  });
  stateRef.current = {
    playerId,
    playerName,
    loadout,
    matchSize,
    matchType,
    opponentMode,
    startRole,
    arenaId,
    weatherId,
    roomMembers,
    tournament,
  };

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const persistPlayer = useCallback((id: string, name: string, l: Loadout) => {
    try {
      localStorage.setItem(STORAGE_PLAYER_KEY, JSON.stringify({ id, name, loadout: l }));
    } catch {
      // Ignore
    }
  }, []);

  const beginMatchNow = useCallback(
    (overrideRoom?: RoomState) => {
      if (matchSearchTimerRef.current !== null) {
        clearTimeout(matchSearchTimerRef.current);
        matchSearchTimerRef.current = null;
      }
      setSearching(false);
      setMatchEndedOpen(false);
      const st = stateRef.current;

      const targetArena = (overrideRoom?.arenaId as ArenaId) || st.arenaId;
      const targetWeather = (overrideRoom?.weatherId as WeatherId) || st.weatherId;
      const targetSize = (overrideRoom?.matchSize as MatchSize) || st.matchSize;
      const members = overrideRoom?.members || st.roomMembers;

      engineRef.current?.startMatch({
        arenaId: targetArena,
        weatherId: targetWeather,
        matchSize: targetSize,
        localId: st.playerId,
        localName: st.playerName,
        localLoadout: st.loadout,
        localRole: st.startRole,
        members,
      });
    },
    [],
  );

  // Initialize Three.js GameEngine ONCE
  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new GameEngine(mountRef.current, settings, loadout, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onMatchEnded: (winner, blueScore, redScore) => {
        setFinalResult({ winner, blueScore, redScore });
        const st = stateRef.current;
        if (st.matchType === 'torneio' && st.tournament) {
          // Advance strictly ONE round (Oitavas -> Quartas -> Semifinal -> Final!)
          setTournament((prev) =>
            prev ? advanceTournamentRound(prev, blueScore, redScore) : null,
          );
        }
        setMatchEndedOpen(true);
      },
      onSendShot: (shot) => {
        netRef.current?.sendShot(shot);
      },
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Initialize real-time WebSocket client ONCE
  useEffect(() => {
    const net = new GameNetClient(
      savedPlayer.current.id,
      savedPlayer.current.name,
      savedPlayer.current.loadout,
      {
        onAuthReady: ({ player, friends: fr, room, pendingInvites, onlineCount: oc }) => {
          setPlayerId(player.id);
          setFriends(fr);
          setRoomMembers(room?.members || []);
          setOnlineCount(oc);
          if (pendingInvites.length > 0) setPendingInvite(pendingInvites[0]);
          persistPlayer(player.id, player.name, player.loadout);
        },
        onFriendsUpdate: (fr) => {
          setFriends(fr);
          setFriendError(null);
          showToast('Lista de amigos atualizada!');
        },
        onFriendError: (message) => {
          setFriendError(message);
        },
        onFriendPresence: (fid, name, online) => {
          setFriends((prev) =>
            prev.map((f) => (f.id === fid ? { ...f, name, online } : f)),
          );
        },
        onRoomUpdate: (room, notice) => {
          setRoomMembers(room.members || []);
          if (notice) showToast(notice);
        },
        onInviteReceived: (inv) => {
          setPendingInvite(inv);
        },
        onInviteStatus: (_ok, message) => {
          showToast(message);
        },
        onMatchmakingFound: (room) => {
          showToast('Partida online encontrada!');
          beginMatchNow(room);
        },
        onChatMessage: (msg) => {
          setChatMessages((prev) => [...prev.slice(-59), msg]);
        },
        onRemoteShot: (shot) => {
          engineRef.current?.spawnRemoteShot(shot);
        },
        onVoiceSignal: () => {
          // WebRTC peer audio signaling handled here when multi-peer session active
        },
        onConnectionChange: () => {
          // Quiet reconnection handling
        },
      },
    );
    netRef.current = net;
    return () => {
      net.dispose();
      netRef.current = null;
    };
  }, [beginMatchNow, persistPlayer, showToast]);

  // Keep Settings synced to engine & localStorage
  useEffect(() => {
    engineRef.current?.applySettings(settings);
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore
    }
    if (!settings.voiceEnabled && micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
      setMicActive(false);
    }
  }, [settings]);

  // Instant LIVE Arena & Weather switching (fixes stadium not changing bug!)
  useEffect(() => {
    engineRef.current?.setArenaAndWeather(arenaId, weatherId);
    netRef.current?.updateRoomConfig({ arenaId, weatherId });
  }, [arenaId, weatherId]);

  // Sync lobby 3D showcase avatar whenever loadout/name changes
  useEffect(() => {
    engineRef.current?.updateLobbyAvatar(loadout, playerName);
    if (playerId !== 'ABG-...') {
      persistPlayer(playerId, playerName, loadout);
      netRef.current?.updateProfile(playerName, loadout);
    }
  }, [loadout, playerName, playerId, persistPlayer]);

  // Keyboard support for desktop testing alongside mobile touch controls
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }
      if (e.code === 'Digit1') {
        setSettings((s) => ({ ...s, cameraMode: '1p' }));
      } else if (e.code === 'Digit2') {
        setSettings((s) => ({ ...s, cameraMode: '2p' }));
      } else if (e.code === 'Digit3') {
        setSettings((s) => ({ ...s, cameraMode: '3p' }));
      }
      engineRef.current?.setKey(e.code, true);
    };
    const onUp = (e: KeyboardEvent) => {
      engineRef.current?.setKey(e.code, false);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  // Track fullscreen changes
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  const toggleMic = async () => {
    if (!settings.voiceEnabled) {
      showToast('Ative o chat de voz nas Configurações primeiro.');
      return;
    }
    if (micActive) {
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
      setMicActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      setMicActive(true);
      showToast('Microfone ativo!');
    } catch {
      showToast('Permissão de microfone negada ou indisponível.');
    }
  };

  const cycleCamera = () => {
    const order: CameraMode[] = ['3p', '1p', '2p'];
    const idx = order.indexOf(settings.cameraMode);
    setSettings((s) => ({ ...s, cameraMode: order[(idx + 1) % order.length] }));
  };

  const handleFindMatchClick = () => {
    if (searching) {
      // Cancel search
      if (matchSearchTimerRef.current !== null) {
        clearTimeout(matchSearchTimerRef.current);
        matchSearchTimerRef.current = null;
      }
      netRef.current?.cancelMatchmaking();
      setSearching(false);
      return;
    }

    if (matchType === 'torneio' && (!tournament || tournament.eliminated || tournament.champion)) {
      setTournament(createTournamentBracket(playerName || 'Seu Time'));
    }

    if (opponentMode === 'bots') {
      beginMatchNow();
      return;
    }

    // Online matchmaking: search briefly, automatically fill with bots if nobody online!
    setSearching(true);
    netRef.current?.startMatchmaking({
      matchSize,
      matchType,
      arenaId,
      weatherId,
      role: startRole,
    });
    matchSearchTimerRef.current = window.setTimeout(() => {
      netRef.current?.cancelMatchmaking();
      showToast('Poucos jogadores online — completando com robôs!');
      beginMatchNow();
    }, 2800);
  };

  const handleLeaveMatch = () => {
    setMatchEndedOpen(false);
    engineRef.current?.returnToLobby();
  };

  const handleNextTournamentRound = () => {
    beginMatchNow();
  };

  const handlePlayAgain = () => {
    if (matchType === 'torneio') {
      setTournament(createTournamentBracket(playerName || 'Seu Time'));
    }
    beginMatchNow();
  };

  const inLobby = hud.phase === 'lobby';
  const currentArena = getArena(arenaId);
  const currentWeather = getWeather(weatherId);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b101b]">
      {/* Isolated Full-Viewport 3D WebGL Canvas */}
      <div ref={mountRef} className="fixed inset-0 z-0" />

      {/* LOBBY TOP HEADER BAR — Dedicated unobstructed band so menu NEVER covers game title! */}
      {inLobby && (
        <header className="fixed top-0 left-0 right-0 z-30 px-3 sm:px-5 pt-safe pointer-events-none">
          <div className="h-14 flex items-center justify-between gap-2">
            <div className="pointer-events-auto rounded-xl bg-[#0b1220]/90 border border-slate-700/80 px-3.5 py-1.5 shadow-lg">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white leading-none whitespace-nowrap">
                Atire a bola ao gol
              </h1>
              <div className="text-[10px] sm:text-[11px] text-slate-300 leading-tight mt-0.5 truncate max-w-[54vw]">
                {currentArena.name} · {currentWeather.name} · {matchSize}v{matchSize}
              </div>
            </div>

            <div className="flex items-center gap-1.5 pointer-events-auto">
              <button
                onClick={cycleCamera}
                title="Alternar câmera"
                aria-label="Alternar câmera"
                className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl bg-[#0b1220]/90 border border-slate-700/80 text-slate-200 hover:bg-slate-800"
              >
                <Camera className="w-4 h-4 text-sky-400" />
              </button>
              <button
                onClick={() => setSettings((s) => ({ ...s, sfxEnabled: !s.sfxEnabled }))}
                aria-label={settings.sfxEnabled ? 'Silenciar sons' : 'Ativar sons'}
                className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl bg-[#0b1220]/90 border border-slate-700/80 text-slate-200 hover:bg-slate-800"
              >
                {settings.sfxEnabled ? (
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                )}
              </button>
              <button
                onClick={toggleFullscreen}
                aria-label="Tela cheia"
                className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl bg-[#0b1220]/90 border border-slate-700/80 text-slate-200 hover:bg-slate-800"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
              <button
                onClick={() => setSettingsOpen(true)}
                aria-label="Configurações"
                className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl bg-[#0b1220]/90 border border-slate-700/80 text-slate-200 hover:bg-slate-800"
              >
                <Settings className="w-4 h-4 text-amber-300" />
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Lobby Preparation Drawer (never overlaps the Top Header Bar!) */}
      {inLobby && (
        <LobbyDrawer
          playerId={playerId}
          playerName={playerName}
          onNameChange={setPlayerName}
          loadout={loadout}
          onLoadoutChange={setLoadout}
          matchSize={matchSize}
          onMatchSizeChange={(sz) => {
            setMatchSize(sz);
            netRef.current?.updateRoomConfig({ matchSize: sz });
          }}
          matchType={matchType}
          onMatchTypeChange={(mt) => {
            setMatchType(mt);
            netRef.current?.updateRoomConfig({ matchType: mt });
          }}
          opponentMode={opponentMode}
          onOpponentModeChange={(om) => {
            setOpponentMode(om);
            netRef.current?.updateRoomConfig({ opponentMode: om });
          }}
          startRole={startRole}
          onStartRoleChange={(r) => {
            setStartRole(r);
            netRef.current?.updateRoomConfig({ role: r });
          }}
          arenaId={arenaId}
          onArenaChange={(id) => setArenaId(id)}
          weatherId={weatherId}
          onWeatherChange={(id) => setWeatherId(id)}
          friends={friends}
          friendError={friendError}
          onAddFriend={(id) => {
            setFriendError(null);
            netRef.current?.addFriend(id);
          }}
          onRemoveFriend={(id) => netRef.current?.removeFriend(id)}
          onInviteFriend={(id) => netRef.current?.sendInvite(id)}
          roomMembers={roomMembers}
          chatMessages={chatMessages}
          onSendChat={(channel, text) => netRef.current?.sendChat(channel, text)}
          voiceEnabled={settings.voiceEnabled}
          micActive={micActive}
          onToggleMic={toggleMic}
          onlineCount={onlineCount}
        />
      )}

      {/* FIXED BOTTOM-RIGHT MATCHMAKING BUTTON (strictly pinned, NEVER moves with menu!) */}
      {inLobby && (
        <button
          onClick={handleFindMatchClick}
          className={`fixed bottom-4 right-4 z-30 min-h-[58px] px-5 rounded-2xl border-2 font-display text-xl font-extrabold tracking-wide shadow-2xl active:scale-95 transition-transform flex items-center gap-2 whitespace-nowrap ${
            searching
              ? 'bg-amber-400 border-amber-200 text-slate-950'
              : opponentMode === 'bots'
                ? 'bg-emerald-500 hover:bg-emerald-400 border-emerald-200 text-slate-950'
                : 'bg-sky-500 hover:bg-sky-400 border-sky-200 text-slate-950'
          }`}
        >
          {searching ? (
            <>
              <Search className="w-5 h-5" />
              <span>Buscando...</span>
            </>
          ) : opponentMode === 'bots' ? (
            <>
              <Play className="w-5 h-5 fill-current" />
              <span>Jogar vs Robôs</span>
            </>
          ) : (
            <>
              <Search className="w-5 h-5" />
              <span>Procurar Partida</span>
            </>
          )}
        </button>
      )}

      {/* Active Match Mobile HUD */}
      {!inLobby && (
        <MatchHUD
          hud={hud}
          cameraMode={settings.cameraMode}
          voiceEnabled={settings.voiceEnabled}
          micActive={micActive}
          isFullscreen={isFullscreen}
          chatMessages={chatMessages}
          onCycleCamera={cycleCamera}
          onToggleFullscreen={toggleFullscreen}
          onOpenSettings={() => setSettingsOpen(true)}
          onToggleMic={toggleMic}
          onLeaveMatch={handleLeaveMatch}
          onSendChat={(channel, text) => netRef.current?.sendChat(channel, text)}
          onJoystickMove={(x, y) => engineRef.current?.setMoveJoystick(x, y)}
          onAimDelta={(dx, dy) => engineRef.current?.addAimDelta(dx, dy)}
          onFireChange={(held) => engineRef.current?.setFiring(held)}
          onJump={() => engineRef.current?.triggerJump()}
          onVolley={() => engineRef.current?.triggerVolley()}
        />
      )}

      {/* Live Incoming Friend Invite Notification */}
      <InviteBanner
        invite={pendingInvite}
        onRespond={(inviteId, accepted, side, role) => {
          netRef.current?.respondInvite(inviteId, accepted, side, role);
          setPendingInvite(null);
          if (accepted) showToast('Você entrou na sala do amigo!');
        }}
      />

      {/* Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChange={setSettings}
        liveFps={hud.currentFps}
        liveScale={hud.renderScale}
      />

      {/* End of Match & Knockout Tournament Bracket Modal */}
      <TournamentModal
        open={matchEndedOpen}
        isTournament={matchType === 'torneio'}
        winner={finalResult?.winner || null}
        blueScore={finalResult?.blueScore ?? hud.blueScore}
        redScore={finalResult?.redScore ?? hud.redScore}
        tournament={tournament}
        onNextRound={handleNextTournamentRound}
        onPlayAgain={handlePlayAgain}
        onBackToLobby={handleLeaveMatch}
      />

      {/* Subtle Toast Notification */}
      {toast && (
        <div className="fixed top-16 right-3 z-50 rounded-xl bg-[#0d1526]/95 border border-sky-400/60 px-3.5 py-2 text-xs font-semibold text-white shadow-xl max-w-[82vw]">
          {toast}
        </div>
      )}
    </div>
  );
}
