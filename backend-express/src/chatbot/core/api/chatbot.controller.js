import { ChatbotEngine } from '../chatbotEngine.js';
import { createRuntimeContext } from '../context/runtimeContext.js';

// Eager singleton initialization triggers fail-fast prompt/knowledge checks at server boot
const engine = new ChatbotEngine();
console.log(`[Chatbot] Initialized successfully (promptVersion=${engine.getPromptVersion()})`);

export const getSuggestions = async (req, res, next) => {
  try {
    const role = req.user?.role === 'CUSTOMER' ? 'CUSTOMER' : 'GUEST';
    res.json({
      role,
      suggestions: engine.getSuggestions(role),
      promptVersion: engine.getPromptVersion(),
    });
  } catch (error) {
    next(error);
  }
};

export const postMessage = async (req, res, next) => {
  try {
    const { message, history = [], clientContext = {} } = req.body || {};
    const ctx = await createRuntimeContext({
      reqUser: req.user || null,
      clientContext,
    });

    const reply = await engine.answer({ message, history, ctx });
    res.json(reply);
  } catch (error) {
    next(error);
  }
};
