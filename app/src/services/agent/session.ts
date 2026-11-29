import { mockReply, type AgentReply } from '@/domain/mockAgent';
import type { Item } from '@/domain/types';

/**
 * One conversation with the agent. The screen talks only to this interface,
 * so swapping the mock for the OpenAI agent does not touch the UI.
 */
export interface AgentSession {
  readonly mode: 'mock' | 'openai';
  send(text: string, ctx: { items: Item[]; exclude: string[] }): Promise<AgentReply>;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function createMockSession(): AgentSession {
  return {
    mode: 'mock',
    async send(text, ctx) {
      await wait(700); // feels like a real round trip, so loading states can be checked
      return mockReply(text, ctx);
    },
  };
}

/**
 * The OpenAI session is not connected yet: it needs a backend that mints short-lived
 * client keys (the API key must never ship in the app). Until then the app uses the mock.
 */
export const AGENT_BACKEND_URL: string | undefined = process.env.EXPO_PUBLIC_AGENT_BACKEND_URL;

export function createSession(): AgentSession {
  return createMockSession();
}
