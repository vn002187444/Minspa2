'use server'

import { createClient } from "@/utils/supabase/server";
import { getSession } from "@/utils/auth";
import { verifyPassword, hashPassword } from "@/lib/password";
import { format, startOfMonth, endOfMonth } from "date-fns";
import { sendPushNotification } from "@/utils/push";
import { lockTimeSlots, unlockTimeSlots, cascadeShiftForward, incrementSlotLimit } from "@/lib/booking-engine";
import { logger } from "@/lib/logger";
import { enqueueTask } from '@/lib/queue';
import { revalidatePath } from 'next/cache';

type ActionResult = Promise<{ success: boolean; error?: string; [key: string]: unknown }>;

export async function getStaffData() {
  const session = await getSession();
  if (!session || (session.user.role !== 'STAFF' && session.user.role !== 'MANAGER')) {
    throw new Error('Unauthorized');
  }
  const staffId = session.user.id;
  const supabase = await createClient();

  const today = new Date();
  const todayStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(today);

  const startOfTodayISO = new Date(`${todayStr}T00:00:00+07:00`).toISOString();
  const endOfTodayISO = new Date(`${todayStr}T23:59:59.999+07:00`).toISOString();

  // Get profile details — use maybeSingle to avoid throw if user not found
  const { data: profile, error: profileErr } = await supabase
    .from('users')
    .select('id, full_name, role, username')
    .eq('id', staffId)
    .maybeSingle();
  if (profileErr) logger.error('[Staff] Failed to fetch profile', profileErr, { staffId });

  // Check attendance — use maybeSingle to avoid throw if no record
  const { data: attendance, error: attendanceErr } = await supabase
    .from('attendance')
    .select('id, staff_id, date, status, check_in_time')
    .eq('staff_id', staffId)
    .eq('date', todayStr)
    .maybeSingle();
  if (attendanceErr) logger.error('[Staff] Failed to fetch attendance', attendanceErr, { staffId });

  // Assigned appointments (today)
  const { data: myAppointments, error: myAppointmentsErr } = await supabase
    .from('appointments')
    .select(`
      id, start_time, end_time, actual_start_time, actual_end_time, status, total_amount, staff_id, is_package_session, use_package_id, buy_package_id,
      customers (id, full_name, phone),
      appointment_services (
        services (id, name, price)
      )
    `)
    .eq('staff_id', staffId)
    .gte('start_time', startOfTodayISO)
    .lte('start_time', endOfTodayISO)
    .order('start_time', { ascending: true })
    .limit(50);
  if (myAppointmentsErr) logger.error('[Staff] Failed to fetch myAppointments', myAppointmentsErr, { staffId });

  // Random appointments (all unclaimed pending random or confirmed bookings so staff can claim them immediately)
  const { data: randomAppointments, error: randomAppointmentsErr } = await supabase
    .from('appointments')
    .select(`
      id, start_time, end_time, status, total_amount, staff_id, is_package_session, use_package_id, buy_package_id,
      customers (id, full_name, phone),
      appointment_services (
        services (id, name, price)
      )
    `)
    .is('staff_id', null)
    .in('status', ['PENDING_RANDOM', 'CONFIRMED'])
    .order('start_time', { ascending: true })
    .limit(50);
  if (randomAppointmentsErr) logger.error('[Staff] Failed to fetch randomAppointments', randomAppointmentsErr, { staffId });

  // Other staff & managers for swap
  const { data: otherStaff, error: otherStaffErr } = await supabase
    .from('users')
    .select('id, full_name')
    .in('role', ['STAFF', 'MANAGER'])
    .neq('id', staffId)
    .eq('is_active', true)
    .limit(100);
  if (otherStaffErr) logger.error('[Staff] Failed to fetch otherStaff', otherStaffErr, { staffId });

  // All active services for upsell
  const { data: allServices, error: allServicesErr } = await supabase
    .from('services')
    .select('id, name, category, price, duration, description, is_active')
    .eq('is_active', true)
    .limit(200);
  if (allServicesErr) logger.error('[Staff] Failed to fetch allServices', allServicesErr, { staffId });

  // Active treatment packages
  const { data: treatmentPackages, error: treatmentPackagesErr } = await supabase
    .from('treatment_packages')
    .select('*, services(name)')
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(200);
  if (treatmentPackagesErr) logger.error('[Staff] Failed to fetch treatmentPackages', treatmentPackagesErr, { staffId });

  return {
    staffId,
    profile: profile || { id: staffId, full_name: session.user.username || "Kỹ thuật viên", role: session.user.role },
    attendance,
    myAppointments: myAppointments || [],
    randomAppointments: randomAppointments || [],
    otherStaff: otherStaff || [],
    allServices: allServices || [],
    treatmentPackages: treatmentPackages || []
  };
}

export async function checkIn(): ActionResult {
  const session = await getSession();
  if (!session || (session.user.role !== 'STAFF' && session.user.role !== 'MANAGER')) throw new Error('Unauthorized');
  
  const supabase = await createClient();
  const today = format(new Date(), 'yyyy-MM-dd');

  const { error } = await supabase
    .from('attendance')
    .insert({
      staff_id: session.user.id,
      date: today,
      status: 'PRESENT',
      check_in_time: new Date().toISOString()
    });
  
  if (error) return { success: false, error: error.message };

  revalidatePath('/staff');

  sendPushNotification(
    session.user.id,
    'Điểm danh thành công! ⏰',
    `Bạn đã điểm danh có mặt lúc ${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} ngày ${format(new Date(), 'dd/MM/yyyy')}. Chúc một ngày làm việc tuyệt vời!`,
    '/staff'
  ).catch(e => logger.error('[Push] Failed to send check-in push notification', e));

  return { success: true };
}

export async function getCustomerActivePackages(customerId: string) {
  const session = await getSession();
  if (!session || (session.user.role !== 'STAFF' && session.user.role !== 'MANAGER')) throw new Error('Unauthorized');
  const supabase = await createClient();
  const { data } = await supabase
    .from('customer_packages')
    .select('id, remaining_sessions, treatment_packages!package_id(name, service_id)')
    .eq('customer_id', customerId)
    .eq('status', 'ACTIVE')
    .limit(20);
  return data || [];
}

export async function getCustomerHistory(customerId: string) {
  const session = await getSession();
  if (!session || (session.user.role !== 'STAFF' && session.user.role !== 'MANAGER')) throw new Error('Unauthorized');
  const supabase = await createClient();
  const { data } = await supabase
    .from('appointments')
    .select(`
      created_at,
      users (full_name),
      appointment_services (
        services (name)
      )
    `)
    .eq('customer_id', customerId)
    .eq('status', 'COMPLETED')
    .order('created_at', { ascending: false })
    .limit(5);
  return data || [];
}

export async function takeRandomAppointment(appointmentId: string): ActionResult {
  const session = await getSession();
  if (!session || (session.user.role !== 'STAFF' && session.user.role !== 'MANAGER')) throw new Error('Unauthorized');
  
  const supabase = await createClient();
  const { error, data } = await supabase
    .from('appointments')
    .update({ staff_id: session.user.id, status: 'CONFIRMED' })
    .eq('id', appointmentId)
    .is('staff_id', null)
    .in('status', ['PENDING_RANDOM'])
    .select('id');
    
  if (error) return { success: false, error: error.message };
  if (!data || data.length === 0) return { success: false, error: 'Đơn đã có thợ nhận trước đó, vui lòng chọn đơn khác.' };

  revalidatePath('/staff');
  return { success: true };
}

export async function swapAppointment(appointmentId: string, newStaffId: string): ActionResult {
  const session = await getSession();
  if (!session || (session.user.role !== 'STAFF' && session.user.role !== 'MANAGER' && session.user.role !== 'ADMIN')) throw new Error('Unauthorized');
  const supabase = await createClient();
  if (session.user.role === 'STAFF') {
    const { data: existing } = await supabase.from('appointments').select('staff_id').eq('id', appointmentId).single();
    if (!existing || (existing.staff_id && existing.staff_id !== session.user.id)) {
      return { success: false, error: 'Forbidden: Bạn chỉ có thể chuyển ca lịch hẹn của chính mình.' };
    }
  }
  const isUnassigned = newStaffId === '_unassigned' || !newStaffId;
  const { error } = await supabase
    .from('appointments')
    .update({ 
      staff_id: isUnassigned ? null : newStaffId,
      ...(isUnassigned ? { status: 'PENDING_RANDOM' } : {})
    })
    .eq('id', appointmentId);
    
  if (error) return { success: false, error: error.message };
  revalidatePath('/staff');
  return { success: true };
}

export async function updateAppointmentByStaffOrAdmin(appointmentId: string, payload: {
  fullName?: string;
  phone?: string;
  staffId?: string | null;
  startTime?: string;
  endTime?: string;
  status?: string;
  serviceIds?: string[];
}): ActionResult {
  const session = await getSession();
  if (!session || (session.user.role !== 'STAFF' && session.user.role !== 'ADMIN' && session.user.role !== 'MANAGER')) {
    return { success: false, error: 'Bạn không có quyền thực hiện việc này.' };
  }

  const supabase = await createClient();

  try {
    const { data: appt, error: apptErr } = await supabase
      .from('appointments')
      .select('customer_id, staff_id, start_time, end_time')
      .eq('id', appointmentId)
      .single();

    if (apptErr || !appt) {
      return { success: false, error: 'Không tìm thấy lịch hẹn' };
    }
    if (session.user.role === 'STAFF' && appt.staff_id && appt.staff_id !== session.user.id) {
      return { success: false, error: 'Forbidden: Bạn chỉ được chỉnh sửa lịch hẹn được giao cho mình.' };
    }

    if (payload.fullName || payload.phone) {
      const cleanPhone = payload.phone ? payload.phone.replace(/\s+/g, '') : '';
      await supabase
        .from('customers')
        .update({
          ...(payload.fullName ? { full_name: payload.fullName } : {}),
          ...(cleanPhone ? { phone: cleanPhone } : {})
        })
        .eq('id', appt.customer_id);
    }

    const updateObj: Record<string, string | null> = {};
    const isCancelling = payload.status === 'CANCELLED';
    if (payload.staffId !== undefined) {
      const isUn = payload.staffId === '_unassigned' || !payload.staffId;
      updateObj.staff_id = isUn ? null : payload.staffId;
      if (!isUn && payload.status === undefined) {
        updateObj.status = 'CONFIRMED';
      } else if (isUn && payload.status === undefined) {
        updateObj.status = 'PENDING_RANDOM';
      }
    }
    if (payload.startTime !== undefined) {
      updateObj.start_time = payload.startTime;
      updateObj.end_time = new Date(new Date(payload.startTime).getTime() + 60 * 60000).toISOString();
    }
    if (payload.endTime !== undefined) {
      updateObj.end_time = payload.endTime;
    }
    if (payload.status !== undefined) {
      updateObj.status = payload.status;
      const now = new Date().toISOString();
      if (payload.status === 'IN_PROGRESS') {
        updateObj.actual_start_time = now;
      } else if (payload.status === 'COMPLETED') {
        updateObj.actual_end_time = now;
      }
    }

    if (Object.keys(updateObj).length > 0) {
      const { error: updateErr } = await supabase
        .from('appointments')
        .update(updateObj)
        .eq('id', appointmentId);
      if (updateErr) throw updateErr;

      // Lock/unlock time slots based on status change
      if (payload.status === 'IN_PROGRESS' && appt?.staff_id) {
        await lockTimeSlots(appointmentId, appt.staff_id, appt.start_time, appt.end_time);
      }

      if (isCancelling) {
        await unlockTimeSlots(appointmentId);
      }

      // Cascade shift when completed early
      if (payload.status === 'COMPLETED' && appt?.staff_id && appt?.end_time) {
        await unlockTimeSlots(appointmentId);
        const now = new Date();
        const originalEnd = new Date(appt.end_time);
        await lockTimeSlots(appointmentId, appt.staff_id, appt.start_time, appt.end_time);
        if (now < originalEnd) {
          await cascadeShiftForward(appt.staff_id, appointmentId, now.toISOString());
        }
      }

      if (payload.status !== undefined && (session.user.role === 'ADMIN' || session.user.role === 'MANAGER')) {
         const { logAuditAction } = await import('@/utils/audit');
         await logAuditAction(session.user.id, "STATUS_CHANGE", `Admin cập nhật đơn '${appointmentId}' sang ${payload.status}`);
      }
    }

    if (payload.serviceIds !== undefined) {
      await supabase
        .from('appointment_services')
        .delete()
        .eq('appointment_id', appointmentId);

      if (payload.serviceIds.length > 0) {
        const insertData = payload.serviceIds.map((sid: string) => ({
          appointment_id: appointmentId,
          service_id: sid
        }));
        await supabase.from('appointment_services').insert(insertData);
      }
    }

    revalidatePath('/staff');
    return { success: true };
  } catch (error: unknown) {
    return { success: false, error: error instanceof Error ? error.message : 'Lỗi không xác định' };
  }
}

export async function updateAppointmentStatus(appointmentId: string, status: string): ActionResult {
  const session = await getSession();
  if (!session) {
    return { success: false, error: 'Unauthorized' };
  }
  const supabase = await createClient();
  const { data: oldAppt } = await supabase.from('appointments').select('status, staff_id, start_time, end_time, actual_start_time, actual_end_time').eq('id', appointmentId).single();
  if (!oldAppt) {
    return { success: false, error: 'Không tìm thấy lịch hẹn' };
  }
  if (session.user.role === 'STAFF' && oldAppt.staff_id && oldAppt.staff_id !== session.user.id) {
    return { success: false, error: 'Forbidden: Không thể cập nhật lịch hẹn của kỹ thuật viên khác.' };
  }

  const now = new Date().toISOString();
  const updateData: Record<string, string> = { status };

  if (status === 'IN_PROGRESS') {
    updateData.actual_start_time = now;
  } else if (status === 'COMPLETED') {
    updateData.actual_end_time = now;
  }

  const { error } = await supabase
    .from('appointments')
    .update(updateData)
    .eq('id', appointmentId);
    
  if (error) return { success: false, error: error.message };

  if (status === 'IN_PROGRESS' && oldAppt && oldAppt.staff_id) {
    await lockTimeSlots(appointmentId, oldAppt.staff_id, oldAppt.start_time, oldAppt.end_time);
  }

  if (status === 'CANCELLED' && oldAppt) {
    await unlockTimeSlots(appointmentId);
  }

  // Cascade shift: when completed early, shift subsequent appointments forward
  if (status === 'COMPLETED' && oldAppt && oldAppt.staff_id) {
    await unlockTimeSlots(appointmentId);
    const completedAt = new Date(now);
    const originalEnd = new Date(oldAppt.end_time);
    await lockTimeSlots(appointmentId, oldAppt.staff_id, oldAppt.start_time, oldAppt.end_time);
    if (completedAt < originalEnd) {
      await cascadeShiftForward(oldAppt.staff_id, appointmentId, now);
    }
  }

  // Audit log
  if (session && oldAppt && oldAppt.status !== status && (session.user.role === 'ADMIN' || session.user.role === 'MANAGER')) {
    const { logAuditAction } = await import('@/utils/audit');
    await logAuditAction(session.user.id, "STATUS_CHANGE", `Đổi trạng thái đơn '${appointmentId}': ${oldAppt.status} ➔ ${status}`);
  }

  revalidatePath('/staff');
  return { success: true };
}

export async function completeAppointment(appointmentId: string, extraServiceIds: string[] = [], tipAmount: number = 0, discountPercent: number = 0): ActionResult {
  const session = await getSession();
  if (!session || (session.user.role !== 'STAFF' && session.user.role !== 'MANAGER' && session.user.role !== 'ADMIN')) throw new Error('Unauthorized');
  const safeTip = Number.isFinite(Number(tipAmount)) ? Math.max(0, Math.round(Number(tipAmount))) : 0;
  const safeDiscountPercent = Number.isFinite(Number(discountPercent))
    ? Math.min(100, Math.max(0, Number(discountPercent)))
    : 0;
  const supabase = await createClient();

  if (session.user.role === 'STAFF') {
    const { data: ownerCheck } = await supabase.from('appointments').select('staff_id').eq('id', appointmentId).single();
    if (!ownerCheck || (ownerCheck.staff_id && ownerCheck.staff_id !== session.user.id)) {
      return { success: false, error: 'Forbidden: Bạn chỉ được hoàn tất lịch hẹn được phân công cho mình.' };
    }
  }

  // Parallel: fetch appointment, fetch services, insert extra services
  const fetchExtra = extraServiceIds.length > 0
    ? supabase.from('appointment_services').insert(
        extraServiceIds.map(id => ({ appointment_id: appointmentId, service_id: id }))
      )
    : Promise.resolve({ data: null, error: null });

  const [apptResult, servicesResult] = await Promise.all([
    supabase
      .from('appointments')
      .select('is_package_session, use_package_id, customer_id, staff_id, start_time, end_time')
      .eq('id', appointmentId)
      .single(),
    supabase
      .from('appointment_services')
      .select('service_id, services(id, price, commission_percentage, commission_amount)')
      .eq('appointment_id', appointmentId),
    fetchExtra,
  ]);

  const dbAppt = apptResult.data;

  // Process package session deduction in parallel with other work
  let coveredServiceId: string | null = null;
  const packagePromise = (dbAppt?.is_package_session && dbAppt?.use_package_id)
    ? supabase
        .from('customer_packages')
        .select('id, remaining_sessions, treatment_packages!package_id(service_id, name)')
        .eq('id', dbAppt.use_package_id)
        .single()
    : Promise.resolve({ data: null, error: null });

  const pkgResult = await packagePromise;
  const customerPkg = pkgResult.data;

  if (customerPkg?.treatment_packages?.length) {
    coveredServiceId = customerPkg.treatment_packages[0].service_id;
  }

  // Calculate total and commission
  const apptServices = servicesResult.data;
  let total = 0;
  let commission = 0;
  if (apptServices) {
    apptServices.forEach((item: any) => {
      const svc = item.services;
      if (svc) {
        const isCovered = coveredServiceId && String(item.service_id) === String(coveredServiceId);
        const price = isCovered ? 0 : (Number(svc.price) || 0);
        const basePriceForCommission = Number(svc.price) || 0;
        total += price;
        const commFixed = Number(svc.commission_amount) || 0;
        const commPercent = svc.commission_percentage !== undefined && svc.commission_percentage !== null ? Number(svc.commission_percentage) : 20;
        commission += commFixed > 0 ? commFixed : Math.round(basePriceForCommission * (commPercent / 100));
      }
    });
  } else {
    commission = Math.round(total * 0.20);
  }

  const discountAmount = Math.round(total * (safeDiscountPercent / 100));
  const discountedTotal = Math.max(0, total - discountAmount);

  // Update appointment
  const completedAt = new Date().toISOString();
  const { error } = await supabase
    .from('appointments')
    .update({
      status: 'COMPLETED',
      actual_end_time: completedAt,
      total_amount: discountedTotal,
      commission_amount: commission,
      tip_amount: safeTip,
    })
    .eq('id', appointmentId);

  if (error) return { success: false, error: error.message };

  // Deduct package session (after main update succeeds)
  if (customerPkg && customerPkg.remaining_sessions > 0) {
    await supabase.rpc('deduct_package_session', {
      p_pkg_id: dbAppt!.use_package_id,
      p_appt_id: appointmentId,
      p_used_at: completedAt,
    });
  }

  // Cascade shift (must await for data consistency)
  if (dbAppt?.staff_id && dbAppt?.end_time) {
    const completedAtDate = new Date(completedAt);
    const originalEnd = new Date(dbAppt.end_time);
    if (completedAtDate < originalEnd) {
      await cascadeShiftForward(dbAppt.staff_id, appointmentId, completedAt);
    }
  }

  // Track slot limit for tomorrow
  if (dbAppt?.start_time) {
    const bookingDate = new Date(dbAppt.start_time).toISOString().split('T')[0];
    const tomorrowStr = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    if (bookingDate === tomorrowStr) {
      const timeStr = new Date(dbAppt.start_time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });
      incrementSlotLimit(bookingDate, timeStr).catch(e => logger.error('[Database] Failed to increment slot limit', e));
    }
  }

  // Enqueue pgmq background tasks directly on server (avoids unauthenticated self-HTTP 401 & double enqueue)
  if (dbAppt) {
    const appointmentTime = dbAppt.start_time
      ? new Date(dbAppt.start_time).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })
      : '';
    Promise.allSettled([
      enqueueTask({
        type: 'payment_notification',
        payload: {
          customerId: dbAppt.customer_id,
          staffId: dbAppt.staff_id,
          appointmentId,
          customerName: 'Khách',
          commission,
          discountedTotal,
          appointmentDate: dbAppt.start_time,
          appointmentTime,
        },
      }),
      enqueueTask({
        type: 'reminder_check',
        payload: {},
      }),
    ]).catch(e => logger.error('[Background] Failed to enqueue background tasks', e));
  }

  revalidatePath('/staff');
  return { success: true, total: discountedTotal };
}

export async function submitReview(appointmentId: string, rating: number, tags: string[], comment: string = ""): ActionResult {
  const session = await getSession();
  if (!session || (session.user.role !== 'STAFF' && session.user.role !== 'MANAGER')) throw new Error('Unauthorized');
  const supabase = await createClient();
  const { error } = await supabase
    .from('reviews')
    .insert({
      appointment_id: appointmentId,
      rating,
      quick_tags: tags,
      comment: comment || null
    });
    
  if (error) return { success: false, error: error.message };
  revalidatePath('/staff');
  return { success: true };
}

// Stats
export async function getStaffStats(startDateStr?: string, endDateStr?: string) {
  const session = await getSession();
  if (!session || (session.user.role !== 'STAFF' && session.user.role !== 'MANAGER')) throw new Error('Unauthorized');
  
  const staffId = session.user.id;
  const supabase = await createClient();
  const today = new Date();
  
  const startRange = startDateStr ? new Date(startDateStr).toISOString() : startOfMonth(today).toISOString();
  const endRange = endDateStr ? new Date(endDateStr).toISOString() : endOfMonth(today).toISOString();

  const startRangeDay = startDateStr ? format(new Date(startDateStr), 'yyyy-MM-dd') : format(startOfMonth(today), 'yyyy-MM-dd');
  const endRangeDay = endDateStr ? format(new Date(endDateStr), 'yyyy-MM-dd') : format(endOfMonth(today), 'yyyy-MM-dd');

  try {
    // 1. Appointments this month
    const { data: appointments } = await supabase
      .from('appointments')
      .select(`
        id, total_amount, commission_amount, tip_amount, customer_id, customers(full_name),
        appointment_services(services(name))
      `)
      .eq('staff_id', staffId)
      .eq('status', 'COMPLETED')
      .gte('start_time', startRange)
      .lte('start_time', endRange)
      .limit(1000);

    // 1b. Treatment packages sold by this staff member this month
    const { data: mySoldPackages } = await supabase
      .from('customer_packages')
      .select(`
        id,
        purchased_at,
        commission_amount,
        treatment_packages!package_id ( id, name, price, commission_percentage )
      `)
      .eq('sold_by_staff_id', staffId)
      .gte('purchased_at', startRange)
      .lte('purchased_at', endRange)
      .limit(500);

    // 2. Attendance this month
    const { data: attendance } = await supabase
      .from('attendance')
      .select('id, staff_id, date, status, check_in_time')
      .eq('staff_id', staffId)
      .gte('date', startRangeDay)
      .lte('date', endRangeDay)
      .order('date', { ascending: false })
      .limit(100);

    let totalRevenue = 0;
    let totalCommission = 0;
    let totalTip = 0;
    
    const customerCount: Record<string, {name: string, count: number}> = {};
    const serviceCount: Record<string, number> = {};

    if (appointments) {
      appointments.forEach((app: any) => {
        totalRevenue += Number(app.total_amount) || 0;
        totalCommission += Number(app.commission_amount) || 0;
        totalTip += Number(app.tip_amount) || 0;

        if (app.customer_id) {
          if (!customerCount[app.customer_id]) {
            customerCount[app.customer_id] = { name: app.customers?.full_name || 'Khách', count: 0 };
          }
          customerCount[app.customer_id].count += 1;
        }
        
        app.appointment_services?.forEach((as: any) => {
          const sName = as.services?.name;
          if (sName) {
            serviceCount[sName] = (serviceCount[sName] || 0) + 1;
          }
        });
      });
    }

    if (mySoldPackages) {
      mySoldPackages.forEach((pkg: any) => {
        totalRevenue += Number(pkg.treatment_packages?.price) || 0;
        totalCommission += Number(pkg.commission_amount) || 0;
      });
    }

    const daysPresent = attendance?.filter((a: any) => a.status === 'PRESENT').length || 0;
    const daysAbsent = attendance?.filter((a: any) => a.status === 'ABSENT').length || 0;

    const topCustomers = Object.values(customerCount)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const topServices = Object.entries(serviceCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(e => ({ name: e[0], count: e[1] }));

    // 3. Fetch reviews for completed appointments served by this staff member
    let staffReviews: any[] = [];
    let avgRating = 5;
    
    const { data: reviews, error: reviewErr } = await supabase
      .from('reviews')
      .select(`
        id, rating, quick_tags, comment, created_at,
        appointments!inner(
          id, start_time, staff_id,
          customers(id, full_name, phone)
        )
      `)
      .eq('appointments.staff_id', staffId)
      .order('created_at', { ascending: false })
      .limit(500);

    if (!reviewErr && reviews) {
      staffReviews = reviews.map((r: any) => ({
        id: r.id,
        rating: r.rating,
        quickTags: r.quick_tags || [],
        comment: r.comment || '',
        createdAt: r.created_at,
        customerName: r.appointments?.customers?.full_name || 'Khách vãng lai',
        customerPhone: r.appointments?.customers?.phone || '',
        appointmentTime: r.appointments?.start_time
      }));
      
      if (reviews.length > 0) {
        const sumRating = reviews.reduce((sum: number, r: any) => sum + r.rating, 0);
        avgRating = Number((sumRating / reviews.length).toFixed(1));
      }
    }

    return {
      totalRevenue,
      totalCommission,
      totalTip,
      daysPresent,
      daysAbsent,
      topCustomers,
      topServices,
      totalCompleted: appointments?.length || 0,
      attendanceLogs: attendance || [],
      reviews: staffReviews,
      avgRating,
      reviewsCount: staffReviews.length,
      soldPackages: mySoldPackages || []
    };
    } catch {
    return {
      totalRevenue: 0, totalCommission: 0, totalTip: 0, daysPresent: 0, daysAbsent: 0, topCustomers: [], topServices: [], totalCompleted: 0, attendanceLogs: [], reviews: [], avgRating: 5, reviewsCount: 0
    };
  }
}

export async function changePassword(oldPassword: string, newPassword: string): ActionResult {
  const session = await getSession();
  if (!session) {
    return { success: false, error: 'Chưa đăng nhập hoặc phiên làm việc hết hạn' };
  }
  const userId = session.user.id;
  const supabase = await createClient();
  
  const { data: user, error: fetchErr } = await supabase
    .from('users')
    .select('password_hash')
    .eq('id', userId)
    .single();
    
  if (fetchErr || !user) {
    return { success: false, error: 'Không tìm thấy tài khoản người dùng trong hệ thống' };
  }
  
  if (!(await verifyPassword(oldPassword, user.password_hash))) {
    return { success: false, error: 'Mật khẩu cũ nhập vào không chính xác' };
  }
  
  const { error: updateErr } = await supabase
    .from('users')
    .update({ password_hash: await hashPassword(newPassword) })
    .eq('id', userId);
    
  if (updateErr) {
    return { success: false, error: 'Lỗi cập nhật mật khẩu mới: ' + updateErr.message };
  }

  revalidatePath('/staff');
  return { success: true };
}

export async function updateTip(appointmentId: string, newTipAmount: number): ActionResult {
  const session = await getSession();
  if (!session || (session.user.role !== 'STAFF' && session.user.role !== 'MANAGER')) {
    return { success: false, error: 'Bạn không có quyền thực hiện việc này.' };
  }

  const supabase = await createClient();
  const staffId = session.user.id;

  const { data: appt } = await supabase
    .from('appointments')
    .select('id, staff_id, start_time, status')
    .eq('id', appointmentId)
    .single();

  if (!appt) return { success: false, error: 'Không tìm thấy đơn hàng.' };
  if (appt.status !== 'COMPLETED') return { success: false, error: 'Chỉ được sửa tip cho đơn đã hoàn thành.' };
  if (appt.staff_id !== staffId) return { success: false, error: 'Bạn chỉ được sửa tip cho đơn của mình.' };

  const todayStr = new Date().toISOString().split('T')[0];
  const apptDate = new Date(appt.start_time).toISOString().split('T')[0];
  if (apptDate !== todayStr) return { success: false, error: 'Chỉ được sửa tip trong ngày hôm nay.' };

  const { error } = await supabase
    .from('appointments')
    .update({ tip_amount: newTipAmount })
    .eq('id', appointmentId);

  if (error) return { success: false, error: error.message };
  revalidatePath('/staff');
  return { success: true, newTip: newTipAmount };
}

export async function getCustomerPackagesDetailed(customerId: string) {
  const session = await getSession();
  if (!session) {
    return [];
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('customer_packages')
    .select(`
      id,
      total_sessions,
      remaining_sessions,
      status,
      purchased_at,
      commission_amount,
      treatment_packages!package_id (
        id,
        name,
        price,
        services (name)
      )
    `)
    .eq('customer_id', customerId)
    .order('purchased_at', { ascending: false })
    .limit(50);
  if (error) {
    logger.error("Lỗi lấy chi tiết gói của khách:", error instanceof Error ? error : undefined);
    return [];
  }
  return data || [];
}

export async function changePin(newPin: string): ActionResult {
  const session = await getSession();
  if (!session) {
    return { success: false, error: 'Chưa đăng nhập hoặc phiên làm việc hết hạn' };
  }
  
  if (!newPin || newPin.length < 4 || newPin.length > 6 || !/^\d+$/.test(newPin)) {
    return { success: false, error: 'Mã PIN phải từ 4 đến 6 chữ số' };
  }

  const userId = session.user.id;
  const supabase = await createClient();
  
  const hashedNewPin = await hashPassword(newPin);
  const { error: updateErr } = await supabase
    .from('users')
    .update({ pin_hash: hashedNewPin })
    .eq('id', userId);
    
  if (updateErr) {
    return { success: false, error: 'Lỗi cập nhật mã PIN mới: ' + updateErr.message };
  }

  revalidatePath('/staff');
  return { success: true };
}

