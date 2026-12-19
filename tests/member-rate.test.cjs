const test = require('node:test');
const assert = require('node:assert/strict');
const gateway = require('../lib/intake-server.cjs');

test('member writes check gateway limits without forwarding the member session', async t => {
  const cfg = {u:'https://test.invalid', anon:'public', salt:'gateway', session:'member'};
  const req = {headers:{'x-vercel-forwarded-for':'192.0.2.4'}};
  t.mock.method(global, 'fetch', async (url, {headers}) => {
    assert.equal(headers['x-fusein-server'], cfg.salt);
    assert.equal(headers.apikey, cfg.anon);
    if (url.endsWith('/gateway_rate')) {
      assert.equal(headers.Authorization, undefined);
      return Response.json(false);
    }
    assert.equal(headers.Authorization, 'Bearer member');
    return Response.json([]);
  });
  assert.equal(await gateway.rate(req,cfg,'login',8,'logic-publish'), false);
  assert.equal(await gateway.identityRate(cfg,'qa','rotate'), false);
  await gateway.request(cfg,'/rest/v1/entries');
});
