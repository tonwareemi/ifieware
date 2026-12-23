import { prisma } from "./lib/prisma.js";

let connectionPromise = null;
let connected = false;

prisma.$on("disconnect", () => {
  connected = false;
});

export function isDatabaseConnected() {
  return connected;
}

export async function connectDatabase() {
  if (connectionPromise) return connectionPromise;
  connectionPromise = prisma
    .$connect()
    .then(() => {
      connected = true;
      console.log("WhatsApp service connected to PostgreSQL");
      return prisma;
    })
    .catch((error) => {
      connected = false;
      connectionPromise = null;
      throw error;
    });
  return connectionPromise;
}

export async function disconnectDatabase() {
  await prisma.$disconnect();
  connected = false;
}