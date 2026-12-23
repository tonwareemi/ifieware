import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SERVICE_ROOT = fileURLToPath(new URL("..", import.meta.url));
const DEFAULT_KNOWLEDGE_PATH = path.join(
  SERVICE_ROOT,
  "knowledge",
  "ifieware.md"
);

const MAX_RETRIEVED_SECTIONS = 6;
const MAX_RETRIEVED_CHARS = 8500;

const STOP_WORDS = new Set([
  "a", "an", "the", "and", "or", "but", "if", "then", "than", "so", "too",
  "very", "just", "also", "only", "own", "same", "such", "no", "nor", "not",
  "is", "are", "am", "was", "were", "be", "been", "being", "do", "does",
  "did", "can", "could", "should", "would", "will", "shall", "may", "might",
  "must", "i", "me", "my", "mine", "we", "us", "our", "you", "your", "yours",
  "it", "its", "they", "them", "their", "he", "she", "his", "her", "this",
  "that", "these", "those", "of", "to", "in", "on", "for", "with", "at", "by",
  "from", "about", "as", "into", "like", "through", "after", "before",
  "between", "out", "up", "down", "off", "over", "under", "again", "once",
  "here", "there", "all", "any", "both", "each", "few", "more", "most",
  "other", "some", "how", "what", "when", "where", "why", "who", "which",
  "please", "hi", "hello", "hey", "thanks", "thank", "much", "many", "have",
  "has", "had", "get", "got", "make", "made", "use", "used", "using", "need",
  "want", "know", "tell", "explain", "help", "question", "questions",
]);

const TOKEN_ALIASES = {
  cancellation: "cancel",
  cancellations: "cancel",
  cancelled: "cancel",
  canceling: "cancel",
  cancelling: "cancel",
  refunds: "refund",
  refunded: "refund",
  refunding: "refund",
  payments: "payment",
  paying: "payment",
  paid: "payment",
  pay: "payment",
  bookings: "booking",
  booked: "booking",
  book: "booking",
  reminders: "reminder",
  reminded: "reminder",
  remind: "reminder",
  verification: "verify",
  verified: "verify",
  verifying: "verify",
  codes: "code",
  appointments: "appointment",
  passwords: "password",
  fees: "fee",
  prices: "price",
  pricing: "price",
  priced: "price",
  costs: "price",
  cost: "price",
  payouts: "payout",
  logins: "login",
  logged: "login",
  logging: "login",
  messaging: "whatsapp",
  messages: "message",
  notifying: "notification",
  notifications: "notification",
  alerts: "notification",
};

let cache = { path: "", mtimeMs: 0, markdown: "", sections: [] };

export function frontendUrl() {
  return (process.env.FRONTEND_URL || "http://localhost:5173").replace(
    /\/+$/,
    ""
  );
}

export function resolveKnowledgeFilePath() {
  const raw = String(process.env.WHATSAPP_KNOWLEDGE_FILE || "").trim();
  if (!raw) return DEFAULT_KNOWLEDGE_PATH;
  return path.isAbsolute(raw) ? raw : path.resolve(SERVICE_ROOT, raw);
}

export function tokenizeKnowledgeText(text) {
  const normalized = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!normalized) return [];
  const tokens = [];
  for (const rawToken of normalized.split(/\s+/)) {
    if (rawToken.length < 2 || STOP_WORDS.has(rawToken)) continue;
    let token = TOKEN_ALIASES[rawToken] || rawToken;
    if (!TOKEN_ALIASES[rawToken]) {
      if (token.length > 4 && token.endsWith("ies")) {
        token = `${token.slice(0, -3)}y`;
      } else if (
        token.length > 3 &&
        token.endsWith("s") &&
        !token.endsWith("ss")
      ) {
        token = token.slice(0, -1);
      }
      token = TOKEN_ALIASES[token] || token;
    }
    tokens.push(token);
  }
  return tokens;
}

function tokenCounts(text) {
  const counts = new Map();
  for (const token of tokenizeKnowledgeText(text)) {
    counts.set(token, (counts.get(token) || 0) + 1);
  }
  return counts;
}

export function parseKnowledgeSections(markdown) {
  const lines = String(markdown || "")
    .replace(/\r\n/g, "\n")
    .split("\n");
  const sections = [];
  let current = null;
  let parentHeading = "";
  const intro = [];

  const flush = () => {
    if (!current) return;
    const content = current.lines.join("\n").trim();
    if (content) {
      const heading =
        current.level === 3 && parentHeading
          ? `${parentHeading} > ${current.heading}`
          : current.heading;
      const bodyTokens = tokenizeKnowledgeText(content);
      const bodyFrequency = new Map();
      for (const token of bodyTokens) {
        bodyFrequency.set(token, (bodyFrequency.get(token) || 0) + 1);
      }
      sections.push({
        heading,
        content,
        text: `## ${heading}\n${content}`,
        headingTokens: [...new Set(tokenizeKnowledgeText(heading))],
        bodyFrequency,
      });
    }
    current = null;
  };

  for (const line of lines) {
    const h2 = line.match(/^##\s+(.+?)\s*#*\s*$/);
    const h3 = line.match(/^###\s+(.+?)\s*#*\s*$/);
    const h1 = line.match(/^#\s+(.+?)\s*#*\s*$/);
    if (h2) {
      flush();
      parentHeading = h2[1].trim();
      current = { heading: parentHeading, level: 2, lines: [] };
    } else if (h3) {
      flush();
      current = { heading: h3[1].trim(), level: 3, lines: [] };
    } else if (h1) {
      flush();
    } else if (current) {
      current.lines.push(line);
    } else if (line.trim()) {
      intro.push(line);
    }
  }
  flush();

  if (!sections.length && intro.length) {
    const content = intro.join("\n").trim();
    sections.push({
      heading: "Overview",
      content,
      text: `## Overview\n${content}`,
      headingTokens: ["overview"],
      bodyFrequency: tokenCounts(content),
    });
  }
  return sections;
}

export function loadKnowledgeBase() {
  const filePath = resolveKnowledgeFilePath();
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    throw new Error(`Knowledge base file not found: ${filePath}`);
  }
  if (cache.path !== filePath || cache.mtimeMs !== stat.mtimeMs) {
    const raw = fs.readFileSync(filePath, "utf8");
    const markdown = raw.replace(/\{\{FRONTEND_URL\}\}/g, frontendUrl());
    cache = {
      path: filePath,
      mtimeMs: stat.mtimeMs,
      markdown,
      sections: parseKnowledgeSections(markdown),
    };
  }
  return {
    filePath,
    markdown: cache.markdown,
    sections: cache.sections,
  };
}

export function getAllKnowledgeText() {
  try {
    return loadKnowledgeBase()
      .sections.map((section) => section.text)
      .join("\n\n");
  } catch (error) {
    console.warn("Could not load WhatsApp knowledge base:", error.message);
    return "";
  }
}

function scoreSection(section, currentCounts, historyCounts) {
  let score = 0;
  for (const [token, count] of currentCounts) {
    const weight = Math.min(count, 2);
    if (section.headingTokens.includes(token)) {
      score += 8 * weight;
    }
    const bodyCount = section.bodyFrequency.get(token) || 0;
    if (bodyCount > 0) {
      score += (2 + Math.min(bodyCount, 3)) * weight;
    }
  }
  for (const [token, count] of historyCounts) {
    const weight = Math.min(count, 2);
    if (section.headingTokens.includes(token)) {
      score += 2.5 * weight;
    } else if (section.bodyFrequency.get(token)) {
      score += 0.75 * weight;
    }
  }
  return score;
}

export function toPlainKnowledgeText(section) {
  return String(section?.content || "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Retrieves the most relevant Markdown sections for an incoming message. The
// current message carries most of the weight; recent conversation history
// helps resolve short follow-ups like "what about refunds?".
export function retrieveKnowledge(text, history = []) {
  let knowledgeBase;
  try {
    knowledgeBase = loadKnowledgeBase();
  } catch (error) {
    console.warn("WhatsApp knowledge base unavailable:", error.message);
    return {
      text: "",
      headings: [],
      sections: [],
      matched: 0,
      totalSections: 0,
      error: error.message,
    };
  }

  const { sections, filePath } = knowledgeBase;
  if (!sections.length) {
    return {
      text: "",
      headings: [],
      sections: [],
      matched: 0,
      totalSections: 0,
      filePath,
    };
  }

  const currentTokens = tokenizeKnowledgeText(text);
  const currentCounts = tokenCounts(text);
  const historyText = (history || [])
    .slice(-4)
    .map((entry) => entry?.text || "")
    .join(" ");
  const historyCounts = tokenCounts(historyText);

  const overview =
    sections.find((section) => /^overview$/i.test(section.heading)) ||
    sections[0];
  const selected = [];
  const seen = new Set();

  if (overview) {
    selected.push(overview);
    seen.add(overview.heading);
  }

  if (currentTokens.length) {
    const scored = sections
      .filter((section) => !seen.has(section.heading))
      .map((section) => ({
        section,
        score: scoreSection(section, currentCounts, historyCounts),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score);

    let totalChars = selected.reduce((sum, section) => sum + section.text.length, 0);
    for (const { section } of scored) {
      if (selected.length >= MAX_RETRIEVED_SECTIONS) break;
      if (totalChars + section.text.length > MAX_RETRIEVED_CHARS) {
        if (selected.length > 1) continue;
      }
      selected.push(section);
      seen.add(section.heading);
      totalChars += section.text.length;
    }
  }

  const publicSections = selected.map((section) => ({
    heading: section.heading,
    content: section.content,
    text: section.text,
  }));
  return {
    text: publicSections.map((section) => section.text).join("\n\n"),
    headings: publicSections.map((section) => section.heading),
    sections: publicSections,
    matched: Math.max(0, publicSections.length - (overview ? 1 : 0)),
    totalSections: sections.length,
    filePath,
  };
}

export function getKnowledgeBaseInfo() {
  try {
    const { filePath, sections } = loadKnowledgeBase();
    return {
      file: filePath,
      loaded: true,
      sections: sections.length,
    };
  } catch (error) {
    return {
      file: resolveKnowledgeFilePath(),
      loaded: false,
      sections: 0,
      error: error.message,
    };
  }
}
