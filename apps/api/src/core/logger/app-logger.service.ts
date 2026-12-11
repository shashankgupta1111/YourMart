import { Injectable, LoggerService } from '@nestjs/common';

@Injectable()
export class AppLogger implements LoggerService {
  log(message: unknown, ...optionalParams: unknown[]) {
    this.print('INFO', message, optionalParams);
  }

  error(message: unknown, ...optionalParams: unknown[]) {
    this.print('ERROR', message, optionalParams);
  }

  warn(message: unknown, ...optionalParams: unknown[]) {
    this.print('WARN', message, optionalParams);
  }

  debug?(message: unknown, ...optionalParams: unknown[]) {
    this.print('DEBUG', message, optionalParams);
  }

  verbose?(message: unknown, ...optionalParams: unknown[]) {
    this.print('VERBOSE', message, optionalParams);
  }

  private print(level: string, message: unknown, params: unknown[]) {
    const timestamp = new Date().toISOString();
    const payload = {
      timestamp,
      level,
      message: typeof message === 'string' ? message : JSON.stringify(message),
      context: params.length > 0 ? params[0] : undefined,
    };
    if (level === 'ERROR') {
      console.error(JSON.stringify(payload));
    } else {
      console.log(JSON.stringify(payload));
    }
  }
}
