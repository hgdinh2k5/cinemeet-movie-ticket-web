// import HomePage from './pages/HomePage/HomePage'
import AppRoutes from './routes/AppRoutes'
import ChatbotWidget from './components/chatbot/ChatbotWidget'
import FeedbackHost from './components/common/FeedbackHost'
// import './App.css'



function App() {
  return (
    <>
      <AppRoutes />
      <ChatbotWidget />
      <FeedbackHost />
    </>
  )
}

export default App
