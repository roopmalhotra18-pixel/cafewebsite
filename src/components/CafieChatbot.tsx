import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Eye, MessageCircle, Send, X } from 'lucide-react';
import type { ChatbotConfig, MenuItem } from '../types/cafetina';
import { buildMenuAssistantFallback } from '../utils/offlineFallback';

interface CafieChatbotProps {
  config: ChatbotConfig;
  menu: MenuItem[];
  onInspectProduct: (item: MenuItem) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mentionedItemIds?: string[];
}

export function CafieChatbot({ config, menu, onInspectProduct }: CafieChatbotProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'greeting',
      role: 'assistant',
      text: config.greeting,
    },
  ]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'greeting') {
        return [{ id: 'greeting', role: 'assistant', text: config.greeting }];
      }
      return prev;
    });
  }, [config.greeting]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, typing, open]);

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || typing) return;
    setInput('');

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: clean,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setTyping(true);

    const replyWithMenuGuide = (notice: string) => {
      const fallback = buildMenuAssistantFallback(clean, menu, notice);
      setMessages((prev) => [
        ...prev,
        {
          id: `a_guide_${Date.now()}`,
          role: 'assistant',
          text: fallback.reply,
          mentionedItemIds: fallback.mentionedItemIds,
        },
      ]);
    };

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json') || res.status === 404) {
        replyWithMenuGuide(
          'Offline menu assistant (connect the backend server + GEMINI_API_KEY for live Gemini AI):'
        );
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 503) {
          replyWithMenuGuide(
            "Live Gemini AI is waiting for an API key — answering from CAFETINA's menu guide:"
          );
          return;
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: 'assistant',
            text: data.error || 'CAFIE is temporarily unavailable. Please try again shortly.',
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: 'assistant',
            text: data.reply,
            mentionedItemIds: Array.isArray(data.mentionedItemIds) ? data.mentionedItemIds : [],
          },
        ]);
      }
    } catch {
      replyWithMenuGuide(
        'Offline menu assistant (connect the backend server + GEMINI_API_KEY for live Gemini AI):'
      );
    } finally {
      setTyping(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.95 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="mb-3 w-[min(390px,calc(100vw-2.5rem))] h-[520px] rounded-2xl bg-white dark:bg-[#161913] border border-[#465a24]/25 dark:border-[#9cb36b]/35 shadow-2xl flex flex-col overflow-hidden"
            role="dialog"
            aria-label="CAFIE AI Concierge"
          >
            {/* Dark Espresso-Olive Boutique Header */}
            <div className="px-5 py-4 flex items-center justify-between bg-[#1f2419] text-white">
              <div>
                <div className="font-display text-lg font-semibold text-white">
                  Cafetina Concierge
                </div>
                <div className="text-[11px] text-[#c9df8a]">
                  {config.name} · Pasticceria &amp; Coffee Host
                </div>
              </div>
              <button
                onClick={() => setOpen(false)}
                aria-label="Close chat"
                className="w-8 h-8 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Messages */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3.5 text-sm bg-[#faf8f3] dark:bg-[#121510]">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] px-4 py-2.5 rounded-2xl leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510]'
                        : 'bg-white dark:bg-[#1e231a] border border-[#465a24]/14 dark:border-[#9cb36b]/20 text-[#1f2419] dark:text-[#f7f8f3] shadow-xs'
                    }`}
                  >
                    {m.text}
                  </div>
                  {m.mentionedItemIds && m.mentionedItemIds.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5 max-w-[85%]">
                      {m.mentionedItemIds.map((id) => {
                        const found = menu.find((item) => item.id === id);
                        if (!found) return null;
                        return (
                          <button
                            key={id}
                            onClick={() => onInspectProduct(found)}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-medium border border-[#465a24]/30 dark:border-[#9cb36b]/40 bg-white dark:bg-[#191d16] text-[#465a24] dark:text-[#9cb36b] hover:bg-[#465a24]/10 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>{found.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}

              {typing && (
                <div className="flex items-start">
                  <div className="px-4 py-2.5 rounded-2xl bg-white dark:bg-[#1e231a] border border-[#465a24]/14 dark:border-[#9cb36b]/20 text-xs text-[#6f7866] dark:text-[#c5cbbd]">
                    CAFIE is composing...
                  </div>
                </div>
              )}
            </div>

            {/* Quick suggestions */}
            {messages.length <= 2 && config.suggestions.length > 0 && (
              <div className="px-4 py-2 bg-[#faf8f3] dark:bg-[#121510] flex gap-1.5 overflow-x-auto">
                {config.suggestions.map((sug, i) => (
                  <button
                    key={i}
                    onClick={() => sendMessage(sug)}
                    className="px-3 py-1 rounded-full text-[11px] whitespace-nowrap bg-white dark:bg-[#191d16] border border-[#465a24]/20 dark:border-[#9cb36b]/28 text-[#4a5343] dark:text-[#c5cbbd] hover:border-[#465a24] cursor-pointer shrink-0"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            )}

            {/* Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="p-3 border-t border-[#465a24]/12 dark:border-[#9cb36b]/20 flex items-center gap-2 bg-white dark:bg-[#191d16]"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask CAFIE about tiramisu, allergens, orders..."
                className="flex-1 px-3 py-2 text-sm bg-transparent text-[#1f2419] dark:text-[#f7f8f3] placeholder:text-[#6f7866] focus:outline-none"
              />
              <button
                type="submit"
                disabled={typing || !input.trim()}
                aria-label="Send message to CAFIE"
                className="w-9 h-9 rounded-full flex items-center justify-center bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510] hover:bg-[#465a24] disabled:opacity-40 cursor-pointer transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Toggle CAFIE Assistant"
        className="inline-flex items-center gap-2.5 px-5 py-3.5 rounded-full bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510] shadow-xl hover:bg-[#465a24] dark:hover:bg-[#b4ca83] transition-colors cursor-pointer"
      >
        <MessageCircle className="w-4 h-4" />
        <span className="text-xs font-semibold">Cafetina Concierge</span>
      </button>
    </div>
  );
}
