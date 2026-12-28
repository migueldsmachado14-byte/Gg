import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'players.json');

interface Loadout {
  weaponId: string;
  skinId: string;
  outfitId: string;
  accessoryId: string;
  bootColor: string;
}

interface StoredPlayer {
  id: string; // Guaranteed globally unique, e.g. "ABG-482917"
  name: string;
  friends: string[]; // Unlimited list of friend IDs
  loadout: Loadout;
  createdAt: number;
  lastSeenAt: number;
}

interface StoreData {
  players: Record<string, StoredPlayer>;
}

interface ClientSession {
  ws: WebSocket;
  playerId: string;
  roomId: string;
  team: 'blue' | 'red';
  role: 'gk' | 'field';
  name: string;
  loadout: Loadout;
}

interface PendingInvite {
  id: string;
  fromId: string;
  fromName: string;
  toId: string;
  roomId: string;
  matchSize: number;
  matchType: 'amistoso' | 'torneio';
  arenaId: string;
  weatherId: string;
  createdAt: number;
}

interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  team: 'blue' | 'red';
  channel: 'team' | 'all';
  text: string;
  timestamp: number;
}

interface RoomState {
  id: string;
  hostId: string;
  matchSize: number;
  matchType: 'amistoso' | 'torneio';
  opponentMode: 'online' | 'bots';
  arenaId: string;
  weatherId: string;
  inMatch: boolean;
  members: Map<
    string,
    {
      id: string;
      name: string;
      team: 'blue' | 'red';
      role: 'gk' | 'field';
      loadout: Loadout;
    }
  >;
  chatHistory: ChatMessage[];
}

function loadStore(): StoreData {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.players === 'object') {
        return parsed as StoreData;
      }
    }
  } catch {
    // Fallback to fresh store
  }
  return { players: {} };
}

const store: StoreData = loadStore();

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
    } catch {
      // Ignore write failures in read-only env
    }
  }, 400);
}

/**
 * Generates a strictly unique player ID guaranteed not to collide with any
 * existing player in the persistent registry. Uses crypto randomness.
 */
function generateUniquePlayerId(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let attempts = 0;
  while (attempts < 1000) {
    attempts++;
    const bytes = crypto.randomBytes(6);
    let code = 'ABG-';
    for (let i = 0; i < 6; i++) {
      code += alphabet[bytes[i] % alphabet.length];
    }
    if (!store.players[code]) {
      return code;
    }
  }
  // Guaranteed fallback using timestamp + random hex
  let fallback = `ABG-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  while (store.players[fallback]) {
    fallback = `ABG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  }
  return fallback;
}

function normalizeId(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toUpperCase() : '';
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Jogador';
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 18);
  return cleaned.length > 0 ? cleaned : 'Jogador';
}

const DEFAULT_LOADOUT: Loadout = {
  weaponId: 'carabina',
  skinId: 'classica',
  outfitId: 'titular',
  accessoryId: 'nenhum',
  bootColor: '#f59e0b',
};

function sanitizeLoadout(raw: unknown): Loadout {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_LOADOUT };
  const l = raw as Record<string, unknown>;
  return {
    weaponId: typeof l.weaponId === 'string' ? l.weaponId.slice(0, 24) : DEFAULT_LOADOUT.weaponId,
    skinId: typeof l.skinId === 'string' ? l.skinId.slice(0, 24) : DEFAULT_LOADOUT.skinId,
    outfitId: typeof l.outfitId === 'string' ? l.outfitId.slice(0, 24) : DEFAULT_LOADOUT.outfitId,
    accessoryId: typeof l.accessoryId === 'string' ? l.accessoryId.slice(0, 24) : DEFAULT_LOADOUT.accessoryId,
    bootColor: typeof l.bootColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(l.bootColor)
      ? l.bootColor
      : DEFAULT_LOADOUT.bootColor,
  };
}

// Active WebSocket sessions keyed by unique playerId
const sessions = new Map<string, ClientSession>();
// Active rooms
const rooms = new Map<string, RoomState>();
// Pending invites by recipient playerId
const pendingInvites = new Map<string, PendingInvite[]>();

function isPlayerOnline(playerId: string): boolean {
  const s = sessions.get(playerId);
  return Boolean(s && s.ws.readyState === WebSocket.OPEN);
}

function sendJson(ws: WebSocket | undefined, payload: unknown) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // Ignore closed socket race
  }
}

function getFriendsPayload(playerId: string) {
  const player = store.players[playerId];
  if (!player) return [];
  return player.friends
    .map((fid) => {
      const f = store.players[fid];
      if (!f) return null;
      return {
        id: f.id,
        name: f.name,
        online: isPlayerOnline(f.id),
      };
    })
    .filter((item): item is { id: string; name: string; online: boolean } => item !== null);
}

function notifyFriendsPresence(playerId: string, online: boolean) {
  const player = store.players[playerId];
  if (!player) return;
  // Notify anyone who has this player in their friends list
  for (const [otherId, session] of sessions.entries()) {
    if (otherId === playerId) continue;
    const other = store.players[otherId];
    if (other && other.friends.includes(playerId)) {
      sendJson(session.ws, {
        type: 'friend:presence',
        friendId: playerId,
        name: player.name,
        online,
      });
    }
  }
}

function getOrCreateRoom(roomId: string, hostId: string): RoomState {
  let room = rooms.get(roomId);
  if (!room) {
    room = {
      id: roomId,
      hostId,
      matchSize: 2,
      matchType: 'amistoso',
      opponentMode: 'online',
      arenaId: 'maracana_solar',
      weatherId: 'dia',
      inMatch: false,
      members: new Map(),
      chatHistory: [],
    };
    rooms.set(roomId, room);
  }
  return room;
}

function serializeRoom(room: RoomState) {
  return {
    id: room.id,
    hostId: room.hostId,
    matchSize: room.matchSize,
    matchType: room.matchType,
    opponentMode: room.opponentMode,
    arenaId: room.arenaId,
    weatherId: room.weatherId,
    inMatch: room.inMatch,
    members: Array.from(room.members.values()).map((m) => ({
      id: m.id,
      name: m.name,
      team: m.team,
      role: m.role,
      loadout: m.loadout,
      online: isPlayerOnline(m.id),
    })),
  };
}

function broadcastRoom(room: RoomState, payload: unknown, excludeId?: string) {
  for (const memberId of room.members.keys()) {
    if (excludeId && memberId === excludeId) continue;
    const session = sessions.get(memberId);
    if (session) {
      sendJson(session.ws, payload);
    }
  }
}

// Matchmaking queue for online players
interface QueueEntry {
  playerId: string;
  matchSize: number;
  matchType: 'amistoso' | 'torneio';
  arenaId: string;
  weatherId: string;
  role: 'gk' | 'field';
  joinedAt: number;
}
const matchmakingQueue = new Map<string, QueueEntry>();

async function startServer() {
  const app = express();
  app.use(express.json());

  // Strict exact-ID lookup endpoint
  app.get('/api/player/:id', (req, res) => {
    const id = normalizeId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const player = store.players[id];
    if (!player) {
      res.status(404).json({ error: 'Nenhum jogador encontrado com este ID exato.' });
      return;
    }
    res.json({
      id: player.id,
      name: player.name,
      online: isPlayerOnline(player.id),
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      onlinePlayers: sessions.size,
      totalRegistered: Object.keys(store.players).length,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let currentSession: ClientSession | null = null;

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'auth:register') {
        const requestedId = normalizeId(msg.playerId);
        const name = sanitizeName(msg.name);
        const loadout = sanitizeLoadout(msg.loadout);

        // If client provides a valid existing ID, ONLY reuse it if no other
        // live session is actively using it (prevents duplicate IDs!).
        let player: StoredPlayer | undefined = requestedId ? store.players[requestedId] : undefined;
        let finalId = requestedId;

        if (!player) {
          finalId = generateUniquePlayerId();
          player = {
            id: finalId,
            name,
            friends: [],
            loadout,
            createdAt: Date.now(),
            lastSeenAt: Date.now(),
          };
          store.players[finalId] = player;
          scheduleSave();
        } else if (sessions.has(player.id) && sessions.get(player.id)!.ws !== ws) {
          // Another active tab/player is already using this exact ID; issue a brand new unique ID!
          finalId = generateUniquePlayerId();
          player = {
            id: finalId,
            name,
            friends: [],
            loadout,
            createdAt: Date.now(),
            lastSeenAt: Date.now(),
          };
          store.players[finalId] = player;
          scheduleSave();
        } else {
          player.name = name;
          player.loadout = loadout;
          player.lastSeenAt = Date.now();
          scheduleSave();
        }

        const roomId = `room-${player.id}`;
        const room = getOrCreateRoom(roomId, player.id);
        room.members.set(player.id, {
          id: player.id,
          name: player.name,
          team: 'blue',
          role: 'field',
          loadout: player.loadout,
        });

        currentSession = {
          ws,
          playerId: player.id,
          roomId,
          team: 'blue',
          role: 'field',
          name: player.name,
          loadout: player.loadout,
        };
        sessions.set(player.id, currentSession);

        sendJson(ws, {
          type: 'auth:ready',
          player: {
            id: player.id,
            name: player.name,
            loadout: player.loadout,
          },
          friends: getFriendsPayload(player.id),
          room: serializeRoom(room),
          pendingInvites: pendingInvites.get(player.id) || [],
          onlineCount: sessions.size,
        });

        notifyFriendsPresence(player.id, true);
        return;
      }

      if (!currentSession) return;
      const myId = currentSession.playerId;
      const me = store.players[myId];
      if (!me) return;

      if (type === 'profile:update') {
        if (typeof msg.name === 'string') {
          me.name = sanitizeName(msg.name);
          currentSession.name = me.name;
        }
        if (msg.loadout) {
          me.loadout = sanitizeLoadout(msg.loadout);
          currentSession.loadout = me.loadout;
        }
        me.lastSeenAt = Date.now();
        scheduleSave();

        const room = rooms.get(currentSession.roomId);
        if (room && room.members.has(myId)) {
          const m = room.members.get(myId)!;
          m.name = me.name;
          m.loadout = me.loadout;
          broadcastRoom(room, { type: 'room:update', room: serializeRoom(room) });
        }
        notifyFriendsPresence(myId, true);
        return;
      }

      // STRICT exact-match friend lookup by unique player ID
      if (type === 'friend:add') {
        const targetId = normalizeId(msg.targetId);
        if (!targetId || !/^ABG-[A-Z0-9]{4,10}$/.test(targetId)) {
          sendJson(ws, {
            type: 'friend:error',
            message: 'Formato de ID inválido. Use o ID exato (ex: ABG-X7K2P9).',
          });
          return;
        }
        if (targetId === myId) {
          sendJson(ws, {
            type: 'friend:error',
            message: 'Você não pode adicionar o seu próprio ID.',
          });
          return;
        }
        const target = store.players[targetId];
        if (!target) {
          sendJson(ws, {
            type: 'friend:error',
            message: `Nenhum jogador encontrado com o ID exato ${targetId}.`,
          });
          return;
        }
        if (!me.friends.includes(target.id)) {
          me.friends.push(target.id);
        }
        if (!target.friends.includes(me.id)) {
          target.friends.push(me.id);
        }
        scheduleSave();

        sendJson(ws, {
          type: 'friend:added',
          friend: {
            id: target.id,
            name: target.name,
            online: isPlayerOnline(target.id),
          },
          friends: getFriendsPayload(myId),
        });

        const targetSession = sessions.get(target.id);
        if (targetSession) {
          sendJson(targetSession.ws, {
            type: 'friend:added',
            friend: {
              id: me.id,
              name: me.name,
              online: true,
            },
            friends: getFriendsPayload(target.id),
          });
        }
        return;
      }

      if (type === 'friend:remove') {
        const targetId = normalizeId(msg.targetId);
        me.friends = me.friends.filter((id) => id !== targetId);
        scheduleSave();
        sendJson(ws, {
          type: 'friend:list',
          friends: getFriendsPayload(myId),
        });
        return;
      }

      if (type === 'room:config') {
        const room = rooms.get(currentSession.roomId);
        if (!room) return;
        if (typeof msg.matchSize === 'number' && [2, 3, 4, 5].includes(msg.matchSize)) {
          room.matchSize = msg.matchSize;
        }
        if (msg.matchType === 'amistoso' || msg.matchType === 'torneio') {
          room.matchType = msg.matchType;
        }
        if (msg.opponentMode === 'online' || msg.opponentMode === 'bots') {
          room.opponentMode = msg.opponentMode;
        }
        if (typeof msg.arenaId === 'string') {
          room.arenaId = msg.arenaId.slice(0, 32);
        }
        if (typeof msg.weatherId === 'string') {
          room.weatherId = msg.weatherId.slice(0, 20);
        }
        if (msg.role === 'gk' || msg.role === 'field') {
          currentSession.role = msg.role;
          const m = room.members.get(myId);
          if (m) m.role = msg.role;
        }
        broadcastRoom(room, { type: 'room:update', room: serializeRoom(room) });
        return;
      }

      if (type === 'invite:send') {
        const toId = normalizeId(msg.toId);
        if (!toId || toId === myId) return;
        const target = store.players[toId];
        if (!target) {
          sendJson(ws, {
            type: 'invite:status',
            ok: false,
            message: 'Amigo não encontrado.',
          });
          return;
        }
        const room = rooms.get(currentSession.roomId);
        if (!room) return;

        const invite: PendingInvite = {
          id: `inv-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          fromId: myId,
          fromName: me.name,
          toId,
          roomId: room.id,
          matchSize: room.matchSize,
          matchType: room.matchType,
          arenaId: room.arenaId,
          weatherId: room.weatherId,
          createdAt: Date.now(),
        };

        const list = pendingInvites.get(toId) || [];
        list.unshift(invite);
        pendingInvites.set(toId, list.slice(0, 10));

        const targetSession = sessions.get(toId);
        if (targetSession) {
          sendJson(targetSession.ws, {
            type: 'invite:received',
            invite,
          });
        }
        sendJson(ws, {
          type: 'invite:status',
          ok: true,
          message: isPlayerOnline(toId)
            ? `Convite enviado para ${target.name}!`
            : `${target.name} está offline. O convite ficará salvo quando entrar.`,
        });
        return;
      }

      if (type === 'invite:respond') {
        const inviteId = String(msg.inviteId || '');
        const accepted = Boolean(msg.accepted);
        const side: 'ally' | 'enemy' = msg.side === 'enemy' ? 'enemy' : 'ally';
        const role: 'gk' | 'field' = msg.role === 'gk' ? 'gk' : 'field';

        const list = pendingInvites.get(myId) || [];
        const invite = list.find((i) => i.id === inviteId);
        pendingInvites.set(
          myId,
          list.filter((i) => i.id !== inviteId),
        );

        if (!invite) return;

        const inviterSession = sessions.get(invite.fromId);
        if (!accepted) {
          if (inviterSession) {
            sendJson(inviterSession.ws, {
              type: 'invite:status',
              ok: false,
              message: `${me.name} recusou o convite.`,
            });
          }
          return;
        }

        // Leave previous room
        const prevRoom = rooms.get(currentSession.roomId);
        if (prevRoom && prevRoom.id !== invite.roomId) {
          prevRoom.members.delete(myId);
          broadcastRoom(prevRoom, { type: 'room:update', room: serializeRoom(prevRoom) });
        }

        const targetRoom = getOrCreateRoom(invite.roomId, invite.fromId);
        const hostMember = targetRoom.members.get(invite.fromId);
        const hostTeam: 'blue' | 'red' = hostMember ? hostMember.team : 'blue';
        const chosenTeam: 'blue' | 'red' =
          side === 'ally' ? hostTeam : hostTeam === 'blue' ? 'red' : 'blue';

        targetRoom.members.set(myId, {
          id: myId,
          name: me.name,
          team: chosenTeam,
          role,
          loadout: me.loadout,
        });
        currentSession.roomId = targetRoom.id;
        currentSession.team = chosenTeam;
        currentSession.role = role;

        broadcastRoom(targetRoom, {
          type: 'room:update',
          room: serializeRoom(targetRoom),
          notice: `${me.name} entrou (${side === 'ally' ? 'seu time' : 'adversário'} · ${role === 'gk' ? 'Goleiro' : 'Linha'}).`,
        });
        return;
      }

      if (type === 'matchmaking:start') {
        const matchSize = [2, 3, 4, 5].includes(Number(msg.matchSize)) ? Number(msg.matchSize) : 2;
        const matchType = msg.matchType === 'torneio' ? 'torneio' : 'amistoso';
        const arenaId = typeof msg.arenaId === 'string' ? msg.arenaId : 'maracana_solar';
        const weatherId = typeof msg.weatherId === 'string' ? msg.weatherId : 'dia';
        const role: 'gk' | 'field' = msg.role === 'gk' ? 'gk' : 'field';

        // Check if another online player is waiting for the same matchSize & matchType
        let matchedEntry: QueueEntry | null = null;
        for (const [qid, entry] of matchmakingQueue.entries()) {
          if (qid === myId) continue;
          if (!isPlayerOnline(qid)) {
            matchmakingQueue.delete(qid);
            continue;
          }
          if (entry.matchSize === matchSize && entry.matchType === matchType) {
            matchedEntry = entry;
            matchmakingQueue.delete(qid);
            break;
          }
        }

        if (matchedEntry) {
          const otherSession = sessions.get(matchedEntry.playerId);
          if (otherSession) {
            const newRoomId = `match-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
            const newRoom = getOrCreateRoom(newRoomId, matchedEntry.playerId);
            newRoom.matchSize = matchSize;
            newRoom.matchType = matchType;
            newRoom.opponentMode = 'online';
            newRoom.arenaId = matchedEntry.arenaId;
            newRoom.weatherId = matchedEntry.weatherId;
            newRoom.inMatch = true;

            newRoom.members.set(matchedEntry.playerId, {
              id: matchedEntry.playerId,
              name: otherSession.name,
              team: 'blue',
              role: matchedEntry.role,
              loadout: otherSession.loadout,
            });
            newRoom.members.set(myId, {
              id: myId,
              name: me.name,
              team: 'red',
              role,
              loadout: me.loadout,
            });

            otherSession.roomId = newRoomId;
            otherSession.team = 'blue';
            otherSession.role = matchedEntry.role;
            currentSession.roomId = newRoomId;
            currentSession.team = 'red';
            currentSession.role = role;

            broadcastRoom(newRoom, {
              type: 'matchmaking:found',
              room: serializeRoom(newRoom),
              filledWithBots: true,
            });
            return;
          }
        }

        matchmakingQueue.set(myId, {
          playerId: myId,
          matchSize,
          matchType,
          arenaId,
          weatherId,
          role,
          joinedAt: Date.now(),
        });
        sendJson(ws, {
          type: 'matchmaking:queued',
          onlinePlayers: sessions.size,
        });
        return;
      }

      if (type === 'matchmaking:cancel') {
        matchmakingQueue.delete(myId);
        return;
      }

      if (type === 'match:state') {
        const room = rooms.get(currentSession.roomId);
        if (!room) return;
        broadcastRoom(
          room,
          {
            type: 'match:state',
            fromId: myId,
            fromName: me.name,
            team: currentSession.team,
            state: msg.state,
          },
          myId,
        );
        return;
      }

      if (type === 'match:shot') {
        const room = rooms.get(currentSession.roomId);
        if (!room) return;
        broadcastRoom(
          room,
          {
            type: 'match:shot',
            fromId: myId,
            shot: msg.shot,
          },
          myId,
        );
        return;
      }

      if (type === 'chat:send') {
        const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 180) : '';
        if (!text) return;
        const channel: 'team' | 'all' = msg.channel === 'team' ? 'team' : 'all';
        const room = rooms.get(currentSession.roomId);
        if (!room) return;

        const chatMsg: ChatMessage = {
          id: `msg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          senderId: myId,
          senderName: me.name,
          team: currentSession.team,
          channel,
          text,
          timestamp: Date.now(),
        };
        room.chatHistory.push(chatMsg);
        if (room.chatHistory.length > 60) room.chatHistory.shift();

        for (const [memberId, member] of room.members.entries()) {
          if (channel === 'team' && member.team !== currentSession.team) continue;
          const s = sessions.get(memberId);
          if (s) {
            sendJson(s.ws, { type: 'chat:message', message: chatMsg });
          }
        }
        return;
      }

      // Real WebRTC voice signaling over WebSocket
      if (type === 'voice:signal') {
        const targetId = normalizeId(msg.targetId);
        const targetSession = sessions.get(targetId);
        if (targetSession) {
          sendJson(targetSession.ws, {
            type: 'voice:signal',
            fromId: myId,
            fromName: me.name,
            signal: msg.signal,
          });
        }
        return;
      }

      if (type === 'voice:speaking') {
        const room = rooms.get(currentSession.roomId);
        if (!room) return;
        broadcastRoom(
          room,
          {
            type: 'voice:speaking',
            playerId: myId,
            speaking: Boolean(msg.speaking),
          },
          myId,
        );
        return;
      }
    });

    ws.on('close', () => {
      if (!currentSession) return;
      const pid = currentSession.playerId;
      matchmakingQueue.delete(pid);
      if (sessions.get(pid)?.ws === ws) {
        sessions.delete(pid);
        const p = store.players[pid];
        if (p) {
          p.lastSeenAt = Date.now();
          scheduleSave();
        }
        const room = rooms.get(currentSession.roomId);
        if (room) {
          room.members.delete(pid);
          if (room.members.size === 0) {
            rooms.delete(room.id);
          } else {
            broadcastRoom(room, { type: 'room:update', room: serializeRoom(room) });
          }
        }
        notifyFriendsPresence(pid, false);
      }
    });
  });

  // Mount Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Atire a bola ao gol server listening on http://localhost:${PORT}`);
  });
}

startServer();
