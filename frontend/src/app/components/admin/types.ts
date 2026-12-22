export interface AdminProfile {
  uid: string;
  email: string;
  name: string;
  picture: string;
}

export interface AdminSummary {
  charges: number;
  refundCount: number;
  effectivePaidCount: number;
  pendingPayoutCount: number;
  failedPayoutCount: number;
  grossCollected: number;
  refundedAmount: number;
  netCollected: number;
  platformFees: number;
  paystackFees: number;
  transferFees: number;
  estimatedProcessingCosts: number;
  grossProfit: number;
  netProfit: number;
  profitMarginPercent: number;
  vendorPayoutObligation: number;
  vendorPayoutCompleted: number;
  vendorPayoutPending: number;
  vendorPayoutFailed: number;
  vendorPayoutHeld: number;
}

export interface AdminPaymentVendor {
  id: string;
  username: string;
  email: string;
}

export interface AdminPayment {
  _id: string;
  id: string;
  title: string;
  date: string;
  time: string;
  duration: number;
  client: string;
  email: string;
  phone: string;
  appointmentStatus: string;
  vendor: AdminPaymentVendor;
  payment: {
    status: string;
    provider: string | null;
    amount: number;
    currency: string;
    baseAmount: number;
    platformFee: number;
    platformFeePercent: number;
    paystackFee: number;
    transferFee: number;
    vendorPayout: number;
    reference: string | null;
    paidAt: string | null;
    payoutStatus: string;
    payoutReference: string | null;
    payoutCompletedAt: string | null;
    payoutFailureReason: string | null;
    refundStatus: string;
    refundReference: string | null;
    refundAmount: number;
    refundedAt: string | null;
    refundFailureReason: string | null;
    codeIssuedAt: string | null;
    codeExpiresAt: string | null;
    codeRedeemedAt: string | null;
  };
  createdAt: string | null;
  updatedAt: string | null;
}

export interface OverviewSeriesPoint {
  bucket: string;
  label: string;
  grossCollected: number;
  refundedAmount: number;
  netCollected: number;
  platformFees: number;
  paystackFees: number;
  transferFees: number;
  estimatedProcessingCosts: number;
  netProfit: number;
  paymentCount: number;
  refundCount: number;
}

export interface TopVendor {
  userId: string;
  username: string;
  email: string;
  netVolume: number;
  platformFees: number;
  netProfit: number;
  refundedAmount: number;
  paidCount: number;
  refundCount: number;
}

export interface AdminOverview {
  range: {
    from: string;
    to: string;
    granularity: "day" | "month";
    previousFrom: string;
    previousTo: string;
  };
  summary: AdminSummary;
  previous: AdminSummary;
  series: OverviewSeriesPoint[];
  topVendors: TopVendor[];
  recentPayments: AdminPayment[];
  platform: { vendors: number; clients: number; appointments: number };
}

export interface VendorListItem {
  id: string;
  username: string;
  email: string;
  phoneNumber: string;
  createdAt: string | null;
  updatedAt: string | null;
  settingsSummary: {
    bookingMode: string;
    servicesCount: number;
    paymentsEnabled: boolean;
    paymentAmount: number;
    payoutVerified: boolean;
    payoutBankName: string;
  };
  stats: {
    appointments: number;
    paidCount: number;
    netVolume: number;
    platformFees: number;
    netProfit: number;
    pendingPayouts: number;
  };
}

export interface ClientListItem {
  id: string;
  name: string;
  email: string;
  phone: string;
  picture: string;
  createdAt: string | null;
  updatedAt: string | null;
  stats: {
    appointments: number;
    paidCount: number;
    totalSpent: number;
    lastAppointment: string | null;
  };
}

export interface ServiceItem {
  id: string;
  name: string;
  price: number;
}

export interface DayHours {
  enabled: boolean;
  start: string;
  end: string;
}

export interface VendorSettings {
  bookingMode: "meeting" | "booking";
  minNoticeDays: number;
  services: ServiceItem[];
  notifications: {
    emailReminders: boolean;
    reminder24h: boolean;
    whatsappNotifications: boolean;
  };
  availability: Record<string, DayHours>;
  payments: {
    enabled: boolean;
    amount: number;
    currency: string;
    providers: { type: string; enabled: boolean; sandbox?: boolean }[];
  };
  payout: {
    bankCode: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    recipientCode: string;
    verifiedAt: string | null;
  };
}

export interface VendorDetail {
  vendor: {
    id: string;
    username: string;
    email: string;
    phoneNumber: string;
    createdAt: string | null;
    updatedAt: string | null;
  };
  settings: VendorSettings;
  stats: AdminSummary & { appointments: number; clients: number };
  recentAppointments: AdminPayment[];
}

export interface PaymentsResponse {
  items: AdminPayment[];
  summary: AdminSummary;
  meta: { page: number; limit: number; total: number; pages: number };
}

export const DAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;
