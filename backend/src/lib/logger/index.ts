import { ILogger, LogLevel, LogContext, LogEntry } from './logger.interface';
import { sanitizeContext, sanitizeString } from './sanitizer';

export * from './logger.interface';
export * from './sanitizer';

const LOG_LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 50,
};

export interface StructuredLoggerOptions {
  level?: LogLevel;
  minLevel?: LogLevel;
  bindings?: LogContext;
  defaultContext?: LogContext;
  captureLogs?: boolean;
  serviceName?: string;
  service?: string;
  environment?: string;
}

export class StructuredLogger implements ILogger {
  private level: LogLevel;
  private bindings: LogContext;
  private recordedLogs: LogEntry[] = [];
  private captureLogs: boolean;
  private service: string;
  private environment: string;

  constructor(options?: StructuredLoggerOptions) {
    const defaultLevel: LogLevel =
      (process.env.LOG_LEVEL as LogLevel) ||
      (process.env.NODE_ENV === 'test' ? 'info' : 'info');

    this.level = options?.minLevel || options?.level || defaultLevel;
    const initialBindings = options?.defaultContext || options?.bindings || {};
    this.bindings = sanitizeContext(initialBindings) as LogContext;
    this.captureLogs = options?.captureLogs ?? (process.env.NODE_ENV === 'test');
    this.service = options?.serviceName || options?.service || 'house-rental-api';
    this.environment = options?.environment || process.env.NODE_ENV || 'development';
  }

  public setLevel(level: LogLevel): void {
    this.level = level;
  }

  public getLevel(): LogLevel {
    return this.level;
  }

  public setCaptureLogs(capture: boolean): void {
    this.captureLogs = capture;
  }

  public setCapture(capture: boolean): void {
    this.captureLogs = capture;
  }

  public getRecordedLogs(): LogEntry[] {
    return [...this.recordedLogs];
  }

  public getCaptured(): LogEntry[] {
    return [...this.recordedLogs];
  }

  public clearRecordedLogs(): void {
    this.recordedLogs = [];
  }

  public clearCaptured(): void {
    this.recordedLogs = [];
  }

  private shouldLog(level: LogLevel): boolean {
    const currentPriority = LOG_LEVEL_PRIORITY[this.level] ?? LOG_LEVEL_PRIORITY.info;
    const targetPriority = LOG_LEVEL_PRIORITY[level] ?? LOG_LEVEL_PRIORITY.info;
    return targetPriority >= currentPriority && this.level !== 'silent';
  }

  private write(level: LogLevel, message: string, context?: LogContext): void {
    if (!this.shouldLog(level)) {
      return;
    }

    const sanitizedMsg = sanitizeString(message);
    const sanitizedCtx = context
      ? (sanitizeContext(context, 0, new WeakSet<object>(), this.environment) as LogContext)
      : {};

    // Standard LogEntry format
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message: sanitizedMsg,
      service: this.service,
      environment: this.environment,
      ...this.bindings,
      ...sanitizedCtx,
    };

    // If context has an error, ensure it conforms to { name, message, stack? }
    if (sanitizedCtx && sanitizedCtx.error) {
      if (typeof sanitizedCtx.error === 'object') {
        const isProd = this.environment === 'production' || process.env.NODE_ENV === 'production';
        const errObj = sanitizedCtx.error as Record<string, unknown>;
        entry.error = {
          name: String(errObj.name || 'Error'),
          message: String(errObj.message || ''),
          ...(isProd ? {} : { stack: errObj.stack ? String(errObj.stack) : undefined }),
        };
      }
    }

    if (this.captureLogs) {
      this.recordedLogs.push(entry);
    }

    const jsonLine = JSON.stringify(entry);

    if (level === 'error') {
      console.error(jsonLine);
    } else if (level === 'warn') {
      console.warn(jsonLine);
    } else {
      console.log(jsonLine);
    }
  }

  debug(message: string, context?: LogContext): void {
    this.write('debug', message, context);
  }

  info(message: string, context?: LogContext): void {
    this.write('info', message, context);
  }

  warn(message: string, context?: LogContext): void {
    this.write('warn', message, context);
  }

  error(message: string, context?: LogContext): void {
    this.write('error', message, context);
  }

  child(bindings: LogContext): ILogger {
    const mergedBindings: LogContext = {
      ...this.bindings,
      ...(sanitizeContext(bindings, 0, new WeakSet<object>(), this.environment) as LogContext),
    };

    const childLogger = new StructuredLogger({
      level: this.level,
      bindings: mergedBindings,
      captureLogs: this.captureLogs,
      serviceName: this.service,
      environment: this.environment,
    });

    // Share recorded logs reference with parent for unified test inspection
    childLogger.recordedLogs = this.recordedLogs;

    return childLogger;
  }
}

/**
 * Application-wide singleton structured logger.
 */
export const logger: StructuredLogger = new StructuredLogger();
