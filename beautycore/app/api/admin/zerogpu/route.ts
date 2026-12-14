import { requireRole } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SITE = 'https://beautycore-demo.onrender.com';
const SPACE = 'https://cosmes-beautycore-zerogpu-preflight.hf.space';
const CALL_URL = SPACE + '/gradio_api/call/generate_hair';
const ADAPTER = '7e3991f8a4e502573d3e82e9ac34c89fdf3f0b66fb337abb026a5b4c9ad080ff';
const BASE = 'a3b4f4849157f664bdbc776fd7453c2783562f4d';
const MAX_PNG = 2 * 1024 * 1024;
const PNG_HEADER = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const PRIVATE = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
let running = false;

function sameOrigin(request: Request) {
  return request.headers.get('origin') === (
    process.env.NODE_ENV === 'development' ? new URL(request.url).origin : SITE
  );
}

async function readBytes(response: Response, max: number) {
  if (!response.body) throw new Error('Empty provider response');
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return Buffer.concat(parts, length);
      length += value.length;
      if (length > max) throw new Error('Provider response too large');
      parts.push(value);
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}

async function readSpaceResult(response: Response): Promise<unknown> {
  if (!response.ok || !response.body || !response.headers.get('content-type')?.startsWith('text/event-stream')) {
    throw new Error('Space result stream unavailable');
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw new Error('Space stream ended without a result');
      buffer += value;
      if (buffer.length > 64 * 1024) throw new Error('Space event too large');
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() ?? '';
      for (const event of events) {
        const lines = event.split(/\r?\n/);
        const name = lines.find((line) => line.startsWith('event:'))?.slice(6).trim();
        if (name === 'error') throw new Error('Space reported a generation error');
        if (name === 'complete') {
          return JSON.parse(lines.filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n'));
        }
      }
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}

async function generate(token: string, signal: AbortSignal) {
  const provider = { headers: { Authorization: 'Bearer ' + token }, signal, redirect: 'error' as const, cache: 'no-store' as const };
  const accepted = await fetch(CALL_URL, {
    ...provider,
    method: 'POST',
    headers: { ...provider.headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: [] }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(35_000)]),
  });
  if (!accepted.ok) throw new Error('Space rejected generation request');
  const { event_id: eventId } = JSON.parse((await readBytes(accepted, 4096)).toString('utf8'));
  if (typeof eventId !== 'string' || !/^[a-zA-Z0-9_-]{16,100}$/.test(eventId)) {
    throw new Error('Unexpected Space event ID');
  }
  const output = await readSpaceResult(await fetch(CALL_URL + '/' + eventId, provider));
  if (!Array.isArray(output) || output.length !== 2) throw new Error('Unexpected Space result');
  const [file, report] = output;
  if (
    report?.status !== 'HAIR_TEST_GENERATED' || report?.style !== 'bob_hair' ||
    report?.base_revision !== BASE || report?.adapter_sha256 !== ADAPTER ||
    report?.adapter_tensors_verified_at_startup !== 200 || typeof file?.path !== 'string' ||
    !/^\/tmp\/gradio\/[a-f0-9]{64}\/image\.png$/.test(file.path)
  ) throw new Error('Unexpected Hair result provenance or file');

  const response = await fetch(SPACE + '/gradio_api/file=' + file.path, provider);
  if (!response.ok) throw new Error('Space image unavailable');
  const png = await readBytes(response, MAX_PNG);
  if (png.length < 33 || !png.subarray(0, 8).equals(PNG_HEADER) ||
      png.toString('ascii', 12, 16) !== 'IHDR' || png.readUInt32BE(16) !== 512 ||
      png.readUInt32BE(20) !== 512) throw new Error('Invalid Hair PNG');
  return 'data:image/png;base64,' + png.toString('base64');
}

export async function POST(request: Request) {
  if (process.env.ZEROGPU_DEMO_ENABLED !== '1') {
    return Response.json({ error: 'Demo unavailable.' }, { status: 404, headers: PRIVATE });
  }
  if (!sameOrigin(request) || !await requireRole(['admin'])) {
    return Response.json({ error: 'Access denied.' }, { status: 403, headers: PRIVATE });
  }
  const token = process.env.HF_TOKEN?.trim();
  if (!token) return Response.json({ error: 'Demo unavailable.' }, { status: 503, headers: PRIVATE });
  if (running) return Response.json({ error: 'A demo request is already running.' }, { status: 409, headers: PRIVATE });
  running = true;
  const controller = new AbortController();
  const signal = AbortSignal.any([request.signal, controller.signal, AbortSignal.timeout(210_000)]);
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(output) {
      const write = (value: object) => {
        if (!controller.signal.aborted && !request.signal.aborted) {
          output.enqueue(encoder.encode(JSON.stringify(value) + '\n'));
        }
      };
      write({ state: 'waiting' });
      const keepAlive = setInterval(() => write({ state: 'waiting' }), 8_000);
      void generate(token, signal)
        .then((image) => write({ state: 'done', image }))
        .catch(() => write({ state: 'error', message: 'ZeroGPU did not return an image. The demo may be queued or out of quota.' }))
        .finally(() => {
          clearInterval(keepAlive);
          running = false;
          if (!controller.signal.aborted) output.close();
        });
    },
    cancel() {
      controller.abort();
    },
  });
  return new Response(stream, {
    headers: { ...PRIVATE, 'Content-Type': 'application/x-ndjson; charset=utf-8', 'X-Accel-Buffering': 'no' },
  });
}
