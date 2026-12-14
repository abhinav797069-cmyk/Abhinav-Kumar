import React, { useState } from 'react';
import { AlertCircle, Bot, Loader2, RotateCcw, Send, ShieldCheck, Sparkles, User } from 'lucide-react';
import type { RoleId, UserAccount } from '../../domain/types';
import { t, type Language } from '../../i18n/translations';

export interface AiChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
}

interface AiAssistantViewProps {
  lang: Language;
  user: UserAccount;
  businessName: string;
  isOnline: boolean;
  isDemoData: boolean;
  onAskAi: (
    prompt: string,
    history: { role: 'user' | 'model'; text: string }[]
  ) => Promise<{ reply: string; model?: string }>;
}

function getQuickPrompts(role: RoleId, lang: Language): string[] {
  if (role === 'CUSTOMER') {
    return lang === 'hi'
      ? [
          'आज के पेट्रोल और डीजल रेट बताएं',
          'मेरी हाल की डिजिटल रसीदों का सारांश दें',
          'मेरी शिकायत टिकट की वर्तमान स्थिति क्या है?',
          'स्टेशन संपर्क और पते की जानकारी दें',
        ]
      : [
          "What are today's fuel prices at this station?",
          'Summarize my recent digital fuel receipts',
          'What is the status of my support complaints?',
          'Share station contact and address details',
        ];
  }

  if (role === 'OWNER' || role === 'MANAGER' || role === 'ACCOUNTANT') {
    return lang === 'hi'
      ? [
          'आज की बिक्री, भुगतान और क्लोजिंग रिपोर्ट का सारांश दें',
          'टैंक स्टॉक अलर्ट और भौतिक डिप अंतर जांचें',
          'लंबित स्वीकृतियाँ और आज के खर्च की समीक्षा करें',
          'मालिक के लिए आज की संक्षिप्त ब्रीफिंग लिखें',
        ]
      : [
          "Summarize today's sales, payment mix & closing status",
          'Check tank low-stock alerts & physical dip variances',
          "Review pending approvals & today's expenses",
          'Draft a concise daily owner briefing in Hindi',
        ];
  }

  return lang === 'hi'
    ? [
        'आज की शिफ्ट और ईंधन दरों का सारांश दें',
        'टैंक अलर्ट और मशीन स्थिति दिखाएं',
        'शिफ्ट हैंडओवर के मुख्य चरण क्या हैं?',
        'आज की बकाया जांच सूची बताएं',
      ]
    : [
        "Summarize today's active shift & fuel rates",
        'Check tank low-stock alerts & machine status',
        'What are the closing checklist steps for my shift?',
        'हिंदी में आज की शिफ्ट जानकारी दें',
      ];
}

function getRoleScopeNotice(role: RoleId, lang: Language): string {
  if (role === 'CUSTOMER') {
    return lang === 'hi'
      ? 'ग्राहक दायरा: केवल सार्वजनिक ईंधन दरें, स्टेशन जानकारी, और आपकी अपनी रसीदें/शिकायतें शामिल हैं।'
      : 'Customer Scope: Grounded only in public fuel rates, station info, and your own receipts & complaints.';
  }
  if (role === 'OWNER' || role === 'ACCOUNTANT') {
    return lang === 'hi'
      ? 'प्रबंधन दायरा: बिक्री, स्टॉक, खर्च, मशीनें और अधिकृत लाभ-हानि डेटा शामिल है।'
      : 'Management Scope: Grounded in live sales, tank stocks, expenses, machines, and authorized P&L data.';
  }
  return lang === 'hi'
    ? 'संचालन दायरा: आपकी भूमिका के अनुसार स्वीकृत बिक्री, स्टॉक और शिफ्ट रिकॉर्ड शामिल हैं।'
    : 'Operations Scope: Grounded in station sales, stock, and shift records permitted for your role.';
}

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

function FormattedAiText({ text, isUser }: { text: string; isUser: boolean }) {
  if (isUser) {
    return <p className="whitespace-pre-wrap">{text}</p>;
  }
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;
        if (/^#{1,3}\s+/.test(line)) {
          const headingText = line.replace(/^#{1,3}\s+/, '').replace(/\*\*/g, '');
          return (
            <div key={idx} className="font-display font-bold text-slate-900 dark:text-white pt-1.5">
              {headingText}
            </div>
          );
        }
        if (/^[-*•]\s+/.test(line)) {
          const itemText = line.replace(/^[-*•]\s+/, '');
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-blue-600 dark:text-blue-400 font-bold leading-relaxed">•</span>
              <span className="flex-1">{renderInlineBold(itemText)}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

export const AiAssistantView: React.FC<AiAssistantViewProps> = ({
  lang,
  user,
  businessName,
  isOnline,
  isDemoData,
  onAskAi,
}) => {
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isCustomer = user.role === 'CUSTOMER';
  const quickPrompts = getQuickPrompts(user.role, lang);
  const placeholderText = isCustomer
    ? lang === 'hi'
      ? 'आज के ईंधन रेट, अपनी रसीदों या शिकायतों के बारे में पूछें...'
      : "Ask about today's fuel rates, your digital receipts, or complaints..."
    : t(lang, 'aiPlaceholder');

  const sendPrompt = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || loading) return;

    if (!isOnline) {
      setErrorMsg(
        lang === 'hi'
          ? 'एआई सहायक के लिए इंटरनेट/ऑनलाइन मोड आवश्यक है। कृपया ऑनलाइन स्विच चालू करें।'
          : 'AI Assistant requires an online connection. Turn off Offline simulation mode to continue.'
      );
      return;
    }

    setErrorMsg(null);
    const userMsg: AiChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text: clean,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    };

    const historySnapshot = messages.slice(-8).map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await onAskAi(clean, historySnapshot);
      const aiMsg: AiChatMessage = {
        id: `msg-m-${Date.now()}`,
        role: 'model',
        text: res.reply,
        timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach Gemini AI service.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {t(lang, 'aiAssistantTitle')} · {businessName}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t(lang, 'aiAssistantSubtitle')}
            </p>
            <div className="mt-2 flex items-center gap-1.5 text-[11px] text-blue-700 dark:text-blue-400 font-medium">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {getRoleScopeNotice(user.role, lang)}
                {isDemoData ? ' (DEMO DATA)' : ''}
              </span>
            </div>
          </div>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setErrorMsg(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            {t(lang, 'aiClear')}
          </button>
        )}
      </section>

      {/* Quick Prompts */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
        <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {t(lang, 'aiQuickPrompts')}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {quickPrompts.map((qp) => (
            <button
              key={qp}
              type="button"
              disabled={loading}
              onClick={() => sendPrompt(qp)}
              className="text-left px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/60 hover:border-blue-400 dark:hover:border-blue-600 hover:bg-blue-50/50 dark:hover:bg-blue-950/30 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-60"
            >
              {qp}
            </button>
          ))}
        </div>
      </section>

      {/* Conversation Thread */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-[340px]">
        <div className="flex-1 p-4 sm:p-5 space-y-4 overflow-y-auto max-h-[520px]">
          {messages.length === 0 && !loading && (
            <div className="py-12 text-center space-y-2">
              <Bot className="w-8 h-8 mx-auto text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {isCustomer
                  ? lang === 'hi'
                    ? 'आज के ईंधन रेट या अपनी डिजिटल रसीदों के बारे में पूछें'
                    : "Ask about today's fuel rates, receipts, or support tickets"
                  : lang === 'hi'
                    ? 'स्टेशन संचालन या बिलिंग के बारे में कोई भी प्रश्न पूछें'
                    : 'Ask a question about station operations, stock, or billing'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {lang === 'hi'
                  ? 'ऊपर दिए गए त्वरित प्रश्नों में से एक चुनें या नीचे अपना प्रश्न लिखें।'
                  : 'Select one of the suggested prompts above or type your own question in English or Hindi below.'}
              </p>
            </div>
          )}

          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-4 h-4" aria-hidden="true" />
                  </div>
                )}
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-xs leading-relaxed space-y-1.5 ${
                    isUser
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <FormattedAiText text={msg.text} isUser={isUser} />
                  <div
                    className={`text-[10px] ${
                      isUser ? 'text-blue-100 text-right' : 'text-slate-400'
                    }`}
                  >
                    {msg.timestamp}
                  </div>
                </div>
                {isUser && (
                  <div className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-4 h-4" aria-hidden="true" />
                  </div>
                )}
              </div>
            );
          })}

          {loading && (
            <div className="flex items-center gap-2.5 text-xs text-blue-700 dark:text-blue-400 py-2">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>{t(lang, 'aiThinking')}</span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt(input);
          }}
          className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
        >
          <label htmlFor="ai-assistant-prompt" className="sr-only">
            {placeholderText}
          </label>
          <input
            id="ai-assistant-prompt"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={placeholderText}
            disabled={loading}
            maxLength={2000}
            className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            {t(lang, 'aiSend')}
          </button>
        </form>
      </section>
    </div>
  );
};
