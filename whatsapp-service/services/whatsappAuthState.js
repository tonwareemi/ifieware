import { BufferJSON, WAProto, initAuthCreds } from "@whiskeysockets/baileys";
import { prisma } from "../lib/prisma.js";

async function writeData(key, data) {
  const value = JSON.stringify(data, BufferJSON.replacer);
  await prisma.whatsAppAuthState.upsert({
    where: { key },
    update: { value },
    create: { key, value },
  });
}

async function readData(key) {
  const row = await prisma.whatsAppAuthState.findUnique({ where: { key } });
  if (!row?.value) return null;
  try {
    return JSON.parse(row.value, BufferJSON.reviver);
  } catch {
    return null;
  }
}

async function removeData(key) {
  try {
    await prisma.whatsAppAuthState.delete({ where: { key } });
  } catch (error) {
    if (error.code !== "P2025") throw error;
  }
}

export async function clearPostgresAuthState() {
  await prisma.whatsAppAuthState.deleteMany({});
}

// Drop-in replacement for Baileys' useMultiFileAuthState that stores the auth
// state in PostgreSQL via Prisma. Used on Render (and other ephemeral
// filesystems) so the linked WhatsApp session survives restarts and redeploys.
export async function usePostgresAuthState() {
  let creds = await readData("creds");
  if (!creds) {
    creds = initAuthCreds();
    await writeData("creds", creds);
  }

  const keys = {
    get: async (type, ids) => {
      const data = {};
      await Promise.all(
        ids.map(async (id) => {
          let value = await readData(`${type}-${id}`);
          if (type === "app-state-sync-key" && value) {
            value = WAProto.Message.AppStateSyncKeyData.fromObject(value);
          }
          data[id] = value;
        })
      );
      return data;
    },
    set: async (data) => {
      const tasks = [];
      for (const category in data) {
        for (const id in data[category]) {
          const value = data[category][id];
          const key = `${category}-${id}`;
          tasks.push(value ? writeData(key, value) : removeData(key));
        }
      }
      await Promise.all(tasks);
    },
  };

  return {
    state: { creds, keys },
    saveCreds: () => writeData("creds", creds),
    clear: clearPostgresAuthState,
  };
}