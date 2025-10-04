interface ChatInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onVoiceClick: () => void;
  disabled: boolean;
  isListening: boolean;
}

export default function ChatInput({
  value,
  onChange,
  onSubmit,
  onVoiceClick,
  disabled,
  isListening,
}: ChatInputProps) {
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSubmit();
    }
  };

  return (
    <div className="border-t border-stripe-border bg-stripe-white p-4">
      <div className="flex gap-2 max-w-4xl mx-auto">
        <button
          onClick={onVoiceClick}
          className={`p-3 rounded-lg transition-colors ${
            isListening
              ? 'bg-stripe-red text-white animate-pulse'
              : 'bg-stripe-light-gray text-stripe-gray hover:bg-stripe-blue hover:text-white'
          }`}
          title={isListening ? 'Listening...' : 'Voice input'}
          disabled={disabled}
        >
          🎤
        </button>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type your question or click the mic to speak..."
          className="flex-1 border border-stripe-border rounded-lg px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-stripe-blue focus:border-transparent disabled:bg-stripe-light-gray disabled:cursor-not-allowed"
          disabled={disabled}
        />
        <button
          onClick={onSubmit}
          disabled={disabled || !value.trim()}
          className="bg-stripe-blue text-white px-6 py-3 rounded-lg text-sm font-medium hover:bg-stripe-purple transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Send
        </button>
      </div>
    </div>
  );
}
