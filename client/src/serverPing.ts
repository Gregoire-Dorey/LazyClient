import net from 'net';

export interface ServerPingResult {
  online: boolean;
  latencyMs?: number;
}

/** Vérifie si un port TCP répond (socket réseau, timeout court). */
export function pingMinecraftServer(
  host: string,
  port: number,
  timeoutMs = 3000
): Promise<ServerPingResult> {
  const trimmed = host.trim();
  if (!trimmed || !port || port < 1 || port > 65535) {
    return Promise.resolve({ online: false });
  }

  return new Promise((resolve) => {
    const start = Date.now();
    let settled = false;
    const finish = (online: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({
        online,
        latencyMs: online ? Date.now() - start : undefined,
      });
    };

    const socket = net.connect({ host: trimmed, port });
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}
