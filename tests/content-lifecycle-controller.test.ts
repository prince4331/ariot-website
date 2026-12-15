/**
 * CMS04-C-R behavioral asynchronous controller tests (Part 1: tests 1-10).
 * Exercises `createContentLifecycleController` with deferred promises.
 */

import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import type { ContentPageReadDto } from '@/server/admin/content/content-read-types';
import type {
  DraftSaveApiResult,
  PublishApiResult,
  RestoreApiResult,
  UnpublishApiResult,
} from '@/components/admin/content/content-api-client';
import { isDirty } from '@/components/admin/content/content-editor-operations';
import {
  createHarness,
  deferred,
  docWithHeading,
  makeDto,
  saveOk,
  T1,
  T2,
  T3,
} from './content-lifecycle-controller-fixtures.ts';
import { validDocument } from './robotics-content-fixtures.ts';

describe('CMS04-C-R async controller (1-10)', () => {
  it('1. successful save + refresh unlocks editor and updates baseline/token', async () => {
    const edited = docWithHeading('Saved heading v2');
    const { controller, getResetCount } = createHarness({
      api: {
        saveDraft: async () => saveOk(T2),
        getContent: async () => makeDto({ draft: edited, updatedAt: T2 }),
      },
    });
    controller.updateSection('hero', edited.hero);
    await controller.save();

    const s = controller.getState();
    assert.equal(s.operation, null);
    assert.equal(s.submittedSnapshot, null);
    assert.equal(s.token, T2);
    assert.equal(s.baseline.hero.heading, 'Saved heading v2');
    assert.equal(isDirty(s), false);
    assert.equal(controller.isLocked(), false);
    assert.equal(getResetCount(), 1);
  });

  it('2. second save uses the latest confirmed token', async () => {
    const tokensSeen: string[] = [];
    const doc2 = docWithHeading('Heading two');
    const doc3 = docWithHeading('Heading three');

    let currentDto = makeDto({ draft: doc2, updatedAt: T2 });
    const { controller } = createHarness({
      api: {
        saveDraft: async (_k, _d, token) => {
          tokensSeen.push(token);
          const next = tokensSeen.length === 1 ? T2 : T3;
          currentDto = makeDto({ draft: tokensSeen.length === 1 ? doc2 : doc3, updatedAt: next });
          return saveOk(next);
        },
        getContent: async () => currentDto,
      },
    });

    controller.updateSection('hero', doc2.hero);
    await controller.save();
    controller.updateSection('hero', doc3.hero);
    await controller.save();

    assert.deepEqual(tokensSeen, [T1, T2]);
    assert.equal(controller.getState().token, T3);
  });

  it('3. successful restore + refresh unlocks editor', async () => {
    const restored = validDocument();
    restored.hero.heading = 'Restored rev 1';
    const { controller, getResetCount } = createHarness({
      api: {
        restore: async () => ({
          key: 'robotics',
          revision: 1,
          status: 'DRAFT',
          publishedAt: null,
          schemaVersion: 1,
          updatedAt: T2,
        }),
        getContent: async () => makeDto({ draft: restored, updatedAt: T2 }),
      },
    });

    await controller.restore(1);
    const s = controller.getState();
    assert.equal(s.operation, null);
    assert.equal(s.submittedSnapshot, null);
    assert.equal(s.current.hero.heading, 'Restored rev 1');
    assert.equal(s.token, T2);
    assert.equal(controller.isLocked(), false);
    assert.equal(getResetCount(), 1);
  });

  it('4. publish remains locked while its post-commit refresh is pending', async () => {
    const pubDef = deferred<PublishApiResult>();
    const getDef = deferred<ContentPageReadDto>();
    const { controller } = createHarness({
      api: {
        publish: () => pubDef.promise,
        getContent: () => getDef.promise,
      },
    });

    const pending = controller.publish();
    assert.equal(controller.getState().operation, 'publish');
    assert.equal(controller.isLocked(), true);

    pubDef.resolve({
      key: 'robotics',
      status: 'PUBLISHED',
      schemaVersion: 1,
      publishedAt: T2,
      revision: 2,
      updatedAt: T2,
    });
    await Promise.resolve();
    await Promise.resolve();
    // Still locked while GET is pending!
    assert.equal(controller.getState().operation, 'publish');
    assert.equal(controller.isLocked(), true);

    getDef.resolve(
      makeDto({ status: 'PUBLISHED', published: validDocument(), publishedAt: T2, updatedAt: T2 }),
    );
    await pending;
    assert.equal(controller.getState().operation, null);
    assert.equal(controller.isLocked(), false);
  });

  it('5. unpublish remains locked while its post-commit refresh is pending', async () => {
    const unpubDef = deferred<UnpublishApiResult>();
    const getDef = deferred<ContentPageReadDto>();
    const { controller } = createHarness({
      initialDto: makeDto({ status: 'PUBLISHED', published: validDocument(), publishedAt: T1 }),
      api: {
        unpublish: () => unpubDef.promise,
        getContent: () => getDef.promise,
      },
    });

    const pending = controller.unpublish();
    unpubDef.resolve({
      key: 'robotics',
      status: 'DRAFT',
      publishedAt: null,
      schemaVersion: 1,
      updatedAt: T2,
    });
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(controller.getState().operation, 'unpublish');
    assert.equal(controller.isLocked(), true);

    getDef.resolve(makeDto({ status: 'DRAFT', published: null, publishedAt: null, updatedAt: T2 }));
    await pending;
    assert.equal(controller.getState().operation, null);
    assert.equal(controller.isLocked(), false);
  });

  it('6. rapid duplicate actions produce only one mutation request', async () => {
    let calls = 0;
    const saveDef = deferred<DraftSaveApiResult>();
    const { controller } = createHarness({
      api: {
        saveDraft: () => {
          calls += 1;
          return saveDef.promise;
        },
        getContent: async () => makeDto({ updatedAt: T2 }),
      },
    });

    const p1 = controller.save();
    const p2 = controller.save();
    const p3 = controller.publish();
    assert.equal(calls, 1);

    saveDef.resolve({ key: 'robotics', outcome: 'updated', schemaVersion: 1, updatedAt: T2 });
    await Promise.all([p1, p2, p3]);
    assert.equal(calls, 1);
  });

  it('7. refresh and mutation requests cannot overlap', async () => {
    let getCalls = 0;
    let saveCalls = 0;
    const getDef = deferred<ContentPageReadDto>();
    const { controller } = createHarness({
      api: {
        getContent: () => {
          getCalls += 1;
          return getDef.promise;
        },
        saveDraft: async () => {
          saveCalls += 1;
          return { key: 'robotics', outcome: 'updated', schemaVersion: 1, updatedAt: T2 };
        },
      },
    });

    const reloadP = controller.reloadSaved();
    assert.equal(controller.isLocked(), true);
    await controller.save();
    assert.equal(saveCalls, 0);
    assert.equal(getCalls, 1);

    getDef.resolve(makeDto({ updatedAt: T2 }));
    await reloadP;
    assert.equal(controller.isLocked(), false);
  });

  it('8. reset is blocked during pending operations', async () => {
    const saveDef = deferred<DraftSaveApiResult>();
    const { controller, getResetCount } = createHarness({
      api: {
        saveDraft: () => saveDef.promise,
        getContent: async () => makeDto({ updatedAt: T2 }),
      },
    });
    const doc = validDocument();
    doc.hero.heading = 'Dirty heading';
    controller.updateSection('hero', doc.hero);

    const pending = controller.save();
    controller.reset();
    assert.equal(getResetCount(), 0);
    assert.equal(controller.getState().current.hero.heading, 'Dirty heading');

    saveDef.resolve({ key: 'robotics', outcome: 'updated', schemaVersion: 1, updatedAt: T2 });
    await pending;
  });

  it('9. newer post-commit GET version is not silently adopted', async () => {
    const doc = validDocument();
    doc.hero.heading = 'My saved edit';
    const newer = validDocument();
    newer.hero.heading = 'Other admin edit';

    const { controller } = createHarness({
      api: {
        saveDraft: async () => ({
          key: 'robotics',
          outcome: 'updated',
          schemaVersion: 1,
          updatedAt: T2,
        }),
        getContent: async () => makeDto({ draft: newer, updatedAt: T3 }),
      },
    });

    controller.updateSection('hero', doc.hero);
    await controller.save();

    const s = controller.getState();
    assert.equal(s.token, T2);
    assert.equal(s.conflict, true);
    assert.equal(s.current.hero.heading, 'My saved edit');
    assert.equal(s.operation, null);
  });

  it('10. older or unexpected GET version is rejected safely', async () => {
    const restoreDef = deferred<RestoreApiResult>();
    const { controller } = createHarness({
      api: {
        restore: () => restoreDef.promise,
        getContent: async () => makeDto({ updatedAt: T1 }),
      },
    });

    const pending = controller.restore(1);
    restoreDef.resolve({
      key: 'robotics',
      revision: 1,
      status: 'DRAFT',
      publishedAt: null,
      schemaVersion: 1,
      updatedAt: T2,
    });
    await pending;

    const s = controller.getState();
    assert.equal(s.token, T2);
    assert.equal(s.conflict, true);
    assert.equal(s.operation, null);
  });
});
