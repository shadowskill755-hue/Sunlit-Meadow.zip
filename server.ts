import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';

interface PlayerNetState {
  id: string;
  name: string;
  shirtHex: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  speed: number;
  walkDist: number;
  airborne: boolean;
  inVehicle: boolean;
  vehicleX: number;
  vehicleZ: number;
  vehicleYaw: number;
  activeSlot: number;
  axeUpgraded: boolean;
  hasGuns: boolean;
  hasFlashlight: boolean;
  flashlightOn: boolean;
  adsAmt: number;
  chopSeq: number;
  fireSeq: number;
  lastFireSlot: number;
  emoteId: string;
  emoteSeq: number;
  hp: number;
  updatedAt: number;
}

interface BuiltPieceNet {
  id: string;
  kind: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  ownerId: string;
}

interface RoomState {
  id: string;
  players: Map<string, PlayerNetState>;
  sockets: Map<string, WebSocket>;
  builtPieces: Map<string, BuiltPieceNet>;
  felledTrees: Map<string, { treeKey: string; wx: number; wz: number }>;
  toggledDoors: Record<string, boolean>;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const rooms = new Map<string, RoomState>();

const SHIRT_PALETTE = [0x3b82f6, 0xe11d48, 0xd97706, 0x059669, 0x7c3aed, 0x0891b2];

function sanitizeRoomId(raw: unknown): string {
  const cleaned = String(raw || 'MEADOW-1')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 16);
  return cleaned || 'MEADOW-1';
}

function getOrCreateRoom(roomId: string): RoomState {
  let room = rooms.get(roomId);
  if (!room) {
    room = {
      id: roomId,
      players: new Map(),
      sockets: new Map(),
      builtPieces: new Map(),
      felledTrees: new Map(),
      toggledDoors: {},
    };
    rooms.set(roomId, room);
  }
  return room;
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: RoomState, excludeId: string | null, payload: unknown): void {
  const encoded = JSON.stringify(payload);
  for (const [pid, sock] of room.sockets.entries()) {
    if (excludeId && pid === excludeId) continue;
    if (sock.readyState === WebSocket.OPEN) {
      sock.send(encoded);
    }
  }
}

function sanitizePlayerState(id: string, raw: Record<string, unknown>, prev?: PlayerNetState): PlayerNetState {
  const num = (k: string, fallback: number): number => {
    const v = raw[k];
    return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  };
  return {
    id,
    name: String(raw.name || prev?.name || 'Explorer').slice(0, 18),
    shirtHex: typeof raw.shirtHex === 'number' ? raw.shirtHex : (prev?.shirtHex ?? SHIRT_PALETTE[0]),
    x: num('x', prev?.x ?? -10),
    y: num('y', prev?.y ?? 14),
    z: num('z', prev?.z ?? 4),
    yaw: num('yaw', prev?.yaw ?? 0),
    pitch: num('pitch', prev?.pitch ?? 0),
    speed: num('speed', 0),
    walkDist: num('walkDist', prev?.walkDist ?? 0),
    airborne: Boolean(raw.airborne),
    inVehicle: Boolean(raw.inVehicle),
    vehicleX: num('vehicleX', prev?.vehicleX ?? -8),
    vehicleZ: num('vehicleZ', prev?.vehicleZ ?? -8),
    vehicleYaw: num('vehicleYaw', prev?.vehicleYaw ?? 0),
    activeSlot: Math.max(1, Math.min(4, Math.round(num('activeSlot', prev?.activeSlot ?? 1)))),
    axeUpgraded: Boolean(raw.axeUpgraded),
    hasGuns: Boolean(raw.hasGuns),
    hasFlashlight: Boolean(raw.hasFlashlight),
    flashlightOn: Boolean(raw.flashlightOn),
    adsAmt: num('adsAmt', 0),
    chopSeq: Math.max(0, Math.round(num('chopSeq', prev?.chopSeq ?? 0))),
    fireSeq: Math.max(0, Math.round(num('fireSeq', prev?.fireSeq ?? 0))),
    lastFireSlot: Math.round(num('lastFireSlot', prev?.lastFireSlot ?? 2)),
    emoteId: String(raw.emoteId || 'none').slice(0, 16),
    emoteSeq: Math.max(0, Math.round(num('emoteSeq', prev?.emoteSeq ?? 0))),
    hp: Math.max(0, Math.min(100, Math.round(num('hp', prev?.hp ?? 100)))),
    updatedAt: Date.now(),
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    let playerCount = 0;
    for (const r of rooms.values()) playerCount += r.players.size;
    res.json({ ok: true, rooms: rooms.size, players: playerCount });
  });

  app.get('/api/rooms', (_req, res) => {
    const list: Array<{ id: string; players: number }> = [];
    for (const r of rooms.values()) {
      if (r.players.size > 0) list.push({ id: r.id, players: r.players.size });
    }
    res.json({ rooms: list });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    const clientId = crypto.randomUUID().slice(0, 8);
    let currentRoom: RoomState | null = null;
    const assignedColor = SHIRT_PALETTE[Math.floor(Math.random() * SHIRT_PALETTE.length)];

    ws.on('message', (data) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');
      if (type === 'join') {
        if (currentRoom) {
          currentRoom.players.delete(clientId);
          currentRoom.sockets.delete(clientId);
          broadcastRoom(currentRoom, clientId, { type: 'player:left', id: clientId });
        }
        const roomId = sanitizeRoomId(msg.roomId);
        const room = getOrCreateRoom(roomId);
        currentRoom = room;
        const initRaw = (typeof msg.state === 'object' && msg.state ? msg.state : {}) as Record<string, unknown>;
        const playerState = sanitizePlayerState(clientId, { ...initRaw, name: msg.name || initRaw.name, shirtHex: assignedColor });
        room.players.set(clientId, playerState);
        room.sockets.set(clientId, ws);

        sendJson(ws, {
          type: 'room:init',
          selfId: clientId,
          roomId: room.id,
          players: Array.from(room.players.values()),
          builtPieces: Array.from(room.builtPieces.values()),
          felledTrees: Array.from(room.felledTrees.values()),
          toggledDoors: room.toggledDoors,
        });

        broadcastRoom(room, clientId, {
          type: 'player:joined',
          player: playerState,
        });
        return;
      }

      if (!currentRoom) return;

      if (type === 'player:update') {
        const prev = currentRoom.players.get(clientId);
        const raw = (typeof msg.state === 'object' && msg.state ? msg.state : {}) as Record<string, unknown>;
        const next = sanitizePlayerState(clientId, raw, prev);
        next.shirtHex = prev?.shirtHex ?? assignedColor;
        currentRoom.players.set(clientId, next);
        broadcastRoom(currentRoom, clientId, { type: 'player:state', player: next });
      } else if (type === 'build:place') {
        const raw = (typeof msg.piece === 'object' && msg.piece ? msg.piece : null) as Record<string, unknown> | null;
        if (!raw || !raw.id || !raw.kind) return;
        const id = String(raw.id).slice(0, 40);
        if (currentRoom.builtPieces.has(id)) return;
        const piece: BuiltPieceNet = {
          id,
          kind: String(raw.kind).slice(0, 20),
          x: Number(raw.x) || 0,
          y: Number(raw.y) || 0,
          z: Number(raw.z) || 0,
          rotY: Number(raw.rotY) || 0,
          ownerId: clientId,
        };
        currentRoom.builtPieces.set(id, piece);
        broadcastRoom(currentRoom, clientId, { type: 'build:placed', piece });
      } else if (type === 'door:toggle') {
        const key = String(msg.key || '').slice(0, 64);
        if (!key) return;
        const open = Boolean(msg.open);
        currentRoom.toggledDoors[key] = open;
        broadcastRoom(currentRoom, clientId, { type: 'door:toggled', key, open });
      } else if (type === 'tree:fell') {
        const treeKey = String(msg.treeKey || '').slice(0, 64);
        if (!treeKey || currentRoom.felledTrees.has(treeKey)) return;
        const entry = {
          treeKey,
          wx: Number(msg.wx) || 0,
          wz: Number(msg.wz) || 0,
        };
        currentRoom.felledTrees.set(treeKey, entry);
        broadcastRoom(currentRoom, clientId, { type: 'tree:felled', ...entry });
      }
    });

    ws.on('close', () => {
      if (!currentRoom) return;
      currentRoom.players.delete(clientId);
      currentRoom.sockets.delete(clientId);
      broadcastRoom(currentRoom, clientId, { type: 'player:left', id: clientId });
      if (currentRoom.players.size === 0 && currentRoom.builtPieces.size === 0) {
        rooms.delete(currentRoom.id);
      }
      currentRoom = null;
    });
  });

  if (!IS_PROD) {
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
    console.log(`Sunlit Meadow server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
