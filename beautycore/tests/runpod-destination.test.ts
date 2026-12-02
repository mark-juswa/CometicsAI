import test from 'node:test';
import assert from 'node:assert/strict';
import { validBaseUrl } from '../lib/ai/adapter-core';

test('remote AI destinations retain Kaggle and accept only the Runpod facade port', () => {
  for (const endpoint of ['https://existing-kaggle.trycloudflare.com',
    'https://2bc6xt8epi2vua-8800.proxy.runpod.net']) {
    assert.equal(validBaseUrl(endpoint, true)?.origin, endpoint);
    assert.equal(validBaseUrl(endpoint, false), null);
  }
});

test('Runpod URL policy refuses other services and ambiguous destinations', () => {
  for (const endpoint of [
    'http://2bc6xt8epi2vua-8800.proxy.runpod.net',
    'https://2bc6xt8epi2vua-8888.proxy.runpod.net',
    'https://2bc6xt8epi2vua-8765.proxy.runpod.net',
    'https://abc-8800.proxy.runpod.net',
    'https://pod-with-dashes-8800.proxy.runpod.net',
    'https://2bc6xt8epi2vua-8800.proxy.runpod.net.evil.example',
    'https://2bc6xt8epi2vua-8800.proxy.runpod.net:9999',
    'https://2bc6xt8epi2vua-8800.proxy.runpod.net:443',
    'https://existing-kaggle.trycloudflare.com:443',
    'https://user:password@2bc6xt8epi2vua-8800.proxy.runpod.net',
    'https://2bc6xt8epi2vua-8800.proxy.runpod.net/path',
    'https://2bc6xt8epi2vua-8800.proxy.runpod.net?query=yes',
    'https://2bc6xt8epi2vua-8800.proxy.runpod.net#fragment',
  ]) assert.equal(validBaseUrl(endpoint, true), null, endpoint);
});
