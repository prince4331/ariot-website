/**
 * CMS04-C-R behavioral asynchronous controller tests (Part 2: tests 11-20).
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import type { ContentPageReadDto } from '@/server/admin/content/content-read-types';
import { ContentApiClientError } from '@/components/admin/content/content-api-client';
import { canSave } from '@/components/admin/content/content-editor-operations';
import {
  createHarness,
  deferred,
  docWithHeading,
  makeCapabilities,
  makeDto,
  saveOk,
  T1,
  T2,
  T3,
} from './content-lifecycle-controller-fixtures.ts';
import { validDocument } from './robotics-content-fixtures.ts';

describe('CMS04-C-R async controller (11-20)', () => {
  it('11. mutation success followed by refresh failure retains committed recovery state', async () => {
    const doc = docWithHeading('Committed edit');
    const { controller } = createHarness({
      api: {
        saveDraft: async () => saveOk(T2),
        getContent: async () => {
          throw new ContentApiClientError('CONTENT_NETWORK_ERROR', 'timeout', 0);
        },
      },
    });

    controller.updateSection('hero', doc.hero);
    await controller.save();

    const s = controller.getState();
    assert.equal(s.committedUnrefreshed, true);
    assert.equal(s.token, T2);
    assert.equal(s.error, null);
    assert.ok(s.notice?.includes('Draft saved'));
    assert.equal(
      canSave(s, { capabilities: makeCapabilities(), valid: true, readOnly: false }),
      false,
    );
  });

  it('12. retry-refresh success reconciles the correct committed version', async () => {
    const doc = docWithHeading('Committed edit');
    let failGet = true;
    const { controller } = createHarness({
      api: {
        saveDraft: async () => saveOk(T2),
        getContent: async () => {
          if (failGet) throw new ContentApiClientError('CONTENT_NETWORK_ERROR', 'down', 0);
          return makeDto({ draft: doc, updatedAt: T2 });
        },
      },
    });

    controller.updateSection('hero', doc.hero);
    await controller.save();
    assert.equal(controller.getState().committedUnrefreshed, true);

    failGet = false;
    await controller.retryRefresh();

    const s = controller.getState();
    assert.equal(s.committedUnrefreshed, false);
    assert.equal(s.token, T2);
    assert.equal(s.operation, null);
    assert.equal(
      canSave(s, { capabilities: makeCapabilities(), valid: true, readOnly: false }),
      true,
    );
  });

  it('13. repeated recovery failures preserve recoverability', async () => {
    const { controller } = createHarness({
      api: {
        publish: async () => ({
          key: 'robotics',
          status: 'PUBLISHED',
          schemaVersion: 1,
          publishedAt: T2,
          revision: 2,
          updatedAt: T2,
        }),
        getContent: async () => {
          throw new ContentApiClientError('CONTENT_NETWORK_ERROR', 'still down', 0);
        },
      },
    });

    await controller.publish();
    await controller.retryRefresh();
    await controller.retryRefresh();

    const s = controller.getState();
    assert.equal(s.committedUnrefreshed, true);
    assert.equal(s.status, 'PUBLISHED');
    assert.equal(s.token, T2);
    assert.equal(s.operation, null);
  });

  it('14. version conflict preserves the editable document', async () => {
    const doc = validDocument();
    doc.hero.heading = 'Unsaved local draft';
    const { controller } = createHarness({
      api: {
        saveDraft: async () => {
          throw new ContentApiClientError('CONTENT_VERSION_CONFLICT', 'stale token', 409);
        },
      },
    });

    controller.updateSection('hero', doc.hero);
    await controller.save();

    const s = controller.getState();
    assert.equal(s.conflict, true);
    assert.equal(s.token, T1);
    assert.equal(s.current.hero.heading, 'Unsaved local draft');
  });

  it('15. reset cannot bypass unresolved server conflicts', async () => {
    const doc = validDocument();
    doc.hero.heading = 'Conflicting edit';
    const { controller } = createHarness({
      api: {
        saveDraft: async () => {
          throw new ContentApiClientError('CONTENT_VERSION_CONFLICT', 'stale', 409);
        },
      },
    });

    controller.updateSection('hero', doc.hero);
    await controller.save();
    assert.equal(controller.getState().conflict, true);

    controller.reset();
    const s = controller.getState();
    assert.equal(s.conflict, true);
    assert.equal(
      canSave(s, { capabilities: makeCapabilities(), valid: true, readOnly: false }),
      false,
    );
  });

  it('16. explicit reload adopts the new server version only after confirmation', async () => {
    let allowConfirm = false;
    const doc = validDocument();
    doc.hero.heading = 'Local edit';
    const serverDoc = validDocument();
    serverDoc.hero.heading = 'Server newer edit';

    const { controller } = createHarness({
      confirm: () => allowConfirm,
      api: {
        getContent: async () => makeDto({ draft: serverDoc, updatedAt: T3 }),
      },
    });

    controller.updateSection('hero', doc.hero);
    await controller.reloadSaved();
    assert.equal(controller.getState().current.hero.heading, 'Local edit');

    allowConfirm = true;
    await controller.reloadSaved();
    assert.equal(controller.getState().current.hero.heading, 'Server newer edit');
    assert.equal(controller.getState().token, T3);
  });

  it('17. stale revision-history responses cannot overwrite newer metadata', async () => {
    const initRevDef = deferred<ContentPageReadDto>();
    let call = 0;
    const { controller } = createHarness({
      api: {
        getContent: () => {
          call += 1;
          if (call === 1) return initRevDef.promise;
          return Promise.resolve(
            makeDto({
              status: 'PUBLISHED',
              published: validDocument(),
              publishedAt: T2,
              updatedAt: T2,
              revisions: [
                { revision: 2, publishedAt: T2, publishedBy: null },
                { revision: 1, publishedAt: T1, publishedBy: null },
              ],
            }),
          );
        },
        publish: async () => ({
          key: 'robotics',
          status: 'PUBLISHED',
          schemaVersion: 1,
          publishedAt: T2,
          revision: 2,
          updatedAt: T2,
        }),
      },
    });

    const initP = controller.loadInitialRevisions();
    await controller.publish();
    assert.equal(controller.getState().revisions?.length, 2);

    // Now the stale initial revision response resolves with only 1 revision:
    initRevDef.resolve(
      makeDto({ revisions: [{ revision: 1, publishedAt: T1, publishedBy: null }] }),
    );
    await initP;
    assert.equal(controller.getState().revisions?.length, 2);
  });

  it('18. successful unpublish clears publishedDocument as well as publishedAt', async () => {
    const { controller } = createHarness({
      initialDto: makeDto({ status: 'PUBLISHED', published: validDocument(), publishedAt: T1 }),
      api: {
        unpublish: async () => ({
          key: 'robotics',
          status: 'DRAFT',
          publishedAt: null,
          schemaVersion: 1,
          updatedAt: T2,
        }),
        getContent: async () =>
          makeDto({ status: 'DRAFT', published: null, publishedAt: null, updatedAt: T2 }),
      },
    });

    assert.ok(controller.getState().publishedDocument !== null);
    await controller.unpublish();

    const s = controller.getState();
    assert.equal(s.status, 'DRAFT');
    assert.equal(s.publishedAt, null);
    assert.equal(s.publishedDocument, null);
  });

  it('19. historical restoration never automatically publishes', async () => {
    let publishCalled = 0;
    const restored = validDocument();
    restored.hero.heading = 'Historical draft';
    const { controller } = createHarness({
      api: {
        publish: async () => {
          publishCalled += 1;
          throw new Error('must not publish');
        },
        restore: async () => ({
          key: 'robotics',
          revision: 1,
          status: 'DRAFT',
          publishedAt: null,
          schemaVersion: 1,
          updatedAt: T2,
        }),
        getContent: async () =>
          makeDto({
            draft: restored,
            status: 'DRAFT',
            published: null,
            publishedAt: null,
            updatedAt: T2,
          }),
      },
    });

    await controller.restore(1);
    assert.equal(publishCalled, 0);
    assert.equal(controller.getState().status, 'DRAFT');
  });

  it('20. obsolete async responses are ignored after dispose / page change', async () => {
    const saveDef = deferred<{
      key: string;
      outcome: 'updated';
      schemaVersion: number;
      updatedAt: string;
    }>();
    const { controller, states } = createHarness({
      api: {
        saveDraft: () => saveDef.promise,
      },
    });

    const pending = controller.save();
    const countAtDispose = states.length;
    controller.dispose();

    saveDef.resolve({ key: 'robotics', outcome: 'updated', schemaVersion: 1, updatedAt: T2 });
    await pending;
    assert.equal(states.length, countAtDispose);
  });
});
