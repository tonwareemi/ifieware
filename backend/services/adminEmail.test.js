import test from "node:test";
import assert from "node:assert/strict";
import {
  applyTemplate,
  buildEmailDocument,
  buildEmailText,
  htmlToText,
  normalizeRecipients,
  sanitizeEmailHtml,
} from "./adminEmail.js";

test("sanitizeEmailHtml removes active content and event handlers", () => {
  const dirty =
    '<p onclick="alert(1)">Hello <script>alert("x")</script>' +
    '<a href="javascript:alert(1)">link</a></p>';
  const clean = sanitizeEmailHtml(dirty);
  assert.equal(clean.includes("<script"), false);
  assert.equal(clean.includes("onclick"), false);
  assert.equal(clean.includes("javascript:"), false);
  assert.equal(clean.includes("Hello"), true);
});

test("applyTemplate replaces name and email with optional HTML escaping", () => {
  const recipient = { name: "Ada <Admin>", email: "ada@example.com" };
  assert.equal(
    applyTemplate("Hi {{name}} ({{ email }})", recipient),
    "Hi Ada <Admin> (ada@example.com)"
  );
  assert.equal(
    applyTemplate("Hi {{name}}", recipient, { htmlEscape: true }),
    "Hi Ada &lt;Admin&gt;"
  );
});

test("htmlToText preserves readable line breaks and bullets", () => {
  const text = htmlToText("<p>Hello</p><ul><li>One</li><li>Two &amp; three</li></ul>");
  assert.equal(text, "Hello\n• One\n• Two & three");
});

test("normalizeRecipients validates, dedupes and fills missing names", () => {
  const recipients = normalizeRecipients([
    { email: "A@Example.com", name: "", role: "vendor" },
    { email: "a@example.com", name: "Ada", role: "client" },
    { email: "not-an-email", name: "Bad" },
  ]);
  assert.deepEqual(recipients, [
    { email: "A@Example.com", name: "Ada", role: "vendor" },
  ]);
});

test("buildEmailDocument wraps content in a branded shell", () => {
  const html = buildEmailDocument("<p>Hello</p>", { email: "ada@example.com" });
  assert.equal(html.includes("ifieware"), true);
  assert.equal(html.includes("<p>Hello</p>"), true);
  assert.equal(buildEmailText("<p>Hello</p>").includes("Sent by ifieware"), true);
});
