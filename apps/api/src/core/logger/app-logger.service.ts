import { Injectable, LoggerService } from '@nestjs/common';

@Injectable()
export class AppLogger implements LoggerService {
  log(message: any, ...optionalParams: any[]) {
    this.print('INFO', message, optionalParams);
  }

  error(message: any, ...optionalParams: any[]) {
    this.print('ERROR', message, optionalParams);
  }

  warn(message: any, ...optionalParams: any[]) {
    this.print('WARN', message, optionalParams);
  }

  debug?(message: any, ...optionalParams: any[]) {
    this.print('DEBUG', message, optionalParams);
  }

  verbose?(message: any, ...optionalParams: any[]) {
    this.print('VERBOSE', message, optionalParams);
  }

  private print(level: string, message: any, params: any[]) {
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
