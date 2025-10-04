'use client';

import { useState, useEffect, useRef } from 'react';
import ChatMessage from './components/ChatMessage';
import ProductBadge from './components/ProductBadge';
import ChatInput from './components/ChatInput';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export default function Home() {
  const [product, setProduct] = useState<string>('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speakResponses, setSpeakResponses] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Initialize speech recognition
  useEffect(() => {
    if (typeof window !== 'undefined' && ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
      const SpeechRecognition = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;

      recognitionRef.current.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setInput(transcript);
        setIsListening(false);
      };

      recognitionRef.current.onerror = () => {
        setIsListening(false);
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  }, []);

  // Send initial greeting when page loads
  useEffect(() => {
    if (messages.length === 0) {
      setMessages([
        {
          role: 'assistant',
          content:
            'Welcome to the Stripe Onboarding Agent! 👋\n\nWhich product are you learning today?\n- **Connect**\n- **Billing**\n- **Payments**\n\nJust type the product name or click the microphone to speak!',
        },
      ]);
    }
  }, []);

  const handleVoiceClick = () => {
    if (!recognitionRef.current) {
      alert('Voice input is not supported in your browser. Please use Chrome or Edge.');
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      recognitionRef.current.start();
      setIsListening(true);
    }
  };

  const speakText = (text: string) => {
    if ('speechSynthesis' in window && speakResponses) {
      // Cancel any ongoing speech
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleSubmit = async () => {
    if (!input.trim() || loading) return;

    const userMessage = input.trim();
    setInput('');

    // If product is not set, check if user is selecting a product
    if (!product) {
      const lowerInput = userMessage.toLowerCase();
      if (lowerInput.includes('connect')) {
        setProduct('Connect');
        setMessages((prev) => [
          ...prev,
          { role: 'user', content: userMessage },
          {
            role: 'assistant',
            content: "Great! I'll help you learn about **Stripe Connect**. Ask me anything!",
          },
        ]);
        speakText("Great! I'll help you learn about Stripe Connect. Ask me anything!");
        return;
      } else if (lowerInput.includes('billing')) {
        setProduct('Billing');
        setMessages((prev) => [
          ...prev,
          { role: 'user', content: userMessage },
          {
            role: 'assistant',
            content: "Awesome! I'll help you learn about **Stripe Billing**. What would you like to know?",
          },
        ]);
        speakText("Awesome! I'll help you learn about Stripe Billing. What would you like to know?");
        return;
      } else if (lowerInput.includes('payment')) {
        setProduct('Payments');
        setMessages((prev) => [
          ...prev,
          { role: 'user', content: userMessage },
          {
            role: 'assistant',
            content: "Perfect! I'll help you learn about **Stripe Payments**. How can I help?",
          },
        ]);
        speakText("Perfect! I'll help you learn about Stripe Payments. How can I help?");
        return;
      } else {
        setMessages((prev) => [
          ...prev,
          { role: 'user', content: userMessage },
          {
            role: 'assistant',
            content:
              "I didn't catch which product you'd like to learn. Please choose:\n- **Connect**\n- **Billing**\n- **Payments**",
          },
        ]);
        speakText("I didn't catch which product you'd like to learn. Please choose Connect, Billing, or Payments");
        return;
      }
    }

    // Check if user wants to switch products
    const lowerInput = userMessage.toLowerCase();
    if (lowerInput.includes('switch') && (lowerInput.includes('connect') || lowerInput.includes('billing') || lowerInput.includes('payment'))) {
      if (lowerInput.includes('connect')) {
        setProduct('Connect');
        setMessages((prev) => [
          ...prev,
          { role: 'user', content: userMessage },
          { role: 'assistant', content: "Switched to **Stripe Connect**! What would you like to know?" },
        ]);
        speakText("Switched to Stripe Connect! What would you like to know?");
      } else if (lowerInput.includes('billing')) {
        setProduct('Billing');
        setMessages((prev) => [
          ...prev,
          { role: 'user', content: userMessage },
          { role: 'assistant', content: "Switched to **Stripe Billing**! How can I help?" },
        ]);
        speakText("Switched to Stripe Billing! How can I help?");
      } else if (lowerInput.includes('payment')) {
        setProduct('Payments');
        setMessages((prev) => [
          ...prev,
          { role: 'user', content: userMessage },
          { role: 'assistant', content: "Switched to **Stripe Payments**! What's your question?" },
        ]);
        speakText("Switched to Stripe Payments! What's your question?");
      }
      return;
    }

    // Add user message to chat
    const newMessages: Message[] = [...messages, { role: 'user', content: userMessage }];
    setMessages(newMessages);
    setLoading(true);

    try {
      // Call chat API
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: newMessages.filter((m) => m.role === 'user' || m.role === 'assistant'),
          product,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to get response');
      }

      const data = await response.json();

      // Add assistant response
      setMessages([...newMessages, { role: 'assistant', content: data.message }]);

      // Speak response if enabled
      speakText(data.message);
    } catch (error) {
      console.error('Error:', error);
      setMessages([
        ...newMessages,
        { role: 'assistant', content: 'Sorry, I encountered an error. Please try again.' },
      ]);
      speakText('Sorry, I encountered an error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-screen">
      {/* Header */}
      <header className="border-b border-stripe-border bg-stripe-white p-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-stripe-dark">Stripe Onboarding Agent</h1>
            <p className="text-sm text-stripe-gray mt-1">Your AI mentor for learning Stripe products</p>
          </div>
          {product && <ProductBadge product={product} />}
        </div>
      </header>

      {/* TTS Toggle */}
      {product && (
        <div className="bg-stripe-light-gray border-b border-stripe-border px-4 py-2">
          <div className="max-w-4xl mx-auto flex items-center gap-2">
            <label className="flex items-center gap-2 cursor-pointer text-sm text-stripe-gray">
              <input
                type="checkbox"
                checked={speakResponses}
                onChange={(e) => setSpeakResponses(e.target.checked)}
                className="rounded border-stripe-border text-stripe-blue focus:ring-stripe-blue"
              />
              🔊 Speak responses aloud
            </label>
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="max-w-4xl mx-auto">
          {messages.map((message, index) => (
            <ChatMessage key={index} role={message.role} content={message.content} />
          ))}
          {loading && (
            <div className="flex justify-start mb-4">
              <div className="bg-stripe-white border border-stripe-border rounded-lg px-4 py-3">
                <div className="flex gap-1">
                  <div className="w-2 h-2 bg-stripe-blue rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                  <div className="w-2 h-2 bg-stripe-blue rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                  <div className="w-2 h-2 bg-stripe-blue rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                </div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input */}
      <ChatInput
        value={input}
        onChange={setInput}
        onSubmit={handleSubmit}
        onVoiceClick={handleVoiceClick}
        disabled={loading}
        isListening={isListening}
      />
    </div>
  );
}
