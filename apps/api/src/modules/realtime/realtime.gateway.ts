import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import * as crypto from 'crypto';
import type * as http from 'http';
import type { Duplex } from 'stream';
import { TokenService } from '../auth/token.service';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { RealtimeClient, RealtimeService } from './realtime.service';

const WS_MAGIC_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const REALTIME_PATHS = ['/realtime/socket.io', '/realtime'] as const;
const MAX_FRAME_BYTES = 1024 * 1024; // 1 MB
const HEARTBEAT_INTERVAL_MS = 25_000;

interface DecodedWsFrame {
  opcode: number;
  payload: Buffer;
  bytesConsumed: number;
}

interface ActiveSocketState {
  id: string;
  socket: Duplex;
  isEngineIo: boolean;
  authenticated: boolean;
  user: AuthenticatedUser | null;
  buffer: Buffer;
  client: RealtimeClient | null;
}

export function encodeWebSocketFrame(
  data: string | Buffer,
  opcode = 0x1,
): Buffer {
  const payload = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
  const len = payload.length;

  let header: Buffer;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }

  return Buffer.concat([header, payload]);
}

export function decodeWebSocketFrame(buffer: Buffer): DecodedWsFrame | null {
  if (buffer.length < 2) {
    return null;
  }

  const firstByte = buffer.readUInt8(0);
  const secondByte = buffer.readUInt8(1);
  const opcode = firstByte & 0x0f;
  const isMasked = (secondByte & 0x80) !== 0;
  let payloadLength = secondByte & 0x7f;
  let offset = 2;

  if (payloadLength === 126) {
    if (buffer.length < 4) return null;
    payloadLength = buffer.readUInt16BE(2);
    offset = 4;
  } else if (payloadLength === 127) {
    if (buffer.length < 10) return null;
    const bigLen = buffer.readBigUInt64BE(2);
    if (bigLen > BigInt(MAX_FRAME_BYTES)) {
      throw new Error('WebSocket frame exceeds maximum allowed size');
    }
    payloadLength = Number(bigLen);
    offset = 10;
  }

  if (payloadLength > MAX_FRAME_BYTES) {
    throw new Error('WebSocket frame exceeds maximum allowed size');
  }

  let maskKey: Buffer | null = null;
  if (isMasked) {
    if (buffer.length < offset + 4) return null;
    maskKey = buffer.subarray(offset, offset + 4);
    offset += 4;
  }

  if (buffer.length < offset + payloadLength) {
    return null;
  }

  const payload = Buffer.alloc(payloadLength);
  for (let i = 0; i < payloadLength; i += 1) {
    const rawByte = buffer.readUInt8(offset + i);
    payload[i] = maskKey ? rawByte ^ maskKey.readUInt8(i % 4) : rawByte;
  }

  return {
    opcode,
    payload,
    bytesConsumed: offset + payloadLength,
  };
}

@Injectable()
export class RealtimeGateway implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly activeSockets = new Map<string, ActiveSocketState>();
  private attachedServer: http.Server | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly realtimeService: RealtimeService,
    private readonly tokenService: TokenService,
    @Optional() private readonly httpAdapterHost?: HttpAdapterHost,
  ) {}

  onApplicationBootstrap(): void {
    const httpServer = this.httpAdapterHost?.httpAdapter?.getHttpServer?.() as
      | http.Server
      | undefined;
    if (httpServer && typeof httpServer.on === 'function') {
      this.attachToServer(httpServer);
    }
  }

  onModuleDestroy(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const state of this.activeSockets.values()) {
      this.cleanupSocket(state.id, 1001, 'Gateway shutdown');
    }
    this.activeSockets.clear();
  }

  attachToServer(server: http.Server): void {
    if (this.attachedServer === server) {
      return;
    }
    this.attachedServer = server;

    server.on('upgrade', (req: http.IncomingMessage, socket: Duplex, head: Buffer) => {
      const urlPath = this.extractPathname(req.url ?? '/');
      if (!this.isRealtimePath(urlPath)) {
        return;
      }
      this.handleUpgrade(req, socket, head);
    });

    if (process.env.NODE_ENV !== 'test' && !this.heartbeatTimer) {
      this.heartbeatTimer = setInterval(() => {
        for (const state of this.activeSockets.values()) {
          if (state.socket.writable) {
            if (state.isEngineIo) {
              state.socket.write(encodeWebSocketFrame('2', 0x1)); // EIO ping
            } else {
              state.socket.write(encodeWebSocketFrame(Buffer.alloc(0), 0x9)); // WS ping
            }
          }
        }
      }, HEARTBEAT_INTERVAL_MS);
      if (typeof this.heartbeatTimer.unref === 'function') {
        this.heartbeatTimer.unref();
      }
    }

    this.logger.log(
      'Realtime WebSocket / Socket.IO-compatible gateway attached on /realtime and /realtime/socket.io',
    );
  }

  private handleUpgrade(
    req: http.IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ): void {
    const wsKey = req.headers['sec-websocket-key'];
    const upgradeHeader = req.headers.upgrade?.toLowerCase();

    if (upgradeHeader !== 'websocket' || typeof wsKey !== 'string' || !wsKey.trim()) {
      this.rejectHttpUpgrade(socket, 400, 'Bad Request');
      return;
    }

    const parsedUrl = this.parseRequestUrl(req.url ?? '/');
    const isEngineIo =
      parsedUrl.pathname.startsWith('/realtime/socket.io') ||
      parsedUrl.searchParams.has('EIO');

    const token = this.extractBearerToken(req, parsedUrl);
    let authenticatedUser: AuthenticatedUser | null = null;

    if (token) {
      const verified = this.tokenService.verifyAccessToken(token);
      if (!verified) {
        this.rejectHttpUpgrade(socket, 401, 'Unauthorized');
        return;
      }
      authenticatedUser = verified;
    } else if (!isEngineIo) {
      // Plain WebSocket connections must authenticate at upgrade time
      this.rejectHttpUpgrade(socket, 401, 'Unauthorized');
      return;
    }

    const acceptKey = crypto
      .createHash('sha1')
      .update(`${wsKey.trim()}${WS_MAGIC_GUID}`)
      .digest('base64');

    const responseHeaders = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${acceptKey}`,
    ];

    const requestedProtocol = req.headers['sec-websocket-protocol'];
    if (typeof requestedProtocol === 'string' && requestedProtocol.trim().length > 0) {
      const firstProto = requestedProtocol.split(',')[0]?.trim();
      if (firstProto) {
        responseHeaders.push(`Sec-WebSocket-Protocol: ${firstProto}`);
      }
    }

    socket.write(`${responseHeaders.join('\r\n')}\r\n\r\n`);

    const clientId = crypto.randomUUID();
    const state: ActiveSocketState = {
      id: clientId,
      socket,
      isEngineIo,
      authenticated: false,
      user: null,
      buffer: head && head.length > 0 ? Buffer.from(head) : Buffer.alloc(0),
      client: null,
    };

    this.activeSockets.set(clientId, state);

    if (isEngineIo) {
      const openPacket = JSON.stringify({
        sid: clientId,
        upgrades: [],
        pingInterval: HEARTBEAT_INTERVAL_MS,
        pingTimeout: 20_000,
        maxPayload: MAX_FRAME_BYTES,
      });
      socket.write(encodeWebSocketFrame(`0${openPacket}`, 0x1));
    }

    if (authenticatedUser) {
      this.completeAuthentication(state, authenticatedUser);
    }

    socket.on('data', (chunk: Buffer) => {
      state.buffer = Buffer.concat([state.buffer, chunk]);
      void this.drainFrames(state);
    });

    socket.on('close', () => {
      this.cleanupSocket(clientId);
    });

    socket.on('error', (err: Error) => {
      this.logger.debug(`Realtime socket ${clientId} error: ${err.message}`);
      this.cleanupSocket(clientId);
    });

    if (state.buffer.length > 0) {
      void this.drainFrames(state);
    }
  }

  private completeAuthentication(
    state: ActiveSocketState,
    user: AuthenticatedUser,
  ): string[] {
    if (state.authenticated && state.client) {
      return Array.from(state.client.rooms);
    }

    const client: RealtimeClient = {
      id: state.id,
      user,
      rooms: new Set<string>(),
      send: (event: string, data: unknown) => {
        if (!state.socket.writable) {
          return;
        }
        const payload = state.isEngineIo
          ? `42/realtime,${JSON.stringify([event, data])}`
          : JSON.stringify({ event, data });
        state.socket.write(encodeWebSocketFrame(payload, 0x1));
      },
      close: (code = 1000, reason = '') => {
        this.sendCloseFrame(state.socket, code, reason);
        state.socket.end();
      },
    };

    state.authenticated = true;
    state.user = user;
    state.client = client;

    const autoRooms = this.realtimeService.registerClient(client);
    if (!state.isEngineIo) {
      client.send('connected', {
        clientId: state.id,
        userId: user.sub,
        role: user.role,
        rooms: autoRooms,
      });
    }
    return autoRooms;
  }

  private async drainFrames(state: ActiveSocketState): Promise<void> {
    try {
      while (state.buffer.length > 0) {
        const frame = decodeWebSocketFrame(state.buffer);
        if (!frame) {
          break;
        }
        state.buffer = state.buffer.subarray(frame.bytesConsumed);

        if (frame.opcode === 0x8) {
          // Close frame
          this.cleanupSocket(state.id, 1000, 'Client closed');
          return;
        }
        if (frame.opcode === 0x9) {
          // Ping -> Pong
          if (state.socket.writable) {
            state.socket.write(encodeWebSocketFrame(frame.payload, 0x0a));
          }
          continue;
        }
        if (frame.opcode === 0x0a) {
          // Pong
          continue;
        }
        if (frame.opcode === 0x1) {
          const text = frame.payload.toString('utf8');
          await this.handleTextMessage(state, text);
        }
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Closing realtime socket ${state.id}: ${message}`);
      this.cleanupSocket(state.id, 1002, 'Protocol error');
    }
  }

  private async handleTextMessage(
    state: ActiveSocketState,
    text: string,
  ): Promise<void> {
    if (state.isEngineIo) {
      await this.handleEngineIoMessage(state, text);
      return;
    }

    let parsed: { event?: string; data?: Record<string, unknown> };
    try {
      parsed = JSON.parse(text) as { event?: string; data?: Record<string, unknown> };
    } catch {
      state.client?.send('error', { code: 'INVALID_JSON' });
      return;
    }

    if (!parsed.event) {
      return;
    }
    await this.dispatchClientEvent(state, parsed.event, parsed.data ?? {});
  }

  private async handleEngineIoMessage(
    state: ActiveSocketState,
    text: string,
  ): Promise<void> {
    if (text === '2') {
      // Engine.IO ping -> pong
      if (state.socket.writable) {
        state.socket.write(encodeWebSocketFrame('3', 0x1));
      }
      return;
    }
    if (text === '3') {
      // Engine.IO pong
      return;
    }

    // Socket.IO CONNECT packet: "40/realtime,{"token":"..."}" or "40{"token":"..."}" or "40/realtime,"
    if (text.startsWith('40')) {
      let body = text.slice(2);
      if (body.startsWith('/realtime')) {
        body = body.slice('/realtime'.length);
        if (body.startsWith(',')) {
          body = body.slice(1);
        }
      }

      if (!state.authenticated) {
        let authToken: string | null = null;
        if (body.trim().startsWith('{')) {
          try {
            const authObj = JSON.parse(body) as { token?: unknown };
            if (typeof authObj.token === 'string') {
              authToken = authObj.token.replace(/^Bearer\s+/i, '').trim();
            }
          } catch {
            // ignore malformed auth payload
          }
        }

        if (!authToken) {
          state.socket.write(
            encodeWebSocketFrame(
              `44/realtime,${JSON.stringify({ message: 'UNAUTHORIZED' })}`,
              0x1,
            ),
          );
          this.cleanupSocket(state.id, 4001, 'Unauthorized');
          return;
        }

        const verified = this.tokenService.verifyAccessToken(authToken);
        if (!verified) {
          state.socket.write(
            encodeWebSocketFrame(
              `44/realtime,${JSON.stringify({ message: 'UNAUTHORIZED' })}`,
              0x1,
            ),
          );
          this.cleanupSocket(state.id, 4001, 'Unauthorized');
          return;
        }

        this.completeAuthentication(state, verified);
      }

      state.socket.write(
        encodeWebSocketFrame(
          `40/realtime,${JSON.stringify({ sid: state.id })}`,
          0x1,
        ),
      );
      return;
    }

    // Socket.IO EVENT packet: "42/realtime,["event", payload]" or "42["event", payload]"
    if (text.startsWith('42')) {
      if (!state.authenticated) {
        this.cleanupSocket(state.id, 4001, 'Unauthorized');
        return;
      }
      let body = text.slice(2);
      if (body.startsWith('/realtime,')) {
        body = body.slice('/realtime,'.length);
      }
      try {
        const tuple = JSON.parse(body) as unknown[];
        if (Array.isArray(tuple) && typeof tuple[0] === 'string') {
          const eventName = tuple[0];
          const eventData =
            typeof tuple[1] === 'object' && tuple[1] !== null
              ? (tuple[1] as Record<string, unknown>)
              : {};
          await this.dispatchClientEvent(state, eventName, eventData);
        }
      } catch {
        state.client?.send('error', { code: 'INVALID_PACKET' });
      }
    }
  }

  private async dispatchClientEvent(
    state: ActiveSocketState,
    event: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    if (!state.client) {
      return;
    }

    if (event === 'ping') {
      state.client.send('pong', { ts: Date.now() });
      return;
    }

    if (event === 'room:join' || event === 'join') {
      const room = typeof data.room === 'string' ? data.room : '';
      const result = await this.realtimeService.joinRoom(state.id, room);
      if (result.joined) {
        state.client.send('room:joined', { room: result.room });
      } else {
        state.client.send('room:error', {
          room,
          error: result.reason ?? 'FORBIDDEN',
        });
      }
      return;
    }

    if (event === 'room:leave' || event === 'leave') {
      const room = typeof data.room === 'string' ? data.room : '';
      const left = this.realtimeService.leaveRoom(state.id, room);
      state.client.send('room:left', { room, left });
    }
  }

  private cleanupSocket(clientId: string, code?: number, reason?: string): void {
    const state = this.activeSockets.get(clientId);
    if (!state) {
      return;
    }
    this.activeSockets.delete(clientId);
    this.realtimeService.unregisterClient(clientId);
    if (code !== undefined && state.socket.writable) {
      this.sendCloseFrame(state.socket, code, reason ?? '');
    }
    if (!state.socket.destroyed) {
      state.socket.destroy();
    }
  }

  private sendCloseFrame(socket: Duplex, code: number, reason: string): void {
    try {
      const reasonBuf = Buffer.from(reason, 'utf8');
      const payload = Buffer.alloc(2 + reasonBuf.length);
      payload.writeUInt16BE(code, 0);
      reasonBuf.copy(payload, 2);
      socket.write(encodeWebSocketFrame(payload, 0x8));
    } catch {
      // socket already closed
    }
  }

  private rejectHttpUpgrade(socket: Duplex, status: number, message: string): void {
    if (socket.writable) {
      socket.write(
        `HTTP/1.1 ${status} ${message}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
      );
    }
    socket.destroy();
  }

  private extractBearerToken(
    req: http.IncomingMessage,
    parsedUrl: URL,
  ): string | null {
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token.length > 0) {
        return token;
      }
    }

    const queryToken = parsedUrl.searchParams.get('token');
    if (queryToken && queryToken.trim().length > 0) {
      return queryToken.trim();
    }

    const cookieHeader = req.headers.cookie;
    if (typeof cookieHeader === 'string') {
      for (const pair of cookieHeader.split(';')) {
        const [rawKey, ...rest] = pair.split('=');
        if (rawKey?.trim() === 'ym_admin_access') {
          const val = decodeURIComponent(rest.join('=').trim());
          if (val.length > 0) {
            return val;
          }
        }
      }
    }

    return null;
  }

  private isRealtimePath(pathname: string): boolean {
    return REALTIME_PATHS.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );
  }

  private extractPathname(rawUrl: string): string {
    return this.parseRequestUrl(rawUrl).pathname;
  }

  private parseRequestUrl(rawUrl: string): URL {
    return new URL(rawUrl, 'http://localhost');
  }
}
