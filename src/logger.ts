/**
 * Structured logging utility for the transcription pipeline
 * Provides consistent log format with job context and timing
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogContext {
  jobId?: string;
  stage?: string;
  [key: string]: unknown;
}

/**
 * Create a structured log entry
 */
function formatLog(level: LogLevel, message: string, context?: LogContext): string {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...context,
  };
  return JSON.stringify(entry);
}

/**
 * Logger class with job context support
 */
export class Logger {
  private context: LogContext;

  constructor(context: LogContext = {}) {
    this.context = context;
  }

  /**
   * Create a child logger with additional context
   */
  child(additionalContext: LogContext): Logger {
    return new Logger({ ...this.context, ...additionalContext });
  }

  debug(message: string, data?: Record<string, unknown>): void {
    console.log(formatLog('debug', message, { ...this.context, ...data }));
  }

  info(message: string, data?: Record<string, unknown>): void {
    console.log(formatLog('info', message, { ...this.context, ...data }));
  }

  warn(message: string, data?: Record<string, unknown>): void {
    console.warn(formatLog('warn', message, { ...this.context, ...data }));
  }

  error(message: string, error?: unknown, data?: Record<string, unknown>): void {
    const errorData: Record<string, unknown> = { ...data };

    if (error instanceof Error) {
      errorData.errorName = error.name;
      errorData.errorMessage = error.message;
      errorData.errorStack = error.stack;
    } else if (error !== undefined) {
      errorData.errorRaw = String(error);
    }

    console.error(formatLog('error', message, { ...this.context, ...errorData }));
  }

  /**
   * Time an async operation and log its duration
   */
  async time<T>(operation: string, fn: () => Promise<T>): Promise<T> {
    const startTime = Date.now();
    this.debug(`Starting: ${operation}`);

    try {
      const result = await fn();
      const duration = Date.now() - startTime;
      this.info(`Completed: ${operation}`, { durationMs: duration });
      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      this.error(`Failed: ${operation}`, error, { durationMs: duration });
      throw error;
    }
  }
}

/**
 * Root logger instance
 */
export const logger = new Logger({ service: 'cf-containers-subs' });
