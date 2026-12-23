import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  createServiceClient: vi.fn(),
}));

vi.mock('@/utils/auth', () => ({
  getSession: mocks.getSession,
}));

vi.mock('@/utils/supabase/server', () => ({
  createServiceClient: mocks.createServiceClient,
  createClient: mocks.createServiceClient,
}));

import { signBookingToken, verifyBookingToken } from '@/lib/booking-token';
import {
  getCustomerNotifications,
  markAllCustomerNotificationsRead,
  markCustomerNotificationRead,
} from '@/app/booking/actions/notifications';
import { saveCustomerPushSubscription } from '@/app/push-actions';
import { upsertClientTreatmentNotes } from '@/app/staff/actions/treatment-notes';

describe('Gate-3 Security: booking-token (HMAC-SHA256)', () => {
  const originalSecret = process.env.JWT_SECRET;

  beforeEach(() => {
    process.env.JWT_SECRET = 'test-super-secret-jwt-key-32-chars-min';
  });

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  });

  it('signs and verifies a valid booking token', () => {
    const token = signBookingToken({ customerId: 'cust-1', bookingId: 'appt-99', ttlSeconds: 300 });
    const payload = verifyBookingToken(token);
    expect(payload).not.toBeNull();
    expect(payload?.customerId).toBe('cust-1');
    expect(payload?.bookingId).toBe('appt-99');
  });

  it('rejects expired tokens', () => {
    const token = signBookingToken({ customerId: 'cust-1', bookingId: 'appt-99', ttlSeconds: -10 });
    expect(verifyBookingToken(token)).toBeNull();
  });

  it('rejects tampered payload or signature', () => {
    const token = signBookingToken({ customerId: 'cust-1', bookingId: 'appt-99', ttlSeconds: 300 });
    const [, sig] = token.split('.');
    const forgedPayload = Buffer.from(
      JSON.stringify({ customerId: 'cust-2', bookingId: 'appt-99', exp: Math.floor(Date.now() / 1000) + 300 })
    ).toString('base64url');

    expect(verifyBookingToken(`${forgedPayload}.${sig}`)).toBeNull();
    expect(verifyBookingToken(`${token.slice(0, -1)}X`)).toBeNull();
  });

  it('fails closed when JWT_SECRET is missing', () => {
    delete process.env.JWT_SECRET;
    expect(() => signBookingToken({ customerId: 'cust-1', bookingId: 'appt-1' })).toThrow();
    expect(verifyBookingToken('abc.def')).toBeNull();
  });
});

describe('Gate-3 Security: notifications.ts RBAC & IDOR protection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('blocks unauthenticated callers without touching Supabase', async () => {
    mocks.getSession.mockResolvedValue(null);

    expect(await getCustomerNotifications('cust-1')).toEqual([]);
    expect(await markCustomerNotificationRead('notif-1', 'cust-1')).toEqual({
      success: false,
      error: 'Forbidden',
    });
    expect(await markAllCustomerNotificationsRead('cust-1')).toEqual({
      success: false,
      error: 'Forbidden',
    });
    expect(mocks.createServiceClient).not.toHaveBeenCalled();
  });

  it('blocks customer A from reading or mutating customer B notifications (IDOR)', async () => {
    mocks.getSession.mockResolvedValue({
      user: { id: 'u-1', role: 'CUSTOMER', customerId: 'cust-A' },
    });

    expect(await getCustomerNotifications('cust-B')).toEqual([]);
    expect(await markCustomerNotificationRead('notif-1', 'cust-B')).toEqual({
      success: false,
      error: 'Forbidden',
    });
    expect(await markAllCustomerNotificationsRead('cust-B')).toEqual({
      success: false,
      error: 'Forbidden',
    });
    expect(mocks.createServiceClient).not.toHaveBeenCalled();
  });

  it('allows STAFF/ADMIN to read customer notifications', async () => {
    mocks.getSession.mockResolvedValue({ user: { id: 'staff-1', role: 'STAFF' } });
    const limit = vi.fn().mockResolvedValue({ data: [{ id: 'n-1', title: 'OK', content: 'Hi' }], error: null });
    const order = vi.fn().mockReturnValue({ limit });
    const eq2 = vi.fn().mockReturnValue({ order });
    const eq1 = vi.fn().mockReturnValue({ eq: eq2 });
    const select = vi.fn().mockReturnValue({ eq: eq1 });
    mocks.createServiceClient.mockResolvedValue({ from: vi.fn().mockReturnValue({ select }) });

    const res = await getCustomerNotifications('cust-B');
    expect(res).toEqual([{ id: 'n-1', title: 'OK', content: 'Hi' }]);
    expect(mocks.createServiceClient).toHaveBeenCalledTimes(1);
  });
});

describe('Gate-3 Security: saveCustomerPushSubscription', () => {
  const validSub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc' };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = 'test-super-secret-jwt-key-32-chars-min';
  });

  it('rejects unauthenticated caller without valid bookingToken', async () => {
    mocks.getSession.mockResolvedValue(null);
    const res = await saveCustomerPushSubscription('cust-1', validSub, {});
    expect(res.success).toBe(false);
    expect(mocks.createServiceClient).not.toHaveBeenCalled();
  });

  it('rejects mismatched bookingToken for another customerId', async () => {
    mocks.getSession.mockResolvedValue(null);
    const tokenForOther = signBookingToken({ customerId: 'cust-OTHER', bookingId: 'appt-1' });
    const res = await saveCustomerPushSubscription('cust-1', validSub, { bookingToken: tokenForOther });
    expect(res.success).toBe(false);
    expect(mocks.createServiceClient).not.toHaveBeenCalled();
  });

  it('accepts valid matching bookingToken', async () => {
    mocks.getSession.mockResolvedValue(null);
    const token = signBookingToken({ customerId: 'cust-1', bookingId: 'appt-1' });
    const eq = vi.fn().mockResolvedValue({ error: null });
    const update = vi.fn().mockReturnValue({ eq });
    mocks.createServiceClient.mockResolvedValue({ from: vi.fn().mockReturnValue({ update }) });

    const res = await saveCustomerPushSubscription('cust-1', validSub, { bookingToken: token });
    expect(res).toEqual({ success: true });
    expect(update).toHaveBeenCalledWith({ notification_token: validSub });
  });
});

describe('Gate-5 Security: treatment-notes.ts RBAC & audit_logs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthenticated or non-staff callers without touching Supabase', async () => {
    mocks.getSession.mockResolvedValue(null);
    const res1 = await upsertClientTreatmentNotes('0901234567', {
      gel_color_code: '',
      hair_formula: '',
      allergies: 'latex',
      notes: '',
    });
    expect(res1).toEqual({ success: false, error: 'Unauthorized' });

    mocks.getSession.mockResolvedValue({ user: { id: 'c-1', role: 'CUSTOMER' } });
    const res2 = await upsertClientTreatmentNotes('0901234567', {
      gel_color_code: '',
      hair_formula: '',
      allergies: 'latex',
      notes: '',
    });
    expect(res2).toEqual({ success: false, error: 'Unauthorized' });
    expect(mocks.createServiceClient).not.toHaveBeenCalled();
  });

  it('writes audit_logs entry when staff modifies allergies', async () => {
    mocks.getSession.mockResolvedValue({ user: { id: 'staff-1', role: 'STAFF' } });
    const auditInsert = vi.fn().mockResolvedValue({ error: null });
    const maybeSingle = vi.fn().mockResolvedValue({ data: { allergies: 'none' }, error: null });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    const upsert = vi.fn().mockResolvedValue({ error: null });

    const from = vi.fn((table: string) => {
      if (table === 'audit_logs') return { insert: auditInsert };
      return { select, upsert };
    });
    mocks.createServiceClient.mockResolvedValue({ from });

    const res = await upsertClientTreatmentNotes('0901234567', {
      gel_color_code: 'G-01',
      hair_formula: 'H-77',
      allergies: 'ammonia',
      notes: 'test',
    });

    expect(res).toEqual({ success: true });
    expect(auditInsert).toHaveBeenCalledTimes(1);
    expect(auditInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'staff-1',
        action: 'UPDATE_CUSTOMER_ALLERGIES',
      })
    );
  });
});
