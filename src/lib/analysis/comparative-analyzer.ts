import type { AnalysisResult } from '@/types/analysis';
import { getAnalysis } from '../storage';
import { compareReviewedBids } from './compare-bids';
// Comparisons use reviewed structured facts, never second-hand AI summaries.
export async function compareDetailedBids(bids: AnalysisResult[]) { return compareReviewedBids(bids); }
export async function getBidAnalysesForComparison(ids: string[]) {
  return ids.map(id => getAnalysis(id)?.result).filter((result): result is AnalysisResult => !!result);
}
