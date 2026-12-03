// Synthetic export fixture. No customer data or provider requests.
import { mkdir } from 'node:fs/promises';
import { normalizeExtraction, reviewAnalysis } from '../src/lib/analysis/extraction';
import { applyServices } from '../src/lib/analysis/services';
import { buildReviewedWorkbook } from '../src/lib/analysis/reviewed-workbook';
const source = { quote: 'Optional: additional site inspections, add USD 2,500.00.', page: 1, sheet: null, cell: null };
const item = { description: 'Additional site inspections', amount: 2500, category_code: null, included_in_total: 'no', is_subtotal: false, source };
function make(name: string, total: number) {
  const result = normalizeExtraction({ contractor_name: name, project_name: 'Synthetic office fit-out', total_amount: total, currency: 'USD', total_source: { ...source, quote: `Base bid USD ${total}.00` }, line_items: [{ ...item, description: 'Base works', amount: total, included_in_total: 'yes', source: { ...source, quote: `Base works USD ${total}.00` } }, item, { ...item, description: 'Optional permit assistance', amount: null, source: { ...source, quote: 'Optional permit assistance: price to be confirmed.' } }], exclusions: [{ text: 'Weekend work', source: { ...source, quote: 'Weekend work excluded.' } }], assumptions: [], document_quality: 'professional_typed', uncertainties: [] }, 'construction', `${name.toLowerCase()}-synthetic.pdf`, 'synthetic-fixture');
  return applyServices(reviewAnalysis(result, name, total, 'Synthetic example. Checked base and incremental option prices; weekend work remains excluded.', 'USD'), { selectedOptions: [1], custom: [{ id: 'testing', description: 'Independent owner testing (user allowance)', amount: 800, selected: true }] });
}
const bids = [make('Atlas Construction', 40000), make('Beacon Builders', 37000)];
await mkdir('/private/tmp/levelr-sheet-review', { recursive: true });
for (const [name, rows] of [['analysis', bids.slice(0, 1)], ['comparison', bids]] as const) {
  const book = await buildReviewedWorkbook([...rows], 'Office fit-out (synthetic example)');
  await book.xlsx.writeFile(`/private/tmp/levelr-sheet-review/${name}.xlsx`);
  console.log(`Created ${name} workbook:`, rows.length, 'reviewed bid(s)');
}
