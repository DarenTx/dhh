import { roleFromSession } from './user-role';

function token(payload: object): string {
  return `x.${btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_')}.y`;
}

describe('roleFromSession', () => {
  it('extracts a valid role', () => {
    expect(roleFromSession({ access_token: token({ app_metadata: { role: 'manager' } }) })).toBe(
      'manager',
    );
  });
  it('rejects unknown roles and junk', () => {
    expect(roleFromSession({ access_token: token({ app_metadata: { role: 'root' } }) })).toBeNull();
    expect(roleFromSession({ access_token: 'junk' })).toBeNull();
    expect(roleFromSession(null)).toBeNull();
    expect(roleFromSession({})).toBeNull();
  });
});
