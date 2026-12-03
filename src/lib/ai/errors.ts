export class AnalysisServiceError extends Error {
  constructor(public readonly code: string, message: string, public readonly status = 502, public readonly retryAfter?: number) {
    super(message); this.name = 'AnalysisServiceError';
  }
}
