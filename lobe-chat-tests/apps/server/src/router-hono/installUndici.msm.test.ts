// @vitest-environment node
import http from 'node:http';
import type { AddressInfo } from 'node:net';

import { getGlobalDispatcher } from 'undici';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * MSM: the server entry gives Node's own fetch a one-hour dispatcher. Node reads the undici
 * package's global dispatcher through a shared symbol, so this checks against a real server
 * that a request made with the untouched global fetch goes through that very dispatcher.
 */
const agentOptions = vi.hoisted(() => [] as unknown[]);

vi.mock('undici', async (importOriginal) => {
  const actual = await importOriginal<typeof import('undici')>();
  class Agent extends actual.Agent {
    constructor(options?: ConstructorParameters<typeof actual.Agent>[0]) {
      super(options);
      agentOptions.push(options);
    }
  }
  return { ...actual, Agent };
});

const nativeFetch = globalThis.fetch;
const received: Array<{ body: string; contentType?: string }> = [];
let server: http.Server;
let url: string;

beforeAll(async () => {
  await import('./installUndici');

  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      received.push({ body, contentType: req.headers['content-type'] });
      res.end('ok');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  delete (globalThis as { __LOBE_UNDICI__?: unknown }).__LOBE_UNDICI__;
});

describe('msm installUndici', () => {
  it('sends requests of the untouched global fetch through a one-hour dispatcher', async () => {
    expect(globalThis.fetch).toBe(nativeFetch);
    expect(agentOptions).toEqual([{ bodyTimeout: 3_600_000, headersTimeout: 3_600_000 }]);
    expect((globalThis as { __LOBE_UNDICI__?: unknown }).__LOBE_UNDICI__).toBe(true);

    const dispatch = vi.spyOn(getGlobalDispatcher(), 'dispatch');
    expect(await (await fetch(url)).text()).toBe('ok');
    expect(dispatch).toHaveBeenCalledOnce();
  });

  it('still uploads FormData as multipart', async () => {
    const form = new FormData();
    form.append('file', new Blob(['audio-bytes']), 'clip.mp3');

    await fetch(url, { body: form, method: 'POST' });

    const upload = received.at(-1)!;
    expect(upload.contentType).toMatch(/^multipart\/form-data; boundary=/);
    expect(upload.body).toContain('filename="clip.mp3"');
    expect(upload.body).toContain('audio-bytes');
  });
});
