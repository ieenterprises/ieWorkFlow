export interface AgentChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  toolCalls?: any[];
  toolExecutions?: any[];
  isError?: boolean;
  retryPrompt?: string;
}

export interface AgentChatSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: AgentChatMessage[];
}

const SESSIONS_STORAGE_KEY_PREFIX = "ieworkflow_agent_chats_";
const ACTIVE_SESSION_ID_KEY_PREFIX = "ieworkflow_agent_active_session_";

function getStorageKey(businessId?: string): string {
  return `${SESSIONS_STORAGE_KEY_PREFIX}${businessId || "default"}`;
}

function getActiveSessionKey(businessId?: string): string {
  return `${ACTIVE_SESSION_ID_KEY_PREFIX}${businessId || "default"}`;
}

export function generateSessionTitle(messages: AgentChatMessage[]): string {
  const firstUserMsg = messages.find((m) => m.role === "user");
  if (!firstUserMsg) return "New Conversation";

  const raw = firstUserMsg.content
    .replace(/\[📎 Uploaded Document Reference:.*?\]/g, "")
    .replace(/\n+/g, " ")
    .trim();

  if (!raw) return "Document Attachment Thread";
  return raw.length > 38 ? `${raw.substring(0, 38)}...` : raw;
}

export function loadAllSessions(businessId?: string): AgentChatSession[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(getStorageKey(businessId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.sort((a, b) => b.updatedAt - a.updatedAt);
    }
    return [];
  } catch (err) {
    console.error("Failed to load chat sessions from localStorage:", err);
    return [];
  }
}

export function saveAllSessions(sessions: AgentChatSession[], businessId?: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(getStorageKey(businessId), JSON.stringify(sessions));
  } catch (err) {
    console.error("Failed to save chat sessions to localStorage:", err);
  }
}

export function getActiveSessionId(businessId?: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(getActiveSessionKey(businessId));
  } catch {
    return null;
  }
}

export function setActiveSessionId(sessionId: string, businessId?: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(getActiveSessionKey(businessId), sessionId);
  } catch (err) {
    console.error("Failed to save active session ID:", err);
  }
}

export function createNewSession(initialMessages?: AgentChatMessage[]): AgentChatSession {
  const now = Date.now();
  const messages = initialMessages || [
    {
      id: `welcome-${now}`,
      role: "assistant",
      content: `### Welcome to the AI Operations & Accounting Agent\n\nI am connected directly to your active business database and storage. Tell me what you'd like to do!`,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ];

  return {
    id: `agent-sess-${now}-${Math.random().toString(36).substring(2, 7)}`,
    title: generateSessionTitle(messages),
    createdAt: now,
    updatedAt: now,
    messages,
  };
}

export function formatSessionTime(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString([], { month: "short", day: "numeric" });
}
