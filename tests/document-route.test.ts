import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest, NextResponse } from 'next/server';
import { runDocumentAnalysis } from '../src/lib/document-route-core';
import type { ProcessedDocument } from '../src/lib/document-processor';

function fixture(content = 'temp/user_alice/upload.pdf') {
  const calls: string[] = [];
  const request = new NextRequest('https://levelr.app/api/claude', { method: 'POST', body: JSON.stringify({ processedDoc: { content, fileName: 'bid.pdf', fileType: 'pdf', isBase64: false, useBlobStorage: true } }) });
  const deps = {
    authorize: async () => 'user_alice' as string | NextResponse,
    read: async (doc: ProcessedDocument) => { calls.push('read'); return { ...doc, content: 'document-content', useBlobStorage: false }; },
    remove: async () => { calls.push('remove'); },
    isConfigured: () => true,
  };
  return { request, deps, calls };
}

test('unauthenticated requests are denied before reading or analyzing documents', async () => {
  const { request, deps, calls } = fixture();
  deps.authorize = async () => NextResponse.json({ error: 'Sign in' }, { status: 401 });
  const response = await runDocumentAnalysis(request, async () => { assert.fail('AI called without auth'); }, deps);
  assert.equal(response.status, 401);
  assert.deepEqual(calls, []);
});

test('cross-user paths and external URLs cannot be fetched or deleted', async () => {
  for (const content of ['temp/user_bob/upload.pdf', 'https://internal.example/secret']) {
    const { request, deps, calls } = fixture(content);
    const response = await runDocumentAnalysis(request, async () => { assert.fail('AI called'); }, deps);
    assert.equal(response.status, 403);
    assert.deepEqual(calls, []);
  }
});

test('successful analysis deletes its private upload and disables response caching', async () => {
  const { request, deps, calls } = fixture();
  const response = await runDocumentAnalysis(request, async doc => ({ contractor_name: doc.content }), deps);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { analysis: { contractor_name: 'document-content' } });
  assert.deepEqual(calls, ['read', 'remove']);
});

test('upstream analysis and file read failures still delete the owned upload', async () => {
  const a = fixture();
  const response = await runDocumentAnalysis(a.request, async () => { throw new Error('upstream error'); }, a.deps);
  assert.equal(response.status, 502);
  assert.deepEqual(a.calls, ['read', 'remove']);
  const b = fixture();
  b.deps.read = async () => { throw new Error('read error'); };
  assert.equal((await runDocumentAnalysis(b.request, async () => ({}), b.deps)).status, 502);
  assert.deepEqual(b.calls, ['remove']);
});

test('service configuration failure cleans up rather than orphaning uploads', async () => {
  const { request, deps, calls } = fixture();
  deps.isConfigured = () => false;
  const response = await runDocumentAnalysis(request, async () => { assert.fail('AI called'); }, deps);
  assert.equal(response.status, 503);
  assert.deepEqual(calls, ['read', 'remove']);
});
