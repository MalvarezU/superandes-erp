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

  // CP-28: JSON inválido o cifras distintas a las de la tool → descarta, registra falla, modo degradado
  it('CP-28 descarta la respuesta si cita una cifra no presente en la tool y queda en modo degradado', async () => {
    const prisma = { chatLog: { create: jest.fn().mockResolvedValue({}) }, aiUsage: { create: jest.fn() } } as any;
    const deepseek = {
      isAvailable: () => true,
      getModel: () => 'm',
      complete: jest.fn()
        .mockResolvedValueOnce({
          content: null,
          toolCalls: [{ id: 'c1', name: 'consultar_kpi', arguments: '{}' }],
          usage: { totalTokens: 10 },
          finishReason: 'tool_calls',
        })
        .mockResolvedValueOnce({
          content: 'El ticket promedio es 99999 unidades.',
          toolCalls: [],
          usage: { totalTokens: 10 },
          finishReason: 'stop',
        }),
    } as any;
    const tools = {
      getChatDefinitions: () => [],
      isAllowed: () => true,
      execute: jest.fn().mockResolvedValue({ value: 42 }),
    } as any;
    const config = { get: () => undefined } as any;
    const service = new ChatbotService(prisma, deepseek, tools, config);
    const actor = { id: 1, role: 'ADMIN', branchId: null, isActive: true, name: 'a', email: 'a@a.com' } as any;

    const result = await service.chat(actor, '¿cuál es el ticket promedio?');
    expect(result.degraded).toBe(true);
    expect(result.status).toBe('FAILED');
    expect(tools.execute).toHaveBeenCalledWith('consultar_kpi', {}, actor);
  });
});
