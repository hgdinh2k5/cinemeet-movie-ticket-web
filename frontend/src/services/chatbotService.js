import api from '../api/axiosConfig';

export const getChatbotSuggestions = async () => {
  const response = await api.get('/chatbot/suggestions');
  return response.data;
};

export const sendChatbotMessage = async ({ message, history = [], clientContext = {} }) => {
  const response = await api.post('/chatbot/messages', {
    message,
    history,
    clientContext,
  });
  return response.data;
};
