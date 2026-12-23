import { MongoClient } from "mongodb";
import { prisma } from "../lib/prisma.js";

const BATCH_SIZE = 50;

function mongoDatabaseName(uri) {
  try {
    const pathname = new URL(uri).pathname.replace(/^\//, "");
    if (pathname) return pathname;
  } catch {
    // Fall through to the configured default.
  }
  return process.env.MONGODB_DB || "ifieware";
}

async function resolveCollection(db, candidates) {
  const existing = new Set(
    (await db.listCollections().toArray()).map((collection) => collection.name)
  );
  for (const candidate of candidates) {
    if (existing.has(candidate)) return db.collection(candidate);
  }
  return db.collection(candidates[0]);
}

function idOf(doc, field) {
  const value = doc[field] ?? doc._id?.toString();
  return value ? String(value) : null;
}

function appointmentData(doc) {
  return {
    id: idOf(doc, "id"),
    userId: doc.userId,
    clientId: doc.clientId ?? null,
    title: doc.title,
    date: doc.date,
    time: doc.time,
    duration: doc.duration,
    client: doc.client,
    email: doc.email,
    phone: doc.phone ?? "",
    type: doc.type,
    color: doc.color,
    notes: doc.notes ?? "",
    status: doc.status ?? "scheduled",
    reminder24hSentAt: doc.reminder24hSentAt ?? null,
    reminder24hWhatsAppSentAt:
      doc.reminder24hWhatsAppSentAt ??
      (doc.reminder24hSentAt && !doc.reminder24hWhatsAppSentAt
        ? doc.reminder24hSentAt
        : null),
    reminder1hSentAt: doc.reminder1hSentAt ?? null,
    services: doc.services ?? [],
    payment: doc.payment ?? {},
    createdAt: doc.createdAt ?? new Date(),
  };
}

function clientData(doc) {
  return {
    id: idOf(doc, "id"),
    email: doc.email,
    name: doc.name ?? "",
    picture: doc.picture ?? "",
    phone: doc.phone ?? "",
    createdAt: doc.createdAt ?? new Date(),
  };
}

function userData(doc) {
  return {
    id: idOf(doc, "id"),
    username: doc.username,
    email: doc.email,
    phoneNumber: doc.phoneNumber ?? "",
    createdAt: doc.createdAt ?? new Date(),
  };
}

function settingsData(doc) {
  return {
    userId: doc.userId,
    bookingMode: doc.bookingMode ?? "booking",
    minNoticeDays: doc.minNoticeDays ?? 2,
    services: doc.services ?? [],
    notifications: doc.notifications ?? {},
    payments: doc.payments ?? {},
    payout: doc.payout ?? {},
    availability: doc.availability ?? {},
    createdAt: doc.createdAt ?? new Date(),
  };
}

function authData(doc) {
  return {
    key: doc.key,
    value: doc.value,
    createdAt: doc.createdAt ?? new Date(),
  };
}

function inboundData(doc) {
  return {
    messageId: doc.messageId,
    chatId: doc.chatId ?? null,
    from: doc.from ?? null,
    senderName: doc.senderName ?? null,
    type: doc.type ?? null,
    text: doc.text ?? "",
    message: doc.message ?? {},
    timestampUnix: doc.timestampUnix ?? null,
    timestamp: doc.timestamp ?? null,
    receivedAt: doc.receivedAt ?? doc.createdAt ?? new Date(),
    createdAt: doc.createdAt ?? new Date(),
  };
}

function careData(doc) {
  return {
    id: doc._id.toString(),
    contactKey: doc.contactKey,
    kind: doc.kind,
    direction: doc.direction,
    chatId: doc.chatId ?? null,
    from: doc.from ?? null,
    to: doc.to ?? null,
    text: doc.text ?? "",
    messageId: doc.messageId ?? null,
    replyToMessageId: doc.replyToMessageId ?? null,
    requiresAction: doc.requiresAction ?? null,
    actionSummary: doc.actionSummary ?? null,
    actionPriority: doc.actionPriority ?? null,
    delivered: doc.delivered ?? null,
    deliveryError: doc.deliveryError ?? null,
    createdAt: doc.createdAt ?? new Date(),
  };
}

const collections = {
  users: { candidates: ["users"], map: userData },
  clients: { candidates: ["clients"], map: clientData },
  appointments: { candidates: ["appointments"], map: appointmentData },
  settings: { candidates: ["settings"], map: settingsData },
  whatsappAuthStates: {
    candidates: ["whatsappauthstates", "WhatsAppAuthStates"],
    map: authData,
  },
  whatsappInboundMessages: {
    candidates: ["whatsappinboundmessages", "WhatsAppInboundMessages"],
    map: inboundData,
  },
  whatsappCareMessages: {
    candidates: ["whatsappcaremessages", "WhatsAppCareMessages"],
    map: careData,
  },
};

const delegates = {
  users: prisma.user,
  clients: prisma.client,
  appointments: prisma.appointment,
  settings: prisma.settings,
  whatsappAuthStates: prisma.whatsAppAuthState,
  whatsappInboundMessages: prisma.whatsAppInboundMessage,
  whatsappCareMessages: prisma.whatsAppCareMessage,
};

const whereFields = {
  users: "id",
  clients: "id",
  appointments: "id",
  settings: "userId",
  whatsappAuthStates: "key",
  whatsappInboundMessages: "messageId",
  whatsappCareMessages: "id",
};

async function migrateCollection(db, name) {
  const { candidates, map } = collections[name];
  const collection = await resolveCollection(db, candidates);
  const docs = await collection.find({}).toArray();
  if (!docs.length) {
    console.log(`${name}: 0 documents`);
    return 0;
  }

  const delegate = delegates[name];
  const whereField = whereFields[name];
  let migrated = 0;

  for (let index = 0; index < docs.length; index += BATCH_SIZE) {
    const batch = docs.slice(index, index + BATCH_SIZE).map((doc) => {
      const data = map(doc);
      return delegate.upsert({
        where: { [whereField]: data[whereField] },
        update: data,
        create: data,
      });
    });
    await prisma.$transaction(batch);
    migrated += batch.length;
    if (index + BATCH_SIZE < docs.length) {
      console.log(`${name}: ${migrated}/${docs.length}`);
    }
  }

  console.log(`${name}: migrated ${migrated}/${docs.length}`);
  return migrated;
}

async function main() {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error(
      "MONGODB_URI is not set. Point it at the old MongoDB database, then run: npm run migrate:mongo"
    );
  }
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set for the PostgreSQL target.");
  }

  const mongoClient = new MongoClient(mongoUri);
  await mongoClient.connect();
  const db = mongoClient.db(mongoDatabaseName(mongoUri));

  try {
    await prisma.$connect();
    console.log(`Migrating MongoDB database "${db.databaseName}" to PostgreSQL...`);
    for (const name of Object.keys(collections)) {
      await migrateCollection(db, name);
    }
    console.log("Mongo to PostgreSQL migration complete.");
  } finally {
    await mongoClient.close();
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Migration failed:", error.message);
  process.exitCode = 1;
});