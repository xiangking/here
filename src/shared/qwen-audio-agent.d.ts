declare module "qwen-audio-agent/gateway-application" {
  export function createGatewayApplication(options: Record<string, unknown>): {
    close(): Promise<void>;
    services: {
      conversationSync: { setRecordObserver(observer: (message: Record<string, unknown>, context: Record<string, unknown>) => void): void };
      conversationHistory: { append(message: Record<string, unknown>, context: Record<string, unknown>): void };
    };
  };
}

declare module "qwen-audio-agent/gateway-client-sdk" {
  export class GatewayClient {
    constructor(options: Record<string, unknown>);
    start(): this;
    stop(): void;
    send(event: Record<string, unknown>): boolean;
    readonly bufferedAmount: number;
    readonly ready: boolean;
  }
}

declare module "qwen-audio-agent/gateway-websocket-auth" {
  export function gatewayWebSocketProtocols(accessToken: string): string[];
}
