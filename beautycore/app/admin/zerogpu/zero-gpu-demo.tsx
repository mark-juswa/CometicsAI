'use client';

import Image from 'next/image';
import { useState } from 'react';

type DemoEvent = { state: 'waiting' | 'done' | 'error'; image?: string; message?: string };

export default function ZeroGpuDemo() {
  const [working, setWorking] = useState(false);
  const [image, setImage] = useState('');
  const [message, setMessage] = useState('');

  async function generate() {
    setWorking(true);
    setImage('');
    setMessage('Waiting for ZeroGPU. This can take a few minutes.');
    try {
      const response = await fetch('/api/admin/zerogpu', { method: 'POST', cache: 'no-store' });
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error || 'The demo is unavailable.');
      }
      if (!response.body) throw new Error('The demo response was interrupted.');
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) throw new Error('The demo ended before an image arrived.');
          buffer += value;
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            const event = JSON.parse(line) as DemoEvent;
            if (event.state === 'error') throw new Error(event.message || 'ZeroGPU could not generate an image.');
            if (event.state === 'done' && event.image?.startsWith('data:image/png;base64,')) {
              setImage(event.image);
              setMessage('Bob Hair result ready.');
              return;
            }
          }
        }
      } finally {
        void reader.cancel().catch(() => {});
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ZeroGPU could not generate an image.');
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => void generate()}
        disabled={working}
        className="rounded-lg bg-violet-800 px-5 py-3 font-medium text-white hover:bg-violet-700 disabled:opacity-60"
      >
        {working ? 'Generating…' : 'Generate Bob Hair'}
      </button>
      <p role="status">{message}</p>
      {image && <Image src={image} unoptimized width={512} height={512} className="rounded-xl" alt="Bob Hair result on the synthetic portrait" />}
    </div>
  );
}
