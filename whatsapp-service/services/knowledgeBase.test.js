import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getKnowledgeBaseInfo,
  parseKnowledgeSections,
  retrieveKnowledge,
} from "./knowledgeBase.js";
import {
  CARE_FALLBACK_REPLY,
  buildCareSystemPrompt,
} from "./whatsappAssistant.js";

test("loads the bundled ifieware Markdown knowledge base", () => {
  const info = getKnowledgeBaseInfo();
  assert.equal(info.loaded, true);
  assert.ok(info.sections >= 8);
});

test("parses Markdown headings into retrievable sections", () => {
  const sections = parseKnowledgeSections(
    "# Title\n\nIntro text\n\n## Refunds\n\n- Retry refund\n\n### Client steps\n\nClient info"
  );
  assert.deepEqual(
    sections.map((section) => section.heading),
    ["Refunds", "Refunds > Client steps"]
  );
  assert.match(sections[0].content, /Retry refund/);
});

test("retrieves relevant sections for a refund question", () => {
  const result = retrieveKnowledge("How do refunds work?");
  assert.ok(result.matched > 0);
  assert.ok(result.headings.includes("Cancellations and refunds"));
  assert.match(result.text, /retry refund/);
  assert.ok(result.sections.length <= 6);
});

test("retrieves verification details and replaces the frontend URL placeholder", () => {
  const result = retrieveKnowledge(
    "I paid but did not get my verification code"
  );
  assert.ok(result.headings.includes("Verification codes"));
  assert.match(result.text, /6-digit verification code/);
  assert.doesNotMatch(result.text, /\{\{FRONTEND_URL\}\}/);
});

test("fallback reply only tells the client the team has been notified", () => {
  assert.match(CARE_FALLBACK_REPLY, /notified our team/i);
  assert.doesNotMatch(
    CARE_FALLBACK_REPLY,
    /help guide|knowledge|markdown|instruction|docs/i
  );
});

test("system prompt includes retrieved knowledge passed by the assistant", () => {
  const result = retrieveKnowledge("How do refunds work?");
  const prompt = buildCareSystemPrompt(
    { client: null, appointments: [] },
    result.text
  );
  assert.match(prompt, /APP KNOWLEDGE/);
  assert.match(prompt, /Cancellations and refunds/);
  assert.match(prompt, /retry refund/);
});
