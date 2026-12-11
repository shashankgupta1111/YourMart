const memoryStore = new Map<string, string>();

const asyncStorageMock = {
  async getItem(key: string): Promise<string | null> {
    return memoryStore.get(key) ?? null;
  },
  async setItem(key: string, value: string): Promise<void> {
    memoryStore.set(key, value);
  },
  async removeItem(key: string): Promise<void> {
    memoryStore.delete(key);
  },
  async clear(): Promise<void> {
    memoryStore.clear();
  },
  __getSnapshot(): Record<string, string> {
    const out: Record<string, string> = {};
    memoryStore.forEach((value, key) => {
      out[key] = value;
    });
    return out;
  },
};

export default asyncStorageMock;
