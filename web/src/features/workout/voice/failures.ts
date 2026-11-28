/**
 * Counts consecutive failures. `fail()` returns true once `limit` failures have
 * happened in a row (and keeps returning true); any `ok()` starts the count over.
 * Used to stop trusting a speech service that keeps failing.
 */
export class FailureCounter {
  private n = 0;
  constructor(private limit: number) {}

  fail(): boolean {
    this.n += 1;
    return this.n >= this.limit;
  }

  ok(): void {
    this.n = 0;
  }

  get tripped(): boolean {
    return this.n >= this.limit;
  }
}
