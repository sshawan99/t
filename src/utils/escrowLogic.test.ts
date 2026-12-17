import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_EMAIL,
  ADMIN_PHONE,
  calcRefundAmounts,
  calcReleaseAmounts,
  DAY_MS,
  expireOverdueDeals,
  feeOf,
  getBranchRole,
  isAdminEmail,
  isAdminIdentity,
  nextOrderNo,
  normalizeIban,
  normalizePhone,
  isValidNationalId,
} from './escrowLogic';
import { Deal, Moderator, UserAccount } from '../types/escrow';

test('feeOf calculates 50 SAR base for <= 1000 SAR plus 15% VAT', () => {
  const res = feeOf(1000);
  assert.deepEqual(res, { f: 50, v: 7.5, t: 57.5 });
});

test('feeOf calculates 5.5% fee for > 1000 SAR plus 15% VAT', () => {
  const res = feeOf(2000);
  assert.deepEqual(res, { f: 110, v: 16.5, t: 126.5 });
});

test('calcReleaseAmounts pays full amount to provider and retains fee+VAT for platform', () => {
  assert.deepEqual(calcReleaseAmounts(1000), {
    providerReceives: 1000,
    platformFeeTotal: 57.5,
    requesterPaid: 1057.5,
  });
});

test('calcRefundAmounts refunds paid amount minus fee+VAT to requester and retains fee+VAT for platform', () => {
  assert.deepEqual(calcRefundAmounts(1000), {
    requesterRefund: 1000,
    platformFeeTotal: 57.5,
    requesterPaid: 1057.5,
  });
  assert.deepEqual(calcRefundAmounts(2000), {
    requesterRefund: 2000,
    platformFeeTotal: 126.5,
    requesterPaid: 2126.5,
  });
});

test('normalizePhone handles Arabic numerals and +966 / 966 prefixes', () => {
  assert.equal(normalizePhone('٠٥٠١٩٩٣٤٨٦'), '0501993486');
  assert.equal(normalizePhone('+966 50 199 3486'), '0501993486');
  assert.equal(normalizePhone('00966551234567'), '0551234567');
  assert.equal(normalizePhone('966551234567'), '0551234567');
  assert.equal(normalizePhone('0412345678'), null);
});

test('Saudi national ID and IBAN validators work with Arabic digits', () => {
  assert.equal(isValidNationalId('١٠٩٨٧٦٥٤٣٢'), true);
  assert.equal(isValidNationalId('3098765432'), false);
  assert.equal(normalizeIban('sa0380000000608010167519'), 'SA0380000000608010167519');
  assert.equal(normalizeIban('AE0380000000608010167519'), null);
});

test('nextOrderNo pads under 1000 and skips 4-digit range', () => {
  assert.equal(nextOrderNo(1), '001');
  assert.equal(nextOrderNo(999), '999');
  assert.equal(nextOrderNo(1000), '10000');
  assert.equal(nextOrderNo(10001), '10001');
});

test('Admin identity and RBAC branch roles enforce Admin vs Moderators vs Member branches', () => {
  assert.equal(ADMIN_PHONE, '0501993486');
  assert.equal(ADMIN_EMAIL, 'smmacraft@gmail.com');

  assert.equal(isAdminEmail('smmacraft@gmail.com', true), true);
  assert.equal(isAdminEmail('SMMACRAFT@GMAIL.COM', true), true);
  assert.equal(isAdminEmail('smmacraft@gmail.com', false), false);
  assert.equal(isAdminEmail('other@gmail.com', true), false);

  assert.equal(isAdminIdentity('0501993486'), true);
  assert.equal(isAdminIdentity('0550000001', 'smmacraft@gmail.com', true), true);
  assert.equal(isAdminIdentity('0550000001', 'smmacraft@gmail.com', false), false);

  const mods: Moderator[] = [
    {
      name: 'مشرف تجريبي',
      phone: '0551112233',
      permissionsGranted: false,
      permissionsNote: 'متابعة فقط — تُمنح الصلاحيات لاحقاً',
    },
  ];
  assert.equal(getBranchRole('0501993486', mods), 'admin');
  assert.equal(getBranchRole(null, mods, 'smmacraft@gmail.com', true), 'admin');
  assert.equal(getBranchRole('0551112233', mods), 'moderator');
  assert.equal(getBranchRole('0559998877', mods), 'member');
});

test('expireOverdueDeals moves expired funded deals to disputed and notifies participants', () => {
  const now = 2_000_000_000_000;
  const users: Record<string, UserAccount> = {
    '0501993486': { name: 'الإدارة', phone: '0501993486', verified: true, notifications: [] },
    '0550000001': { name: 'طالب', phone: '0550000001', verified: true, notifications: [] },
    '0550000002': { name: 'مقدم', phone: '0550000002', verified: true, notifications: [] },
  };
  const deals: Deal[] = [
    {
      id: 1,
      orderNo: '001',
      req: '0550000001',
      prov: '0550000002',
      title: 'شعار',
      desc: 'تصميم شعار احترافي متكامل',
      amount: 500,
      days: 3,
      status: 'funded',
      approved: true,
      createdAt: now - 5 * DAY_MS,
      fundedAt: now - 4 * DAY_MS,
      msgs: [],
    },
  ];

  const out = expireOverdueDeals(deals, users, [], now);
  assert.equal(out.changed, true);
  assert.deepEqual(out.expiredOrderNos, ['001']);
  assert.equal(out.deals[0].status, 'disputed');
  assert.equal(users['0501993486'].notifications.length, 1);
  assert.equal(users['0550000001'].notifications.length, 1);
});
