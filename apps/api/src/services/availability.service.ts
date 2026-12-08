import { and, eq, gt, inArray, or, isNull } from 'drizzle-orm';

import {
  appointmentSlotReservations,
  branchHolidays,
  doctorBranchAssignments,
  doctorProfiles,
  doctorScheduleExceptions,
  doctorSchedules,
  hospitalBranches,
  hospitals,
  type MediSlotDatabase,
} from '@medislot/database';

export interface AvailableSlot {
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  slotStartUtc: string;
  slotEndUtc: string;
  available: boolean;
}

function parseTimeToMinutes(time: string): number {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return h * 60 + m;
}

function formatMinutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60)
    .toString()
    .padStart(2, '0');
  const m = (totalMinutes % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

/**
 * Converts a branch-local YYYY-MM-DD + HH:mm into a UTC Date using Intl.DateTimeFormat
 * so it remains DST-safe for any IANA timezone (default Asia/Kolkata).
 */
export function localDateTimeToUtc(dateStr: string, timeStr: string, timeZone: string): Date {
  const [year = 1970, month = 1, day = 1] = dateStr.split('-').map(Number);
  const [hour = 0, minute = 0] = timeStr.split(':').map(Number);

  // Initial guess in UTC
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute, 0, 0));
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(utcGuess);
  const getPart = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');

  const tzAsUtc = Date.UTC(
    getPart('year'),
    getPart('month') - 1,
    getPart('day'),
    getPart('hour') === 24 ? 0 : getPart('hour'),
    getPart('minute'),
    getPart('second'),
  );

  const offsetMs = tzAsUtc - utcGuess.getTime();
  return new Date(utcGuess.getTime() - offsetMs);
}

export function getDayOfWeekInTimezone(dateStr: string): number {
  const [year = 1970, month = 1, day = 1] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export async function getDoctorAvailability(
  db: MediSlotDatabase,
  doctorId: string,
  branchId: string,
  date: string,
) {
  const [assignment] = await db
    .select({
      assignmentId: doctorBranchAssignments.id,
      consultationFeePaise: doctorBranchAssignments.consultationFeePaise,
      branchTimezone: hospitalBranches.timezone,
      hospitalStatus: hospitals.verificationStatus,
      hospitalOpStatus: hospitals.operationalStatus,
      branchActive: hospitalBranches.isActive,
    })
    .from(doctorBranchAssignments)
    .innerJoin(hospitalBranches, eq(doctorBranchAssignments.branchId, hospitalBranches.id))
    .innerJoin(hospitals, eq(hospitalBranches.hospitalId, hospitals.id))
    .innerJoin(doctorProfiles, eq(doctorBranchAssignments.doctorId, doctorProfiles.id))
    .where(
      and(
        eq(doctorBranchAssignments.doctorId, doctorId),
        eq(doctorBranchAssignments.branchId, branchId),
        eq(doctorBranchAssignments.isActive, true),
      ),
    )
    .limit(1);

  if (
    !assignment ||
    assignment.hospitalStatus !== 'APPROVED' ||
    assignment.hospitalOpStatus !== 'ACTIVE' ||
    !assignment.branchActive
  ) {
    return {
      doctorId,
      branchId,
      date,
      timezone: 'Asia/Kolkata',
      isAvailable: false,
      reason: 'Doctor or branch is not active for booking.',
      slots: [] as AvailableSlot[],
    };
  }

  const timezone = assignment.branchTimezone || 'Asia/Kolkata';

  // Check branch holidays
  const [holiday] = await db
    .select()
    .from(branchHolidays)
    .where(and(eq(branchHolidays.branchId, branchId), eq(branchHolidays.holidayDate, date)))
    .limit(1);

  if (holiday) {
    return {
      doctorId,
      branchId,
      date,
      timezone,
      isAvailable: false,
      reason: `Branch holiday: ${holiday.name}`,
      slots: [] as AvailableSlot[],
    };
  }

  // Check doctor schedule exceptions
  const [exception] = await db
    .select()
    .from(doctorScheduleExceptions)
    .where(
      and(
        eq(doctorScheduleExceptions.doctorBranchAssignmentId, assignment.assignmentId),
        eq(doctorScheduleExceptions.exceptionDate, date),
      ),
    )
    .limit(1);

  if (
    exception &&
    (exception.exceptionType === 'LEAVE' ||
      exception.exceptionType === 'HOLIDAY' ||
      exception.exceptionType === 'UNAVAILABLE')
  ) {
    return {
      doctorId,
      branchId,
      date,
      timezone,
      isAvailable: false,
      reason: exception.reason ?? `Doctor unavailable (${exception.exceptionType})`,
      slots: [] as AvailableSlot[],
    };
  }

  const dayOfWeek = getDayOfWeekInTimezone(date);
  const schedules = await db
    .select()
    .from(doctorSchedules)
    .where(
      and(
        eq(doctorSchedules.doctorBranchAssignmentId, assignment.assignmentId),
        eq(doctorSchedules.dayOfWeek, dayOfWeek),
        eq(doctorSchedules.isActive, true),
      ),
    );

  if (schedules.length === 0 && exception?.exceptionType !== 'OVERRIDE_HOURS') {
    return {
      doctorId,
      branchId,
      date,
      timezone,
      isAvailable: false,
      reason: 'No recurring schedule configured for this day.',
      slots: [] as AvailableSlot[],
    };
  }

  // Active reservations
  const now = new Date();
  const activeReservations = await db
    .select({
      slotStartTime: appointmentSlotReservations.slotStartTime,
    })
    .from(appointmentSlotReservations)
    .where(
      and(
        eq(appointmentSlotReservations.doctorId, doctorId),
        eq(appointmentSlotReservations.branchId, branchId),
        eq(appointmentSlotReservations.appointmentDate, date),
        inArray(appointmentSlotReservations.status, ['HELD', 'CONFIRMED']),
        or(
          isNull(appointmentSlotReservations.expiresAt),
          gt(appointmentSlotReservations.expiresAt, now),
        ),
      ),
    );

  const reservedStarts = new Set(activeReservations.map((r) => r.slotStartTime));

  const windows =
    exception?.exceptionType === 'OVERRIDE_HOURS' &&
    exception.overrideStartTime &&
    exception.overrideEndTime
      ? [
          {
            startTime: exception.overrideStartTime,
            endTime: exception.overrideEndTime,
            slotDurationMinutes: 15,
          },
        ]
      : schedules.map((s) => ({
          startTime: s.startTime,
          endTime: s.endTime,
          slotDurationMinutes: 15,
        }));

  const slots: AvailableSlot[] = [];
  for (const win of windows) {
    const startMin = parseTimeToMinutes(win.startTime);
    const endMin = parseTimeToMinutes(win.endTime);
    const step = Math.max(5, win.slotDurationMinutes);

    for (let cursor = startMin; cursor + step <= endMin; cursor += step) {
      const slotStartTime = formatMinutesToTime(cursor);
      const slotEndTime = formatMinutesToTime(cursor + step);
      const slotStartUtc = localDateTimeToUtc(date, slotStartTime, timezone);
      const slotEndUtc = localDateTimeToUtc(date, slotEndTime, timezone);

      slots.push({
        startTime: slotStartTime,
        endTime: slotEndTime,
        slotStartUtc: slotStartUtc.toISOString(),
        slotEndUtc: slotEndUtc.toISOString(),
        available: !reservedStarts.has(slotStartTime) && slotStartUtc > now,
      });
    }
  }

  return {
    doctorId,
    branchId,
    date,
    timezone,
    isAvailable: slots.some((s) => s.available),
    slots,
  };
}
