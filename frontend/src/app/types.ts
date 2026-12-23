import type { Video } from "lucide-react";

export type AppointmentType = "video" | "phone" | "in-person";
export type View = "month" | "week" | "day";
export type Section = "overview" | "calendar" | "appointments" | "clients" | "settings";

export type PaymentStatus =
  | "not_required"
  | "pending"
  | "paid"
  | "failed"
  | "refund_pending"
  | "refunded"
  | "cancelled";

export type PayoutStatus = "not_started" | "pending" | "completed" | "failed";
export type RefundStatus = "none" | "pending" | "processed" | "failed";

export interface PaymentBreakdown {
  baseAmount: number;
  platformFee: number;
  platformFeePercent: number;
  paystackFee: number;
  transferFee: number;
  clientTotal: number;
  vendorPayout: number;
}

export interface AppointmentPayment {
  status: PaymentStatus;
  provider?: string | null;
  amount?: number;
  currency?: string;
  baseAmount?: number;
  platformFee?: number;
  platformFeePercent?: number;
  paystackFee?: number;
  transferFee?: number;
  refundAmount?: number;
  vendorPayout?: number;
  reference?: string | null;
  checkoutUrl?: string | null;
  paidAt?: string | null;
  payoutStatus?: PayoutStatus;
  payoutReference?: string | null;
  payoutRecipientCode?: string | null;
  payoutFailureReason?: string | null;
  payoutCompletedAt?: string | null;
  refundStatus?: RefundStatus;
  refundReference?: string | null;
  refundedAt?: string | null;
  refundFailureReason?: string | null;
  codeIssuedAt?: string | null;
  codeExpiresAt?: string | null;
  codeRedeemedAt?: string | null;
  codeAttempts?: number;
  code?: string;
  codeState?: "active" | "redeemed" | "expired" | null;
}

export interface Appointment {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  duration: number; // minutes
  client: string;
  email: string;
  phone?: string;
  type: AppointmentType;
  color: string;
  notes?: string;
  status?: "scheduled" | "cancelled" | "completed";
  reminder24hSentAt?: string | null;
  reminder24hWhatsAppSentAt?: string | null;
  reminder1hSentAt?: string | null;
  clientId?: string | null;
  services?: BookedService[];
  payment?: AppointmentPayment;
}

export type PaymentProviderType = "paystack";

export interface PaymentProvider {
  type: PaymentProviderType;
  enabled: boolean;
  sandbox?: boolean;
}

export interface PaymentSettings {
  enabled: boolean;
  amount: number;
  currency: string;
  providers: PaymentProvider[];
}

export interface PayoutSettings {
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  recipientCode: string;
  verifiedAt: string | null;
}

// Public-safe payment config returned by /payments/config/:userId
export interface PublicPaymentConfig {
  enabled: boolean;
  amount: number;
  currency: string;
  platformConfigured: boolean;
  feePercent: number;
  providers: { type: PaymentProviderType; configured: boolean }[];
}

export interface ClientProfile {
  id: string;
  email: string;
  name: string;
  picture?: string;
  phone?: string;
}

export interface ClientAppointment extends Appointment {
  vendor: { id: string; name: string; email: string };
  canCancel: boolean;
  cancelReason: string;
  payment: AppointmentPayment;
}

export interface NotificationSettings {
  emailReminders: boolean;
  reminder24h: boolean;
  whatsappNotifications: boolean;
}

export interface DayAvailability {
  enabled: boolean;
  start: string;
  end: string;
}

export type BookingMode = "meeting" | "booking";

export interface Service {
  id: string;
  name: string;
  price: number;
}

export interface BookedService extends Service {
  quantity: number;
}

export interface UserSettings {
  notifications: NotificationSettings;
  availability: Record<string, DayAvailability>;
  payments?: PaymentSettings;
  payout?: PayoutSettings;
  bookingMode?: BookingMode;
  minNoticeDays?: number;
  services?: Service[];
}

export interface Toast {
  id: string;
  message: string;
  type: "success" | "error" | "info";
}

export type { Video };
