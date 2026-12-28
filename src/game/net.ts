import { ChatMessage, FriendEntry, Loadout, PendingInvite, RoomState, TeamSide } from './types';

export interface NetCallbacks {
  onAuthReady: (data: {
    player: { id: string; name: string; loadout: Loadout };
    friends: FriendEntry[];
    room: RoomState;
    pendingInvites: PendingInvite[];
    onlineCount: number;
  }) => void;
  onFriendsUpdate: (friends: FriendEntry[]) => void;
  onFriendError: (message: string) => void;
  onFriendPresence: (friendId: string, name: string, online: boolean) => void;
  onRoomUpdate: (room: RoomState, notice?: string) => void;
  onInviteReceived: (invite: PendingInvite) => void;
  onInviteStatus: (ok: boolean, message: string) => void;
  onMatchmakingFound: (room: RoomState, filledWithBots: boolean) => void;
  onChatMessage: (msg: ChatMessage) => void;
  onRemoteShot: (shot: {
    px: number;
    py: number;
    pz: number;
    vx: number;
    vy: number;
    vz: number;
    radius: number;
    impulse: number;
    team: TeamSide;
  }) => void;
  onVoiceSignal: (fromId: string, fromName: string, signal: unknown) => void;
  onConnectionChange: (connected: boolean) => void;
}

export class GameNetClient {
  private ws: WebSocket | null = null;
  private cb: NetCallbacks;
  private playerId: string | null = null;
  private name = 'Jogador';
  private loadout: Loadout;
  private reconnectTimer: number | null = null;
  private disposed = false;

  constructor(initialPlayerId: string | null, name: string, loadout: Loadout, cb: NetCallbacks) {
    this.playerId = initialPlayerId;
    this.name = name;
    this.loadout = { ...loadout };
    this.cb = cb;
    this.connect();
  }

  private connect() {
    if (this.disposed) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.cb.onConnectionChange(true);
      this.send({
        type: 'auth:register',
        playerId: this.playerId,
        name: this.name,
        loadout: this.loadout,
      });
    };

    ws.onmessage = (ev) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      const type = String(msg.type || '');
      if (type === 'auth:ready') {
        const p = msg.player as { id: string; name: string; loadout: Loadout };
        this.playerId = p.id;
        this.cb.onAuthReady({
          player: p,
          friends: (msg.friends as FriendEntry[]) || [],
          room: msg.room as RoomState,
          pendingInvites: (msg.pendingInvites as PendingInvite[]) || [],
          onlineCount: Number(msg.onlineCount || 1),
        });
      } else if (type === 'friend:added') {
        this.cb.onFriendsUpdate((msg.friends as FriendEntry[]) || []);
      } else if (type === 'friend:list') {
        this.cb.onFriendsUpdate((msg.friends as FriendEntry[]) || []);
      } else if (type === 'friend:error') {
        this.cb.onFriendError(String(msg.message || 'Erro ao adicionar amigo.'));
      } else if (type === 'friend:presence') {
        this.cb.onFriendPresence(
          String(msg.friendId),
          String(msg.name),
          Boolean(msg.online),
        );
      } else if (type === 'room:update') {
        this.cb.onRoomUpdate(
          msg.room as RoomState,
          typeof msg.notice === 'string' ? msg.notice : undefined,
        );
      } else if (type === 'invite:received') {
        this.cb.onInviteReceived(msg.invite as PendingInvite);
      } else if (type === 'invite:status') {
        this.cb.onInviteStatus(Boolean(msg.ok), String(msg.message || ''));
      } else if (type === 'matchmaking:found') {
        this.cb.onMatchmakingFound(msg.room as RoomState, Boolean(msg.filledWithBots));
      } else if (type === 'chat:message') {
        this.cb.onChatMessage(msg.message as ChatMessage);
      } else if (type === 'match:shot') {
        this.cb.onRemoteShot(msg.shot as {
          px: number;
          py: number;
          pz: number;
          vx: number;
          vy: number;
          vz: number;
          radius: number;
          impulse: number;
          team: TeamSide;
        });
      } else if (type === 'voice:signal') {
        this.cb.onVoiceSignal(String(msg.fromId), String(msg.fromName), msg.signal);
      }
    };

    ws.onclose = () => {
      this.cb.onConnectionChange(false);
      if (!this.disposed) {
        this.reconnectTimer = window.setTimeout(() => this.connect(), 2500);
      }
    };

    ws.onerror = () => {
      // Handled by onclose
    };
  }

  public send(payload: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public updateProfile(name: string, loadout: Loadout) {
    this.name = name;
    this.loadout = { ...loadout };
    this.send({ type: 'profile:update', name, loadout });
  }

  public addFriend(targetId: string) {
    this.send({ type: 'friend:add', targetId });
  }

  public removeFriend(targetId: string) {
    this.send({ type: 'friend:remove', targetId });
  }

  public updateRoomConfig(cfg: {
    matchSize?: number;
    matchType?: 'amistoso' | 'torneio';
    opponentMode?: 'online' | 'bots';
    arenaId?: string;
    weatherId?: string;
    role?: 'gk' | 'field';
  }) {
    this.send({ type: 'room:config', ...cfg });
  }

  public sendInvite(toId: string) {
    this.send({ type: 'invite:send', toId });
  }

  public respondInvite(inviteId: string, accepted: boolean, side: 'ally' | 'enemy', role: 'gk' | 'field') {
    this.send({ type: 'invite:respond', inviteId, accepted, side, role });
  }

  public startMatchmaking(cfg: {
    matchSize: number;
    matchType: 'amistoso' | 'torneio';
    arenaId: string;
    weatherId: string;
    role: 'gk' | 'field';
  }) {
    this.send({ type: 'matchmaking:start', ...cfg });
  }

  public cancelMatchmaking() {
    this.send({ type: 'matchmaking:cancel' });
  }

  public sendChat(channel: 'team' | 'all', text: string) {
    this.send({ type: 'chat:send', channel, text });
  }

  public sendShot(shot: {
    px: number;
    py: number;
    pz: number;
    vx: number;
    vy: number;
    vz: number;
    radius: number;
    impulse: number;
    team: TeamSide;
  }) {
    this.send({ type: 'match:shot', shot });
  }

  public dispose() {
    this.disposed = true;
    if (this.reconnectTimer !== null) clearTimeout(this.reconnectTimer);
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
