export interface MemoryDocument {
  id: string;
  scope: "user" | "memory";
  content: string;
  format: "text";
  editable: boolean;
  revision: string;
}

export interface RealtimeContext {
  character_name: string;
  character_id: string;
  assistant: string;
  documents: MemoryDocument[];
  recent_conversation: string;
}

export interface RealtimeConnection {
  url: string;
  accessToken: string;
  characterName: string;
  sessionId?: string;
}
