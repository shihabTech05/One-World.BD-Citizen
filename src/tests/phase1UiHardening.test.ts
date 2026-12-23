import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { clampPage, formatPaginationRange, slicePageRows } from '../design-system/components/pagination';
import { en } from '../localization/en';
import { bn } from '../localization/bn';
import { sr } from '../localization/sr';

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Phase 1 pagination helper clamps out-of-range, negative, and NaN page inputs safely', () => {
  assert.equal(clampPage(0, 0, 10), 0);
  assert.equal(clampPage(3, 0, 10), 0);
  assert.equal(clampPage(-2, 25, 10), 0);
  assert.equal(clampPage(Number.NaN, 25, 10), 0);
  assert.equal(clampPage(1, 25, 10), 1);
  assert.equal(clampPage(2, 25, 10), 2);
  assert.equal(clampPage(99, 25, 10), 2);
  assert.equal(clampPage(1, 10, 0), 0);

  const items = Array.from({ length: 25 }, (_, i) => `item-${i + 1}`);
  assert.deepEqual(slicePageRows(items, 0, 10), items.slice(0, 10));
  assert.deepEqual(slicePageRows(items, 2, 10), items.slice(20, 25));
  assert.deepEqual(slicePageRows(items, 99, 10), items.slice(20, 25));
  assert.deepEqual(slicePageRows([], 3, 10), []);
});

test('Phase 1 pagination range formatting localizes digits across EN, BN, and SR', () => {
  assert.equal(
    formatPaginationRange({ from: 1, to: 10, count: 25, language: 'en', ofWord: en.common.paginationOf }),
    '1–10 of 25'
  );
  assert.equal(
    formatPaginationRange({ from: 1, to: 10, count: 25, language: 'bn', ofWord: bn.common.paginationOf }),
    '১–১০ এর মধ্যে ২৫'
  );
  assert.equal(
    formatPaginationRange({ from: 1, to: 10, count: 25, language: 'sr', ofWord: sr.common.paginationOf }),
    '1–10 од 25'
  );
  assert.equal(
    formatPaginationRange({ from: 0, to: 0, count: 0, language: 'bn', ofWord: bn.common.paginationOf }),
    '০–০ এর মধ্যে ০'
  );
});

test('Phase 1 UI hardening preserves semantic controls, localized aria labels, and filtered-empty recovery', () => {
  const feedbackSrc = readSrc('src/design-system/components/FeedbackStates.tsx');
  assert.ok(feedbackSrc.includes('aria-label={dict.nav.breadcrumbLabel}'));
  assert.ok(feedbackSrc.includes('aria-current="page"'));

  const tableSrc = readSrc('src/design-system/components/DataTable.tsx');
  assert.ok(tableSrc.includes('labelRowsPerPage={dict.common.rowsPerPage}'));
  assert.ok(tableSrc.includes('getItemAriaLabel='));
  assert.ok(tableSrc.includes("htmlInput: {"));

  const profileSrc = readSrc('src/features/profile/ProfilePage.tsx');
  assert.equal(profileSrc.includes("cursor: 'pointer'"), false);
  assert.ok(profileSrc.includes('component={RouterLink}'));
  assert.ok(profileSrc.includes("htmlInput: {"));

  const notificationsSrc = readSrc('src/features/notifications/NotificationsPage.tsx');
  assert.ok(notificationsSrc.includes('dict.notifications.filteredEmptyTitle'));
  assert.ok(notificationsSrc.includes('aria-pressed={filter === tab.key}'));

  const dashboardSrc = readSrc('src/features/individual/IndividualDashboardPage.tsx');
  assert.ok(dashboardSrc.includes('dict.common.noMatchesTitle'));
  assert.ok(dashboardSrc.includes('dict.common.clearFilters'));
});
