import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(
  process.cwd(),
  fs.existsSync(path.resolve(process.cwd(), 'firestore.rules'))
    ? 'firestore.rules'
    : 'DRAFT_firestore.rules'
);

const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('security rules enforce default-deny catch-all, rules_version 2, and all v4.2 blueprint collections', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

  assert.match(rules, /rules_version\s*=\s*'2'/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);

  for (const collectionPath of Object.keys(blueprint.firestore)) {
    const cleanMatch = collectionPath.replace(/^\//, '');
    assert.ok(
      rules.includes(`match /${cleanMatch}`),
      `Missing match block for blueprint collection: ${collectionPath}`
    );
  }
});

test('security rules isolate sensitive PII subcollection, block blanket list reads, and enforce email_verified', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');

  // No blanket signed-in list reads
  assert.doesNotMatch(rules, /allow\s+(read|list):\s*if\s+isSignedIn\(\)\s*;/);
  // Email verified enforced for bootstrap admin and writes
  assert.match(rules, /request\.auth\.token\.email_verified\s*==\s*true/);
  // Users collection and private PII subcollection strictly block listing
  assert.match(rules, /match \/users\/\{userId\}[\s\S]*?allow list:\s*if false;/);
  assert.match(
    rules,
    /match \/members\/\{memberId\}\/private\/\{docId\}[\s\S]*?allow list:\s*if false;/
  );
  // Sensitive PII fields must NOT appear in public Member allowed keys
  const memberFnMatch = rules.match(/function isValidMember\(data, memberId\)[\s\S]*?^\s{4}\}/m);
  assert.ok(memberFnMatch, 'isValidMember function missing');
  assert.doesNotMatch(memberFnMatch[0], /'(phone|cccd|detailedAddress|internalNotes)'/);
  // Terminal state lock on editRequests
  assert.match(rules, /existing\(\)\.status\s*==\s*'pending'/);
  // Strict server timestamps
  assert.match(rules, /incoming\(\)\.createdAt\s*==\s*request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt\s*==\s*request\.time/);
});

test('security rules enforce validation helper on every v4.2 entity with affectedKeys hasOnly', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const requiredHelpers = [
    'isValidMember',
    'isValidMemberPrivatePii',
    'isValidMarriage',
    'isValidClanTag',
    'isValidTagAssignment',
    'isValidAlbum',
    'isValidMediaItem',
    'isValidEvent',
    'isValidChronicle',
    'isValidClanSetting',
    'isValidEditRequest',
    'isValidUserProfile',
    'isValidAdminRecord',
  ];
  for (const helper of requiredHelpers) {
    assert.ok(rules.includes(`function ${helper}`), `Missing validation helper ${helper}`);
  }
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
});
