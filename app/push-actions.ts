'use server';

import { createServiceClient } from '@/utils/supabase/server';
import { getSession } from '@/utils/auth';
import { verifyBookingToken } from '@/lib/booking-token';

const PRIVILEGED_ROLES = new Set(['ADMIN', 'MANAGER', 'STAFF']);

// Save the subscription to the current logged-in user (Staff/Admin)
export async function savePushSubscription(subscription: any) {
  try {
    const session = await getSession();
    if (!session?.user?.id) {
      return { success: false, error: 'User not authenticated' };
    }
    const supabase = await createServiceClient();
    const { error } = await supabase
      .from('users')
      .update({ notification_token: subscription })
      .eq('id', session.user.id);

    if (error) throw error;
    return { success: true };
  } catch (error: unknown) {
    console.error('Error saving push subscription:', error);
    return { success: false, error: error instanceof Error ? error.message : String(error) };
  }
}

// Save push subscription for a customer — requires Staff/Admin/Manager session OR valid HMAC bookingToken
export async function saveCustomerPushSubscription(
  customerId: string,
  subscription: any,
  verification?: { bookingToken?: string }
) {
  try {
    if (!customerId?.trim()) {
      return { success: false, error: 'Thiếu thông tin khách hàng' };
    }
    if (!subscription || typeof subscription.endpoint !== 'string' || !subscription.endpoint.startsWith('https://')) {
      return { success: false, error: 'Push subscription không hợp lệ' };
    }

    const session = await getSession();
    const role = String((session?.user as { role?: string } | undefined)?.role || '').toUpperCase();
    const isPrivileged = Boolean(session?.user && PRIVILEGED_ROLES.has(role));

    if (!isPrivileged) {
      const verified = verifyBookingToken(verification?.bookingToken);
      if (!verified || verified.customerId !== String(customerId)) {
        return { success: false, error: 'Unauthorized: Yêu cầu booking token hợp lệ.' };
      }
    }

    const supabase = await createServiceClient();
    const { error } = await supabase
      .from('customers')
      .update({ notification_token: subscription })
      .eq('id', customerId);

    if (error) throw error;
    return { success: true };
  } catch (error: unknown) {
    console.error('Error saving customer push subscription:', error);
    return { success: false, error: error instanceof Error ? error.message : String(error) };
  }
}
