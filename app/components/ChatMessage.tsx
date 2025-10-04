import ReactMarkdown from 'react-markdown';

interface ChatMessageProps {
  role: 'user' | 'assistant';
  content: string;
}

export default function ChatMessage({ role, content }: ChatMessageProps) {
  const isUser = role === 'user';

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-4`}>
      <div
        className={`max-w-[80%] rounded-lg px-4 py-3 ${
          isUser
            ? 'bg-stripe-blue text-white'
            : 'bg-stripe-white border border-stripe-border text-stripe-dark'
        }`}
      >
        {isUser ? (
          <p className="text-sm">{content}</p>
        ) : (
          <div className="text-sm prose prose-sm max-w-none prose-headings:text-stripe-dark prose-p:text-stripe-dark prose-strong:text-stripe-dark prose-code:text-stripe-blue prose-code:bg-stripe-light-gray prose-code:px-1 prose-code:py-0.5 prose-code:rounded">
            <ReactMarkdown>{content}</ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  );
}
