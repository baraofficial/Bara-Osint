export async function fetchApiJson<T = any>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(input, init);
  const text = await res.text();

  let data: any = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      const preview = text.replace(/\s+/g, ' ').trim().slice(0, 100);
      throw new Error(
        `Server API mengembalikan respons non-JSON (HTTP ${res.status}): ${preview || 'Respons kosong'}`
      );
    }
  }

  if (!res.ok) {
    throw new Error(data?.error || data?.message || `Permintaan API gagal (HTTP ${res.status})`);
  }

  return data as T;
}
