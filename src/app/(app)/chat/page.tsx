

"use client";
import { ChatClient } from '@/components/chat-client';
import { PageHeader } from '@/components/page-header';

export default function ChatPage() {
  return (
    <div className="h-full flex flex-col space-y-8">
      <PageHeader title="Chat" description="Communicate with your team in real-time." />
      <div className="flex-1 min-h-0">
        <ChatClient />
      </div>
    </div>
  );
}
