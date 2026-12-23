-- CreateTable
CREATE TABLE "clients" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "picture" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointments" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "clientId" TEXT,
    "title" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "time" TEXT NOT NULL,
    "duration" INTEGER NOT NULL,
    "client" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "type" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "reminder24hSentAt" TIMESTAMP(3),
    "reminder24hWhatsAppSentAt" TIMESTAMP(3),
    "reminder1hSentAt" TIMESTAMP(3),
    "services" JSONB,
    "payment" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "userId" TEXT NOT NULL,
    "bookingMode" TEXT NOT NULL DEFAULT 'booking',
    "minNoticeDays" INTEGER NOT NULL DEFAULT 2,
    "services" JSONB,
    "notifications" JSONB,
    "payments" JSONB,
    "payout" JSONB,
    "availability" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "whatsapp_auth_states" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_auth_states_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "whatsapp_inbound_messages" (
    "messageId" TEXT NOT NULL,
    "chatId" TEXT,
    "from" TEXT,
    "senderName" TEXT,
    "type" TEXT,
    "text" TEXT NOT NULL DEFAULT '',
    "message" JSONB NOT NULL,
    "timestampUnix" INTEGER,
    "timestamp" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_inbound_messages_pkey" PRIMARY KEY ("messageId")
);

-- CreateTable
CREATE TABLE "whatsapp_care_messages" (
    "id" TEXT NOT NULL,
    "contactKey" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "chatId" TEXT,
    "from" TEXT,
    "to" TEXT,
    "text" TEXT NOT NULL DEFAULT '',
    "messageId" TEXT,
    "replyToMessageId" TEXT,
    "requiresAction" BOOLEAN,
    "actionSummary" TEXT,
    "actionPriority" TEXT,
    "delivered" BOOLEAN,
    "deliveryError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_care_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "clients_phone_idx" ON "clients"("phone");

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users"("email");

-- CreateIndex
CREATE INDEX "appointments_userId_idx" ON "appointments"("userId");

-- CreateIndex
CREATE INDEX "appointments_clientId_idx" ON "appointments"("clientId");

-- CreateIndex
CREATE INDEX "appointments_status_date_idx" ON "appointments"("status", "date");

-- CreateIndex
CREATE INDEX "whatsapp_inbound_messages_chatId_idx" ON "whatsapp_inbound_messages"("chatId");

-- CreateIndex
CREATE INDEX "whatsapp_inbound_messages_from_idx" ON "whatsapp_inbound_messages"("from");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_care_messages_messageId_key" ON "whatsapp_care_messages"("messageId");

-- CreateIndex
CREATE INDEX "whatsapp_care_messages_contactKey_idx" ON "whatsapp_care_messages"("contactKey");

-- CreateIndex
CREATE INDEX "whatsapp_care_messages_replyToMessageId_idx" ON "whatsapp_care_messages"("replyToMessageId");
