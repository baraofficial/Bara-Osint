export interface HistoryEntry {
  id: number;
  query: string;
  module: string;
  time: string;
  status: string;
}

const STORAGE_KEY = 'baraosint_history';

export function getHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function addHistory(query: string, module: string, status: string): void {
  try {
    const current = getHistory();
    const now = new Date();
    const time = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const entry: HistoryEntry = {
      id: Date.now(),
      query,
      module,
      time,
      status,
    };

    const next = [entry, ...current].slice(0, 50);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function clearHistory(): void {
  localStorage.removeItem(STORAGE_KEY);
}
