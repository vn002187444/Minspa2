'use server';

import { createServiceClient } from '@/utils/supabase/server';
import { getSession } from '@/utils/auth';
import { stripHtml } from '@/lib/sanitize';
import { logger } from '@/lib/logger';

const PRIVILEGED_ROLES = new Set(['ADMIN', 'MANAGER', 'STAFF']);

type SessionShape = {
  user?: {
    id?: string;
    role?: string;
    customerId?: string;
  };
} | null;

function canAccessCustomer(session: SessionShape, customerId: string): boolean {
  if (!session?.user || !customerId?.trim()) return false;
  const role = String(session.user.role || '').toUpperCase();
  if (PRIVILEGED_ROLES.has(role)) return true;

  const sessionCustomerId = session.user.customerId ? String(session.user.customerId) : '';
  return Boolean(sessionCustomerId && sessionCustomerId === String(customerId));
}

export async function getCustomerNotifications(customerId: string) {
  const session = (await getSession()) as SessionShape;
  if (!canAccessCustomer(session, customerId)) {
    return [];
  }
  const supabase = await createServiceClient();
  const { data, error } = await supabase
    .from('notifications')
    .select('id, title, content, link, is_read, created_at')
    .eq('recipient_type', 'customer')
    .eq('recipient_id', customerId)
    .order('created_at', { ascending: false })
    .limit(10);

  if (error) {
    logger.error('[NOTIFICATIONS] Failed to fetch customer notifications:', error instanceof Error ? error : undefined);
    return [];
  }

  return (data || []).map((n: { id: string; title?: string; content?: string; link?: string; is_read?: boolean; created_at?: string }) => ({
    ...n,
    title: stripHtml(n.title || ''),
    content: stripHtml(n.content || ''),
  }));
}

export async function markCustomerNotificationRead(notificationId: string, customerId: string) {
  const session = (await getSession()) as SessionShape;
  if (!canAccessCustomer(session, customerId) || !notificationId?.trim()) {
    return { success: false, error: 'Forbidden' };
  }
  const supabase = await createServiceClient();
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId)
    .eq('recipient_type', 'customer')
    .eq('recipient_id', customerId);

  if (error) {
    logger.error('[NOTIFICATIONS] Failed to mark customer notification as read:', error instanceof Error ? error : undefined);
    return { success: false, error: 'Internal error' };
  }
  return { success: true };
}

export async function markAllCustomerNotificationsRead(customerId: string) {
  const session = (await getSession()) as SessionShape;
  if (!canAccessCustomer(session, customerId)) {
    return { success: false, error: 'Forbidden' };
  }
  const supabase = await createServiceClient();
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('recipient_type', 'customer')
    .eq('recipient_id', customerId)
    .eq('is_read', false);

  if (error) {
    logger.error('[NOTIFICATIONS] Failed to mark all customer notifications as read:', error instanceof Error ? error : undefined);
    return { success: false, error: 'Internal error' };
  }
  return { success: true };
}
