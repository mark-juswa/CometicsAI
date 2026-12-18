import { createHash, randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { requireRole } from '@/lib/auth';
import { STYLES, type StudioStyle } from '@/lib/zerogpu-styles';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SPACE = 'https://cosmes-beautycore-zerogpu-studio.hf.space';
const SITE = 'https://beautycore-demo.onrender.com';
const MAX_PHOTO = 8 * 1024 * 1024;
const RELEASE = 'styles-20261106-01';
const REVISION = 'a3b4f4849157f664bdbc776fd7453c2783562f4d';
const ADAPTERS = {
  train001: '7e3991f8a4e502573d3e82e9ac34c89fdf3f0b66fb337abb026a5b4c9ad080ff',
  train002: '59d527217a68139bc2aaa4eedbfcd2d5789ef115f8ecb924410eea24a952939b',
  makeup: '991a1037cc892c1a62e1a731be577ed1aec2f331d9568b4586ff3829a4ee32c3',
  nails: '5bff16c67e0014c78a6d938813347685f914f8a608d76407b10f5b54b7a0eb1f',
};
const PRIVATE = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
type Job = {
  id: string; owner: string; state: 'waiting' | 'done' | 'error'; expires: number;
  image?: string; error?: string;
};
const jobs = new Map<string, Job>();
let active = false;

function json(data: object, status = 200) {
  return Response.json(data, { status, headers: PRIVATE });
}

function prune() {
  for (const [id, job] of jobs) {
    if (job.state !== 'waiting' && job.expires <= Date.now()) jobs.delete(id);
  }
}

function token() {
  return process.env.ZEROGPU_STUDIO_HF_TOKEN?.trim();
}

function originAllowed(request: Request) {
  return request.headers.get('origin') === (process.env.NODE_ENV === 'development' ? new URL(request.url).origin : SITE);
}

async function readBytes(response: Response, limit: number) {
  if (!response.ok || !response.body) throw new Error('Provider request failed');
  const reader = response.body.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, size);
      size += value.length;
      if (size > limit) throw new Error('Provider response exceeded its size limit');
      chunks.push(value);
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}

async function events(response: Response) {
  if (!response.ok || !response.body || !response.headers.get('content-type')?.startsWith('text/event-stream')) {
    throw new Error('Space is unavailable');
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw new Error('Space returned no result');
      buffer += value;
      if (buffer.length > 65536) throw new Error('Invalid result event');
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? '';
      for (const block of blocks) {
        const lines = block.split(/\r?\n/);
        const name = lines.find(line => line.startsWith('event:'))?.slice(6).trim();
        const data = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
        if (name === 'error') {
          if (/quota|GPU time|exceeded.*GPU/i.test(data)) throw new Error('Free GPU quota is exhausted. Please try again when it resets.');
          throw new Error('Generation failed. Check that the photo clearly shows one face or one hand and try again later.');
        }
        if (name === 'complete') return JSON.parse(data) as unknown;
      }
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
}

async function run(job: Job, photo: Buffer, style: StudioStyle, secret: string) {
  const signal = AbortSignal.timeout(480_000);
  const options = {
    headers: { Authorization: 'Bearer ' + secret }, signal, redirect: 'error' as const, cache: 'no-store' as const,
  };
  const form = new FormData();
  form.append('files', new Blob([new Uint8Array(photo)], { type: 'image/png' }), 'photo.png');
  const uploaded = await fetch(SPACE + '/gradio_api/upload', { ...options, method: 'POST', body: form });
  const paths: unknown = JSON.parse((await readBytes(uploaded, 8192)).toString('utf8'));
  if (!Array.isArray(paths) || paths.length !== 1 || typeof paths[0] !== 'string' ||
      !/^\/tmp\/gradio\/[a-f0-9]{64}\/photo\.png$/.test(paths[0])) throw new Error('Unexpected upload result');
  const endpoint = SPACE + '/gradio_api/call/' + (style.adapter ? 'generate_style' : 'render_nail_style');
  const accepted = await fetch(endpoint, {
    ...options, method: 'POST', headers: { ...options.headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: [{ path: paths[0], meta: { _type: 'gradio.FileData' } },
      style.adapter ? style.feature + '/' + style.id : style.id] }),
  });
  const { event_id: id } = JSON.parse((await readBytes(accepted, 4096)).toString('utf8'));
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{16,100}$/.test(id)) throw new Error('Unexpected event identifier');
  const output = await events(await fetch(endpoint + '/' + id, options));
  if (!Array.isArray(output) || output.length !== 2) throw new Error('Unexpected result');
  const [file, report] = output;
  if (report?.status !== 'completed' || report?.feature !== style.feature || report?.style_id !== style.id ||
      report?.release_id !== RELEASE || report?.base_model_revision !== REVISION ||
      typeof file?.path !== 'string' || !/^\/tmp\/gradio\/[a-f0-9]{64}\/image\.png$/.test(file.path) ||
      (style.adapter && (report?.adapter_id !== style.adapter || report?.adapter_sha256 !== ADAPTERS[style.adapter] ||
        !Number.isInteger(report?.adapter_tensors_verified_at_startup) || report.adapter_tensors_verified_at_startup <= 0))) {
    throw new Error('Unexpected result provenance');
  }
  const result = await fetch(SPACE + '/gradio_api/file=' + file.path, options);
  const png = await readBytes(result, 20 * 1024 * 1024);
  const image = sharp(png, { limitInputPixels: 4_194_304 });
  const metadata = await image.metadata();
  if (metadata.format !== 'png' || metadata.width !== report.width || metadata.height !== report.height ||
      (style.feature !== 'nails' && (metadata.width !== 512 || metadata.height !== 512))) throw new Error('Invalid result image');
  const rgb = await image.removeAlpha().toColourspace('srgb').raw().toBuffer();
  if (createHash('sha256').update(rgb).digest('hex') !== report.output_rgb_sha256) throw new Error('Result integrity failed');
  job.image = 'data:image/png;base64,' + png.toString('base64');
}

export async function GET(request: Request) {
  const session = await requireRole(['client']);
  if (!session) return json({ error: 'Access denied.' }, 403);
  prune();
  const id = new URL(request.url).searchParams.get('job');
  if (!id) return json({ available: Boolean(token()), busy: active });
  const job = jobs.get(id);
  if (!job || job.owner !== session.userId) return json({ error: 'This preview request expired. Please try again.' }, 404);
  return json({ id: job.id, state: job.state, image: job.image, error: job.error });
}

export async function POST(request: Request) {
  const session = await requireRole(['client']);
  if (!session || !originAllowed(request)) return json({ error: 'Access denied.' }, 403);
  const secret = token();
  if (!secret) return json({ error: 'ZeroGPU is being prepared. Please try again later.' }, 503);
  prune();
  if (active) return json({ error: 'ZeroGPU is working on another preview. Please try again shortly.' }, 409);
  const length = Number(request.headers.get('content-length'));
  if (length > MAX_PHOTO + 65536) return json({ error: 'Choose a JPG or PNG photo up to 8 MB.' }, 413);
  active = true;
  let photo: Buffer;
  let style: StudioStyle | undefined;
  try {
    const form = await request.formData();
    style = STYLES.find(item => form.get('style') === item.feature + '/' + item.id);
    const file = form.get('photo');
    if (!style || !(file instanceof File) || file.size < 1 || file.size > MAX_PHOTO) throw new Error('Invalid request');
    const input = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 16_777_216 });
    const metadata = await input.metadata();
    if (!['jpeg', 'png'].includes(metadata.format ?? '') || !metadata.width || !metadata.height ||
        metadata.width < 64 || metadata.height < 64 || metadata.width > 4096 || metadata.height > 4096) throw new Error('Invalid photo');
    photo = await input.rotate().resize({ width: 1536, height: 1536, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' }).png().toBuffer();
    if (photo.length > MAX_PHOTO) throw new Error('Photo too large');
  } catch {
    active = false;
    return json({ error: 'Choose a valid style and a JPG or PNG photo under 8 MB, from 64 to 4096 pixels.' }, 400);
  }
  if (jobs.size >= 8) {
    const first = jobs.keys().next().value;
    if (first) jobs.delete(first);
  }
  const job: Job = { id: randomUUID(), owner: session.userId, state: 'waiting', expires: Date.now() + 600_000 };
  jobs.set(job.id, job);
  void run(job, photo, style, secret).then(() => { job.state = 'done'; }).catch((error: unknown) => {
    job.state = 'error';
    job.error = error instanceof Error && /^(Free GPU quota|Generation failed\.)/.test(error.message)
      ? error.message : 'ZeroGPU could not complete your preview. It may be starting, busy, or out of daily quota. Try again later.';
  }).finally(() => {
    job.expires = Date.now() + 120_000;
    active = false;
  });
  return json({ id: job.id, state: job.state }, 202);
}
