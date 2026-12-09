import { NextResponse } from 'next/server';
import { supportChat } from '@/ai/flows/support-chat-flow';
import { limitByIp, tooMany } from '@/lib/rate-limit';
import type { ChatMessage } from '@/lib/types';

export const dynamic = 'force-dynamic';

const MAX_TURNS = 30;
const MAX_CHARS = 1500;

/**
 * POST { messages: [{ role: 'user' | 'ai', text }] } → { reply }.
 * The phone app's Help & support chat: the same assistant as the website's chat bubble.
 */
export async function POST(request: Request) {
  const limited = limitByIp(request, 'support-chat', 20, 60_000);
  if (!limited.ok) return tooMany(limited.retryAfter);
  const body = (await request.json().catch(() => null)) as { messages?: { role?: string; text?: string }[] } | null;
  const list = Array.isArray(body?.messages) ? body!.messages : [];
  const history: ChatMessage[] = list
    .filter((m) => (m.role === 'user' || m.role === 'ai') && typeof m.text === 'string' && m.text.trim())
    .slice(-MAX_TURNS)
    .map((m) => ({ role: m.role as 'user' | 'ai', content: [{ text: m.text!.slice(0, MAX_CHARS) }] }));
  if (!history.length || history[history.length - 1].role !== 'user') {
    return NextResponse.json({ error: 'Type a message first.' }, { status: 400 });
  }
  try {
    const reply = await supportChat(history);
    return NextResponse.json({ reply });
  } catch (err) {
    console.warn('support chat failed', err);
    return NextResponse.json({ error: 'Help is having trouble right now. Please try again in a moment.' }, { status: 503 });
  }
}
