import authStorage from "../../utils/authStorage.js";
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getChatbotSuggestions, sendChatbotMessage } from '../../services/chatbotService';
import ChatbotMovieCard from './ChatbotMovieCard';
import ChatbotBookingConfirmModal, {
  PENDING_DRAFT_KEY,
} from './ChatbotBookingConfirmModal';
import UiIcon from '../common/UiIcon';
import { confirmAction, notify } from '../../utils/feedback';
import './ChatbotWidget.css';
import './ChatbotPolish.css';

const CHAT_STORAGE_KEY = 'cinemax_chatbot_state_v1';
const THANKED_PAYMENTS_KEY = 'cinemax_chatbot_thanked_payments_v1';
const PENDING_PAYMENT_THANKS_KEY = 'cinemax_chatbot_pending_thanks_v1';
const PENDING_OPEN_AFTER_PAYMENT_KEY = 'cinemax_chatbot_open_after_payment_v1';
const PAYMENT_SUCCESS_EVENT = 'cinemax:payment-success';
const DRAFT_TTL_MS = 15 * 60 * 1000;

const hasThankedPayment = (paymentKey) => {
  if (!paymentKey) return false;
  try {
    const raw = sessionStorage.getItem(THANKED_PAYMENTS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) && list.includes(paymentKey);
  } catch {
    return false;
  }
};

const markThankedPayment = (paymentKey) => {
  if (!paymentKey) return;
  try {
    const raw = sessionStorage.getItem(THANKED_PAYMENTS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = Array.isArray(list) ? [...new Set([...list, paymentKey])].slice(-20) : [paymentKey];
    sessionStorage.setItem(THANKED_PAYMENTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
};

const buildPaymentThankYouMessage = ({ paymentKey, bookingId, isCineMeetPayment, paidAt }) => {
  const orderText = bookingId ? ` (mã đơn #${bookingId})` : '';
  const cineMeetLine = isCineMeetPayment
    ? 'Lần tới nếu bạn muốn tìm thêm bạn xem phim cùng gu, ghép đôi trò chuyện, hẹn lịch đi xem chung hay đặt vé nhóm, hãy tiếp tục đồng hành cùng tính năng CineMeet trên CINEMAX nhé!'
    : 'À, ngoài đặt vé lẻ, hệ thống bên mình còn có tính năng CineMeet — nơi bạn có thể tìm bạn xem phim cùng gu, ghép đôi trò chuyện, hẹn lịch đi xem chung và đặt vé nhóm cực kỳ tiện lợi. Lần tới nếu muốn có thêm người đồng hành ra rạp, bạn nhớ ghé thử CineMeet nhé!';
  return {
    id: `pay-thanks-${paymentKey}-${Date.now()}`,
    role: 'model',
    sentAt: paidAt || new Date().toISOString(),
    responseType: 'PAYMENT_THANK_YOU',
    answer: `Cảm ơn bạn đã tin tưởng và đặt vé tại hệ thống CINEMAX${orderText}! Chúc bạn có một buổi xem phim thật vui vẻ và trọn vẹn nhé.\n\n${cineMeetLine}`,
    cards: [],
    actions: [
      { type: 'OPEN_CINEMEET', label: 'Khám phá CineMeet', params: {} },
      { type: 'MY_TICKETS', label: 'Xem vé của tôi', params: {} },
    ],
    quickReplies: ['/cinemeet', 'Combo bắp nước có gì?'],
  };
};

const getStoredUser = () => {
  try {
    const token = authStorage.getItem('token');
    const userStr = authStorage.getItem('user');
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
  const messagesAreaRef = useRef(null);
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const fabRef = useRef(null);
  const nearBottom = useRef(true);
  const sendInFlight = useRef(false);

  const isHiddenRoute =
    location.pathname.startsWith('/admin') ||
    location.pathname.startsWith('/staff') ||
    location.pathname.startsWith('/login') ||
    location.pathname.startsWith('/register');
  const isPaymentResultRoute =
    location.pathname.startsWith('/payment/result') ||
    location.pathname.startsWith('/cinemeet/payment/result');

  const user = getStoredUser();
  const isLoggedIn = Boolean(user?.id);
  const isCustomerLoggedIn = Boolean(user?.id && (!user?.role || user.role === 'CUSTOMER'));
  const isWidgetHidden = isHiddenRoute || !isCustomerLoggedIn;

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState(() => loadInitialChat(isLoggedIn).messages);
  const [lastSlots, setLastSlots] = useState(() => loadInitialChat(isLoggedIn).lastSlots);
  const [suggestions, setSuggestions] = useState(['Phim nào đang chiếu?', 'Gợi ý phim theo tâm trạng', 'Tìm suất chiếu tối nay', 'Kiểm tra vé của tôi']);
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
        if (Array.isArray(res?.suggestions) && res.suggestions.length) setSuggestions(res.suggestions);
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

  // Post thank-you + CineMeet intro message after successful booking payment.
  // Do NOT auto-open on /payment/result itself — open automatically once user leaves that screen.
  useEffect(() => {
    if (!isCustomerLoggedIn) return undefined;

    const deliverThankYou = (payload) => {
      if (!payload?.paymentKey) return;
      if (hasThankedPayment(payload.paymentKey)) {
        try {
          sessionStorage.removeItem(PENDING_PAYMENT_THANKS_KEY);
        } catch {
          // ignore storage errors
        }
        return;
      }
      markThankedPayment(payload.paymentKey);
      try {
        sessionStorage.removeItem(PENDING_PAYMENT_THANKS_KEY);
      } catch {
        // ignore storage errors
      }
      const msg = buildPaymentThankYouMessage(payload);
      nearBottom.current = true;
      setMessages((prev) => [...prev, msg]);
      if (isPaymentResultRoute) {
        try {
          sessionStorage.setItem(PENDING_OPEN_AFTER_PAYMENT_KEY, '1');
        } catch {
          // ignore storage errors
        }
      } else {
        setIsOpen(true);
      }
    };

    try {
      const raw = sessionStorage.getItem(PENDING_PAYMENT_THANKS_KEY);
      if (raw) deliverThankYou(JSON.parse(raw));
    } catch {
      try {
        sessionStorage.removeItem(PENDING_PAYMENT_THANKS_KEY);
      } catch {
        // ignore storage errors
      }
    }

    if (!isPaymentResultRoute && !isHiddenRoute) {
      try {
        if (sessionStorage.getItem(PENDING_OPEN_AFTER_PAYMENT_KEY) === '1') {
          sessionStorage.removeItem(PENDING_OPEN_AFTER_PAYMENT_KEY);
          nearBottom.current = true;
          setIsOpen(true);
        }
      } catch {
        // ignore storage errors
      }
    }

    const onPaymentSuccess = (event) => deliverThankYou(event?.detail);
    window.addEventListener(PAYMENT_SUCCESS_EVENT, onPaymentSuccess);
    return () => window.removeEventListener(PAYMENT_SUCCESS_EVENT, onPaymentSuccess);
  }, [isCustomerLoggedIn, location.pathname, isPaymentResultRoute, isHiddenRoute]);

  useEffect(() => {
    if (isOpen && !isWidgetHidden) {
      const area = messagesAreaRef.current;
      if (area && nearBottom.current) area.scrollTo({ top: messages.length === 1 ? 0 : area.scrollHeight,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }, [messages, isOpen, isSending, isWidgetHidden]);

  useEffect(() => {
    if (!isOpen || isWidgetHidden) return;
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && panelRef.current?.contains(document.activeElement)) { event.preventDefault(); setIsOpen(false); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => { window.cancelAnimationFrame(frame); document.removeEventListener('keydown', onKeyDown); fabRef.current?.focus(); };
  }, [isOpen, isWidgetHidden]);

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
      case 'OPEN_CINEMEET':
        setIsOpen(false);
        navigate('/cinemeet');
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
    if (!text || isSending || sendInFlight.current) return;
    sendInFlight.current = true;
    nearBottom.current = true;

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      sentAt: new Date().toISOString(),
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
        sentAt: new Date().toISOString(),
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
      sendInFlight.current = false;
      setIsSending(false);
    }
  };

  const handleResetChat = async () => {
    if (isSending) return;
    if (messages.length > 1 && !await confirmAction('Nội dung trò chuyện hiện tại sẽ được xóa để bắt đầu một cuộc trò chuyện mới.',
      { title: 'Bắt đầu cuộc trò chuyện mới?', confirmText: 'Bắt đầu mới', cancelText: 'Giữ cuộc trò chuyện' })) return;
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
    notify("Đã bắt đầu cuộc trò chuyện mới.", { tone: "success" });
    inputRef.current?.focus();
  };

  return <>
    {isOpen ? <aside ref={panelRef} id="cinemax-assistant" className="cb-panel cb-assistant" role="dialog" aria-modal="false" aria-label="Trợ lý CINEMAX">
      <header className="cb-header"><div className="cb-header-left"><span className="cb-avatar"><UiIcon name="sparkle" /></span><div><strong>Trợ lý CINEMAX</strong><span>Cùng bạn chọn phim, đặt vé</span></div></div>
        <div className="cb-header-actions"><button type="button" className="cb-icon-btn" disabled={isSending} onClick={handleResetChat} title="Bắt đầu trò chuyện mới" aria-label="Bắt đầu trò chuyện mới"><UiIcon name="compose" /></button>
          <button type="button" className="cb-icon-btn" onClick={() => setIsOpen(false)} title="Thu gọn trợ lý" aria-label="Thu gọn trợ lý"><UiIcon name="close" /></button></div></header>
      <div ref={messagesAreaRef} className="cb-messages" role="log" aria-label="Nội dung trò chuyện" aria-live="polite" aria-relevant="additions"
        onScroll={(event) => { const area = event.currentTarget; nearBottom.current = area.scrollHeight - area.scrollTop - area.clientHeight < 90; }}>
        {messages.filter((msg) => msg.id !== 'welcome' || messages.length === 1).map((msg) => msg.id === 'welcome' ? <div className="cb-welcome" key={msg.id}><span className="cb-welcome-symbol"><UiIcon name="sparkle" /></span>
          <span className="cb-welcome-eyebrow">MỘT NGƯỜI BẠN ĐIỆN ẢNH</span><h3>Hôm nay, bạn muốn<br />xem điều gì?</h3><p>Tìm phim theo tâm trạng, khám phá suất chiếu và chuẩn bị buổi xem tiếp theo.</p></div> :
          <div key={msg.id} className={`cb-msg-group ${msg.role}`}><div className="cb-message-label">{msg.role === 'user' ? 'Bạn' : 'CINEMAX'}
            {msg.sentAt ? <time>{new Date(msg.sentAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</time> : null}</div>
            <div className={`cb-bubble ${msg.role}`}><p className="cb-bubble-text">{msg.answer}</p></div>
            {msg.bookingDraft ? <button type="button" className="cb-reopen-draft-btn" onClick={() => { setActiveDraft(msg.bookingDraft); setActiveDraftVoucher(msg.bookingDraft.voucherCode || ''); }}>
              <UiIcon name="ticket" /><span>{msg.bookingDraft.requiresSeatSelection ? 'Chọn ghế và kiểm tra vé' : 'Kiểm tra và xác nhận vé'}<small>{msg.bookingDraft.movie?.title}</small></span><UiIcon name="right" /></button> : null}
            {Array.isArray(msg.cards) && msg.cards.length ? <div className="cb-cards-wrap">{msg.cards.map((card) => <ChatbotMovieCard key={card.id} card={card}
              onViewDetail={(id) => { setIsOpen(false); navigate(`/movies/${id}`); }} onBookMovie={(movie) => handleSend(`Đặt vé phim ${movie.title}`)} />)}</div> : null}
            {Array.isArray(msg.actions) && msg.actions.length ? <div className="cb-actions-wrap">{msg.actions.filter((action) => action.type !== 'OPEN_BOOKING_CONFIRM_FORM').map((action, index) =>
              <button key={`${msg.id}-action-${index}`} type="button" className="cb-action-btn" onClick={() => handleAction(action, msg.bookingDraft)}>{action.label || 'Mở ngay'}<UiIcon name="arrow" /></button>)}</div> : null}
            {msg.requiresHumanSupport ? <button type="button" className="cb-support-pill" onClick={() => handleAction({ type: 'CONTACT_SUPPORT' })}><UiIcon name="headphones" />Liên hệ Hỗ trợ</button> : null}
            {Array.isArray(msg.quickReplies) && msg.quickReplies.length ? <div className="cb-quick-wrap">{msg.quickReplies.map((text, index) =>
              <button key={`${msg.id}-reply-${index}`} type="button" className="cb-quick-chip" onClick={() => handleSend(text)} disabled={isSending}>{text}</button>)}</div> : null}
          </div>)}
        {messages.length === 1 && suggestions.length ? <div className="cb-starter-grid">{suggestions.slice(0, 4).map((suggestion, index) =>
          <button key={`suggestion-${index}`} type="button" onClick={() => handleSend(suggestion)} disabled={isSending}><UiIcon name={['film', 'sparkle', 'ticket', 'message'][index]} /><span>{suggestion}</span><UiIcon name="arrow" /></button>)}</div> : null}
        {isSending ? <div className="cb-msg-group model"><div className="cb-message-label">CINEMAX</div><div className="cb-typing" role="status"><span className="cb-typing-dots" aria-hidden="true"><i /><i /><i /></span><span>Đang chuẩn bị gợi ý cho bạn…</span></div></div> : null}
        <div ref={messagesEndRef} />
      </div>
      <form className="cb-input-bar" onSubmit={(event) => { event.preventDefault(); handleSend(); }}><div className="cb-composer-field"><textarea ref={inputRef} rows={1} value={inputValue}
        aria-label="Tin nhắn cho trợ lý CINEMAX" onChange={(event) => setInputValue(event.target.value)} placeholder="Hỏi CINEMAX điều bạn đang nghĩ…" maxLength={1000} disabled={isSending}
        onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
        <button type="submit" disabled={!inputValue.trim() || isSending} aria-label="Gửi tin nhắn cho trợ lý"><UiIcon name="send" /></button></div></form>
    </aside> : null}
    <button ref={fabRef} type="button" className={`cb-fab cx-assistant-fab ${isOpen ? 'open' : ''}`} onClick={() => setIsOpen((value) => {
      const next = !value;
      if (next) {
        try {
          sessionStorage.removeItem(PENDING_OPEN_AFTER_PAYMENT_KEY);
        } catch {
          // ignore storage errors
        }
      }
      return next;
    })}
      aria-label={isOpen ? 'Thu gọn trợ lý CINEMAX' : 'Mở trợ lý CINEMAX'} aria-controls="cinemax-assistant" aria-expanded={isOpen}>
      <span className="cb-fab-symbol"><UiIcon name={isOpen ? 'close' : 'sparkle'} /></span>{!isOpen ? <span className="cb-fab-label">Trợ lý CINEMAX</span> : null}
    </button>
    {activeDraft ? <ChatbotBookingConfirmModal draft={activeDraft} initialVoucherCode={activeDraftVoucher} onClose={() => setActiveDraft(null)} onDraftChange={(updated) => setActiveDraft(updated)} /> : null}
  </>;
}
