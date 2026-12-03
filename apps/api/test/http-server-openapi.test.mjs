import test from 'node:test';
import assert from 'node:assert/strict';
import HTTPServer from '../src/core/http-server.ts';
import Router from '../src/core/route.ts';

function makeModule(name) {
  const router = new Router({ name, routePath: `/${name}` });
  router.register({ path: '/', method: 'get', handler: (_req, res) => res.sendStatus(204),
    summary: name, operationId: `list:${name}`, responses: { 204: { description: 'Success' } } });
  return { name, router, routePath: `/${name}` };
}

for (const paths of [{}, { openapiPath: '/schema.json', scalarPath: '/reference' }]) {
  test(`OpenAPI and Scalar ${JSON.stringify(paths)}`, async () => {
    const server = new HTTPServer({ host: '127.0.0.1', port: 0, ...paths,
      openapiGenerateDocumentConfig: { openapi: '3.1.1', info: { title: 'Test API', version: '1' } } });
    const first = makeModule('first');
    const second = makeModule('second');
    server.module.add(first);
    assert.ok(server.generateDocument().paths['/first']);
    const openapi = paths.openapiPath ?? '/openapi.json';
    const scalar = paths.scalarPath ?? '/docs';
    const request = (path, init) => fetch(`http://127.0.0.1:${server.server.address().port}${path}`, init);
    try {
      await server.start();
      let response = await request(openapi);
      assert.equal(response.status, 200);
      assert.ok((await response.json()).paths['/first']);
      assert.equal((await request(openapi, { method: 'POST' })).status, 404);
      assert.equal((await request(`${openapi}/extra`)).status, 404);
      response = await request(scalar);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.ok(html.includes(openapi));
      assert.ok(html.includes(`${scalar}/assets/standalone.js`));
      assert.equal((await request(`${scalar}/assets/standalone.js`)).status, 200);
      server.module.add(second);
      assert.ok((await (await request(openapi)).json()).paths['/second']);
      server.module.delete(first);
      assert.equal((await (await request(openapi)).json()).paths['/first'], undefined);
      await server.restart();
      assert.ok((await (await request(openapi)).json()).paths['/second']);
    } finally { await server.stop(); }
  });
}
