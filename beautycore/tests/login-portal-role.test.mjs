import test from 'node:test';
import assert from 'node:assert/strict';

let account;
let passwordValid = true;
const sessions = [];

test.mock.module('../db/index.ts', {
  namedExports: {
    db: { query: { users: { findFirst: async () => account } } },
  },
});
test.mock.module('../lib/auth.ts', {
  namedExports: {
    verifyPassword: async () => passwordValid,
    createSession: async (session) => { sessions.push(session); },
  },
});

const { POST } = await import('../app/api/auth/login/route.ts');
const roles = ['client', 'stylist', 'admin'];
const login = (role) => POST(new Request('http://localhost/api/auth/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'person@example.invalid', password: 'correct-password', role }),
}));

test('each sign-in portal creates sessions only for accounts with its own role', async () => {
  for (const accountRole of roles) {
    account = {
      id: 'account-id', email: 'person@example.invalid', name: 'Person',
      role: accountRole, isActive: true, passwordHash: 'hash', avatar: null,
    };
    for (const portalRole of roles) {
      sessions.length = 0;
      const response = await login(portalRole);
      if (portalRole === accountRole) {
        assert.equal(response.status, 200, `${accountRole} in ${portalRole} portal`);
        assert.equal(sessions.length, 1);
        assert.equal(sessions[0].role, accountRole);
      } else {
        assert.equal(response.status, 403, `${accountRole} in ${portalRole} portal`);
        assert.equal(sessions.length, 0);
      }
    }
  }
});

test('an invalid password or missing portal role never creates a session', async () => {
  account = {
    id: 'account-id', email: 'person@example.invalid', name: 'Person',
    role: 'admin', isActive: true, passwordHash: 'hash', avatar: null,
  };
  sessions.length = 0;
  passwordValid = false;
  assert.equal((await login('client')).status, 401);
  passwordValid = true;
  assert.equal((await login(undefined)).status, 400);
  assert.equal(sessions.length, 0);
});
