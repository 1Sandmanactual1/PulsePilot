const assert = require("node:assert/strict");
const test = require("node:test");
const { authErrorMessage, signupOutcome, signupConfirmationNotice } = require("../src/lib/auth-feedback.ts");

test("distinguishes an authenticated signup from an accepted request without a session", () => {
  assert.deepEqual(signupOutcome(true), { status: "signed-in" });
  assert.deepEqual(signupOutcome(false), { status: "confirmation-needed" });
  assert.match(signupConfirmationNotice, /If one arrives/);
  assert.doesNotMatch(signupConfirmationNotice, /email (was )?sent/i);
});

test("keeps provider message details private and gives limited actionable guidance", () => {
  const denial = signupOutcome(false, { code: "user_already_exists", message: "Internal data not for display" });
  assert.equal(denial.status, "error");
  assert.doesNotMatch(denial.message, /internal|already exists/i);
  assert.match(authErrorMessage("sign-in", { code: "email_not_confirmed" }), /Confirm your email/);
  assert.match(authErrorMessage("sign-in", { code: "invalid_credentials" }), /didn’t match/);
  assert.match(authErrorMessage("sign-up", { status: 429 }), /wait/i);
  assert.match(authErrorMessage("sign-up", { code: "weak_password" }), /stronger/);
});
