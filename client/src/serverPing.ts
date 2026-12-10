import net from 'net';
import { Buffer } from 'buffer';

export interface ServerPingResult {
  online: boolean;
  latencyMs?: number;
  motd?: string;
  playersOnline?: number;
  playersMax?: number;
  version?: string;
}

function varIntBuffer(value: number): Buffer {
  const bytes: number[] = [];
  let v = value >>> 0;
  do {
    let temp = v & 0x7f;
    v >>>= 7;
    if (v !== 0) temp |= 0x80;
    bytes.push(temp);
  } while (v !== 0);
  return Buffer.from(bytes);
}

function concatPackets(...parts: Buffer[]): Buffer {
  const body = Buffer.concat(parts);
  return Buffer.concat([varIntBuffer(body.length), body]);
}

function readVarInt(buf: Buffer, offset: number): { value: number; size: number } {
  let numRead = 0;
  let result = 0;
  let read: number;
  do {
    if (offset + numRead >= buf.length) throw new Error('varint truncated');
    read = buf[offset + numRead];
    const value = read & 0x7f;
    result |= value << (7 * numRead);
    numRead++;
    if (numRead > 5) throw new Error('varint too big');
  } while ((read & 0x80) !== 0);
  return { value: result, size: numRead };
}

function writeString(str: string): Buffer {
  const data = Buffer.from(str, 'utf8');
  return Buffer.concat([varIntBuffer(data.length), data]);
}

function extractMotd(description: unknown): string {
  if (!description) return '';
  if (typeof description === 'string') return description.replace(/\n/g, ' ').trim();
  if (typeof description === 'object' && description !== null) {
    const d = description as { text?: string; extra?: unknown[] };
    let out = d.text || '';
    if (Array.isArray(d.extra)) {
      for (const part of d.extra) {
        out += extractMotd(part);
      }
    }
    return out.replace(/\u00a7./g, '').replace(/\n/g, ' ').trim();
  }
  return '';
}

/** Ping Minecraft Server List Ping (1.7+ status protocol). Fallback TCP si échec. */
export function pingMinecraftServer(
  host: string,
  port: number,
  timeoutMs = 4000
): Promise<ServerPingResult> {
  const trimmed = host.trim();
  if (!trimmed || !port || port < 1 || port > 65535) {
    return Promise.resolve({ online: false });
  }

  return new Promise((resolve) => {
    const start = Date.now();
    let settled = false;
    let buffer = Buffer.alloc(0);
    let latencyMs: number | undefined;

    const finish = (result: ServerPingResult) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(result);
    };

    const socket = net.connect({ host: trimmed, port });
    socket.setTimeout(timeoutMs);

    socket.once('connect', () => {
      // Handshake (packet 0) + Status request (packet 0)
      const handshake = concatPackets(
        varIntBuffer(0x00),
        varIntBuffer(47), // protocol — serveur renvoie quand même son status
        writeString(trimmed),
        (() => {
          const p = Buffer.alloc(2);
          p.writeUInt16BE(port, 0);
          return p;
        })(),
        varIntBuffer(1) // next state: status
      );
      const statusReq = concatPackets(varIntBuffer(0x00));
      socket.write(Buffer.concat([handshake, statusReq]));
    });

    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      try {
        if (latencyMs === undefined) latencyMs = Date.now() - start;
        let offset = 0;
        const length = readVarInt(buffer, offset);
        offset += length.size;
        if (buffer.length < offset + length.value) return;

        const packetId = readVarInt(buffer, offset);
        offset += packetId.size;
        if (packetId.value !== 0x00) {
          finish({ online: true, latencyMs });
          return;
        }

        const strLen = readVarInt(buffer, offset);
        offset += strLen.size;
        const json = buffer.subarray(offset, offset + strLen.value).toString('utf8');
        const data = JSON.parse(json) as {
          description?: unknown;
          players?: { online?: number; max?: number };
          version?: { name?: string };
        };

        finish({
          online: true,
          latencyMs,
          motd: extractMotd(data.description),
          playersOnline: data.players?.online,
          playersMax: data.players?.max,
          version: data.version?.name,
        });
      } catch {
        // Attendre plus de données ou timeout
      }
    });

    socket.once('timeout', () => {
      // Fallback: si connecté mais pas de status, considérer online basique
      finish(latencyMs !== undefined ? { online: true, latencyMs } : { online: false });
    });
    socket.once('error', () => finish({ online: false }));
  });
}
