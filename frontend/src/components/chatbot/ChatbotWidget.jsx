import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getChatbotSuggestions, sendChatbotMessage } from '../../services/chatbotService';
import ChatbotMovieCard from './ChatbotMovieCard';
import ChatbotBookingConfirmModal, {
  PENDING_DRAFT_KEY,
} from './ChatbotBookingConfirmModal';
import './ChatbotWidget.css';

const CHAT_STORAGE_KEY = 'cinemax_chatbot_state_v1';
const DRAFT_TTL_MS = 15 * 60 * 1000;

const getStoredUser = () => {
  try {
    const token = localStorage.getItem('token');
    const userStr = localStorage.getItem('user');
    if (!token || !userStr) return null;
    return JSON.parse(userStr);
  } catch {
    return null;
  }
};

const loadInitialChat = (isLoggedIn) => {
  try {
    const raw = sessionStorage.getItem(CHAT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.messages) && parsed.messages.length > 0) {
        return {
          messages: parsed.messages,
          lastSlots: parsed.lastSlots || null,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    messages: [
      {
        id: 'welcome',
        role: 'model',
        answer: isLoggedIn
          ? 'Chào mừng bạn quay lại CINEMAX! Mình có thể tư vấn phim theo tâm trạng, tra lịch chiếu – combo và lập phiếu đặt vé nhanh để bạn xác nhận thanh toán qua VNPay.'
          : 'Xin chào! Mình là trợ lý ảo của CINEMAX. Mình có thể tư vấn phim đang chiếu, gợi ý phim theo tâm trạng và chuẩn bị sẵn phiếu đặt vé để bạn xác nhận qua VNPay. Bạn muốn xem phim gì hôm nay?',
        cards: [],
        actions: [],
        quickReplies: [],
      },
    ],
    lastSlots: null,
  };
};

export default function ChatbotWidget() {
  const location = useLocation();
  const navigate = useNavigate();
  const messagesEndRef = useRef(null);

  const isHiddenRoute =
    location.pathname.startsWith('/admin') ||
    location.pathname.startsWith('/staff') ||
    location.pathname.startsWith('/login') ||
    location.pathname.startsWith('/register');

  const user = getStoredUser();
  const isLoggedIn = Boolean(user?.id);
  const isCustomerLoggedIn = Boolean(user?.id && (!user?.role || user.role === 'CUSTOMER'));
  const isWidgetHidden = isHiddenRoute || !isCustomerLoggedIn;

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState(() => loadInitialChat(isLoggedIn).messages);
  const [lastSlots, setLastSlots] = useState(() => loadInitialChat(isLoggedIn).lastSlots);
  const [suggestions, setSuggestions] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [activeDraft, setActiveDraft] = useState(null);
  const [activeDraftVoucher, setActiveDraftVoucher] = useState('');

  // Close widget & modal cleanly when logged out
  useEffect(() => {
    if (!isCustomerLoggedIn) {
      setIsOpen(false);
      setActiveDraft(null);
    }
  }, [isCustomerLoggedIn]);

  // Persist chat session in sessionStorage
  useEffect(() => {
    try {
      sessionStorage.setItem(
        CHAT_STORAGE_KEY,
        JSON.stringify({ messages: messages.slice(-30), lastSlots })
      );
    } catch {
      // ignore quota errors
    }
  }, [messages, lastSlots]);

  // Fetch role-aware suggestions when widget opens
  useEffect(() => {
    if (!isOpen || isWidgetHidden) return;
    getChatbotSuggestions()
      .then((res) => {
        if (Array.isArray(res?.suggestions)) setSuggestions(res.suggestions);
      })
      .catch(() => {
        setSuggestions([
          'Phim nào đang chiếu?',
          'Hôm nay mình hơi buồn, gợi ý phim nhé',
          'Combo bắp nước có gì?',
          'Đặt vé nhanh qua trợ lý',
        ]);
      });
  }, [isOpen, isLoggedIn, isWidgetHidden]);

  // Auto-restore pending booking draft after Guest completes self-registration / login
  useEffect(() => {
    if (isWidgetHidden) return;
    try {
      const raw = sessionStorage.getItem(PENDING_DRAFT_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const isFresh = parsed?.savedAt && Date.now() - parsed.savedAt < DRAFT_TTL_MS;
      const showtimeFuture =
        parsed?.draft?.showtime?.startTime &&
        new Date(parsed.draft.showtime.startTime) > new Date();

      if (isFresh && showtimeFuture) {
        setActiveDraft(parsed.draft);
        setActiveDraftVoucher(parsed.voucherCode || '');
        setIsOpen(true);
      } else {
        sessionStorage.removeItem(PENDING_DRAFT_KEY);
      }
    } catch {
      sessionStorage.removeItem(PENDING_DRAFT_KEY);
    }
  }, [location.pathname, isLoggedIn, isWidgetHidden]);

  useEffect(() => {
    if (isOpen && !isWidgetHidden) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isSending, isWidgetHidden]);

  if (isWidgetHidden) return null;

  const handleAction = (action, msgBookingDraft = null) => {
    if (!action?.type) return;
    switch (action.type) {
      case 'OPEN_BOOKING_CONFIRM_FORM':
        if (msgBookingDraft) {
          setActiveDraft(msgBookingDraft);
          setActiveDraftVoucher(msgBookingDraft.voucherCode || '');
        }
        break;
      case 'OPEN_MOVIE':
        if (action.params?.id) {
          setIsOpen(false);
          navigate(`/movies/${action.params.id}`);
        }
        break;
      case 'OPEN_MOVIES_LIST':
        setIsOpen(false);
        navigate('/movies');
        break;
      case 'OPEN_BOOKING':
        setIsOpen(false);
        navigate(action.params?.movieId ? `/booking/${action.params.movieId}` : '/bookings');
        break;
      case 'MY_TICKETS':
        setIsOpen(false);
        navigate('/my-tickets');
        break;
      case 'CONTACT_SUPPORT':
        setIsOpen(false);
        navigate('/support');
        break;
      case 'LOGIN':
        setIsOpen(false);
        navigate('/login');
        break;
      default:
        break;
    }
  };

  const handleSend = async (rawText) => {
    const text = (rawText ?? inputValue).trim();
    if (!text || isSending) return;

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      answer: text,
    };

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-6)
      .map((m) => ({
        role: m.role === 'user' ? 'user' : 'model',
        text: String(m.answer || '').slice(0, 500),
      }));

    setMessages((prev) => [...prev, userMsg]);
    setInputValue('');
    setIsSending(true);

    try {
      const reply = await sendChatbotMessage({
        message: text,
        history: historyPayload,
        clientContext: {
          screen: location.pathname,
          lastSlots,
        },
      });

      const botMsg = {
        id: `m-${Date.now()}`,
        role: 'model',
        answer: reply.answer,
        responseType: reply.responseType,
        cards: reply.cards || [],
        actions: reply.actions || [],
        quickReplies: reply.quickReplies || [],
        requiresHumanSupport: Boolean(reply.requiresHumanSupport),
        bookingDraft: reply.bookingDraft || null,
      };

      setMessages((prev) => [...prev, botMsg]);
      if (reply.activeSlots) setLastSlots(reply.activeSlots);

      if (reply.bookingDraft) {
        setActiveDraft(reply.bookingDraft);
        setActiveDraftVoucher(reply.bookingDraft.voucherCode || '');
      }
    } catch (err) {
      const status = err.response?.status;
      let errText = 'Xin lỗi bạn, trợ lý đang gặp gián đoạn kết nối. Bạn thử lại sau nhé!';
      if (status === 429) {
        errText = 'Bạn gửi tin nhắn hơi nhanh, vui lòng chờ một lát rồi thử lại nhé!';
      } else if (status === 503) {
        errText = 'Trợ lý ảo hiện đang tạm bảo trì. Bạn vẫn có thể đặt vé trực tiếp tại trang Đặt vé!';
      } else if (err.response?.data?.message) {
        errText = err.response.data.message;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'model',
          answer: errText,
          cards: [],
          actions: [{ type: 'OPEN_BOOKING', label: 'Đi tới trang Đặt vé', params: {} }],
          quickReplies: [],
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleResetChat = () => {
    const fresh = {
      messages: [
        {
          id: 'welcome',
          role: 'model',
          answer: isLoggedIn
            ? 'Mình đã làm mới cuộc trò chuyện! Bạn muốn tìm phim theo tâm trạng hay đặt vé suất chiếu nào hôm nay?'
            : 'Mình đã làm mới cuộc trò chuyện! Bạn đang muốn xem phim gì hôm nay?',
          cards: [],
          actions: [],
          quickReplies: [],
        },
      ],
      lastSlots: null,
    };
    setMessages(fresh.messages);
    setLastSlots(null);
    sessionStorage.removeItem(CHAT_STORAGE_KEY);
  };

  return (
    <>
      {isOpen && (
        <aside className="cb-panel" aria-label="Trợ lý ảo CINEMAX">
          <div className="cb-header">
            <div className="cb-header-left">
              <div className="cb-avatar">🎬</div>
              <div>
                <strong>Trợ lý CINEMAX</strong>
                <span>Tư vấn phim &amp; Đặt vé nhanh</span>
              </div>
            </div>
            <div className="cb-header-actions">
              <button
                type="button"
                className="cb-icon-btn"
                onClick={handleResetChat}
                title="Làm mới trò chuyện"
              >
                ↻
              </button>
              <button
                type="button"
                className="cb-icon-btn"
                onClick={() => setIsOpen(false)}
                title="Thu gọn"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="cb-messages">
            {messages.map((msg) => (
              <div key={msg.id} className={`cb-msg-group ${msg.role}`}>
                <div className={`cb-bubble ${msg.role}`}>
                  <p className="cb-bubble-text">{msg.answer}</p>
                </div>

                {msg.bookingDraft && (
                  <button
                    type="button"
                    className="cb-reopen-draft-btn"
                    onClick={() => {
                      setActiveDraft(msg.bookingDraft);
                      setActiveDraftVoucher(msg.bookingDraft.voucherCode || '');
                    }}
                  >
                    {msg.bookingDraft.requiresSeatSelection
                      ? `🪑 Mở sơ đồ chọn ghế & Xác nhận đặt vé (${msg.bookingDraft.movie?.title})`
                      : `🎟️ Xem & Xác nhận phiếu đặt vé (${msg.bookingDraft.movie?.title})`}
                  </button>
                )}

                {Array.isArray(msg.cards) && msg.cards.length > 0 && (
                  <div className="cb-cards-wrap">
                    {msg.cards.map((card) => (
                      <ChatbotMovieCard
                        key={card.id}
                        card={card}
                        onViewDetail={(id) => {
                          setIsOpen(false);
                          navigate(`/movies/${id}`);
                        }}
                        onBookMovie={(c) => handleSend(`Đặt vé phim ${c.title}`)}
                      />
                    ))}
                  </div>
                )}

                {Array.isArray(msg.actions) && msg.actions.length > 0 && (
                  <div className="cb-actions-wrap">
                    {msg.actions
                      .filter((a) => a.type !== 'OPEN_BOOKING_CONFIRM_FORM')
                      .map((action, idx) => (
                        <button
                          key={`${msg.id}-act-${idx}`}
                          type="button"
                          className="cb-action-btn"
                          onClick={() => handleAction(action, msg.bookingDraft)}
                        >
                          {action.label || 'Mở ngay'}
                        </button>
                      ))}
                  </div>
                )}

                {msg.requiresHumanSupport && (
                  <button
                    type="button"
                    className="cb-support-pill"
                    onClick={() => handleAction({ type: 'CONTACT_SUPPORT' })}
                  >
                    🎧 Liên hệ Trung tâm Hỗ trợ
                  </button>
                )}

                {Array.isArray(msg.quickReplies) && msg.quickReplies.length > 0 && (
                  <div className="cb-quick-wrap">
                    {msg.quickReplies.map((qr, idx) => (
                      <button
                        key={`${msg.id}-qr-${idx}`}
                        type="button"
                        className="cb-quick-chip"
                        onClick={() => handleSend(qr)}
                        disabled={isSending}
                      >
                        {qr}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {messages.length === 1 && suggestions.length > 0 && (
              <div className="cb-quick-wrap cb-initial-suggestions">
                {suggestions.map((sug, idx) => (
                  <button
                    key={`sug-${idx}`}
                    type="button"
                    className="cb-quick-chip"
                    onClick={() => handleSend(sug)}
                    disabled={isSending}
                  >
                    {sug}
                  </button>
                ))}
              </div>
            )}

            {isSending && (
              <div className="cb-msg-group model">
                <div className="cb-bubble model cb-typing">
                  <span>Trợ lý đang tìm phim và kiểm tra suất chiếu...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            className="cb-input-bar"
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
          >
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Hỏi phim theo tâm trạng hoặc đặt vé..."
              maxLength={1000}
              disabled={isSending}
            />
            <button type="submit" disabled={isSending || !inputValue.trim()}>
              Gửi
            </button>
          </form>
        </aside>
      )}

      <button
        type="button"
        className={`cb-fab ${isOpen ? 'open' : ''}`}
        onClick={() => setIsOpen((v) => !v)}
        aria-label="Mở trợ lý ảo CINEMAX"
      >
        {isOpen ? '✕' : '💬'}
        {!isOpen && <span className="cb-fab-label">Trợ lý AI</span>}
      </button>

      {activeDraft && (
        <ChatbotBookingConfirmModal
          draft={activeDraft}
          initialVoucherCode={activeDraftVoucher}
          onClose={() => setActiveDraft(null)}
          onDraftChange={(updated) => setActiveDraft(updated)}
        />
      )}
    </>
  );
}
