export {};
declare global {
  interface Window {
    Telegram?: { WebApp: {
      initData: string; ready(): void; expand(): void; close(): void;
      colorScheme?: 'light' | 'dark'; themeParams?: Record<string, string>;
      MainButton?: { show(): void; hide(): void; setText(text: string): void; onClick(fn: () => void): void };
    } };
  }
}
