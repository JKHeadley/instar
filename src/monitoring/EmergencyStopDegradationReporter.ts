import { DegradationReporter, type DegradationEvent } from './DegradationReporter.js';

type StopDegradation = Omit<DegradationEvent, 'timestamp' | 'reported' | 'alerted'>;

/** A telemetry failure cannot delay a stop or prevent its handler from completing. */
export const emergencyStopDegradationReporter = {
  report(event: StopDegradation, failure?: unknown): void {
    try {
      const error = failure instanceof Error ? failure as NodeJS.ErrnoException : undefined;
      const name = error?.name && /^[A-Za-z0-9_.-]{1,64}$/.test(error.name) ? error.name : undefined;
      const code = error?.code && /^[A-Z0-9_]{1,32}$/.test(error.code) ? error.code : undefined;
      const category = [name, code].filter(Boolean).join(', ');
      DegradationReporter.getInstance().report({
        ...event,
        reason: category ? `${event.reason} (${category})` : event.reason,
      });
    } catch {
      // @silent-fallback-ok: a failure in the reporting sink cannot safely be reported through that sink.
    }
  },
};
