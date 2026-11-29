import { ChatbotService } from './chatbot.service';

describe('ChatbotService', () => {
  it('returns degraded mode when AI is unavailable', async () => {
    const prisma = { chatLog: { create: jest.fn().mockResolvedValue({}) }, aiUsage: { create: jest.fn() } } as any;
    const deepseek = { isAvailable: () => false, getModel: () => 'deepseek-chat' } as any;
    const tools = { getChatDefinitions: () => [], isAllowed: () => true, execute: jest.fn() } as any;
    const config = { get: () => undefined } as any;

    const service = new ChatbotService(prisma, deepseek, tools, config);
    const actor = { id: 1, role: 'ADMIN', branchId: null, isActive: true, name: 'a', email: 'a@a.com' } as any;

    const result = await service.chat(actor, 'hola');
    expect(result.degraded).toBe(true);
    expect(result.status).toBe('FAILED');
  });

  it('rejects an empty question', async () => {
    const prisma = { chatLog: { create: jest.fn() } } as any;
    const deepseek = { isAvailable: () => true, getModel: () => 'm' } as any;
    const tools = { getChatDefinitions: () => [], isAllowed: () => true, execute: jest.fn() } as any;
    const config = { get: () => undefined } as any;
    const service = new ChatbotService(prisma, deepseek, tools, config);
    const actor = { id: 1, role: 'ADMIN', branchId: null, isActive: true, name: 'a', email: 'a@a.com' } as any;
    await expect(service.chat(actor, '')).rejects.toBeTruthy();
  });
});
