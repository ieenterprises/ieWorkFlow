export interface AgentLearnedKnowledge {
  id: string;
  category: "rule" | "preference" | "workflow" | "vendor_term" | "customer_rule" | "skill_upgrade";
  title: string;
  ruleOrKnowledge: string;
  importance: "High" | "Medium" | "Standard";
  createdAt: string;
  source: "user_instructed" | "autonomous_reflection";
}

const STORAGE_KEY = "ieworkflow_agent_learned_memory";

export const DEFAULT_AGENT_MEMORIES: AgentLearnedKnowledge[] = [
  {
    id: "mem-default-1",
    category: "workflow",
    title: "Interactive Job Order Interview",
    ruleOrKnowledge:
      "When a user asks to create a job order, proactively ask for missing date/deadline, work description, client name, and items. Offer a 'Skip' option so user can skip any unknown details, then create the order with whatever information was provided.",
    importance: "High",
    createdAt: new Date().toISOString(),
    source: "user_instructed",
  },
  {
    id: "mem-default-2",
    category: "preference",
    title: "Default Job Order Deadline",
    ruleOrKnowledge:
      "If the user skips the deadline or does not specify a completion date, default the deadline to exactly 7 days from today and status to 'In Progress'.",
    importance: "Medium",
    createdAt: new Date().toISOString(),
    source: "user_instructed",
  },
  {
    id: "mem-default-3",
    category: "rule",
    title: "Document Attachment Association",
    ruleOrKnowledge:
      "When users upload documents or receipts, associate and store them directly into the requestDocuments field of the target Request, Purchase Order, or Job Order.",
    importance: "High",
    createdAt: new Date().toISOString(),
    source: "user_instructed",
  },
  {
    id: "mem-default-4",
    category: "workflow",
    title: "Instant Invoice & Quotation PDF Delivery",
    ruleOrKnowledge:
      "When a user asks for an invoice, quotation, or document for a Job Order, immediately provide the downloadable PDF and summary with action buttons.",
    importance: "High",
    createdAt: new Date().toISOString(),
    source: "user_instructed",
  },
];

export function getAgentMemories(): AgentLearnedKnowledge[] {
  if (typeof window === "undefined") return DEFAULT_AGENT_MEMORIES;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_AGENT_MEMORIES));
      return DEFAULT_AGENT_MEMORIES;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_AGENT_MEMORIES;
  } catch {
    return DEFAULT_AGENT_MEMORIES;
  }
}

export function saveAgentMemory(
  memory: Omit<AgentLearnedKnowledge, "id" | "createdAt">
): AgentLearnedKnowledge {
  const current = getAgentMemories();
  const newRecord: AgentLearnedKnowledge = {
    ...memory,
    id: `mem-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    createdAt: new Date().toISOString(),
  };

  const updated = [newRecord, ...current];
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error("Failed to save memory to localStorage", e);
    }
  }
  return newRecord;
}

export function deleteAgentMemory(id: string): AgentLearnedKnowledge[] {
  const current = getAgentMemories();
  const updated = current.filter((m) => m.id !== id);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error("Failed to update localStorage", e);
    }
  }
  return updated;
}
