// Opt-in live evaluation. Synthetic fixtures only; creates and removes a
// development Clerk user. Consumes three metered Claude analysis requests.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { sampleProposals } from '../src/lib/sample-proposals';
import { spreadsheetToText } from '../src/lib/document-processor';
import type { ProcessedDocument } from '../src/lib/document-processor';
import type { AnalysisResult } from '../src/types/analysis';
import { sourceMatches } from '../src/lib/analysis/extraction';
const require = createRequire(process.cwd() + '/package.json');
const { createClerkClient } = require('@clerk/backend');
const { jsPDF } = require('jspdf');
const XLSX = require('xlsx');
const base = process.env.EVAL_BASE_URL ?? 'http://127.0.0.1:3200';
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base)) throw new Error('Evaluation targets localhost only.');
if (!process.env.CLERK_SECRET_KEY?.startsWith('sk_test_')) throw new Error('Development Clerk keys are required.');
const model = process.env.CLAUDE_MODEL || 'claude-sonnet-4-6';
const modelsResponse = await fetch('https://api.anthropic.com/v1/models?limit=100', { headers: { 'x-api-key': process.env.CLAUDE_API_KEY!, 'anthropic-version': '2023-06-01' } });
if (!modelsResponse.ok) throw new Error(`Could not verify model availability (${modelsResponse.status}).`);
const models = await modelsResponse.json();
assert.ok(models.data.some((entry: { id: string }) => entry.id === model), 'Configured model was not found in the accessible model list.');
console.log('Verified configured model availability:', model);
const text = sampleProposals[0].text + '\nOptional additional site inspections: add USD 2,500.00, excluded from total.\nDeduct alternate: omit interior painting, credit USD 1,000.00 from total if selected.\nOptional permit assistance: not priced.\nReplacement alternate bid: USD 45,000.00 total instead of base bid (increment not stated).\n';
const pdf = new jsPDF(); pdf.setFontSize(11); pdf.text(text.split('\n'), 15, 20);
const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(text.trim().split('\n').map(line => [line])), 'Bid');
const spreadsheet = new Uint8Array(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }));
const fixtures: ProcessedDocument[] = [
  { fileName: 'evaluation.txt', fileType: 'text', content: text, isBase64: false },
  { fileName: 'evaluation.pdf', fileType: 'pdf', content: `data:application/pdf;base64,${Buffer.from(pdf.output('arraybuffer')).toString('base64')}`, isBase64: true },
  { fileName: 'evaluation.xlsx', fileType: 'excel', content: spreadsheetToText(spreadsheet), isBase64: false },
];
const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
const user = await clerk.users.createUser({ emailAddress: [`levelr-eval-${randomUUID()}+clerk_test@example.com`], skipPasswordRequirement: true, privateMetadata: { levelrDisposableTest: true } });
const results: unknown[] = [];
try {
  const session = await clerk.sessions.createSession({ userId: user.id });
  for (const fixture of fixtures) {
    const { jwt } = await clerk.sessions.getToken(session.id);
    const start = Date.now();
    const response = await fetch(base + '/api/claude', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` }, body: JSON.stringify({ processedDoc: fixture }), signal: AbortSignal.timeout(145000) });
    if (!response.ok) { const body = await response.json(); throw new Error(`${fixture.fileType}: ${response.status} ${body.code ?? ''} ${body.error ?? ''}`); }
    const analysis: AnalysisResult = (await response.json()).analysis;
    assert.equal(analysis.trust?.status, 'needs_review');
    assert.equal(analysis.total_amount, 40000); assert.equal(analysis.trust!.extraction.currency, 'USD');
    assert.match(analysis.contractor_name, /Atlas/i);
    const extracted = analysis.trust!.extraction;
    assert.deepEqual(extracted.line_items.filter(item => !item.is_subtotal && item.included_in_total === 'yes').map(item => item.amount).sort((a,b) => (a ?? 0)-(b ?? 0)), [10000,12000,18000]);
    const options = extracted.line_items.filter(item => item.included_in_total === 'no');
    assert.ok(options.some(item => item.amount === 2500 && /inspection/i.test(item.description)));
    assert.ok(options.some(item => item.amount === -1000));
    assert.ok(options.some(item => item.amount === null && /permit/i.test(item.description)));
    assert.ok(options.some(item => item.amount === null && /replacement|alternate/i.test(item.description)));
    assert.equal(analysis.trust!.difference, 0);
    assert.ok(extracted.exclusions.some(item => /exterior/i.test(item.text)));
    const sources = [...extracted.review_flags.map(flag=>flag.source), ...extracted.line_items.map(item => item.source), ...extracted.exclusions.map(item => item.source), extracted.total_source!];
    assert.ok(sources.every(source => source && sourceMatches(source, text)), 'A quote did not match the human-authored fixture.');
    if (fixture.fileType === 'pdf') assert.ok(sources.every(source => source.page === 1), 'PDF page references must match page 1.');
    if (fixture.fileType === 'excel') assert.ok(sources.every(source => source.sheet === 'Bid' && /^A\d+$/.test(source.cell ?? '')), 'Spreadsheet evidence must reference actual sheet/cells.');
    const result = { format: fixture.fileType, passed: true, totalExact: true, pricedItemsExact: true, exclusionsFound: true, sourceQuotesMatched: sources.length, reviewFlags: extracted.review_flags.length, locationsChecked: fixture.fileType !== 'text', durationMs: Date.now()-start };
    results.push(result); console.log(JSON.stringify(result));
  }
  await writeFile('/private/tmp/levelr-options-evaluation-report.json', JSON.stringify({ evaluatedAt: new Date().toISOString(), model, corpus: 'Three synthetic optional-service fixtures: additions, credits, unpriced services and replacement totals in text, PDF and Excel. Not a customer-document benchmark.', results }, null, 2));
} finally { await clerk.users.deleteUser(user.id); console.log('Removed disposable evaluation user and sessions.'); }
