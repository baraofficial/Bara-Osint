import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  ArrowLeft,
  Send,
  Plus,
  Trash2,
  Copy,
  Check,
  Download,
  Loader2,
  AlertCircle,
  RotateCcw,
  Menu,
  ExternalLink,
  Compass,
  X,
} from 'lucide-react';
import { MenuId } from '../types';
import { fetchApiJson } from '../utils/api';
import { addHistory } from '../utils/history';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: string;
}

interface ChatSession {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
}

interface AiChatResponse {
  reply: string;
  model: string;
  respondedAt: string;
}

interface AiDetectivePageProps {
  onNavigate: (menu: MenuId) => void;
}

const STORAGE_KEY = 'baraosint_ai_chat_sessions';

const STARTER_PROMPTS = [
  {
    label: 'Lacak Username',
    prompt:
      'Jelaskan langkah OSINT sistematis untuk melacak sebuah username target di GitHub, GitLab, forum teknis, dan cara memverifikasi bahwa dua akun dimiliki orang yang sama.',
  },
  {
    label: 'Investigasi Email',
    prompt:
      'Bagaimana cara melakukan OSINT alamat email dari nol? Jelaskan cara cek MX/SPF/DMARC, Gravatar, PGP Keyserver, serta tanda email sekali pakai.',
  },
  {
    label: 'Analisis Alamat IP',
    prompt:
      'Bagaimana cara menganalisis alamat IP mencurigakan? Jelaskan cara membaca ASN, Reverse DNS (PTR), geolokasi, dan membedakan scanner biasa vs server C2.',
  },
  {
    label: 'Google Dorking Legal',
    prompt:
      'Berikan contoh operator Google Dorking yang paling berguna untuk audit domain publik, pencarian dokumen sensitif yang tak sengaja terindeks, dan subdomain recon.',
  },
  {
    label: 'Verifikasi Foto & EXIF',
    prompt:
      'Bagaimana langkah memeriksa keaslian foto menggunakan metadata EXIF, perceptual dHash, dan Reverse Image Search (Yandex, Google Lens, TinEye)?',
  },
  {
    label: 'Audit Kebocoran Data',
    prompt:
      'Apa perbedaan data breach database biasa dengan log infostealer di dark web, dan bagaimana langkah mitigasi jika email target ditemukan?',
  },
];

const QUICK_MODULES: Array<{ id: MenuId; label: string }> = [
  { id: 'username', label: 'Username Recon' },
  { id: 'people-graph', label: 'People & Social Graph' },
  { id: 'email-social', label: 'Email to Social' },
  { id: 'darkweb-scanner', label: 'Dark Web Breach' },
  { id: 'ip-lookup', label: 'IP Lookup' },
  { id: 'domain', label: 'Domain Intel' },
  { id: 'reverse-image', label: 'Reverse Image' },
  { id: 'metadata-extractor', label: 'Metadata EXIF' },
];

function createEmptySession(): ChatSession {
  return {
    id: `case-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: 'Investigasi Baru',
    updatedAt: new Date().toISOString(),
    messages: [],
  };
}

function loadSavedSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [createEmptySession()];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [createEmptySession()];
    return parsed.filter(
      (s: any) =>
        s &&
        typeof s.id === 'string' &&
        typeof s.title === 'string' &&
        Array.isArray(s.messages)
    );
  } catch {
    return [createEmptySession()];
  }
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-[#0A0A0D] border border-[#2B2B35] font-mono text-[12px] text-[#22D3EE]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const SafeMarkdownView: React.FC<{
  content: string;
  copiedKey: string | null;
  onCopy: (text: string, key: string) => void;
  msgId: string;
}> = ({ content, copiedKey, onCopy, msgId }) => {
  const blocks = useMemo(() => {
    const segments: Array<{ type: 'text' | 'code'; lang?: string; body: string }> = [];
    const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = fenceRegex.exec(content)) !== null) {
      if (match.index > lastIndex) {
        segments.push({ type: 'text', body: content.slice(lastIndex, match.index) });
      }
      segments.push({
        type: 'code',
        lang: match[1] || 'terminal',
        body: match[2].replace(/\n$/, ''),
      });
      lastIndex = fenceRegex.lastIndex;
    }

    if (lastIndex < content.length) {
      segments.push({ type: 'text', body: content.slice(lastIndex) });
    }
    return segments;
  }, [content]);

  return (
    <div className="space-y-2.5 text-[13.5px] leading-relaxed text-[#D8D8DF]">
      {blocks.map((block, bIdx) => {
        if (block.type === 'code') {
          const codeKey = `${msgId}-code-${bIdx}`;
          return (
            <div
              key={bIdx}
              className="rounded-lg bg-[#09090C] border border-[#262630] overflow-hidden my-2"
            >
              <div className="px-3 py-1.5 bg-[#111116] border-b border-[#22222B] flex items-center justify-between text-[11px] font-mono text-[#888894]">
                <span>{block.lang || 'terminal'}</span>
                <button
                  type="button"
                  onClick={() => onCopy(block.body, codeKey)}
                  className="text-[#22D3EE] hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  {copiedKey === codeKey ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Salin</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-3 overflow-x-auto text-[12px] font-mono text-emerald-300 leading-relaxed">
                <code>{block.body}</code>
              </pre>
            </div>
          );
        }

        const lines = block.body.split('\n');
        return (
          <div key={bIdx} className="space-y-1.5">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={lIdx} className="h-1" />;

              if (trimmed.startsWith('### ')) {
                return (
                  <h4 key={lIdx} className="text-sm font-bold text-[#A78BFA] pt-1">
                    {renderInlineFormatting(trimmed.slice(4))}
                  </h4>
                );
              }
              if (trimmed.startsWith('## ')) {
                return (
                  <h3 key={lIdx} className="text-sm font-bold text-white pt-1.5">
                    {renderInlineFormatting(trimmed.slice(3))}
                  </h3>
                );
              }
              if (trimmed.startsWith('# ')) {
                return (
                  <h2 key={lIdx} className="text-base font-bold text-white pt-1.5">
                    {renderInlineFormatting(trimmed.slice(2))}
                  </h2>
                );
              }
              if (/^[-*]\s+/.test(trimmed)) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-1">
                    <span className="text-[#22D3EE] font-mono select-none mt-0.5">›</span>
                    <div className="min-w-0 flex-1">
                      {renderInlineFormatting(trimmed.replace(/^[-*]\s+/, ''))}
                    </div>
                  </div>
                );
              }
              const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
              if (numMatch) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-1">
                    <span className="text-[#A78BFA] font-mono text-xs tabular-nums mt-0.5 shrink-0">
                      {numMatch[1]}
                    </span>
                    <div className="min-w-0 flex-1">{renderInlineFormatting(numMatch[2])}</div>
                  </div>
                );
              }

              return <p key={lIdx}>{renderInlineFormatting(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
};

export const AiDetectivePage: React.FC<AiDetectivePageProps> = ({ onNavigate }) => {
  const [sessions, setSessions] = useState<ChatSession[]>(loadSavedSessions);
  const [activeId, setActiveId] = useState<string>(() => loadSavedSessions()[0]?.id || '');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [lastFailedText, setLastFailedText] = useState<string | null>(null);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeId) || sessions[0],
    [sessions, activeId]
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions.slice(0, 20)));
    } catch {
      // Ignore storage quota errors
    }
  }, [sessions]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeSession?.messages.length, loading]);

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleNewSession = () => {
    if (loading) return;
    const fresh = createEmptySession();
    setSessions((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    setError(null);
    setLastFailedText(null);
    setDrawerOpen(false);
    textareaRef.current?.focus();
  };

  const handleDeleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (loading) return;
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      if (remaining.length === 0) {
        const fresh = createEmptySession();
        setActiveId(fresh.id);
        return [fresh];
      }
      if (activeId === id) {
        setActiveId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleResetActive = () => {
    if (!activeSession || loading) return;
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? {
              ...s,
              title: 'Investigasi Baru',
              updatedAt: new Date().toISOString(),
              messages: [],
            }
          : s
      )
    );
    setError(null);
    setLastFailedText(null);
  };

  const handleExportMarkdown = () => {
    if (!activeSession || activeSession.messages.length === 0) return;
    const lines = [
      `# ${activeSession.title}`,
      `Diekspor: ${new Date().toLocaleString('id-ID')}`,
      '',
      ...activeSession.messages.map((m) => {
        const speaker = m.role === 'user' ? 'Analis' : 'BARA AI (Detektif OSINT)';
        return `### ${speaker} (${new Date(m.createdAt).toLocaleTimeString('id-ID')})\n\n${m.text}\n`;
      }),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `osint-detective-${activeSession.id}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const sendMessage = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? input).trim();
    if (!text || loading || !activeSession) return;

    setError(null);
    setLastFailedText(null);
    if (!overridePrompt) setInput('');

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      createdAt: new Date().toISOString(),
    };

    const nextMessages = [...activeSession.messages, userMsg];
    const derivedTitle =
      activeSession.messages.length === 0
        ? text.slice(0, 42) + (text.length > 42 ? '...' : '')
        : activeSession.title;

    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? {
              ...s,
              title: derivedTitle,
              updatedAt: new Date().toISOString(),
              messages: nextMessages,
            }
          : s
      )
    );

    setLoading(true);
    try {
      const payload = await fetchApiJson<AiChatResponse>('/api/osint/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const modelMsg: ChatMessage = {
        id: `m-${Date.now()}`,
        role: 'model',
        text: payload.reply,
        createdAt: payload.respondedAt || new Date().toISOString(),
      };

      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSession.id
            ? {
                ...s,
                updatedAt: new Date().toISOString(),
                messages: [...nextMessages, modelMsg],
              }
            : s
        )
      );
      addHistory(text.slice(0, 48), 'AI Detektif OSINT', 'Konsultasi Aktif');
    } catch (err: any) {
      setError(err?.message || 'Gagal menerima respons dari AI Detektif.');
      setLastFailedText(text);
    } finally {
      setLoading(false);
    }
  };

  const retryLastFailed = () => {
    if (!lastFailedText || loading || !activeSession) return;
    // Remove the failed trailing user message so sendMessage appends cleanly once
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? {
              ...s,
              messages:
                s.messages[s.messages.length - 1]?.role === 'user' &&
                s.messages[s.messages.length - 1]?.text === lastFailedText
                  ? s.messages.slice(0, -1)
                  : s.messages,
            }
          : s
      )
    );
    const retryText = lastFailedText;
    setTimeout(() => void sendMessage(retryText), 0);
  };

  return (
    <div className="fixed inset-0 z-[60] flex flex-col h-[100dvh] w-screen bg-[#0B0B0E] overflow-hidden">
      {/* Top Full-Screen Workspace Header */}
      <div className="px-4 py-3 bg-[#121216] border-b border-[#24242C] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('osint-hub')}
            className="px-2.5 py-1.5 rounded-lg bg-[#1A1A20] hover:bg-[#24242E] border border-[#2A2A34] text-xs font-medium text-[#CCCCCC] hover:text-white flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap transition-colors"
            aria-label="Kembali ke Dashboard BARAOSINT"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            className="lg:hidden p-1.5 rounded-lg bg-[#1A1A20] border border-[#2A2A34] text-[#CCCCCC] hover:text-white cursor-pointer shrink-0"
            aria-label="Daftar sesi chat"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div className="w-8 h-8 rounded-lg bg-[#1D1730] border border-[#7C3AED]/50 flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4 text-[#22D3EE]" />
          </div>

          <div className="min-w-0">
            <h1 className="text-sm font-bold text-white truncate">
              AI Chat OSINT · Asisten Detektif
            </h1>
            <p className="text-[11px] text-[#888894] truncate hidden sm:block">
              Konsultasi teknik OSINT username, email, IP, domain, dorking &amp; analisis forensik
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportMarkdown}
            disabled={!activeSession || activeSession.messages.length === 0}
            className="px-3 py-1.5 rounded-lg bg-[#101014] hover:bg-[#1B1B22] disabled:opacity-40 border border-[#2A2A34] text-xs font-medium text-[#22D3EE] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Ekspor Catatan</span>
          </button>
          <button
            type="button"
            onClick={handleResetActive}
            disabled={loading || !activeSession || activeSession.messages.length === 0}
            className="px-3 py-1.5 rounded-lg bg-[#101014] hover:bg-[#1B1B22] disabled:opacity-40 border border-[#2A2A34] text-xs font-medium text-[#CCCCCC] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Bersihkan</span>
          </button>
        </div>
      </div>

      {/* Main Split: Case History Drawer + Chat Stream */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Mobile Drawer Overlay */}
        {drawerOpen && (
          <div
            className="fixed inset-0 bg-black/70 z-30 lg:hidden"
            onClick={() => setDrawerOpen(false)}
          />
        )}

        {/* Left Case Threads & Quick Pivot Sidebar */}
        <aside
          className={`w-[260px] bg-[#111115] border-r border-[#24242C] flex flex-col shrink-0 z-40 transition-transform duration-200 ${
            drawerOpen
              ? 'fixed inset-y-0 left-0 translate-x-0'
              : 'hidden lg:flex'
          }`}
        >
          <div className="p-3 border-b border-[#22222A] flex items-center gap-2">
            <button
              type="button"
              onClick={handleNewSession}
              disabled={loading}
              className="flex-1 px-3 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Investigasi Baru</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="lg:hidden p-2 rounded-lg text-[#888888] hover:text-white"
              aria-label="Tutup daftar sesi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
            <div>
              <div className="px-2 pb-1.5 text-[11px] font-semibold text-[#777784]">
                Riwayat Sesi ({sessions.length})
              </div>
              <div className="space-y-1">
                {sessions.map((s) => {
                  const isActive = s.id === activeSession?.id;
                  return (
                    <div
                      key={s.id}
                      onClick={() => {
                        setActiveId(s.id);
                        setError(null);
                        setDrawerOpen(false);
                      }}
                      className={`group px-2.5 py-2 rounded-lg border text-xs cursor-pointer flex items-center justify-between gap-2 transition-colors ${
                        isActive
                          ? 'bg-[#1B1726] border-[#7C3AED]/50 text-white'
                          : 'bg-transparent border-transparent text-[#9A9AA6] hover:bg-[#17171D] hover:text-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium">{s.title}</div>
                        <div className="text-[10px] font-mono text-[#6B6B78] tabular-nums mt-0.5">
                          {s.messages.length} pesan ·{' '}
                          {new Date(s.updatedAt).toLocaleDateString('id-ID')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteSession(s.id, e)}
                        className="opacity-0 group-hover:opacity-100 p-1 text-[#777784] hover:text-red-400 cursor-pointer shrink-0"
                        aria-label="Hapus sesi"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-[#202028]">
              <div className="px-2 pb-1.5 text-[11px] font-semibold text-[#777784] flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-[#22D3EE]" />
                <span>Eksekusi ke Modul</span>
              </div>
              <div className="space-y-1">
                {QUICK_MODULES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onNavigate(m.id)}
                    className="w-full px-2.5 py-1.5 rounded-md text-[11px] text-[#9A9AA6] hover:text-white hover:bg-[#17171D] flex items-center justify-between cursor-pointer text-left transition-colors"
                  >
                    <span className="truncate">{m.label}</span>
                    <ExternalLink className="w-3 h-3 text-[#22D3EE] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </aside>

        {/* Right Conversation Canvas */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#0B0B0E]">
          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
            {!activeSession || activeSession.messages.length === 0 ? (
              <div className="max-w-3xl mx-auto py-4 space-y-6">
                <div className="bg-[#131318] border border-[#262630] rounded-xl p-6 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#1D1730] border border-[#7C3AED]/50 flex items-center justify-center shrink-0">
                      <Bot className="w-5 h-5 text-[#22D3EE]" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-white">
                        BARA AI · Konsultan Investigasi OSINT
                      </h2>
                      <p className="text-xs text-[#888894]">
                        Tanyakan langkah investigasi target secara legal, query dorking, analisis IP/ASN, hingga korelasi akun.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-[#888894]">
                    Topik Panduan Cepat (Klik untuk Bertanya)
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {STARTER_PROMPTS.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => void sendMessage(item.prompt)}
                        className="p-3.5 rounded-xl bg-[#131318] hover:bg-[#191922] border border-[#24242E] hover:border-[#7C3AED]/50 text-left transition-colors cursor-pointer space-y-1 group"
                      >
                        <div className="text-xs font-bold text-[#22D3EE] group-hover:text-white flex items-center justify-between">
                          <span>{item.label}</span>
                          <ExternalLink className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100" />
                        </div>
                        <p className="text-[11px] text-[#8E8E9B] leading-relaxed line-clamp-2">
                          {item.prompt}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="max-w-3xl mx-auto space-y-4">
                {activeSession.messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const copyId = `msg-${msg.id}`;
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      {isUser ? (
                        <div className="max-w-[85%] sm:max-w-[78%] rounded-xl bg-[#1F1933] border border-[#7C3AED]/40 px-4 py-3 space-y-1">
                          <div className="flex items-center justify-between gap-4 text-[11px] text-[#A78BFA] font-mono">
                            <span>Analis</span>
                            <span className="tabular-nums opacity-75">
                              {new Date(msg.createdAt).toLocaleTimeString('id-ID', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <p className="text-[13.5px] text-white whitespace-pre-wrap leading-relaxed">
                            {msg.text}
                          </p>
                        </div>
                      ) : (
                        <div className="w-full rounded-xl bg-[#131318] border border-[#262630] p-4 space-y-2.5">
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#202028]">
                            <div className="flex items-center gap-2 text-xs">
                              <Bot className="w-3.5 h-3.5 text-[#22D3EE]" />
                              <span className="font-bold text-white">BARA AI Detektif</span>
                              <span className="text-[#555562]" aria-hidden="true">·</span>
                              <span className="font-mono text-[11px] text-[#777784] tabular-nums">
                                {new Date(msg.createdAt).toLocaleTimeString('id-ID', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleCopy(msg.text, copyId)}
                              className="text-[11px] font-mono text-[#888894] hover:text-[#22D3EE] flex items-center gap-1 cursor-pointer"
                            >
                              {copiedKey === copyId ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-400" />
                                  <span>Tersalin</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Salin</span>
                                </>
                              )}
                            </button>
                          </div>

                          <SafeMarkdownView
                            content={msg.text}
                            copiedKey={copiedKey}
                            onCopy={handleCopy}
                            msgId={msg.id}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}

                {loading && (
                  <div className="rounded-xl bg-[#131318] border border-[#262630] p-4 flex items-center gap-3 text-xs text-[#22D3EE] font-mono">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>Detektif OSINT sedang menyusun analisis &amp; langkah pelacakan...</span>
                  </div>
                )}

                {error && (
                  <div className="p-3.5 rounded-xl bg-red-950/30 border border-red-900/50 text-red-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                    {lastFailedText && (
                      <button
                        type="button"
                        onClick={retryLastFailed}
                        className="px-3 py-1.5 rounded-lg bg-red-900/40 hover:bg-red-900/60 border border-red-700/50 text-white font-semibold cursor-pointer self-start sm:self-auto whitespace-nowrap shrink-0"
                      >
                        Coba Ulang
                      </button>
                    )}
                  </div>
                )}

                <div ref={scrollEndRef} />
              </div>
            )}
          </div>

          {/* Bottom Prompt Composer */}
          <div className="p-3 sm:p-4 bg-[#121216] border-t border-[#24242C] shrink-0">
            <div className="max-w-3xl mx-auto">
              <div className="flex items-end gap-2.5 bg-[#0A0A0D] border border-[#2A2A34] focus-within:border-[#7C3AED] rounded-xl p-2">
                <textarea
                  ref={textareaRef}
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage();
                    }
                  }}
                  placeholder="Tanyakan cara cek username, investigasi email, analisis IP, Google Dork, atau langkah OSINT..."
                  className="flex-1 bg-transparent px-2.5 py-1.5 text-sm text-white placeholder-[#5C5C69] outline-none resize-none max-h-36"
                />
                <button
                  type="button"
                  onClick={() => void sendMessage()}
                  disabled={loading || !input.trim()}
                  className="px-4 py-2.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>Kirim</span>
                </button>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#666674] px-1">
                <span>Enter untuk kirim · Shift+Enter untuk baris baru</span>
                <span className="font-mono tabular-nums">{input.length}/4000</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
