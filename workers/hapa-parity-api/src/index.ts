import type { Server } from 'node:http';

import { createParityApiServer } from './server.js';

export type ParityApiInstance = {
  server: Server;
  url: string;
  close: () => Promise<void>;
};

export function createServer(): Server {
  return createParityApiServer();
}

export async function startServer(params?: { host?: string; port?: number }): Promise<ParityApiInstance> {
  const host = params?.host ?? '127.0.0.1';
  const port = params?.port ?? 0;

  const server = createParityApiServer();

  await new Promise<void>((resolve) => {
    server.listen(port, host, () => resolve());
  });

  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : port;

  const url = `http://${host}:${actualPort}`;

  const close = async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err?: Error) => {
        if (err) reject(err);
        else resolve();
      });
    });
  };

  return { server, url, close };
}
