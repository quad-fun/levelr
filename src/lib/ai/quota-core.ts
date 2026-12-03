import { AnalysisServiceError } from './errors';
export type Counter = { count: number; minute: number; minuteCount: number };
export type CounterStore = {
  read: (key: string) => Promise<{ value: Counter; version: string } | null>;
  write: (key: string, value: Counter, version: string | null) => Promise<boolean>;
};
export async function reserveCall(store: CounterStore, key: string, dailyLimit: number, minuteLimit: number, now = Date.now()) {
  const minute = Math.floor(now / 60000);
  for (let attempt = 0; attempt < 8; attempt++) {
    const previous = await store.read(key);
    const value = previous?.value ?? { count: 0, minute, minuteCount: 0 };
    if (value.count >= dailyLimit) throw new AnalysisServiceError('DAILY_LIMIT', 'Today’s AI limit has been reached. Your saved bids and exports remain available.', 429, Math.ceil((86400000 - now % 86400000) / 1000));
    const minuteCount = value.minute === minute ? value.minuteCount : 0;
    if (minuteCount >= minuteLimit) throw new AnalysisServiceError('RATE_LIMIT', 'Please wait a minute before starting another AI request.', 429, 60 - Math.floor(now / 1000) % 60);
    if (await store.write(key, { count: value.count + 1, minute, minuteCount: minuteCount + 1 }, previous?.version ?? null)) return;
  }
  throw new AnalysisServiceError('BUSY', 'The analysis service is busy. Please retry shortly.', 503, 5);
}
