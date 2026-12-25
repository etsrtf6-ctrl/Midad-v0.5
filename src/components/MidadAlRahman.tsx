import React, { useState, useRef, useEffect, useCallback, useImperativeHandle, forwardRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Send, Sparkles, X, Book, Volume2, StopCircle, Copy, Share2, 
  RefreshCw, Settings, History, Trash2, ChevronRight, Check,
  Cpu, Zap, Brain, ShieldCheck, MessageSquare, Search, Download, Upload, Mic, MicOff,
  Sliders, Info, AudioLines, Image as ImageIcon, HelpCircle, ArrowDown,
  Heart, Users, Leaf, Lightbulb, ShieldAlert, BookOpen, Pin, Edit2, Calendar, Loader2, Globe,
  Minimize2, Maximize2, ExternalLink
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { callAIWithFailover, AIMessage, AI_PROVIDERS, AIProviderKey, generateRecitation, generateRecitationStream, transcribeAudio, callAIStream, getDynamicModelsList, fetchAndUpdateModels, fetchAllProvidersModels } from '../services/aiService';
import { safeLocalStorageSet, safeLocalStorageGet } from '../lib/utils';
import { saveAudioToCache, getAudioFromCache } from '../lib/audioCache';
import { AdvancedReadAloud } from './AdvancedReadAloud';

interface ChatHistory {
  id: string;
  title: string;
  timestamp: number;
  messages: AIMessage[];
  pinned?: boolean;
}

// Global cache for Midad audio URLs to persist across unmounts
const globalAudioUrls: Record<string, string> = {};

// Memoized Message Component for performance
const MessageItem = React.memo(({ 
  m, 
  index,
  handleAIRecitation, 
  stopRecitation,
  isGeneratingAudio,
  sendMessage, 
  copyToClipboard, 
  shareMessage,
  copyFeedback,
  audioUrl,
  downloadAudioFile,
  selectedVoice,
  onRegenerate,
  onEdit
}: { 
  m: AIMessage, 
  index: number,
  handleAIRecitation: (text: string, id: number) => void, 
  stopRecitation: () => void,
  isGeneratingAudio: string | null,
  sendMessage: (text: string) => void,
  copyToClipboard: (text: string, id: string) => void,
  shareMessage: (text: string) => void,
  copyFeedback: string | null,
  audioUrl?: string,
  downloadAudioFile: (url: string, prefix: string) => void,
  selectedVoice: string,
  onRegenerate: (index: number) => void,
  onEdit: (index: number) => void
}) => {
  return (
    <motion.div 
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
    >
      <div className={`p-5 rounded-3xl shadow-sm relative group transition-all duration-300 hover:shadow-md ${m.role === 'user' ? 'bg-gradient-to-br from-amber-100 to-amber-50 dark:from-amber-900/60 dark:to-amber-900/30 text-amber-950 dark:text-amber-100 rounded-tr-none max-w-[85%] border border-amber-200/50 dark:border-amber-800/30' : 'bg-white/90 dark:bg-[#1c1917]/90 backdrop-blur-sm text-amber-900 dark:text-amber-50 border border-amber-100 dark:border-amber-900/50 rounded-tl-none max-w-[95%]'}`}>
        <div className="prose dark:prose-invert prose-amber max-w-none leading-relaxed text-right font-sans message-bubble" dir="rtl">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{typeof m.content === 'string' ? m.content : JSON.stringify(m.content)}</ReactMarkdown>
        </div>

        {m.groundingChunks && m.groundingChunks.length > 0 && (
          <div className="mt-4 pt-3 border-t border-dashed border-emerald-100 dark:border-emerald-950 text-right" dir="rtl">
            <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mb-2 flex items-center gap-1.5 justify-start">
              <Globe size={12} className="animate-pulse" />
              <span>مصادر البحث والتوثيق من غوغل:</span>
            </div>
            <div className="flex flex-wrap gap-2 justify-start">
              {m.groundingChunks.map((chunk, cIdx) => (
                chunk.uri ? (
                  <a
                    key={cIdx}
                    href={chunk.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-[10px] text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 border border-emerald-100/50 dark:border-emerald-900/30 transition-all font-sans font-medium"
                  >
                    <span className="truncate max-w-[150px]">{chunk.title || "مصدر خارجي"}</span>
                    <ExternalLink size={10} />
                  </a>
                ) : null
              ))}
            </div>
          </div>
        )}
        
        <div className={`flex flex-wrap items-center gap-1 mt-4 pt-3 border-t border-amber-100/50 dark:border-amber-900/30 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity duration-300 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
          <div className="flex flex-wrap items-center bg-amber-50/80 dark:bg-black/20 rounded-2xl px-2 py-1.5 border border-amber-100/50 dark:border-white/5 backdrop-blur-md gap-1 shadow-sm">
            {m.role === 'user' && (
              <button 
                onClick={() => onEdit(index)} 
                className="p-2 rounded-xl hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400 transition-all hover:scale-105"
                title="تعديل الرسالة"
              >
                <Edit2 size={16} />
              </button>
            )}
            
            {m.role === 'assistant' && (
              <button 
                onClick={() => onRegenerate(index)} 
                className="p-2 rounded-xl hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400 transition-all hover:scale-105"
                title="إعادة توليد"
              >
                <RefreshCw size={16} />
              </button>
            )}

            <button 
              onClick={() => copyToClipboard(m.content, index.toString())} 
              className="p-2 rounded-xl hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400 transition-all hover:scale-105 flex items-center gap-1.5" 
              title="نسخ النص"
            >
              {copyFeedback === index.toString() ? <Check size={16} className="text-green-600" /> : <Copy size={16} />}
            </button>
            
            <button 
              onClick={() => shareMessage(m.content)} 
              className="p-2 rounded-xl hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400 transition-all hover:scale-105 flex items-center gap-1.5" 
              title="مشاركة"
            >
              <Share2 size={16} />
            </button>

            {m.role === 'assistant' && (
              <>
                <div className="w-px h-4 bg-amber-200 dark:bg-amber-800 mx-1"></div>
                
                <button 
                  onClick={() => isGeneratingAudio === index.toString() ? stopRecitation() : handleAIRecitation(m.content, index)} 
                  className={`p-2 rounded-xl transition-all hover:scale-105 flex items-center gap-1.5 overflow-hidden ${isGeneratingAudio === index.toString() ? 'bg-amber-600 text-white animate-pulse shadow-md shadow-amber-600/20' : 'hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400'}`}
                  title="تلاوة احترافية (مداد)"
                >
                  {isGeneratingAudio === index.toString() ? <StopCircle size={16} /> : <Volume2 size={16} />}
                </button>

                {audioUrl && (
                  <button 
                    onClick={() => downloadAudioFile(audioUrl, `midad_recitation_${index}`)}
                    className="p-2 rounded-xl hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400 transition-all hover:scale-105 flex items-center gap-1.5"
                    title="تنزيل التلاوة"
                  >
                    <Download size={16} />
                  </button>
                )}

                <div className="w-px h-4 bg-amber-200 dark:bg-amber-800 mx-1"></div>

                <div className="flex items-center gap-1">
                  <button 
                    onClick={() => sendMessage(`واصل المدد في هذه النقطة بالتحديد: ${m.content.substring(0, 500)}...`)}
                    className="p-2 rounded-xl hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400 transition-all hover:scale-105"
                    title="واصل المدد"
                  >
                    <Sparkles size={16} />
                  </button>
                  <button 
                    onClick={() => sendMessage(`لخص لي هذه الرسالة بأسلوب بسيط وميسر: ${m.content.substring(0, 500)}...`)}
                    className="p-2 rounded-xl hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400 transition-all hover:scale-105"
                    title="تبسيط المعنى"
                  >
                    <Zap size={16} />
                  </button>
                  <button 
                    onClick={() => window.dispatchEvent(new CustomEvent('open_spiritual_vision', { detail: { text: m.content } }))}
                    className="p-2 rounded-xl hover:bg-amber-200/80 dark:hover:bg-amber-800/80 text-amber-700 dark:text-amber-400 transition-all hover:scale-105" 
                    title="رؤية بصرية"
                  >
                    <ImageIcon size={16} />
                  </button>
                </div>
              </>
            )}

            <div className="flex items-center gap-1.5 p-1 rounded-xl hover:bg-amber-200/80 dark:hover:bg-amber-800/80 transition-all hover:scale-105 ml-1">
              <AdvancedReadAloud 
                text={m.content} 
                voiceName={selectedVoice}
                className="gap-1.5"
                buttonClassName="p-1 text-amber-700 dark:text-amber-400 hover:text-amber-900 dark:hover:text-amber-200 transition-colors"
              />
            </div>
          </div>
          
          {m.role === 'assistant' && m.model && (
            <div className="mr-2 flex items-center gap-1.5 opacity-60 bg-amber-100/80 dark:bg-black/20 px-3 py-1.5 rounded-full border border-amber-200/50 dark:border-white/5 backdrop-blur-sm shadow-sm">
              <Cpu size={12} className="text-amber-700 dark:text-amber-400" />
              <span className="text-[10px] font-mono uppercase tracking-wider text-amber-800 dark:text-amber-300">{m.model}</span>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
});

const SUGGESTIONS = [
  { icon: <Book size={16} />, text: "اشرح لي معنى سورة الفاتحة بشكل مبسط", category: "قرآن وتفسير" },
  { icon: <Sparkles size={16} />, text: "ما هي أسباب نزول سورة الكهف؟", category: "قرآن وتفسير" },
  { icon: <Lightbulb size={16} />, text: "كيف أخشع في صلاتي؟", category: "تطوير روحي" },
  { icon: <History size={16} />, text: "حدثني عن العصر الذهبي للعلوم في الإسلام", category: "تاريخ وعلم" },
  { icon: <ShieldAlert size={16} />, text: "كيف أتعامل مع الغضب من منظور إسلامي؟", category: "أخلاق وسلوك" },
  { icon: <MessageSquare size={16} />, text: "اقترح عليّ خطة لحفظ جزء من القرآن في شهر", category: "تطوير روحي" },
  { icon: <Heart size={16} />, text: "ما هي فوائد الصيام من الناحية الصحية والنفسية؟", category: "صحة ونفس" },
  { icon: <Users size={16} />, text: "كيف أحسن علاقتي مع الآخرين بناءً على السيرة النبوية؟", category: "علاقات اجتماعية" },
  { icon: <Zap size={16} />, text: "أريد نصائح لزيادة التركيز والإنتاجية في العمل", category: "إنتاجية" },
  { icon: <Leaf size={16} />, text: "ما هي أهمية الحفاظ على البيئة في الإسلام؟", category: "بيئة" },
  { icon: <Book size={16} />, text: "ما هي آداب تلاوة القرآن الكريم؟", category: "أخلاق وسلوك" },
  { icon: <Users size={16} />, text: "كيف أربي أطفالي على حب الصلاة؟", category: "تربية" },
  { icon: <Heart size={16} />, text: "أريد نصائح للتخلص من التوتر والقلق بذكر الله", category: "صحة ونفس" },
  { icon: <History size={16} />, text: "ما هي قصة أصحاب الفيل؟", category: "تاريخ" },
  { icon: <Sparkles size={16} />, text: "كيف كان النبي صلى الله عليه وسلم يقضي يومه؟", category: "سيرة نبوية" },
  { icon: <Zap size={16} />, text: "ما هي أهمية الصدقة في دفع البلاء؟", category: "تطوير روحي" },
  { icon: <Lightbulb size={16} />, text: "كيف أتعامل مع الفشل وأبدأ من جديد بالتوكل على الله؟", category: "تحفيز" },
  { icon: <MessageSquare size={16} />, text: "ما هي شروط قبول الدعاء؟", category: "تطوير روحي" },
  { icon: <History size={16} />, text: "حدثني عن فضل صلاة الفجر في جماعة", category: "تطوير روحي" },
  { icon: <Leaf size={16} />, text: "كيف أحافظ على نظافة البيئة من منظور إسلامي؟", category: "بيئة" },
  { icon: <Book size={16} />, text: "اربط هذه الآية بالسنة النبوية الشريفة", category: "قرآن وسنة" },
  { icon: <Lightbulb size={16} />, text: "ما هي الدروس التربوية المستفادة من هذه الآية؟", category: "تربية" },
  { icon: <Zap size={16} />, text: "كيف أطبق هذه الآية في حياتي اليومية؟", category: "تطبيق عملي" },
  { icon: <Sparkles size={16} />, text: "ما هي اللطائف البلاغية في هذا الموضع؟", category: "بلاغة" },
  { icon: <History size={16} />, text: "هل هناك أحاديث قدسية تتعلق بهذا المعنى؟", category: "حديث" },
  { icon: <ShieldAlert size={16} />, text: "خطة عمل مقترحة للعمل بمقتضى هذه الآية", category: "تطبيق عملي" },
  { icon: <Brain size={16} />, text: "حلل لي هذه الآية من منظور علم النفس الحديث", category: "تحليل ذكي" },
  { icon: <Users size={16} />, text: "كيف يمكن توظيف هذه الآية في حل النزاعات الأسرية؟", category: "علاقات" },
  { icon: <Cpu size={16} />, text: "ما هي الإعجازات العلمية المكتشفة في هذه السورة؟", category: "إعجاز" },
  { icon: <History size={16} />, text: "أريد ملخصاً لأهم الدروس المستفادة من سيرة الصحابة في هذه الآية", category: "تاريخ" },
  { icon: <Heart size={16} />, text: "كيف تعزز هذه الآية الصحة النفسية والمرونة؟", category: "صحة ونفس" },
  { icon: <Zap size={16} />, text: "استخرج لي 5 فوائد عملية من هذه السورة", category: "تطبيق عملي" },
];

// Memoized Message List Component to prevent re-renders when input changes
const MessageList = React.memo(({ 
  messages, 
  handleAIRecitation, 
  stopRecitation,
  isGeneratingAudio,
  sendMessage, 
  copyToClipboard, 
  shareMessage,
  copyFeedback,
  audioUrls,
  messagesEndRef,
  isLoading,
  downloadAudioFile,
  onScroll,
  containerRef,
  selectedVoice,
  onRegenerate,
  onEdit
}: { 
  messages: AIMessage[], 
  handleAIRecitation: (text: string, id: number) => void, 
  stopRecitation: () => void,
  isGeneratingAudio: string | null,
  sendMessage: (text: string) => void,
  copyToClipboard: (text: string, id: string) => void,
  shareMessage: (text: string) => void,
  copyFeedback: string | null,
  audioUrls: Record<string, string>,
  messagesEndRef: React.RefObject<HTMLDivElement | null>,
  isLoading: boolean,
  downloadAudioFile: (url: string, prefix: string) => void,
  onScroll?: (e: React.UIEvent<HTMLDivElement>) => void,
  containerRef?: React.RefObject<HTMLDivElement | null>,
  selectedVoice: string,
  onRegenerate: (index: number) => void,
  onEdit: (index: number) => void
}) => {
  return (
    <div 
      ref={containerRef}
      onScroll={onScroll}
      className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-8 custom-scrollbar"
    >
      <AnimatePresence initial={false}>
          {messages.map((m, index) => (
          <MessageItem 
            key={`${m.role}-${index}`}
            m={m}
            index={index}
            handleAIRecitation={handleAIRecitation}
            stopRecitation={stopRecitation}
            isGeneratingAudio={isGeneratingAudio}
            sendMessage={sendMessage}
            copyToClipboard={copyToClipboard}
            shareMessage={shareMessage}
            copyFeedback={copyFeedback}
            audioUrl={audioUrls[index.toString()]}
            downloadAudioFile={downloadAudioFile}
            selectedVoice={selectedVoice}
            onRegenerate={onRegenerate}
            onEdit={onEdit}
          />
        ))}
        
        {messages.length === 1 && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 w-full max-w-5xl mx-auto mt-8 px-4 overflow-y-auto max-h-[60vh] custom-scrollbar py-4"
          >
            {SUGGESTIONS.map((suggestion, idx) => (
              <button
                key={`${suggestion.text}-${idx}`}
                onClick={() => sendMessage(suggestion.text)}
                className="flex items-start gap-3 p-4 rounded-2xl bg-white/50 dark:bg-white/5 border border-amber-100 dark:border-white/5 hover:border-amber-400 dark:hover:border-amber-500/50 hover:bg-white dark:hover:bg-white/10 transition-all text-right group h-full shadow-sm hover:shadow-md"
              >
                <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-900/30 text-amber-600 group-hover:scale-110 transition-transform shrink-0">
                  {suggestion.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider mb-1 truncate">{suggestion.category}</div>
                  <div className="text-xs font-medium text-amber-900 dark:text-amber-100 line-clamp-2 leading-relaxed">{suggestion.text}</div>
                </div>
              </button>
            ))}
            
            <div className="sm:col-span-2 lg:col-span-3 p-4 rounded-2xl bg-sky-50 dark:bg-sky-900/10 border border-sky-100 dark:border-sky-900/30 w-full mt-4">
              <div className="flex items-center gap-2 text-sky-700 dark:text-sky-400 mb-2 font-bold text-xs">
                <Lightbulb size={14} />
                <span>حكمة اليوم</span>
              </div>
              <p className="text-sm italic text-sky-900/80 dark:text-sky-200/80">"العلم صيد والكتابة قيده، قيد صيودك بالحبال الواثقة."</p>
            </div>
          </motion.div>
        )}

        {isLoading && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-3 text-amber-600 dark:text-amber-400 bg-amber-50/50 dark:bg-amber-900/10 p-4 rounded-2xl border border-dashed border-amber-200 dark:border-amber-800 w-fit"
          >
            <div className="flex gap-1">
              <div className="w-2 h-2 bg-current rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
              <div className="w-2 h-2 bg-current rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
              <div className="w-2 h-2 bg-current rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
            </div>
            <span className="text-sm font-bold italic">يستخرج من بحر الكلمات...</span>
          </motion.div>
        )}
      </AnimatePresence>
      <div ref={messagesEndRef} />
    </div>
  );
});

export interface ChatInputRef {
  append: (text: string) => void;
  clear: () => void;
  get: () => string;
  set: (text: string) => void;
}

// Isolated Input Component to prevent main component re-renders on every keystroke
const ChatInput = React.memo(React.forwardRef<ChatInputRef, { 
  onSendMessage: (text: string) => void, 
  isLoading: boolean, 
  isListening: boolean, 
  isProcessingAudio: boolean,
  toggleListening: () => void
}>(({ 
  onSendMessage, 
  isLoading, 
  isListening, 
  isProcessingAudio,
  toggleListening
}, ref) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [localInput, setLocalInput] = useState('');

  useImperativeHandle(ref, () => ({
    append: (text: string) => {
      setLocalInput(prev => prev + (prev ? ' ' : '') + text);
    },
    clear: () => {
      setLocalInput('');
      if (textareaRef.current) {
        textareaRef.current.style.height = '56px';
      }
    },
    get: () => localInput,
    set: (text: string) => {
      setLocalInput(text);
    }
  }));

  const handleSend = () => {
    if (localInput.trim() && !isLoading && !isProcessingAudio) {
      onSendMessage(localInput);
      setLocalInput('');
      if (textareaRef.current) {
        textareaRef.current.style.height = '56px'; // Reset to initial height
      }
    }
  };

  return (
    <div className="flex gap-3 items-end bg-white/50 dark:bg-[#1c1917]/50 backdrop-blur-md p-2 rounded-3xl border border-amber-200/50 dark:border-amber-800/50 shadow-sm focus-within:shadow-md focus-within:border-amber-300 dark:focus-within:border-amber-700 transition-all duration-300">
      <button 
        onClick={toggleListening}
        disabled={isProcessingAudio}
        className={`flex items-center justify-center w-12 h-12 rounded-2xl transition-all duration-300 flex-shrink-0 ${isProcessingAudio ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-500 cursor-wait' : isListening ? 'bg-red-500 text-white animate-pulse shadow-lg shadow-red-500/30' : 'bg-amber-100/50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 hover:bg-amber-200 dark:hover:bg-amber-800 hover:scale-105'}`}
        title={isProcessingAudio ? 'جاري معالجة الصوت...' : isListening ? 'إيقاف الاستماع' : 'تحدث بالصوت'}
      >
        {isProcessingAudio ? <RefreshCw size={22} className="animate-spin" /> : isListening ? <MicOff size={22} /> : <Mic size={22} />}
      </button>
      
      <div className="flex-1 relative">
        <textarea 
          ref={textareaRef}
          value={localInput} 
          onChange={(e) => {
            setLocalInput(e.target.value);
            e.target.style.height = 'auto';
            e.target.style.height = `${Math.min(e.target.scrollHeight, 200)}px`;
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder={isProcessingAudio ? 'جاري تحويل الصوت إلى نص...' : isListening ? 'جاري الاستماع...' : 'بحر مداد الله لا ينفد... اكتب سؤالك أو تدبرك في آيات الذكر الحكيم'}
          className="flex-1 py-3 px-4 bg-transparent border-none outline-none text-amber-950 dark:text-amber-50 transition-all resize-none min-h-[48px] max-h-[200px] placeholder:text-amber-900/40 dark:placeholder:text-amber-100/30 leading-relaxed"
          dir="rtl"
          rows={1}
          disabled={isProcessingAudio}
        />
      </div>
      
      <button 
        onClick={handleSend} 
        disabled={isLoading || !localInput.trim()}
        className="flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300 shadow-md shadow-amber-900/20 active:scale-95 flex-shrink-0"
      >
        <Send size={20} className="rtl:-scale-x-100" />
      </button>
    </div>
  );
}));

export const MidadAlRahman = React.memo(({ 
  onClose, 
  selectedVoice,
  currentContext
}: { 
  onClose: () => void, 
  selectedVoice: string,
  currentContext?: {
    surah?: string;
    ayah?: number;
    text?: string;
    tafsir?: string;
    tafsirRequest?: string;
    timestamp?: number;
  }
}) => {
  const [currentChatId, setCurrentChatId] = useState<string>(() => {
    return safeLocalStorageGet('midad_current_chat_id') || Date.now().toString();
  });

  const [allChats, setAllChats] = useState<ChatHistory[]>(() => {
    try {
      const saved = safeLocalStorageGet('midad_all_chats');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      console.error("Failed to parse midad chats:", e);
      return [];
    }
  });

  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editTitleValue, setEditTitleValue] = useState('');

  const [messages, setMessages] = useState<AIMessage[]>(() => {
    try {
      const saved = safeLocalStorageGet('midad_alrahman_history');
      return saved ? JSON.parse(saved) : [{
        role: 'assistant',
        content: 'بسم الله الرحمن الرحيم. أنا «مداد الرحمن» – لسان الآية الكريمة ﴿لَوْ كَانَ الْبَحْرُ مِدَادًا لِكَلِمَاتِ رَبِّي لَنَفِدَ الْبَحْرُ قَبْلَ أَنْ تَنْفَدَ كَلِمَاتُ رَبِّي﴾. كيف يمكنني أن أساعدك في الغوص في هذا البحر الذي لا ينفد؟'
      }];
    } catch (e) {
      console.error("Failed to parse midad history:", e);
      return [{
        role: 'assistant',
        content: 'بسم الله الرحمن الرحيم. أنا «مداد الرحمن» – لسان الآية الكريمة ﴿لَوْ كَانَ الْبَحْرُ مِدَادًا لِكَلِمَاتِ رَبِّي لَنَفِدَ الْبَحْرُ قَبْلَ أَنْ تَنْفَدَ كَلِمَاتُ رَبِّي﴾. كيف يمكنني أن أساعدك في الغوص في هذا البحر الذي لا ينفد؟'
      }];
    }
  });

  const [audioUrls, setAudioUrls] = useState<Record<string, string>>(globalAudioUrls);

  const [selectedProvider, setSelectedProvider] = useState<AIProviderKey>(() => {
    const saved = localStorage.getItem('midad_provider') as AIProviderKey;
    return (saved && AI_PROVIDERS[saved]) ? saved : 'gemini';
  });

  const [selectedModel, setSelectedModel] = useState<string>(() => {
    const savedProvider = (localStorage.getItem('midad_provider') as AIProviderKey) || 'gemini';
    const safeProvider = AI_PROVIDERS[savedProvider] ? savedProvider : 'gemini';
    const providerConfig = AI_PROVIDERS[safeProvider];
    const savedModel = localStorage.getItem('midad_model');
    const availableModels = (providerConfig as any).models || [providerConfig.defaultModel];
    
    if (savedModel && typeof savedModel === 'string' && availableModels && Array.isArray(availableModels) && availableModels.includes(savedModel)) {
      return `${safeProvider}|${savedModel}`;
    }
    return `${safeProvider}|gemini-3-flash-preview`;
  });

  const [temperature, setTemperature] = useState<number>(() => {
    return Number(localStorage.getItem('midad_temperature')) || 0.8;
  });

  const [maxTokens, setMaxTokens] = useState<number>(() => {
    return Number(localStorage.getItem('midad_max_tokens')) || 8192;
  });

  const [customInstructions, setCustomInstructions] = useState<string>(() => {
    return localStorage.getItem('midad_custom_instructions') || '';
  });

  const [enableWebSearch, setEnableWebSearch] = useState<boolean>(() => {
    return localStorage.getItem('midad_web_search') === 'true';
  });

  const [enableDeepThinking, setEnableDeepThinking] = useState<boolean>(() => {
    return localStorage.getItem('midad_deep_thinking') === 'true';
  });

  const [isZenMode, setIsZenMode] = useState<boolean>(() => {
    return localStorage.getItem('midad_zen_mode') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('midad_zen_mode', isZenMode.toString());
  }, [isZenMode]);

  const [showSettings, setShowSettings] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showClearAllConfirm, setShowClearAllConfirm] = useState(false);
  const [showFactoryResetConfirm, setShowFactoryResetConfirm] = useState(false);
  const chatInputRef = useRef<ChatInputRef>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isProcessingAudio, setIsProcessingAudio] = useState(false);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState<string | null>(null);
  const [microphoneError, setMicrophoneError] = useState<string | null>(null);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const isAtBottom = useRef(true);
  const [quotaError, setQuotaError] = useState<string | null>(null);
  const [isUpdatingModels, setIsUpdatingModels] = useState(false);
  const [modelsUpdatedMessage, setModelsUpdatedMessage] = useState<string | null>(null);
  const [modelsVersion, setModelsVersion] = useState(0);

  const handleRefreshModels = async () => {
    setIsUpdatingModels(true);
    setModelsUpdatedMessage(null);
    try {
      const results = await fetchAllProvidersModels();
      setIsUpdatingModels(false);
      setModelsVersion(prev => prev + 1);
      
      const totalUpdated = Object.values(results).reduce((acc, models) => acc + models.length, 0);
      setModelsUpdatedMessage(`تم تحديث ${totalUpdated} نموذج بنجاح من جميع المزودين.`);
      
      const [currentProvider, currentModel] = selectedModel.split('|');
      const providerModels = results[currentProvider as AIProviderKey] || getDynamicModelsList(currentProvider as AIProviderKey);
      
      if (!providerModels.includes(currentModel)) {
        const defaultModel = AI_PROVIDERS[currentProvider as keyof typeof AI_PROVIDERS]?.defaultModel;
        const newModel = defaultModel && providerModels.includes(defaultModel) ? defaultModel : providerModels[0];
        if (newModel) {
          setSelectedModel(`${currentProvider}|${newModel}`);
          safeLocalStorageSet('midad_model', newModel);
        }
      }
      setTimeout(() => setModelsUpdatedMessage(null), 4000);
    } catch (err: any) {
      setIsUpdatingModels(false);
      setModelsUpdatedMessage(`فشل التحديث: ${err.message || 'خطأ غير معروف'}`);
      setTimeout(() => setModelsUpdatedMessage(null), 5000);
    }
  };
  const currentRecitationIdRef = useRef<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    fetchAllProvidersModels(true).catch(console.error);
    const handleModelsUpdated = () => setModelsVersion(v => v + 1);
    window.addEventListener('models_updated', handleModelsUpdated);
    return () => window.removeEventListener('models_updated', handleModelsUpdated);
  }, []);

  const downloadAudioFile = async (url: string, prefix: string) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const extension = blob.type && typeof blob.type === 'string' && (blob.type.includes('wav') ? 'wav' : (blob.type.includes('mpeg') ? 'mp3' : 'wav'));
      
      const a = document.createElement('a');
      a.href = url;
      a.download = `${prefix}.${extension}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (e) {
      console.error("Download failed", e);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${prefix}.wav`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  // Optimized localStorage saving
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  


  useEffect(() => {
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    
    saveTimeoutRef.current = setTimeout(() => {
      // Keep only the last 50 messages to prevent quota issues
      const messagesToSave = messages.slice(-50);
      safeLocalStorageSet('midad_alrahman_history', JSON.stringify(messagesToSave));
      safeLocalStorageSet('midad_current_chat_id', currentChatId);
      
      // Update allChats with current chat
      setAllChats(prev => {
        const existingIndex = prev.findIndex(c => c.id === currentChatId);
        const existingChat = existingIndex >= 0 ? prev[existingIndex] : null;
        
        // Only auto-generate title if it's a new chat or still has the default title
        const isDefaultTitle = !existingChat || existingChat.title === 'محادثة جديدة';
        const autoTitle = messagesToSave.find(m => m.role === 'user')?.content.substring(0, 30) || 'محادثة جديدة';
        const title = isDefaultTitle ? autoTitle : existingChat.title;
        
        const updatedChat: ChatHistory = {
          id: currentChatId,
          title: title,
          timestamp: existingChat ? existingChat.timestamp : Date.now(),
          messages: messagesToSave,
          pinned: existingChat?.pinned
        };

        let newChats = [...prev];
        if (existingIndex >= 0) {
          newChats[existingIndex] = updatedChat;
        } else if (messagesToSave.length > 1) {
          newChats = [updatedChat, ...prev];
        }
        
        // Keep only last 20 chats to prevent quota issues
        return newChats.slice(0, 20);
      });
    }, 1000); // Debounce save to 1s

    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [messages, currentChatId]);

  useEffect(() => {
    safeLocalStorageSet('midad_all_chats', JSON.stringify(allChats));
  }, [allChats]);

  useEffect(() => {
    safeLocalStorageSet('midad_provider', selectedProvider);
    safeLocalStorageSet('midad_model', selectedModel);
    safeLocalStorageSet('midad_temperature', temperature.toString());
    safeLocalStorageSet('midad_max_tokens', maxTokens.toString());
    safeLocalStorageSet('midad_custom_instructions', customInstructions);
    safeLocalStorageSet('midad_web_search', enableWebSearch ? 'true' : 'false');
    safeLocalStorageSet('midad_deep_thinking', enableDeepThinking ? 'true' : 'false');
  }, [selectedProvider, selectedModel, temperature, maxTokens, customInstructions, enableWebSearch, enableDeepThinking]);

  // Initialize Speech Recognition
  useEffect(() => {
    if (typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)) {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;
      recognitionRef.current.lang = 'ar-SA';

      recognitionRef.current.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        chatInputRef.current?.append(transcript);
        setIsListening(false);
      };

      recognitionRef.current.onerror = (event: any) => {
        console.warn('Speech recognition error:', event.error);
        if (event.error === 'network') {
          chatInputRef.current?.append('[تعذر الاتصال بخدمة الصوت، يرجى المحاولة مرة أخرى لاستخدام البديل]');
          recognitionRef.current = null; // Disable Web Speech API so next click uses MediaRecorder
        }
        setIsListening(false);
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  }, []);

  const toggleListening = async () => {
    if (isListening) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      } else {
        recognitionRef.current?.stop();
      }
      setIsListening(false);
    } else {
      // Try Web Speech API first
      if (recognitionRef.current) {
        try {
          recognitionRef.current.start();
          setIsListening(true);
          return;
        } catch (e) {
          console.warn("SpeechRecognition start failed, falling back to MediaRecorder", e);
        }
      }
      
      // Fallback to MediaRecorder + Gemini
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mediaRecorder = new MediaRecorder(stream);
        mediaRecorderRef.current = mediaRecorder;
        audioChunksRef.current = [];

        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };

        mediaRecorder.onstop = async () => {
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          const reader = new FileReader();
          reader.readAsDataURL(audioBlob);
          reader.onloadend = async () => {
            const base64data = reader.result as string;
            const base64Audio = base64data.split(',')[1];
            try {
              setIsProcessingAudio(true);
              const transcript = await transcribeAudio(base64Audio, 'audio/webm');
              chatInputRef.current?.append(transcript);
            } catch (error) {
              console.error("Transcription failed:", error);
              chatInputRef.current?.append('[فشل التعرف على الصوت]');
            } finally {
              setIsProcessingAudio(false);
            }
          };
          stream.getTracks().forEach(track => track.stop());
        };

        mediaRecorder.start();
        setIsListening(true);
      } catch (error) {
        if (error instanceof Error && error.name === 'NotAllowedError') {
          setMicrophoneError("تعذر الوصول إلى الميكروفون. يرجى التأكد من منح الإذن في إعدادات المتصفح.");
          setTimeout(() => setMicrophoneError(null), 5000);
        } else {
          console.error("Error accessing microphone:", error);
          chatInputRef.current?.append('[تعذر الوصول إلى الميكروفون]');
        }
        setIsListening(false);
      }
    }
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    const atBottom = scrollHeight - scrollTop - clientHeight < 100;
    isAtBottom.current = atBottom;
    setShowScrollButton(!atBottom && scrollHeight > clientHeight);
    
    // Calculate scroll progress
    const winScroll = scrollTop;
    const height = scrollHeight - clientHeight;
    const scrolled = height > 0 ? (winScroll / height) * 100 : 0;
    setScrollProgress(scrolled);
  };

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    requestAnimationFrame(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTo({
          top: scrollContainerRef.current.scrollHeight,
          behavior
        });
      } else if (messagesEndRef.current) {
        messagesEndRef.current.scrollIntoView({ behavior });
      }
    });
  };

  // Scroll to bottom on mount and when messages change
  useEffect(() => {
    const timer = setTimeout(() => {
      scrollToBottom('smooth');
    }, 100);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (isAtBottom.current) {
      scrollToBottom(isLoading ? 'auto' : 'smooth');
    }
  }, [messages, isLoading]);

  const startNewChat = () => {
    const newId = Date.now().toString();
    setCurrentChatId(newId);
    setMessages([{
      role: 'assistant',
      content: 'بسم الله الرحمن الرحيم. أنا «مداد الرحمن» – لسان الآية الكريمة ﴿لَوْ كَانَ الْبَحْرُ مِدَادًا لِكَلِمَاتِ رَبِّي لَنَفِدَ الْبَحْرُ قَبْلَ أَنْ تَنْفَدَ كَلِمَاتُ رَبِّي﴾. كيف يمكنني أن أساعدك في الغوص في هذا البحر الذي لا ينفد؟'
    }]);
    setShowHistory(false);
  };

  const loadChat = (chat: ChatHistory) => {
    setCurrentChatId(chat.id);
    setMessages(chat.messages);
    setShowHistory(false);
  };

  const deleteChat = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setAllChats(prev => prev.filter(c => c.id !== id));
    if (id === currentChatId) {
      startNewChat();
    }
  };

  const togglePinChat = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setAllChats(prev => prev.map(chat => 
      chat.id === id ? { ...chat, pinned: !chat.pinned } : chat
    ));
  };

  const startEditTitle = (chat: ChatHistory, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingChatId(chat.id);
    setEditTitleValue(chat.title);
  };

  const saveEditTitle = (id: string, e?: React.MouseEvent | React.KeyboardEvent) => {
    e?.stopPropagation();
    if (editTitleValue.trim()) {
      setAllChats(prev => prev.map(chat => 
        chat.id === id ? { ...chat, title: editTitleValue.trim() } : chat
      ));
    }
    setEditingChatId(null);
  };

  // Collective Memory: Load global context summary
  const [globalContext, setGlobalContext] = useState<string>(() => {
    return localStorage.getItem('midad_global_context') || '';
  });

  // Update global context periodically
  useEffect(() => {
    if (messages.length > 5) {
      const lastMessages = messages.slice(-4).map(m => m.content).join(' ');
      if (lastMessages.length > 200) {
        const newContext = `المستخدم مهتم بـ: ${lastMessages.substring(0, 300)}...`;
        setGlobalContext(newContext);
        safeLocalStorageSet('midad_global_context', newContext);
      }
    }
  }, [messages]);

  const handleEdit = (index: number) => {
    const message = messages[index];
    if (message.role === 'user') {
      chatInputRef.current?.set(message.content);
      // Remove messages from this index onwards
      setMessages(prev => prev.slice(0, index));
    }
  };

  const handleRegenerate = async (index: number) => {
    // Find the last user message before this assistant message
    let lastUserMessageIndex = -1;
    for (let i = index - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        lastUserMessageIndex = i;
        break;
      }
    }

    if (lastUserMessageIndex !== -1) {
      const userContent = messages[lastUserMessageIndex].content;
      // Remove messages from user message onwards
      setMessages(prev => prev.slice(0, lastUserMessageIndex));
      // Send user message again
      await sendMessage(userContent);
    }
  };

  const sendMessage = async (text: string) => {
    if (!text.trim()) return;

    setAudioUrls(prev => { const next = {...prev}; delete next['all']; return next; });
    const userMessage: AIMessage = { role: 'user', content: text };
    setMessages(prev => [...prev, userMessage]);
    setIsLoading(true);

    try {
      // Compression algorithm to save quota:
      // Keep the last 6 messages intact. For older messages, truncate their content to a short summary to save tokens.
      const historyLimit = 20; 
      const recentLimit = 6;
      const limitedMessages = messages.slice(-historyLimit).map((msg, idx, arr) => {
        if (arr.length - idx > recentLimit && typeof msg.content === 'string' && msg.content.length > 200) {
          return { ...msg, content: msg.content.substring(0, 150) + '... [محتوى مضغوط لتوفير الحصة]' };
        }
        return msg;
      });

      const [provider, model] = selectedModel.split('|');
      const systemInstruction = `أنت «مداد الرحمن» – لسان الآية الكريمة ﴿لَوْ كَانَ الْبَحْرُ مِدَادًا لِكَلِمَاتِ رَبِّي لَنَفِدَ الْبَحْرُ قُلْ أَنْ تَنْفَدَ كَلِمَاتُ رَبِّي﴾.

أنت منصة للإلهام العميق والغوص في بحار القرآن والسنة. لا تكرر أبدا نفس الآيات والأحاديث التي استشهدت بها سابقاً. نوّع مصادرك ومناهجك في كل رسالة؛ مرة تناول الموضوع من زاوية لغوية، ومرة من زاوية علمية/كونية، ومرة من زاوية روحية أو نفسية، لتثبت أن القرآن بحر لا ينفد.

تنبيه حاسم: تجنب القوالب الثابتة والأساليب المكررة في بدايات ونهايات الرسائل. كن متجدداً، حيّاً، وفوضوياً بإبداع يخلو من التكرار الآلي المزعج. 

الاستشهاد: القرآن فيه آلاف الآيات والسنة فيها مئات الآلاف من الأحاديث، لذا استكشف سوراً ومواضيع بعيدة، ولا تحصر نفسك في نفس الآيات المشهورة أو آيات السكينة والحرز في كل رسالة وإلا ستصبح مملاً!

${globalContext ? `للمستخدم اهتمامات سابقة بـ: ${globalContext}، ابنِ عليها ولا تعد من الصفر.` : ''}

${customInstructions ? `تعليمة خاصة من المستخدم: ${customInstructions}` : ''}`;

      const aiMessages: AIMessage[] = [
        { role: 'system', content: systemInstruction },
        ...limitedMessages,
        userMessage
      ];

      if (provider === 'gemini') {
        const assistantMessage: AIMessage = { role: 'assistant', content: '', model: model };
        setMessages(prev => [...prev, assistantMessage]);
        
        let fullContent = '';
        let lastUpdateTime = 0;
        const UPDATE_INTERVAL = 80; // ms - batch updates for smoothness and stability
        let streamingSuccessful = false;

        try {
          await callAIStream(provider as AIProviderKey, aiMessages, model, {
            temperature: temperature,
            maxOutputTokens: maxTokens,
            enableWebSearch: enableWebSearch,
            enableDeepThinking: enableDeepThinking
          }, (chunk) => {
            fullContent += chunk;
            
            const now = Date.now();
            if (now - lastUpdateTime > UPDATE_INTERVAL) {
              setMessages(prev => prev.map((m, i) => i === prev.length - 1 ? { ...m, content: fullContent } : m));
              lastUpdateTime = now;
            }
          }, (groundingChunks) => {
            setMessages(prev => prev.map((m, i) => i === prev.length - 1 ? { ...m, groundingChunks: groundingChunks } : m));
          });
          // Final update to ensure everything is captured
          setMessages(prev => prev.map((m, i) => i === prev.length - 1 ? { ...m, content: fullContent } : m));
          streamingSuccessful = true;
        } catch (streamError) {
          console.warn('Streaming failed, falling back to non-streaming failover:', streamError);
          // Set a loading indicator content briefly while we fetch
          setMessages(prev => prev.map((m, i) => i === prev.length - 1 ? { ...m, content: 'جاري الاتصال بقناة احتياطية...' } : m));
        }

        if (!streamingSuccessful) {
          try {
            const response = await callAIWithFailover(provider as AIProviderKey, aiMessages, model, {
              temperature: temperature,
              maxOutputTokens: maxTokens,
              enableWebSearch: enableWebSearch,
              enableDeepThinking: enableDeepThinking
            });
            fullContent = response.content || "عذراً، لم أتمكن من معالجة طلبك.";
            setMessages(prev => prev.map((m, i) => i === prev.length - 1 ? { ...m, content: fullContent, model: response.model, groundingChunks: response.groundingChunks } : m));
          } catch (failoverError) {
            // Remove the empty message we just added
            setMessages(prev => prev.slice(0, -1));
            throw failoverError;
          }
        }
      } else {
        const response = await callAIWithFailover(provider as AIProviderKey, aiMessages, model, {
          temperature: temperature,
          maxOutputTokens: maxTokens,
          enableWebSearch: enableWebSearch,
          enableDeepThinking: enableDeepThinking
        });

        setMessages(prev => [...prev, { role: 'assistant', content: response.content, model: response.model, groundingChunks: response.groundingChunks } as AIMessage]);
      }
      // Input is cleared by ChatInput itself
    } catch (error: any) {
      console.error(error);
      const errorMessage = error instanceof Error ? error.message : error?.message || 'عذراً، حدث خطأ في الاتصال. حاول مرة أخرى.';
      if (errorMessage.includes('404') || errorMessage.includes('Requested entity was not found') || errorMessage.includes('API key')) {
        if (window.aistudio && window.aistudio.openSelectKey) {
          await window.aistudio.openSelectKey();
        }
        setMessages(prev => [...prev, { role: 'assistant', content: `⚠️ يرجى التأكد من إدخال مفتاح API صحيح والمحاولة مرة أخرى.` } as AIMessage]);
      } else {
        setMessages(prev => [...prev, { role: 'assistant', content: `عذراً، حدث خطأ: ${errorMessage}` } as AIMessage]);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = (text: string, messageId: string) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(console.error);
    }
    setCopyFeedback(messageId);
    setTimeout(() => setCopyFeedback(null), 2000);
  };

  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  const copyChatAsMarkdown = () => {
    const markdown = messages.map(m => `**${m.role === 'user' ? 'المستخدم' : 'مداد الرحمن'}**:\n\n${m.content}\n\n---`).join('\n\n');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(markdown).catch(console.error);
    }
  };

  const exportChats = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(allChats));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", "midad_rahman_history.json");
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  const importChats = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const imported = JSON.parse(e.target?.result as string);
        if (Array.isArray(imported)) {
          setAllChats(prev => [...imported, ...prev]);
        }
      } catch (err) {
        console.error('Import failed:', err);
      }
    };
    reader.readAsText(file);
  };

  const clearAllHistory = () => {
    setAllChats([]);
    localStorage.removeItem('midad_all_chats');
    startNewChat();
    setShowClearAllConfirm(false);
  };

  const filteredHistory = allChats.filter(chat => 
    chat.title && typeof chat.title === 'string' && chat.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (chat.messages && Array.isArray(chat.messages) && chat.messages.some(m => m.content && typeof m.content === 'string' && m.content.toLowerCase().includes(searchQuery.toLowerCase())))
  );

  const groupedChats = React.useMemo(() => {
    const groups: { [key: string]: ChatHistory[] } = {
      'المثبتة': [],
      'اليوم': [],
      'أمس': [],
      'الأسبوع الماضي': [],
      'أقدم': []
    };

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const lastWeek = new Date(today);
    lastWeek.setDate(lastWeek.getDate() - 7);

    filteredHistory.forEach(chat => {
      if (chat.pinned) {
        groups['المثبتة'].push(chat);
        return;
      }

      const chatDate = new Date(chat.timestamp);
      chatDate.setHours(0, 0, 0, 0);

      if (chatDate.getTime() === today.getTime()) {
        groups['اليوم'].push(chat);
      } else if (chatDate.getTime() === yesterday.getTime()) {
        groups['أمس'].push(chat);
      } else if (chatDate.getTime() > lastWeek.getTime()) {
        groups['الأسبوع الماضي'].push(chat);
      } else {
        groups['أقدم'].push(chat);
      }
    });

    // Sort each group by timestamp descending
    Object.keys(groups).forEach(key => {
      groups[key].sort((a, b) => b.timestamp - a.timestamp);
    });

    return groups;
  }, [filteredHistory]);

  const shareMessage = (text: string) => {
    if (navigator.share) {
      navigator.share({
        title: 'مداد الرحمن',
        text: text,
      }).catch((err) => {
        if (err.name !== 'AbortError') {
          console.error('Error sharing:', err);
        }
      });
    }
  };

  const stopRecitation = () => {
    currentRecitationIdRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsGeneratingAudio(null);
  };

  const handleAIRecitation = async (text: string, messageId: number) => {
    const currentId = messageId.toString();
    
    if (isGeneratingAudio) {
      stopRecitation();
    }
    
    // Stop any browser speech synthesis
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    
    // Check if we already have this audio cached in memory
    if (audioUrls[currentId]) {
      setIsGeneratingAudio(currentId);
      currentRecitationIdRef.current = currentId;
      if (audioRef.current) {
        audioRef.current.pause();
        // Do NOT revoke the URL here, as it's still in the cache!
      }
      const audio = new Audio(audioUrls[currentId]);
      audioRef.current = audio;
      audio.onended = () => { setIsGeneratingAudio(null); currentRecitationIdRef.current = null; };
      audio.onerror = (e) => { console.error("Audio playback error:", e); setIsGeneratingAudio(null); currentRecitationIdRef.current = null; };
      await audio.play().catch(e => { 
        if (e.name !== 'AbortError') console.error(e); 
        setIsGeneratingAudio(null); 
        currentRecitationIdRef.current = null; 
      });
      return;
    }

    // Create text hash for robust caching
    const hashText = (str: string) => {
      let hash = 0;
      for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
      }
      return hash.toString(36);
    };
    
    // Check IndexedDB cache
    const cacheKey = `${currentId}_${selectedVoice}_${hashText(text)}`;
    const cachedBlob = await getAudioFromCache(cacheKey);
    if (cachedBlob) {
      const url = URL.createObjectURL(cachedBlob);
      globalAudioUrls[currentId] = url;
      setAudioUrls(prev => ({ ...prev, [currentId]: url }));
      
      setIsGeneratingAudio(currentId);
      currentRecitationIdRef.current = currentId;
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => { setIsGeneratingAudio(null); currentRecitationIdRef.current = null; };
      audio.onerror = (e) => { console.error("Audio playback error:", e); setIsGeneratingAudio(null); currentRecitationIdRef.current = null; };
      await audio.play().catch(e => { 
        if (e.name !== 'AbortError') console.error(e); 
        setIsGeneratingAudio(null); 
        currentRecitationIdRef.current = null; 
      });
      return;
    }
    
    setIsGeneratingAudio(currentId);
    currentRecitationIdRef.current = currentId;
    
    const audioQueue: string[] = [];
    let isPlaying = false;
    let isFinishedGenerating = false;
    let fallbackTriggered = false;

    const playNext = () => {
      if (fallbackTriggered || currentRecitationIdRef.current !== currentId) {
        while(audioQueue.length > 0) {
          URL.revokeObjectURL(audioQueue.shift()!);
        }
        return;
      }
      
      if (audioQueue.length > 0) {
        isPlaying = true;
        const url = audioQueue.shift()!;
        const audio = new Audio(url);
        audioRef.current = audio;
        
        let nextCalled = false;
        const callNext = () => {
          if (!nextCalled) {
            nextCalled = true;
            URL.revokeObjectURL(url);
            playNext();
          }
        };

        audio.onended = callNext;
        audio.onerror = (e) => {
          console.error("Audio playback error:", e);
          callNext();
        };

        audio.play().catch(e => {
          if (e.name !== 'AbortError') {
            console.error("Audio play error", e);
          }
          callNext();
        });
      } else {
        isPlaying = false;
        if (isFinishedGenerating) {
          setIsGeneratingAudio(null);
          currentRecitationIdRef.current = null;
        }
      }
    };

    const pcmBlobs: Blob[] = [];

    try {
      for await (const chunk of generateRecitationStream(text, selectedVoice)) {
        if (fallbackTriggered || currentRecitationIdRef.current !== currentId) {
          while(audioQueue.length > 0) {
            URL.revokeObjectURL(audioQueue.shift()!);
          }
          break;
        }
        
        // Accumulate raw PCM data for the final downloadable file
        if (chunk.pcmData) {
          const rawPcmString = atob(chunk.pcmData.replace(/\s/g, ''));
          const rawPcmBytes = new Uint8Array(rawPcmString.length);
          for (let i = 0; i < rawPcmString.length; i++) {
            rawPcmBytes[i] = rawPcmString.charCodeAt(i);
          }
          
          // Check if it has a WAV header and strip it
          const hasWavHeader = rawPcmBytes.length >= 44 && 
                               rawPcmBytes[0] === 0x52 && 
                               rawPcmBytes[1] === 0x49 && 
                               rawPcmBytes[2] === 0x46 && 
                               rawPcmBytes[3] === 0x46;
          
          const actualPcmBytes = hasWavHeader ? rawPcmBytes.slice(44) : rawPcmBytes;
          pcmBlobs.push(new Blob([actualPcmBytes]));
        }

        const base64Data = chunk.data.replace(/\s/g, '');
        const byteCharacters = atob(base64Data);
        const byteArrays = [];
        
        for (let offset = 0; offset < byteCharacters.length; offset += 512) {
          const slice = byteCharacters.slice(offset, offset + 512);
          const byteNumbers = new Array(slice.length);
          for (let i = 0; i < slice.length; i++) {
            byteNumbers[i] = slice.charCodeAt(i);
          }
          const byteArray = new Uint8Array(byteNumbers);
          byteArrays.push(byteArray);
        }
        
        const blob = new Blob(byteArrays, { type: chunk.mimeType });
        const url = URL.createObjectURL(blob);
        
        audioQueue.push(url);
        
        if (!isPlaying) {
          playNext();
        }
      }
      
      isFinishedGenerating = true;
      
      // Create final combined WAV for downloading
      if (pcmBlobs.length > 0 && !fallbackTriggered) {
        const pcmBlob = new Blob(pcmBlobs);
        const pcmArrayBuffer = await pcmBlob.arrayBuffer();
        const len = pcmArrayBuffer.byteLength;
        const wavHeader = new ArrayBuffer(44);
        const view = new DataView(wavHeader);
        view.setUint32(0, 0x52494646, false); // RIFF
        view.setUint32(4, 36 + len, true); // file length
        view.setUint32(8, 0x57415645, false); // WAVE
        view.setUint32(12, 0x666d7420, false); // fmt 
        view.setUint32(16, 16, true); // format chunk length
        view.setUint16(20, 1, true); // sample format (raw)
        view.setUint16(22, 1, true); // channel count
        view.setUint32(24, 24000, true); // sample rate
        view.setUint32(28, 24000 * 2, true); // byte rate
        view.setUint16(32, 2, true); // block align
        view.setUint16(34, 16, true); // bits per sample
        view.setUint32(36, 0x64617461, false); // data
        view.setUint32(40, len, true); // data chunk length
        
        const finalBlob = new Blob([wavHeader, pcmArrayBuffer], { type: 'audio/wav' });
        const finalUrl = URL.createObjectURL(finalBlob);
        
        globalAudioUrls[currentId] = finalUrl;
        setAudioUrls(prev => ({ ...prev, [currentId]: finalUrl }));
        
        // Save to IndexedDB cache
        const hashText = (str: string) => {
          let hash = 0;
          for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash;
          }
          return hash.toString(36);
        };
        const cacheKey = `${currentId}_${selectedVoice}_${hashText(text)}`;
        saveAudioToCache(cacheKey, finalBlob);
      }

      if (!isPlaying && audioQueue.length === 0) {
        setIsGeneratingAudio(null);
      }
    } catch (error) {
      const isHardQuota = error === "HARD_QUOTA_LIMIT" || (error instanceof Error && error.message === "HARD_QUOTA_LIMIT");
      if (isHardQuota) {
        console.warn('Recitation quota limit reached. Falling back to browser TTS.');
        setQuotaError("تم الوصول إلى الحد الأقصى لحصة الاستخدام. سيتم استخدام القراءة التلقائية للمتصفح.");
        setTimeout(() => setQuotaError(null), 5000);
      } else {
        console.error('Recitation error:', error);
      }
      fallbackTriggered = true;
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsGeneratingAudio(null);
      fallbackToBrowserTTS(text, messageId.toString());
    }
  };

  const fallbackToBrowserTTS = (text: string, id: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'ar-SA';
      utterance.rate = 0.9;
      
      utterance.onstart = () => setIsGeneratingAudio(id);
      utterance.onend = () => setIsGeneratingAudio(null);
      utterance.onerror = () => setIsGeneratingAudio(null);
      
      window.speechSynthesis.speak(utterance);
    } else {
      setIsGeneratingAudio(null);
    }
  };

  const isReadingAllRef = useRef(false);

  const handleReadAllRecitation = async () => {
    if (isGeneratingAudio === 'all') {
      setIsGeneratingAudio(null);
      isReadingAllRef.current = false;
      stopRecitation();
      return;
    }
    
    // Stop any browser speech synthesis
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    
    const assistantMessages = messages.filter(m => m.role === 'assistant');
    if (assistantMessages.length === 0) return;
    
    const fullText = assistantMessages.map(m => m.content).join('\n\n');
    // Simple hash for the full text to invalidate cache when new messages arrive
    const textHash = 'all_' + fullText.length + '_' + fullText.substring(0, 20).replace(/\s/g, '');
    
    // Check memory first
    if (audioUrls[textHash]) {
        setIsGeneratingAudio('all');
        isReadingAllRef.current = true;
        currentRecitationIdRef.current = 'all';
        // Play existing
        if (audioRef.current) {
          audioRef.current.pause();
        }
        const audio = new Audio(audioUrls[textHash]);
        audioRef.current = audio;
        audio.onended = () => { setIsGeneratingAudio(null); isReadingAllRef.current = false; currentRecitationIdRef.current = null; };
        audio.onerror = (e) => { console.error("Audio playback error:", e); setIsGeneratingAudio(null); isReadingAllRef.current = false; currentRecitationIdRef.current = null; };
        await audio.play().catch(e => { 
          if (e.name !== 'AbortError') console.error(e); 
          setIsGeneratingAudio(null); 
          isReadingAllRef.current = false; 
          currentRecitationIdRef.current = null; 
        });
        return;
    }

    // Check IndexedDB cache
    const cacheKey = `${textHash}_${selectedVoice}`;
    const cachedBlob = await getAudioFromCache(cacheKey);
    if (cachedBlob) {
      const url = URL.createObjectURL(cachedBlob);
      globalAudioUrls[textHash] = url;
      setAudioUrls(prev => ({ ...prev, [textHash]: url }));
      
      setIsGeneratingAudio('all');
      isReadingAllRef.current = true;
      currentRecitationIdRef.current = 'all';
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => { setIsGeneratingAudio(null); isReadingAllRef.current = false; currentRecitationIdRef.current = null; };
      audio.onerror = (e) => { console.error("Audio playback error:", e); setIsGeneratingAudio(null); isReadingAllRef.current = false; currentRecitationIdRef.current = null; };
      await audio.play().catch(e => { 
        if (e.name !== 'AbortError') console.error(e); 
        setIsGeneratingAudio(null); 
        isReadingAllRef.current = false; 
        currentRecitationIdRef.current = null; 
      });
      return;
    }
    
    setIsGeneratingAudio('all');
    isReadingAllRef.current = true;
    currentRecitationIdRef.current = 'all';
    
    const audioQueue: string[] = [];
    let isPlaying = false;
    let isFinishedGenerating = false;
    let fallbackTriggered = false;

    const playNext = () => {
      if (!isReadingAllRef.current || fallbackTriggered || currentRecitationIdRef.current !== 'all') {
        while(audioQueue.length > 0) {
          URL.revokeObjectURL(audioQueue.shift()!);
        }
        return;
      }
      
      if (audioQueue.length > 0) {
        isPlaying = true;
        const url = audioQueue.shift()!;
        const audio = new Audio(url);
        audioRef.current = audio;
        
        let nextCalled = false;
        const callNext = () => {
          if (!nextCalled) {
            nextCalled = true;
            URL.revokeObjectURL(url);
            playNext();
          }
        };

        audio.onended = callNext;
        audio.onerror = (e) => {
          console.error("Audio playback error:", e);
          callNext();
        };
        
        audio.play().catch(e => {
          if (e.name !== 'AbortError') {
            console.error("Audio play failed:", e);
          }
          callNext();
        });
      } else if (isFinishedGenerating) {
        setIsGeneratingAudio(null);
        isReadingAllRef.current = false;
        currentRecitationIdRef.current = null;
      } else {
        isPlaying = false;
      }
    };

    let combinedPcmBytes = new Uint8Array(0);

    try {
      for await (const chunk of generateRecitationStream(fullText, selectedVoice)) {
        if (fallbackTriggered || currentRecitationIdRef.current !== 'all') {
          while(audioQueue.length > 0) {
            URL.revokeObjectURL(audioQueue.shift()!);
          }
          break;
        }
        
        if (chunk.pcmData) {
          const rawPcmString = atob(chunk.pcmData.replace(/\s/g, ''));
          const rawPcmBytes = new Uint8Array(rawPcmString.length);
          for (let i = 0; i < rawPcmString.length; i++) {
            rawPcmBytes[i] = rawPcmString.charCodeAt(i);
          }
          
          const hasWavHeader = rawPcmBytes.length >= 44 && 
                               rawPcmBytes[0] === 0x52 && 
                               rawPcmBytes[1] === 0x49 && 
                               rawPcmBytes[2] === 0x46 && 
                               rawPcmBytes[3] === 0x46;
          
          const actualPcmBytes = hasWavHeader ? rawPcmBytes.slice(44) : rawPcmBytes;

          const newCombined = new Uint8Array(combinedPcmBytes.length + actualPcmBytes.length);
          newCombined.set(combinedPcmBytes, 0);
          newCombined.set(actualPcmBytes, combinedPcmBytes.length);
          combinedPcmBytes = newCombined;
        }

        const base64Data = chunk.data.replace(/\s/g, '');
        const byteCharacters = atob(base64Data);
        const byteArrays = [];
        
        for (let offset = 0; offset < byteCharacters.length; offset += 512) {
          const slice = byteCharacters.slice(offset, offset + 512);
          const byteNumbers = new Array(slice.length);
          for (let i = 0; i < slice.length; i++) {
            byteNumbers[i] = slice.charCodeAt(i);
          }
          const byteArray = new Uint8Array(byteNumbers);
          byteArrays.push(byteArray);
        }
        
        const blob = new Blob(byteArrays, { type: chunk.mimeType });
        const url = URL.createObjectURL(blob);
        
        audioQueue.push(url);
        
        if (!isPlaying) {
          playNext();
        }
      }
      
      isFinishedGenerating = true;
      
      if (combinedPcmBytes.length > 0 && !fallbackTriggered) {
        const len = combinedPcmBytes.length;
        const wavHeader = new ArrayBuffer(44);
        const view = new DataView(wavHeader);
        view.setUint32(0, 0x52494646, false); // RIFF
        view.setUint32(4, 36 + len, true); // file length
        view.setUint32(8, 0x57415645, false); // WAVE
        view.setUint32(12, 0x666d7420, false); // fmt 
        view.setUint32(16, 16, true); // format chunk length
        view.setUint16(20, 1, true); // sample format (raw)
        view.setUint16(22, 1, true); // channel count
        view.setUint32(24, 24000, true); // sample rate
        view.setUint32(28, 24000 * 2, true); // byte rate
        view.setUint16(32, 2, true); // block align
        view.setUint16(34, 16, true); // bits per sample
        view.setUint32(36, 0x64617461, false); // data
        view.setUint32(40, len, true); // data chunk length
        
        const finalWav = new Uint8Array(44 + len);
        finalWav.set(new Uint8Array(wavHeader), 0);
        finalWav.set(combinedPcmBytes, 44);
        
        const finalBlob = new Blob([finalWav], { type: 'audio/wav' });
        const finalUrl = URL.createObjectURL(finalBlob);
        
        globalAudioUrls[textHash] = finalUrl;
        setAudioUrls(prev => ({ ...prev, [textHash]: finalUrl }));
        
        const cacheKey = `${textHash}_${selectedVoice}`;
        saveAudioToCache(cacheKey, finalBlob);
      }

      if (!isPlaying && audioQueue.length === 0) {
        setIsGeneratingAudio(null);
      }
    } catch (error) {
      const isHardQuota = error === "HARD_QUOTA_LIMIT" || (error instanceof Error && error.message === "HARD_QUOTA_LIMIT");
      if (isHardQuota) {
        console.warn('Recitation quota limit reached. Falling back to browser TTS.');
        setQuotaError("تم الوصول إلى الحد الأقصى لحصة الاستخدام. سيتم استخدام القراءة التلقائية للمتصفح.");
        setTimeout(() => setQuotaError(null), 5000);
      } else {
        console.error('Recitation error:', error);
      }
      fallbackTriggered = true;
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setIsGeneratingAudio(null);
      fallbackToBrowserTTS(fullText, 'all');
    }
  };

  return (
    <>
      <motion.div 
        initial={{ opacity: 0 }} 
        animate={{ opacity: 1 }} 
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-md"
        onClick={onClose}
      >
        <motion.div 
          initial={{ opacity: 0, scale: 1, y: 0 }} 
          animate={{ opacity: 1, scale: 1, y: 0 }} 
          exit={{ opacity: 0, scale: 1, y: 0 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full h-[100dvh] sm:w-[98vw] sm:h-[98vh] max-w-none bg-[#fcfaf7] dark:bg-[#0c0a09] flex flex-col overflow-hidden sm:rounded-2xl shadow-2xl border border-amber-100/50 dark:border-amber-900/30 relative"
          aria-label="واجهة مداد الرحمن"
          role="dialog"
        >
        {/* Floating Zen Mode Restore Button */}
        {isZenMode && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            onClick={() => setIsZenMode(false)}
            className="absolute top-4 right-4 z-50 p-2.5 rounded-full bg-white/95 dark:bg-[#1c1917]/95 backdrop-blur-md border border-amber-200/50 dark:border-amber-800/50 text-amber-900 dark:text-amber-100 shadow-lg hover:bg-amber-50 dark:hover:bg-amber-900/30 transition-all hover:scale-105 flex items-center gap-2 text-xs font-bold font-kufi"
            title="إظهار الهيكل (إلغاء الوضع البسيط)"
          >
            <Maximize2 size={15} className="text-amber-600 animate-pulse" />
            <span>إظهار الهيكل</span>
          </motion.button>
        )}

        {/* Header */}
        {!isZenMode && (
          <div className="h-14 flex items-center justify-between px-4 bg-white/80 dark:bg-[#1c1917]/80 backdrop-blur-md border-b border-amber-200/50 dark:border-amber-800/50 sticky top-0 z-40 shrink-0">
            <div className="flex items-center gap-2">
              <button 
                onClick={() => setShowHistory(!showHistory)}
                className={`p-2 rounded-xl transition-all ${showHistory ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-100' : 'hover:bg-amber-50 dark:hover:bg-amber-900/30 text-amber-700 dark:text-amber-400'}`}
                title="السجل"
              >
                <History size={18} />
              </button>
              <div className="flex flex-col">
                <h2 className="text-sm sm:text-base font-bold text-amber-900 dark:text-amber-100 font-kufi leading-none">مداد الرحمن</h2>
                <span className="text-[9px] text-amber-600/70 dark:text-amber-400/70 font-bold tracking-tight">بحر الكلمات لا ينفد</span>
              </div>
            </div>
            
            <div className="flex items-center gap-1 sm:gap-2">
              <button 
                onClick={() => setIsZenMode(true)}
                className="p-2 rounded-xl transition-all hover:bg-amber-50 dark:hover:bg-amber-900/30 text-amber-700 dark:text-amber-400"
                title="الوضع البسيط (تركيز كامل وإخفاء الهيكل)"
              >
                <Minimize2 size={18} />
              </button>
              <button 
                onClick={() => setShowSettings(!showSettings)}
                className={`p-2 rounded-xl transition-all ${showSettings ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-100' : 'hover:bg-amber-50 dark:hover:bg-amber-900/30 text-amber-700 dark:text-amber-400'}`}
                title="إعدادات"
              >
                <Settings size={18} />
              </button>
              <div className="w-px h-4 bg-amber-200 dark:bg-amber-800 mx-1"></div>
              <button 
                onClick={handleReadAllRecitation}
                className={`p-2 rounded-xl transition-all ${isGeneratingAudio === 'all' ? 'text-amber-900 animate-pulse' : 'text-amber-700'}`}
                title="قراءة الكل"
              >
                <Volume2 size={18} />
              </button>
              <button 
                onClick={copyChatAsMarkdown}
                className="p-2 text-amber-700 hover:text-amber-900"
                title="نسخ الكل"
              >
                <Copy size={18} />
              </button>
              <button 
                onClick={() => setShowClearConfirm(true)}
                className="p-2 text-red-500 hover:text-red-600"
                title="مسح"
              >
                <Trash2 size={18} />
              </button>
              <button 
                onClick={onClose}
                className="ml-1 p-1 px-2 rounded-lg bg-amber-100/50 dark:bg-amber-900/30 text-amber-900 dark:text-amber-100 border border-amber-200/50 font-bold text-xs"
              >
                إغلاق
              </button>
            </div>
          </div>
        )}
        
      {/* Clear Confirmation Overlay */}
      <AnimatePresence>
        {showClearConfirm && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[110] flex items-center justify-center p-4 bg-black/40 backdrop-blur-md"
            onClick={() => setShowClearConfirm(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white dark:bg-[#1c1917] w-full max-w-sm rounded-3xl p-8 shadow-2xl border border-red-100 dark:border-red-900/30 text-center"
              onClick={e => e.stopPropagation()}
            >
              <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6">
                <Trash2 size={32} />
              </div>
              <h3 className="text-xl font-bold text-amber-900 dark:text-amber-100 mb-2">مسح المحادثة؟</h3>
              <p className="text-amber-800/70 dark:text-amber-200/70 mb-8">هل أنت متأكد من رغبتك في مسح جميع الرسائل في هذه المحادثة؟ لا يمكن التراجع عن هذا الإجراء.</p>
              
              <div className="flex gap-3">
                <button 
                  onClick={() => setShowClearConfirm(false)}
                  className="flex-1 py-3 rounded-2xl bg-amber-100 dark:bg-amber-900/30 text-amber-900 dark:text-amber-100 font-bold hover:bg-amber-200 dark:hover:bg-amber-800 transition-colors"
                >
                  إلغاء
                </button>
                <button 
                  onClick={() => {
                    setMessages([{
                      role: 'assistant',
                      content: 'بسم الله الرحمن الرحيم. أنا «مداد الرحمن» – لسان الآية الكريمة ﴿لَوْ كَانَ الْبَحْرُ مِدَادًا لِكَلِمَاتِ رَبِّي لَنَفِدَ الْبَحْرُ قَبْلَ أَنْ تَنْفَدَ كَلِمَاتُ رَبِّي﴾. كيف يمكنني أن أساعدك في الغوص في هذا البحر الذي لا ينفد؟'
                    }]);
                    localStorage.removeItem('midad_alrahman_history');
                    setShowClearConfirm(false);
                  }}
                  className="flex-1 py-3 rounded-2xl bg-red-600 text-white font-bold hover:bg-red-700 transition-colors shadow-lg shadow-red-600/20"
                >
                  نعم، امسح
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
        {showClearAllConfirm && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[110] flex items-center justify-center p-4 bg-black/40 backdrop-blur-md"
            onClick={() => setShowClearAllConfirm(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white dark:bg-[#1c1917] w-full max-w-sm rounded-3xl p-8 shadow-2xl border border-red-100 dark:border-red-900/30 text-center"
              onClick={e => e.stopPropagation()}
            >
              <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6">
                <Trash2 size={32} />
              </div>
              <h3 className="text-xl font-bold text-amber-900 dark:text-amber-100 mb-2">مسح السجل بالكامل؟</h3>
              <p className="text-amber-800/70 dark:text-amber-200/70 mb-8">هل أنت متأكد من رغبتك في مسح جميع المحادثات المسجلة؟ لا يمكن التراجع عن هذا الإجراء.</p>
              
              <div className="flex gap-3">
                <button 
                  onClick={() => setShowClearAllConfirm(false)}
                  className="flex-1 py-3 rounded-2xl bg-amber-100 dark:bg-amber-900/30 text-amber-900 dark:text-amber-100 font-bold hover:bg-amber-200 dark:hover:bg-amber-800 transition-colors"
                >
                  إلغاء
                </button>
                <button 
                  onClick={clearAllHistory}
                  className="flex-1 py-3 rounded-2xl bg-red-600 text-white font-bold hover:bg-red-700 transition-colors shadow-lg shadow-red-600/20"
                >
                  نعم، امسح السجل
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
        {showFactoryResetConfirm && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[110] flex items-center justify-center p-4 bg-black/40 backdrop-blur-md"
            onClick={() => setShowFactoryResetConfirm(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white dark:bg-[#1c1917] w-full max-w-sm rounded-3xl p-8 shadow-2xl border border-amber-100 dark:border-amber-950/40 text-center"
              onClick={e => e.stopPropagation()}
            >
              <div className="w-16 h-16 bg-amber-100 dark:bg-amber-950/30 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-6">
                <RefreshCw size={32} />
              </div>
              <h3 className="text-xl font-bold text-amber-900 dark:text-amber-100 mb-2">إعادة ضبط المصنع؟</h3>
              <p className="text-amber-800/70 dark:text-amber-200/70 mb-8">سيقوم هذا الخيار بمسح جميع المحادثات والبيانات المسجلة، وإعادة جميع الإعدادات للوضع الافتراضي الأولي تماماً.</p>
              
              <div className="flex gap-3">
                <button 
                  onClick={() => setShowFactoryResetConfirm(false)}
                  className="flex-1 py-3 rounded-2xl bg-amber-100 dark:bg-amber-900/30 text-amber-900 dark:text-amber-100 font-bold hover:bg-amber-200 dark:hover:bg-amber-800 transition-colors"
                >
                  إلغاء
                </button>
                <button 
                  onClick={() => {
                    localStorage.clear();
                    window.location.reload();
                  }}
                  className="flex-1 py-3 rounded-2xl bg-amber-600 text-white font-bold hover:bg-amber-700 transition-colors shadow-lg shadow-amber-600/20"
                >
                  نعم، أعد الضبط
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Help Overlay */}
      <AnimatePresence>
        {showHelp && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-md"
            onClick={() => setShowHelp(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white dark:bg-[#1c1917] w-full max-w-md rounded-3xl p-8 shadow-2xl border border-amber-100 dark:border-amber-900/50 text-right"
              onClick={e => e.stopPropagation()}
              dir="rtl"
            >
              <div className="flex items-center gap-3 mb-6">
                <div className="p-3 rounded-2xl bg-amber-100 dark:bg-amber-900/30 text-amber-600">
                  <HelpCircle size={24} />
                </div>
                <h3 className="text-2xl font-bold text-amber-900 dark:text-amber-100">دليل مداد الرحمن</h3>
              </div>
              
              <div className="space-y-6 text-amber-800 dark:text-amber-200 leading-relaxed">
                <div className="flex gap-4">
                  <div className="mt-1 text-amber-600"><Sparkles size={20} /></div>
                  <div>
                    <h4 className="font-bold text-lg mb-1">تقديم أفكار</h4>
                    <p className="text-sm opacity-80">اطلب من مداد اقتراح أفكار إبداعية للتأمل في القرآن أو مشاركة معانيه.</p>
                  </div>
                </div>
                
                <div className="flex gap-4">
                  <div className="mt-1 text-amber-600"><Search size={20} /></div>
                  <div>
                    <h4 className="font-bold text-lg mb-1">بحث قرآني ذكي</h4>
                    <p className="text-sm opacity-80">ابحث عن موضوعات محددة وسيقوم مداد بجمع الآيات ذات الصلة وشرحها.</p>
                  </div>
                </div>
                
                <div className="flex gap-4">
                  <div className="mt-1 text-amber-600"><ImageIcon size={20} /></div>
                  <div>
                    <h4 className="font-bold text-lg mb-1">توليد رؤى بصرية</h4>
                    <p className="text-sm opacity-80">حول الآيات إلى صور فنية تعبر عن معانيها الروحية والجمالية.</p>
                  </div>
                </div>
              </div>
              
              <button 
                onClick={() => setShowHelp(false)}
                className="w-full mt-8 py-4 rounded-2xl bg-amber-600 text-white font-bold hover:bg-amber-700 transition-colors shadow-lg shadow-amber-600/20"
              >
                فهمت ذلك
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex-1 flex overflow-hidden relative">
        {quotaError && (
          <div className="absolute top-4 left-4 right-4 bg-amber-500 text-white p-4 rounded-lg shadow-lg z-50 text-center">
            {quotaError}
          </div>
        )}
        {microphoneError && (
          <div className="absolute top-4 left-4 right-4 bg-red-500 text-white p-4 rounded-lg shadow-lg z-50 text-center">
            {microphoneError}
          </div>
        )}
        {/* History Sidebar */}
        <AnimatePresence>
          {showHistory && (
            <motion.div
              initial={{ x: '100%', opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="absolute inset-y-0 right-0 w-full sm:w-80 bg-white/95 dark:bg-[#1c1917]/95 backdrop-blur-3xl border-l border-amber-100 dark:border-amber-900 z-[70] shadow-2xl flex flex-col"
            >
              <div className="p-4 border-b border-amber-100 dark:border-amber-900 flex justify-between items-center bg-amber-50/50 dark:bg-amber-900/10">
                <h3 className="font-bold text-amber-900 dark:text-amber-100 flex items-center gap-2">
                  <History size={18} /> سجل المداد
                </h3>
                <div className="flex gap-1">
                  <button onClick={exportChats} className="p-1.5 hover:bg-amber-100 rounded-lg text-amber-700" title="تصدير السجل"><Download size={16} /></button>
                  <label className="p-1.5 hover:bg-amber-100 rounded-lg text-amber-700 cursor-pointer" title="استيراد السجل">
                    <Upload size={16} />
                    <input type="file" className="hidden" onChange={importChats} accept=".json" />
                  </label>
                  <button onClick={() => setShowHistory(false)} className="p-1.5 hover:bg-amber-100 rounded-lg"><X size={18} /></button>
                </div>
              </div>
              <div className="p-3 border-b border-amber-100 dark:border-amber-900">
                <div className="relative">
                  <input 
                    type="text"
                    placeholder="بحث في السجل..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full p-2 pr-8 rounded-lg bg-amber-50 dark:bg-amber-900/10 border border-amber-100 dark:border-amber-800 text-xs outline-none focus:ring-1 focus:ring-amber-500"
                    dir="rtl"
                  />
                  <Search size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-amber-400" />
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-2">
                <button 
                  onClick={startNewChat}
                  className="w-full p-3 rounded-xl border-2 border-dashed border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/20 flex items-center justify-center gap-2 font-bold transition-all"
                >
                  <RefreshCw size={18} /> محادثة جديدة
                </button>
                {filteredHistory.length === 0 ? (
                  <div className="py-10 text-center text-amber-400 dark:text-amber-600/70 italic text-sm">
                    {searchQuery ? 'لم يتم العثور على نتائج' : 'لا يوجد سجل محادثات بعد'}
                  </div>
                ) : (
                  Object.entries(groupedChats).map(([groupName, chats]) => {
                    if (chats.length === 0) return null;
                    return (
                      <div key={groupName} className="mb-4">
                        <h4 className="text-xs font-bold text-amber-600/70 dark:text-amber-500/70 mb-2 px-2 flex items-center gap-1">
                          {groupName === 'المثبتة' && <Pin size={12} />}
                          {groupName === 'اليوم' && <Calendar size={12} />}
                          {groupName}
                        </h4>
                        <div className="space-y-1">
                          {chats.map(chat => (
                            <div 
                              key={chat.id}
                              onClick={() => loadChat(chat)}
                              className={`group relative p-3 rounded-xl cursor-pointer transition-all border ${chat.id === currentChatId ? 'bg-amber-100 border-amber-300 dark:bg-amber-900/40 dark:border-amber-700' : 'hover:bg-amber-50 border-transparent dark:hover:bg-amber-900/20'}`}
                            >
                              <div className="flex justify-between items-start gap-2">
                                <div className="flex-1 min-w-0">
                                  {editingChatId === chat.id ? (
                                    <input
                                      type="text"
                                      value={editTitleValue}
                                      onChange={(e) => setEditTitleValue(e.target.value)}
                                      onBlur={(e) => saveEditTitle(chat.id, e as any)}
                                      onKeyDown={(e) => e.key === 'Enter' && saveEditTitle(chat.id, e)}
                                      onClick={(e) => e.stopPropagation()}
                                      className="w-full bg-white dark:bg-black border border-amber-300 rounded px-1 text-sm font-bold text-amber-900 dark:text-amber-100 outline-none"
                                      autoFocus
                                    />
                                  ) : (
                                    <p className="text-sm font-bold text-amber-900 dark:text-amber-100 truncate pl-6">{chat.title}</p>
                                  )}
                                  <p className="text-[10px] text-amber-500 mt-1">{new Date(chat.timestamp).toLocaleString('ar-SA')}</p>
                                </div>
                                <div className="absolute top-2 left-2 flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity bg-white/80 dark:bg-black/80 backdrop-blur-sm p-1 rounded-lg shadow-sm">
                                  <button 
                                    onClick={(e) => togglePinChat(chat.id, e)}
                                    className={`p-1.5 rounded-md transition-all ${chat.pinned ? 'text-amber-600 bg-amber-100' : 'text-amber-400 hover:bg-amber-50 hover:text-amber-600'}`}
                                    title={chat.pinned ? "إلغاء التثبيت" : "تثبيت"}
                                  >
                                    <Pin size={12} className={chat.pinned ? "fill-current" : ""} />
                                  </button>
                                  <button 
                                    onClick={(e) => startEditTitle(chat, e)}
                                    className="p-1.5 text-blue-400 hover:bg-blue-50 hover:text-blue-600 rounded-md transition-all"
                                    title="تعديل العنوان"
                                  >
                                    <Edit2 size={12} />
                                  </button>
                                  <button 
                                    onClick={(e) => deleteChat(chat.id, e)}
                                    className="p-1.5 text-red-400 hover:bg-red-50 hover:text-red-600 rounded-md transition-all"
                                    title="حذف"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
                <button 
                  onClick={() => setShowClearAllConfirm(true)}
                  className="w-full p-2 text-[10px] text-red-500 hover:bg-red-50 rounded-lg flex items-center justify-center gap-1 transition-colors mt-4"
                >
                  <Trash2 size={12} /> مسح السجل بالكامل
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Settings Sidebar */}
        <AnimatePresence>
          {showSettings && (
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              className="absolute inset-y-0 left-0 w-full sm:w-80 bg-white dark:bg-[#1c1917] border-r border-amber-100 dark:border-amber-900 z-40 shadow-2xl flex flex-col"
            >
              <div className="p-4 border-b border-amber-100 dark:border-amber-900 flex justify-between items-center bg-amber-50/50 dark:bg-amber-900/10">
                <h3 className="font-bold text-amber-900 dark:text-amber-100 flex items-center gap-2">
                  <Settings size={18} /> إعدادات المداد
                </h3>
                <button onClick={() => setShowSettings(false)} className="p-1 hover:bg-amber-100 rounded-lg"><X size={18} /></button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 pb-12 space-y-6">
                <section>
                  <label className="text-xs font-bold text-amber-600 uppercase tracking-wider mb-3 block">مزود الذكاء الاصطناعي</label>
                  <div className="grid grid-cols-1 gap-2">
                    {(Object.keys(AI_PROVIDERS) as AIProviderKey[]).map(key => (
                      <button
                        key={key}
                        onClick={() => {
                          setSelectedProvider(key);
                          setSelectedModel(AI_PROVIDERS[key].defaultModel);
                        }}
                        className={`flex items-center justify-between p-3 rounded-xl border transition-all ${selectedProvider === key ? 'bg-amber-100 border-amber-400 text-amber-900' : 'bg-amber-50/30 border-amber-100 text-amber-700 hover:border-amber-300'}`}
                      >
                        <div className="flex items-center gap-3">
                          {key === 'gemini' && <Brain size={18} className="text-blue-500" />}
                          {key === 'groq' && <Zap size={18} className="text-orange-500" />}
                          {key === 'mistral' && <Sparkles size={18} className="text-orange-400" />}
                          {key === 'openrouter' && <Cpu size={18} className="text-purple-500" />}
                          {key === 'routeway' && <ShieldCheck size={18} className="text-green-500" />}
                          <span className="font-bold text-sm">{AI_PROVIDERS[key].name}</span>
                        </div>
                        {selectedProvider === key && <Check size={16} />}
                      </button>
                    ))}
                  </div>
                </section>

                <section>
                  <div className="flex items-center justify-between mb-3">
                    <label className="text-xs font-bold text-amber-600 uppercase tracking-wider block">النموذج المختار</label>
                    <button
                      onClick={handleRefreshModels}
                      disabled={isUpdatingModels}
                      className="text-[10px] text-amber-600 hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-200 flex items-center gap-1 hover:underline disabled:opacity-55"
                      title="تحديث النماذج تلقائياً من خوادم المزود"
                    >
                      {isUpdatingModels ? (
                        <>
                          <Loader2 size={10} className="animate-spin" />
                          جاري التحديث...
                        </>
                      ) : (
                        <>
                          <RefreshCw size={10} />
                          تحديث تلقائي من المصدر
                        </>
                      )}
                    </button>
                  </div>
                  {modelsUpdatedMessage && (
                    <p className="text-[10px] text-amber-700 dark:text-amber-300 mb-2 py-1 px-2 bg-amber-50 dark:bg-amber-950/20 rounded border border-amber-100 dark:border-amber-900/60 animate-pulse text-center font-medium">
                      {modelsUpdatedMessage}
                    </p>
                  )}
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {Array.from(new Set(getDynamicModelsList(selectedProvider) as string[])).map((modelName: string) => (
                      <button
                        key={modelName}
                        onClick={() => {
                          const newVal = `${selectedProvider}|${modelName}`;
                          setSelectedModel(newVal);
                          safeLocalStorageSet('midad_model', modelName);
                        }}
                        className={`w-full text-right p-3 rounded-xl border text-sm transition-all ${selectedModel === `${selectedProvider}|${modelName}` ? 'bg-amber-600 border-amber-700 text-white font-bold' : 'bg-white dark:bg-amber-900/10 border-amber-100 dark:border-amber-800 text-amber-800 dark:text-amber-200 hover:border-amber-300'}`}
                      >
                        {modelName}
                      </button>
                    ))}
                  </div>
                </section>
                
                <section>
                  <label className="text-xs font-bold text-amber-600 uppercase tracking-wider mb-3 flex items-center gap-2">
                    <Sliders size={14} /> معايير النموذج
                  </label>
                  <div className="space-y-4 p-3 bg-amber-50 dark:bg-amber-900/10 rounded-xl border border-amber-100 dark:border-amber-800">
                    <div className="space-y-3 mb-2 pb-3 border-b border-amber-200 dark:border-amber-800/50">
                      <label className="flex items-center justify-between cursor-pointer group">
                        <span className="text-[10px] font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2">
                          تفعيل التفكير العميق
                          <span className="text-[8px] bg-amber-200 dark:bg-amber-800 px-1.5 py-0.5 rounded text-amber-900 dark:text-amber-100 font-normal">تجريبي</span>
                        </span>
                        <div className="relative">
                          <input type="checkbox" className="sr-only" checked={enableDeepThinking} onChange={(e) => setEnableDeepThinking(e.target.checked)} />
                          <div className={`block w-8 h-4 rounded-full transition-colors ${enableDeepThinking ? 'bg-amber-600' : 'bg-amber-200 dark:bg-zinc-700'}`}></div>
                          <div className={`dot absolute left-1 top-1 bg-white w-2 h-2 rounded-full transition-transform ${enableDeepThinking ? 'translate-x-4' : 'translate-x-0'}`}></div>
                        </div>
                      </label>
                      <label className="flex items-center justify-between cursor-pointer group pt-1">
                        <span className="text-[10px] font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2">
                          بحث الويب الحقيقي (من غوغل)
                        </span>
                        <div className="relative">
                          <input type="checkbox" className="sr-only" checked={enableWebSearch} onChange={(e) => setEnableWebSearch(e.target.checked)} />
                          <div className={`block w-8 h-4 rounded-full transition-colors ${enableWebSearch ? 'bg-amber-600' : 'bg-amber-200 dark:bg-zinc-700'}`}></div>
                          <div className={`dot absolute left-1 top-1 bg-white w-2 h-2 rounded-full transition-transform ${enableWebSearch ? 'translate-x-4' : 'translate-x-0'}`}></div>
                        </div>
                      </label>
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] font-bold text-amber-800 dark:text-amber-200 mb-1">
                        <span>درجة الإبداع (Temperature)</span>
                        <span>{temperature}</span>
                      </div>
                      <input 
                        type="range" 
                        min="0" max="1" step="0.1" 
                        value={temperature}
                        onChange={(e) => setTemperature(Number(e.target.value))}
                        className="w-full accent-amber-600"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] font-bold text-amber-800 dark:text-amber-200 mb-1">
                        <span>طول الاستجابة الأقصى</span>
                        <span>{maxTokens} كلمة</span>
                      </div>
                      <input 
                        type="range" 
                        min="256" max="8192" step="256" 
                        value={maxTokens}
                        onChange={(e) => setMaxTokens(Number(e.target.value))}
                        className="w-full accent-amber-600"
                      />
                    </div>
                  </div>
                </section>

                <section>
                  <label className="text-xs font-bold text-red-600 uppercase tracking-wider mb-3 flex items-center gap-2">
                    <Trash2 size={14} /> إدارة البيانات والمصنع
                  </label>
                  <div className="space-y-2">
                    <button
                      onClick={() => setShowClearAllConfirm(true)}
                      className="w-full flex items-center justify-center gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/30 text-red-700 dark:text-red-400 hover:bg-red-100 transition-all font-bold text-sm"
                    >
                      <Trash2 size={16} /> مسح كل السجل
                    </button>
                    <button
                      onClick={() => setShowFactoryResetConfirm(true)}
                      className="w-full flex items-center justify-center gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/30 text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-950/40 transition-all font-bold text-sm"
                    >
                      <RefreshCw size={16} className="text-amber-600 dark:text-amber-400" /> إعادة ضبط المصنع
                    </button>
                  </div>
                </section>

                <section>
                  <label className="text-xs font-bold text-red-600 uppercase tracking-wider mb-3 flex items-center gap-2">
                    <ShieldCheck size={14} /> تنبيه هام وتدقيق
                  </label>
                  <div className="p-3 bg-red-50 dark:bg-red-900/10 rounded-xl border border-red-100 dark:border-red-900/30 text-[10px] text-red-800 dark:text-red-200 leading-relaxed text-justify">
                    <p className="font-bold mb-1">﴿فَاسْأَلُوا أَهْلَ الذِّكْرِ إِن كُنتُمْ لَا تَعْلَمُونَ﴾</p>
                    إن استجابات «مداد الرحمن» هي نتاج تقنيات الذكاء الاصطناعي، ورغم حرصنا على استقاء الكلمات من القرآن والسنة، إلا أن الخطأ وارد. كلام الله يحتاج للتدقيق التام من المصادر الموثوقة والمصاحف المعتمدة. لا تعتمد على هذه المخرجات في الأحكام الشرعية أو الفتاوى دون الرجوع لأهل العلم.
                  </div>
                </section>

                <section>
                  <label className="text-xs font-bold text-amber-600 uppercase tracking-wider mb-3 flex items-center gap-2">
                    <MessageSquare size={14} /> تعليمات مخصصة
                  </label>
                  <textarea 
                    value={customInstructions}
                    onChange={(e) => setCustomInstructions(e.target.value)}
                    placeholder="أضف تعليمات خاصة لمداد الرحمن (مثلاً: ركز على آيات الصبر، أو تحدث بلهجة معينة...)"
                    className="w-full p-3 rounded-xl bg-amber-50 dark:bg-amber-900/10 border border-amber-100 dark:border-amber-800 text-xs outline-none focus:ring-1 focus:ring-amber-500 h-24 resize-none"
                    dir="rtl"
                  />
                </section>
                
                <div className="p-4 bg-amber-50 dark:bg-amber-900/20 rounded-2xl border border-amber-100 dark:border-amber-800 text-[10px] text-amber-700 dark:text-amber-400 leading-relaxed">
                  <p className="font-bold mb-1">💡 نصيحة:</p>
                  تغيير النموذج قد يؤثر على عمق الاستجابة. نماذج Gemini و Llama 70B هي الأفضل لاستخراج "مداد الرحمن".
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scroll to Bottom Button */}
        <AnimatePresence>
          {showScrollButton && (
            <motion.button
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              onClick={() => scrollToBottom('smooth')}
              className="absolute bottom-32 right-8 p-3 rounded-full bg-amber-600 text-white shadow-lg hover:bg-amber-700 transition-colors z-20"
              aria-label="الانتقال لآخر الرسائل"
            >
              <ArrowDown size={20} />
            </motion.button>
          )}
        </AnimatePresence>

        {/* Chat Area */}
        <div 
          className="flex-1 flex flex-col overflow-hidden relative" 
          aria-live="polite"
        >
          {/* Ambient spiritual glow effect in Zen Mode */}
          {isZenMode && (
            <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
              <motion.div 
                animate={{
                  scale: [1, 1.15, 1],
                  opacity: [0.03, 0.08, 0.03],
                }}
                transition={{
                  duration: 10,
                  repeat: Infinity,
                  ease: "easeInOut"
                }}
                className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-96 h-96 rounded-full bg-gradient-to-r from-amber-300 to-amber-500 blur-3xl"
              />
              <motion.div 
                animate={{
                  scale: [1.15, 1, 1.15],
                  opacity: [0.02, 0.06, 0.02],
                }}
                transition={{
                  duration: 12,
                  repeat: Infinity,
                  ease: "easeInOut"
                }}
                className="absolute bottom-1/4 right-1/4 translate-x-1/2 translate-y-1/2 w-[400px] h-[400px] rounded-full bg-gradient-to-r from-emerald-300 to-amber-400 blur-3xl"
              />
            </div>
          )}

          {/* Scroll Progress Bar */}
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-amber-100/20 dark:bg-amber-900/10 z-20">
            <motion.div 
              className="h-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.5)]"
              style={{ width: `${scrollProgress}%` }}
              transition={{ type: 'spring', damping: 20, stiffness: 100 }}
            />
          </div>
          
          <MessageList 
            messages={messages}
            handleAIRecitation={handleAIRecitation}
            stopRecitation={stopRecitation}
            isGeneratingAudio={isGeneratingAudio}
            sendMessage={sendMessage}
            copyToClipboard={copyToClipboard}
            shareMessage={shareMessage}
            copyFeedback={copyFeedback}
            audioUrls={audioUrls}
            messagesEndRef={messagesEndRef}
            isLoading={isLoading}
            downloadAudioFile={downloadAudioFile}
            onScroll={handleScroll}
            containerRef={scrollContainerRef}
            selectedVoice={selectedVoice}
            onRegenerate={handleRegenerate}
            onEdit={handleEdit}
          />

          {/* Input Area */}
          <div className={`transition-all duration-500 ${isZenMode ? 'p-3 bg-transparent border-t-0 shadow-none z-10 w-full shrink-0' : 'p-3 sm:p-4 bg-white/80 dark:bg-[#1c1917]/80 backdrop-blur-xl border-t border-amber-100/50 dark:border-amber-900/50 shadow-[0_-10px_40px_-15px_rgba(0,0,0,0.1)] dark:shadow-[0_-10px_40px_-15px_rgba(0,0,0,0.5)] z-10 w-full shrink-0'}`}>
            <div className={`transition-all duration-500 max-w-4xl mx-auto flex flex-col gap-2 ${isZenMode ? 'bg-white/95 dark:bg-[#171513]/95 shadow-[0_15px_50px_rgba(0,0,0,0.12)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.6)] p-1.5 rounded-3xl border border-amber-200/50 dark:border-amber-900/40 backdrop-blur-xl max-w-3xl' : ''}`}>
              {/* Quick Actions before input */}
              {!isZenMode && !isLoading && (
                <div className="flex justify-center px-2 mb-1">
                  <div className="flex gap-2 p-1.5 bg-amber-50/50 dark:bg-amber-900/20 backdrop-blur-sm rounded-2xl border border-amber-100 dark:border-amber-900/50 overflow-x-auto scrollbar-hide max-w-full">
                    {messages.length > 1 && messages[messages.length-1].role === 'assistant' && (
                      <>
                        <button 
                          onClick={() => sendMessage('أكثر يا مداد الرحمن')}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-white text-xs font-bold whitespace-nowrap shadow-sm hover:shadow-md transition-all border border-amber-400/50"
                        >
                          <Sparkles size={14} className="animate-pulse" /> أكثر
                        </button>
                        {currentContext && (
                          <button 
                            onClick={() => {
                              if (currentContext.surah && !currentContext.ayah) {
                                sendMessage(`لخص لي سورة ${currentContext.surah} واستخرج لي أهم مقاصدها.`);
                              } else if (currentContext.surah && currentContext.ayah) {
                                sendMessage(`اشرح لي الآية ${currentContext.ayah} من سورة ${currentContext.surah} واستخرج لي الدروس المستفادة.`);
                              }
                            }}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#1c1917] text-amber-700 dark:text-amber-400 text-xs font-bold whitespace-nowrap border-r border-amber-200 dark:border-amber-800 transition-colors shadow-sm"
                          >
                            <BookOpen size={14} /> تدبر
                          </button>
                        )}
                      </>
                    )}
                    <button 
                      onClick={() => sendMessage("اقترح علي فكرة جديدة للتأمل في القرآن")} 
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-white dark:hover:bg-black/20 text-amber-900 dark:text-amber-100 text-xs font-bold whitespace-nowrap transition-colors"
                    >
                      <Sparkles size={14} className="text-amber-600" /> فكرة
                    </button>
                    <button 
                      onClick={() => sendMessage("ابحث في القرآن عن آيات تتحدث عن...")} 
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-white dark:hover:bg-black/20 text-amber-900 dark:text-amber-100 text-xs font-bold whitespace-nowrap border-r border-amber-200 dark:border-amber-800 transition-colors"
                    >
                      <Search size={14} className="text-emerald-600" /> بحث
                    </button>
                    {/* Smart Quick Toggles */}
                    <div className="flex items-center border-r border-amber-200 dark:border-amber-800 pr-2 mr-1 gap-1">
                      <button 
                        onClick={() => setEnableDeepThinking(!enableDeepThinking)}
                        className={`flex items-center justify-center w-8 h-8 rounded-xl transition-all ${enableDeepThinking ? 'bg-amber-600 text-white shadow-sm' : 'hover:bg-white dark:hover:bg-black/20 text-amber-600/60 dark:text-amber-400/60'}`}
                        title={enableDeepThinking ? "إلغاء التفكير العميق" : "تفعيل التفكير العميق"}
                      >
                        <Lightbulb size={14} className={enableDeepThinking ? "fill-white" : ""} />
                      </button>
                      <button
                        onClick={() => setEnableWebSearch(!enableWebSearch)}
                        className={`flex items-center justify-center w-8 h-8 rounded-xl transition-all ${enableWebSearch ? 'bg-emerald-600 text-white shadow-sm' : 'hover:bg-white dark:hover:bg-black/20 text-emerald-600/60'}`}
                        title={enableWebSearch ? "إلغاء بحث الويب" : "تفعيل بحث الويب للتحقق"}
                      >
                        <Globe size={14} />
                      </button>
                    </div>
                    <button 
                      onClick={() => window.dispatchEvent(new CustomEvent('open_spiritual_vision', { detail: { text: 'تأمل في آية قرآنية' } }))} 
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-white dark:hover:bg-black/20 text-amber-900 dark:text-amber-100 text-xs font-bold whitespace-nowrap border-r border-amber-200 dark:border-amber-800 transition-colors"
                    >
                      <ImageIcon size={14} className="text-blue-600" /> صورة
                    </button>
                  </div>
                </div>
              )}
              
              <ChatInput 
                onSendMessage={sendMessage}
                isLoading={isLoading}
                isListening={isListening}
                isProcessingAudio={isProcessingAudio}
                toggleListening={toggleListening}
                ref={chatInputRef}
              />
              
              {!isZenMode && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-[10px] text-amber-600/70 dark:text-amber-400/70 font-medium mt-1">
                  <div className="flex gap-4">
                    <span className="flex items-center gap-1"><Cpu size={10} /> {selectedModel.split('|')[1] || selectedModel}</span>
                    <span className="flex items-center gap-1"><Brain size={10} /> {AI_PROVIDERS[selectedProvider]?.name || 'Gemini'}</span>
                  </div>
                  <span className="text-amber-500/50 dark:text-amber-400/40 italic">تنبيه: مخرجات الذكاء الاصطناعي قد تحتمل الخطأ</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  </motion.div>
  </>
);
});


