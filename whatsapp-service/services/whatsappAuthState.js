import { BufferJSON, WAProto, initAuthCreds } from "@whiskeysockets/baileys";
import WhatsAppAuthState from "../models/WhatsAppAuthState.js";

async function writeData(key, data) {
  await WhatsAppAuthState.updateOne(
    { key },
    { $set: { value: JSON.stringify(data, BufferJSON.replacer) } },
    { upsert: true }
  );
}

async function readData(key) {
  const doc = await WhatsAppAuthState.findOne({ key }).lean();
  if (!doc?.value) return null;
  try {
    return JSON.parse(doc.value, BufferJSON.reviver);
  } catch {
    return null;
  }
}

async function removeData(key) {
  await WhatsAppAuthState.deleteOne({ key });
}

export async function clearMongoAuthState() {
  await WhatsAppAuthState.deleteMany({});
}

// Drop-in replacement for Baileys' useMultiFileAuthState that stores the auth
// state in MongoDB. Used on Render (and other ephemeral filesystems) so the
// linked WhatsApp session survives restarts and redeploys.
export async function useMongoAuthState() {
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
    clear: clearMongoAuthState,
  };
}
