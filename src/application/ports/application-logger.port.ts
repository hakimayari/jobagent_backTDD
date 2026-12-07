export interface ApplicationLoggerPort {
  log(message: string): void;
  error(message: string): void;
}
