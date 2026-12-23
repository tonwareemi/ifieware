// Client cancellation rules used by the customer-care assistant when
// answering appointment questions. Kept in sync with the main backend's
// backend/services/paymentFlow.js.
export function appointmentStartDate(appt) {
  return new Date(`${appt.date}T${appt.time}:00`);
}

export function canClientCancel(appt, now = new Date()) {
  if (!appt) return { ok: false, reason: "Appointment not found." };
  if (appt.status === "cancelled") {
    return { ok: false, reason: "This appointment is already cancelled." };
  }
  const p = appt.payment || {};
  if (
    p.codeRedeemedAt ||
    p.payoutStatus === "pending" ||
    p.payoutStatus === "completed"
  ) {
    return {
      ok: false,
      reason: "The code has already been verified. Please contact the vendor.",
    };
  }
  if (p.refundStatus === "pending" || p.refundStatus === "processed") {
    return { ok: false, reason: "A refund has already been initiated." };
  }
  if (now.getTime() >= appointmentStartDate(appt).getTime()) {
    return {
      ok: false,
      reason:
        "Appointments can only be cancelled before their start time. If the vendor does not verify your code, you will be refunded automatically 1 hour after the appointment time.",
    };
  }
  return { ok: true };
}
