import { MarketVariance } from '@/types/analysis';
import { CSI_DIVISIONS } from './csi-analyzer';

export function analyzeMarketVariance(divisionCost: number, totalCost: number, divisionCode: string): MarketVariance {
  const percentage = (divisionCost / totalCost) * 100;
  const division = CSI_DIVISIONS[divisionCode as keyof typeof CSI_DIVISIONS];

  if (!division) {
    return {
      status: "WITHIN_GUIDELINE",
      message: `${percentage.toFixed(1)}% - No guideline available for this division`,
      severity: "low",
      recommendation: `Review division ${divisionCode} classification`
    };
  }

  const [minPct, maxPct] = division.typicalPercentage;

  if (percentage > maxPct) {
    const variance = percentage - maxPct;
    return {
      status: "ABOVE_GUIDELINE",
      message: `${percentage.toFixed(1)}% vs generic scope-share guideline ${minPct}-${maxPct}% (+${variance.toFixed(1)}% variance)`,
      severity: variance > 10 ? "high" : "medium",
      recommendation: `Review specifications - ${division.name} allocation is above a generic scope-share guideline; this does not establish a high unit price`
    };
  } else if (percentage < minPct) {
    const variance = minPct - percentage;
    return {
      status: "BELOW_GUIDELINE",
      message: `${percentage.toFixed(1)}% vs generic scope-share guideline ${minPct}-${maxPct}% (-${variance.toFixed(1)}% variance)`,
      severity: variance > 5 ? "medium" : "low",
      recommendation: `Verify scope completeness - ${division.name} may be missing work items`
    };
  } else {
    return {
      status: "WITHIN_GUIDELINE",
      message: `${percentage.toFixed(1)}% within a generic ${minPct}-${maxPct}% range`,
      severity: "low",
      recommendation: `${division.name} allocation falls within a generic scope-share guideline; competitiveness is not established`
    };
  }
}

export function calculateSimpleROI(projectValue: number): {
  monthlyFee: number;
  potentialSavings: number;
  paybackDays: number;
  roi: string;
} {
  const monthlyFee = 299;
  const potentialSavings = projectValue * 0.05; // Conservative 5% cost savings
  const paybackDays = Math.round((monthlyFee / potentialSavings) * 30);
  const annualROI = ((potentialSavings * 12 - monthlyFee * 12) / (monthlyFee * 12)) * 100;

  return {
    monthlyFee,
    potentialSavings,
    paybackDays: Math.max(paybackDays, 1),
    roi: annualROI > 1000 ? "1000%+" : `${Math.round(annualROI)}%`
  };
}
