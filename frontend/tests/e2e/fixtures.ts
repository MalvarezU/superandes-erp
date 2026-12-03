import type { Page, Route } from '@playwright/test';
import type {
  AuditLogEntry,
  AuthUser,
  Branch,
  Category,
  InventoryStock,
  Product,
  PurchaseOrder,
  Sale,
} from '../../src/lib/types/api';

export const baseURL = 'http://127.0.0.1:3100';
export const demoCredentials = {
  email: 'demo@superandes.test',
  password: 'demo-password',
};

export const demoUser = {
  id: 1,
  name: 'Demo Admin',
  email: demoCredentials.email,
  role: 'ADMIN' as const,
  branchId: null,
};

export const demoManager: AuthUser = {
  id: 2,
  name: 'Demo Manager',
  email: 'manager@superandes.test',
  role: 'MANAGER',
  branchId: 1,
  isActive: true,
};

const initialUsers: AuthUser[] = [
  { ...demoUser, isActive: true },
  demoManager,
  { id: 3, name: 'Ana Cajera', email: 'ana@superandes.test', role: 'CASHIER', branchId: 1, isActive: true },
  { id: 4, name: 'Bruno Comprador', email: 'bruno@superandes.test', role: 'BUYER', branchId: null, isActive: false },
  ...Array.from({ length: 19 }, (_, index): AuthUser => ({
    id: index + 5,
    name: `Usuario Demo ${index + 1}`,
    email: `usuario${index + 1}@superandes.test`,
    role: index % 2 === 0 ? 'CASHIER' : 'BUYER',
    branchId: index % 2 === 0 ? 1 : null,
    isActive: index % 3 !== 0,
  })),
];

const branches: Branch[] = [
  { id: 1, name: 'Sucursal Centro', city: 'Bogotá', isActive: true },
  { id: 2, name: 'Sucursal Norte', city: 'Bogotá', isActive: true },
];

const categories: Category[] = [
  { id: 1, name: 'Abarrotes', isActive: true },
  { id: 2, name: 'Lácteos', isActive: true },
];

const products: Product[] = [
  {
    id: 1,
    sku: 'ARR-001',
    name: 'Arroz blanco premium',
    categoryId: 1,
    salePrice: 5200,
    cost: 3600,
    minStock: 12,
    isActive: true,
    category: { id: 1, name: 'Abarrotes' },
    createdAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-11-01T10:00:00Z',
  },
  {
    id: 2,
    sku: 'LAC-002',
    name: 'Leche entera larga vida',
    categoryId: 2,
    salePrice: 3900,
    cost: 2800,
    minStock: 18,
    isActive: true,
    category: { id: 2, name: 'Lácteos' },
    createdAt: '2026-11-02T10:00:00Z',
    updatedAt: '2026-11-02T10:00:00Z',
  },
  {
    id: 3,
    sku: 'ASE-003',
    name: 'Detergente líquido',
    categoryId: 1,
    salePrice: 12900,
    cost: 9000,
    minStock: 10,
    isActive: false,
    category: { id: 1, name: 'Abarrotes' },
    createdAt: '2026-11-03T10:00:00Z',
    updatedAt: '2026-11-03T10:00:00Z',
  },
];

const stock: InventoryStock[] = [
  {
    id: 1,
    productId: 1,
    branchId: 1,
    quantity: 3,
    status: 'bajo',
    minStock: 12,
    product: { id: 1, sku: 'ARR-001', name: 'Arroz blanco premium', salePrice: 5200, cost: 3600, isActive: true },
    category: { id: 1, name: 'Abarrotes' },
    branch: { id: 1, name: 'Sucursal Centro' },
    updatedAt: '2026-11-29T10:00:00Z',
  },
  {
    id: 2,
    productId: 2,
    branchId: 1,
    quantity: 0,
    status: 'agotado',
    minStock: 18,
    product: { id: 2, sku: 'LAC-002', name: 'Leche entera larga vida', salePrice: 3900, cost: 2800, isActive: true },
    category: { id: 2, name: 'Lácteos' },
    branch: { id: 1, name: 'Sucursal Centro' },
    updatedAt: '2026-11-29T10:00:00Z',
  },
  {
    id: 3,
    productId: 3,
    branchId: 2,
    quantity: 25,
    status: 'normal',
    minStock: 10,
    product: { id: 3, sku: 'ASE-003', name: 'Detergente líquido', salePrice: 12900, cost: 9000, isActive: true },
    category: { id: 1, name: 'Abarrotes' },
    branch: { id: 2, name: 'Sucursal Norte' },
    updatedAt: '2026-11-29T10:00:00Z',
  },
  ...Array.from({ length: 8 }, (_, index): InventoryStock => ({
    id: index + 4,
    productId: index + 4,
    branchId: 1,
    quantity: 100 + index,
    status: 'bajo',
    minStock: 120,
    product: { id: index + 4, sku: `CRI-${String(index + 1).padStart(3, '0')}`, name: `Producto crítico ${index + 1}`, salePrice: 1000, cost: 700, isActive: true },
    category: { id: 1, name: 'Abarrotes' },
    branch: { id: 1, name: 'Sucursal Centro' },
    updatedAt: '2026-11-29T10:00:00Z',
  })),
];

const auditEntries: AuditLogEntry[] = [
  {
    id: 1,
    userId: 1,
    action: 'CREATE_SALE',
    entityType: 'SALE',
    entityId: 501,
    detail: { total: 5200 },
    createdAt: '2026-11-29T10:00:00Z',
    user: { id: 1, name: 'Demo Admin', email: demoCredentials.email, role: 'ADMIN' },
  },
  {
    id: 2,
    userId: 1,
    action: 'CREATE_PRODUCT',
    entityType: 'PRODUCT',
    entityId: 9,
    detail: { sku: 'TEST-009' },
    createdAt: '2026-11-29T09:00:00Z',
    user: { id: 1, name: 'Demo Admin', email: demoCredentials.email, role: 'ADMIN' },
  },
];

const purchaseOrders: PurchaseOrder[] = [
  {
    id: 318,
    supplierId: 1,
    branchId: 1,
    status: 'PENDING',
    createdAt: '2026-11-29T08:00:00Z',
    expectedDate: '2026-12-02',
    receivedDate: null,
    total: 1250000,
    isLate: false,
    supplier: { id: 1, name: 'Proveedor Demo' },
    branch: { id: 1, name: 'Sucursal Centro' },
    items: [],
  },
];

const initialSales: Sale[] = [
  {
    id: 501,
    branchId: 1,
    customerId: null,
    userId: 1,
    occurredAt: '2026-11-29T10:00:00Z',
    total: 5200,
    status: 'PAID',
    branch: { id: 1, name: 'Sucursal Centro' },
    customer: null,
    user: { id: 1, name: 'Demo Admin' },
    items: [
      { id: 1, productId: 1, quantity: 1, unitPrice: 5200, unitCost: 3600, product: { id: 1, sku: 'ARR-001', name: 'Arroz blanco premium' } },
    ],
  },
];

function corsHeaders(route: Route) {
  return {
    'Access-Control-Allow-Origin': route.request().headers().origin ?? baseURL,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  };
}

async function fulfill(route: Route, data: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    headers: corsHeaders(route),
    body: JSON.stringify(data),
  });
}

function paginated<T>(items: T[]) {
  return { items, total: items.length, page: 1, pageSize: 20, totalPages: items.length ? 1 : 0 };
}

export async function mockApi(page: Page, currentUser: AuthUser = demoUser) {
  const sales = [...initialSales];
  type AgentRunMock = { id: number; approved: boolean; status: string; [key: string]: unknown };
  const agentRuns: AgentRunMock[] = [
    {
      id: 42,
      agentType: 'CONSOLIDATED',
      userId: currentUser.id,
      parameters: { branchId: 1, categoryId: 1, periodo: 'mes actual' },
      dataUsed: { sources: ['Inventario', 'Ventas'] },
      output: { summary: 'Consolidado inicial', metrics: [{ label: 'Críticos', value: '2' }], findings: ['Reponer stock'], sources: ['Inventario', 'Ventas'] },
      approved: false,
      status: 'PENDING',
      promptVersion: 'v1',
      model: 'demo-consolidated',
      createdAt: '2026-11-29T11:00:00Z',
    },
  ];
  const branchItems = branches.map((branch) => ({ ...branch }));
  const categoryItems = categories.map((category) => ({ ...category }));
  const userItems = initialUsers.map((user) => ({ ...user }));

  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const method = route.request().method();

    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders(route) });
      return;
    }

    if (path === '/auth/login' && method === 'POST') {
      await fulfill(route, { accessToken: 'demo-token', tokenType: 'Bearer', expiresIn: 3600, user: currentUser }, 201);
      return;
    }
    if (path === '/auth/me') {
      await fulfill(route, currentUser);
      return;
    }
    if (path === '/branches' && method === 'GET') {
      await fulfill(route, branchItems.filter((branch) => branch.isActive));
      return;
    }
    if (path === '/branches' && method === 'POST') {
      const body = route.request().postDataJSON() as Omit<Branch, 'id' | 'isActive'>;
      const branch: Branch = { ...body, id: Math.max(...branchItems.map((item) => item.id)) + 1, isActive: true };
      branchItems.push(branch);
      await fulfill(route, branch, 201);
      return;
    }
    if (/^\/branches\/\d+$/.test(path) && method === 'PUT') {
      const id = Number(path.split('/').at(-1));
      const body = route.request().postDataJSON() as Pick<Branch, 'name' | 'city'>;
      const branch = branchItems.find((item) => item.id === id)!;
      Object.assign(branch, body);
      await fulfill(route, branch);
      return;
    }
    if (/^\/branches\/\d+$/.test(path) && method === 'DELETE') {
      const id = Number(path.split('/').at(-1));
      const branch = branchItems.find((item) => item.id === id)!;
      branch.isActive = false;
      await fulfill(route, branch);
      return;
    }
    if (path === '/categories' && method === 'GET') {
      await fulfill(route, categoryItems.filter((category) => category.isActive));
      return;
    }
    if (path === '/categories' && method === 'POST') {
      const body = route.request().postDataJSON() as Pick<Category, 'name'>;
      const category: Category = { ...body, id: Math.max(...categoryItems.map((item) => item.id)) + 1, isActive: true };
      categoryItems.push(category);
      await fulfill(route, category, 201);
      return;
    }
    if (/^\/categories\/\d+$/.test(path) && method === 'PUT') {
      const id = Number(path.split('/').at(-1));
      const body = route.request().postDataJSON() as Pick<Category, 'name'>;
      const category = categoryItems.find((item) => item.id === id)!;
      Object.assign(category, body);
      await fulfill(route, category);
      return;
    }
    if (/^\/categories\/\d+$/.test(path) && method === 'DELETE') {
      const id = Number(path.split('/').at(-1));
      const category = categoryItems.find((item) => item.id === id)!;
      category.isActive = false;
      await fulfill(route, category);
      return;
    }
    if (path === '/users' && method === 'GET') {
      const q = (url.searchParams.get('q') ?? '').toLocaleLowerCase('es');
      const role = url.searchParams.get('role');
      const branchId = url.searchParams.get('branchId');
      const isActive = url.searchParams.get('isActive');
      const page = Number(url.searchParams.get('page') ?? 1);
      const pageSize = Number(url.searchParams.get('pageSize') ?? 20);
      const filtered = userItems.filter((user) => {
        const matchesQuery = !q || `${user.name} ${user.email}`.toLocaleLowerCase('es').includes(q);
        const matchesRole = !role || user.role === role;
        const matchesBranch = !branchId || user.branchId === Number(branchId);
        const matchesActive = isActive === null || user.isActive === (isActive === 'true');
        return matchesQuery && matchesRole && matchesBranch && matchesActive;
      });
      const start = (page - 1) * pageSize;
      await fulfill(route, {
        items: filtered.slice(start, start + pageSize),
        total: filtered.length,
        page,
        pageSize,
        totalPages: Math.ceil(filtered.length / pageSize),
      });
      return;
    }
    if (path === '/users' && method === 'POST') {
      const body = route.request().postDataJSON() as Omit<AuthUser, 'id' | 'isActive' | 'branchId'> & { password: string; branchId?: number | null };
      if (Object.prototype.hasOwnProperty.call(body, 'branchId') && (body.branchId === null || (body.branchId !== undefined && (!Number.isInteger(body.branchId) || body.branchId <= 0)))) {
        await fulfill(route, { error: { codigo: 'VALIDACION', mensaje: 'branchId debe ser un entero positivo cuando se envía', campo: 'branchId' } }, 422);
        return;
      }
      if (userItems.some((user) => user.email === body.email)) {
        await fulfill(route, { error: { codigo: 'EMAIL_DUPLICADO', mensaje: 'El email ya está registrado', campo: 'email' } }, 409);
        return;
      }
      if ((body.role === 'MANAGER' || body.role === 'CASHIER') && body.branchId == null) {
        await fulfill(route, { error: { codigo: 'SUCURSAL_REQUERIDA', mensaje: 'El gerente o cajero debe tener una sucursal asignada', campo: 'branchId' } }, 422);
        return;
      }
      const user: AuthUser = {
        id: Math.max(...userItems.map((item) => item.id)) + 1,
        name: body.name,
        email: body.email,
        role: body.role,
        branchId: body.branchId ?? null,
        isActive: true,
      };
      userItems.unshift(user);
      await fulfill(route, user, 201);
      return;
    }
    if (/^\/users\/\d+$/.test(path) && method === 'PUT') {
      const id = Number(path.split('/').at(-1));
      const body = route.request().postDataJSON() as Partial<Omit<AuthUser, 'id'>> & { password?: string };
      const user = userItems.find((item) => item.id === id)!;
      if (body.email && userItems.some((item) => item.id !== id && item.email === body.email)) {
        await fulfill(route, { error: { codigo: 'EMAIL_DUPLICADO', mensaje: 'El email ya está registrado', campo: 'email' } }, 409);
        return;
      }
      const values = { ...body };
      delete values.password;
      Object.assign(user, values);
      await fulfill(route, user);
      return;
    }
    if (/^\/users\/\d+$/.test(path) && method === 'DELETE') {
      const id = Number(path.split('/').at(-1));
      if (id === currentUser.id) {
        await fulfill(route, { error: { codigo: 'AUTO_DESACTIVACION', mensaje: 'No puedes desactivar tu propio usuario', campo: 'id' } }, 409);
        return;
      }
      const user = userItems.find((item) => item.id === id)!;
      user.isActive = false;
      await fulfill(route, user);
      return;
    }
    if (path === '/products') {
      const q = (url.searchParams.get('q') ?? '').toLocaleLowerCase('es');
      const categoryId = url.searchParams.get('categoryId');
      const active = url.searchParams.get('active');
      const filtered = products.filter((product) => {
        const matchesQuery = !q || `${product.name} ${product.sku}`.toLocaleLowerCase('es').includes(q);
        const matchesCategory = !categoryId || product.categoryId === Number(categoryId);
        const matchesActive = active === null || product.isActive === (active === 'true');
        return matchesQuery && matchesCategory && matchesActive;
      });
      await fulfill(route, paginated(filtered));
      return;
    }
    if (path === '/inventory') {
      const status = url.searchParams.get('status');
      const filtered = stock.filter((item) => !status || item.status === status);
      await fulfill(route, paginated(filtered));
      return;
    }
    if (path === '/sales' && method === 'GET') {
      await fulfill(route, paginated(sales));
      return;
    }
    if (path === '/sales' && method === 'POST') {
      const body = route.request().postDataJSON() as { branchId: number; items: { productId: number; quantity: number }[] };
      const items = body.items.map((item, index) => {
        const product = products.find((candidate) => candidate.id === item.productId)!;
        return {
          id: index + 1,
          productId: product.id,
          quantity: item.quantity,
          unitPrice: product.salePrice,
          unitCost: product.cost,
          product: { id: product.id, sku: product.sku, name: product.name },
        };
      });
      const sale: Sale = {
        id: 502,
        branchId: body.branchId,
        customerId: null,
        userId: 1,
        occurredAt: '2026-11-29T12:00:00Z',
        total: items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
        status: 'PAID',
        branch: branches.find((branch) => branch.id === body.branchId)!,
        customer: null,
        user: { id: 1, name: 'Demo Admin' },
        items,
      };
      sales.unshift(sale);
      await fulfill(route, sale, 201);
      return;
    }
    if (path === '/purchase-orders') {
      await fulfill(route, paginated(purchaseOrders));
      return;
    }
    if (path === '/kpis/series') {
      await fulfill(route, {
        metric: 'totalSales',
        normalizedMetric: 'totalSales',
        granularity: 'day',
        points: [
          { period: '2026-11-27', value: 420000 },
          { period: '2026-11-28', value: 510000 },
          { period: '2026-11-29', value: 620000 },
        ],
        data: [],
        series: [],
        items: [],
        filters: {},
        generatedAt: '2026-11-29T12:00:00Z',
      });
      return;
    }
    if (path === '/reports/overview') {
      await fulfill(route, {
        salesByBranch: [
          { branchId: 2, branchName: 'Sucursal Norte', total: 0, salesCount: 0 },
          { branchId: 1, branchName: 'Sucursal Centro', total: 5200, salesCount: 1 },
        ],
        salesByCategory: [
          { categoryId: 1, categoryName: 'Abarrotes', total: 5200, quantity: 1 },
          { categoryId: 2, categoryName: 'Lácteos', total: 1200, quantity: 1 },
        ],
        categoryPerformance: [
          { categoryId: 1, categoryName: 'Abarrotes', revenue: 5200, cost: 3600, margin: 1600, marginPercent: 30.7692307692, quantity: 1 },
          { categoryId: 2, categoryName: 'Lácteos', revenue: 1200, cost: 840, margin: 360, marginPercent: 30, quantity: 1 },
        ],
        branchPerformance: [
          { branchId: 1, branchName: 'Sucursal Centro', revenue: 5200, cost: 3600, margin: 1600, marginPercent: 30.7692307692, salesCount: 1, stockoutCount: 1 },
          { branchId: 2, branchName: 'Sucursal Norte', revenue: 0, cost: 0, margin: 0, marginPercent: 0, salesCount: 0, stockoutCount: 0 },
        ],
        stockCoverage: [
          { productId: 1, sku: 'ARR-001', name: 'Arroz blanco premium', branchId: 1, branchName: 'Sucursal Centro', quantity: 3, minStock: 12, averageDailySales: 0.5, daysOfCover: 6, risk: 'critical' },
          { productId: 2, sku: 'LAC-002', name: 'Leche entera larga vida', branchId: 1, branchName: 'Sucursal Centro', quantity: 0, minStock: 18, averageDailySales: 0.25, daysOfCover: 0, risk: 'critical' },
          { productId: 4, sku: 'CRI-001', name: 'Producto crítico 1', branchId: 1, branchName: 'Sucursal Centro', quantity: 14, minStock: 18, averageDailySales: 0.5, daysOfCover: 28, risk: 'low' },
          { productId: 3, sku: 'ASE-003', name: 'Detergente líquido', branchId: 2, branchName: 'Sucursal Norte', quantity: 25, minStock: 10, averageDailySales: 0.5, daysOfCover: 50, risk: 'healthy' },
        ],
        salesByHour: Array.from({ length: 24 }, (_, hour) => ({
          hour,
          total: hour === 10 ? 5200 : 0,
          salesCount: hour === 10 ? 1 : 0,
        })),
        purchasePerformance: { total: 4, received: 3, late: 1, onTimeRate: 66.6666666667, averageLeadDays: 3.5 },
        inventoryStatus: [
          { status: 'normal', count: 1 },
          { status: 'bajo', count: 9 },
          { status: 'agotado', count: 1 },
        ],
        purchaseOrdersByStatus: [
          { status: 'PENDING', count: 1 },
          { status: 'RECEIVED', count: 3 },
          { status: 'CANCELLED', count: 2 },
        ],
        topProducts: [
          { productId: 2, sku: 'LAC-002', name: 'Leche entera larga vida', revenue: 1200, quantity: 1 },
          { productId: 1, sku: 'ARR-001', name: 'Arroz blanco premium', revenue: 5200, quantity: 1 },
        ],
        criticalInventoryCount: 10,
      });
      return;
    }
    if (path === '/kpis') {
      const previous = url.searchParams.get('dateFrom')?.startsWith('2026-10-') ?? false;
      const definitions = [
        { code: 'KPI-1', key: 'totalSales', name: 'Ventas totales', current: 620000, prior: 500000 },
        { code: 'KPI-2', key: 'averageTicket', name: 'Ticket promedio', current: 250000, prior: 0 },
        { code: 'KPI-3', key: 'grossMarginPercent', name: 'Margen bruto', current: 28, prior: 20 },
        { code: 'KPI-4', key: 'stockoutLevel', name: 'Nivel de agotamiento', current: 8, prior: 10 },
        { code: 'KPI-5', key: 'lowRotationProducts', name: 'Productos de baja rotación', current: 3, prior: 4 },
        { code: 'KPI-6', key: 'orderCompliance', name: 'Cumplimiento de pedidos', current: 90, prior: 80 },
        { code: 'KPI-7', key: 'recurrentCustomers', name: 'Clientes recurrentes', current: 15, prior: 12 },
        { code: 'KPI-8', key: 'inventoryTurnover', name: 'Rotación de inventario', current: 0.6, prior: 0.5 },
      ];
      await fulfill(route, definitions.map((item) => ({
        name: item.name,
        code: item.code,
        id: item.code,
        key: item.key,
        label: item.name,
        title: item.name,
        value: previous ? item.prior : item.current,
        formula: 'demo',
        period: { from: url.searchParams.get('dateFrom'), to: url.searchParams.get('dateTo') },
        filters: {},
        generatedAt: '2026-11-30T12:00:00Z',
        sinDatos: previous && item.code === 'KPI-2',
      })));
      return;
    }
    if (path === '/chat' && method === 'POST') {
      const body = route.request().postDataJSON() as { question: string };
      const degraded = body.question.toLocaleLowerCase('es').includes('degradad');
      await fulfill(route, {
        response: degraded
          ? 'Respuesta de demostración en modo degradado.'
          : 'Encontré 1 producto con stock bajo en la Sucursal Centro.',
        degraded,
        toolsInvoked: ['inventory.stock'],
        status: 'COMPLETED',
        model: 'demo-assistant',
        totalTokens: 120,
        latencyMs: 180,
      });
      return;
    }
    if (path === '/audit-log') {
      const action = url.searchParams.get('action');
      const filtered = auditEntries.filter((entry) => !action || entry.action === action);
      await fulfill(route, paginated(filtered));
      return;
    }
    if (path === '/agents/inventory/run' && method === 'POST') {
      await fulfill(route, {
        summary: 'Se detectaron 2 productos con stock bajo en la Sucursal Centro.',
        metrics: [{ label: 'Productos críticos', value: '2' }, { label: 'Sucursales analizadas', value: '1' }],
        findings: ['Arroz blanco premium por debajo del mínimo.', 'Leche entera agotada.'],
        sources: ['Inventario', 'Catálogo'],
        degraded: false,
        model: 'demo-inventory',
      });
      return;
    }
    if (path === '/agents/commercial/run' && method === 'POST') {
      await fulfill(route, {
        summary: 'Ventas del mes actual concentradas en Abarrotes.',
        metrics: [{ label: 'Ventas totales', value: '5200' }, { label: 'Pedidos', value: '1' }],
        findings: ['La categoría Abarrotes lidera las ventas.'],
        sources: ['Ventas', 'KPIs'],
        degraded: false,
        model: 'demo-commercial',
      });
      return;
    }
    if (path === '/agents/consolidated/run' && method === 'POST') {
      const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>;
      const runId = Math.max(...agentRuns.map((r) => r.id), 41) + 1;
      const run = {
        id: runId,
        agentType: 'CONSOLIDATED',
        userId: currentUser.id,
        parameters: body,
        dataUsed: { sources: ['Inventario', 'Ventas'] },
        output: {
          summary: 'Consolidado listo: reponer stock crítico y mantener compras.',
          metrics: [{ label: 'Críticos', value: '2' }, { label: 'Ventas', value: '5200' }],
          findings: ['Hay 2 productos críticos.', 'Las ventas se concentran en Abarrotes.'],
          sources: ['Inventario', 'Ventas'],
        },
        approved: false,
        status: 'PENDING',
        promptVersion: 'v1',
        model: 'demo-consolidated',
        createdAt: '2026-11-29T12:00:00Z',
      };
      agentRuns.unshift(run);
      await fulfill(route, {
        runId,
        degraded: false,
        summary: 'Consolidado listo: reponer stock crítico y mantener compras.',
        metrics: [{ label: 'Críticos', value: '2' }, { label: 'Ventas', value: '5200' }],
        findings: ['Hay 2 productos críticos.', 'Las ventas se concentran en Abarrotes.'],
        sources: ['Inventario', 'Ventas'],
        inventory: { summary: '2 productos críticos.', metrics: [{ label: 'Críticos', value: '2' }], findings: ['Arroz bajo'], sources: ['Inventario'] },
        commercial: { summary: 'Ventas concentradas en Abarrotes.', metrics: [{ label: 'Ventas', value: '5200' }], findings: ['Abarrotes lidera'], sources: ['Ventas'] },
        recommendation: { status: 'PENDING', impact: 'Medio', draft: { quantity: 10, product: 'Arroz blanco premium' } },
        model: 'demo-consolidated',
      });
      return;
    }
    if (/^\/agents\/runs\/\d+\/approve$/.test(path) && method === 'POST') {
      const id = Number(path.split('/')[3]);
      const run = agentRuns.find((item) => item.id === id);
      if (run) {
        run.approved = true;
        run.status = 'APPROVED';
      }
      await fulfill(route, { runId: id, purchaseOrder: { id: 731 }, status: 'APPROVED' });
      return;
    }
    if (path === '/runs') {
      await fulfill(route, [...agentRuns]);
      return;
    }
    if (path === '/suppliers') {
      await fulfill(route, paginated([]));
      return;
    }

    await fulfill(route, { error: { codigo: 'NOT_FOUND', mensaje: 'Ruta mock no encontrada', campo: null } }, 404);
  });
}

export async function authenticate(page: Page, currentUser: AuthUser = demoUser) {
  await page.context().addCookies([
    { name: 'sa_access_token', value: 'demo-token', url: baseURL },
    { name: 'sa_role', value: currentUser.role, url: baseURL },
  ]);
  await page.addInitScript(() => window.localStorage.setItem('sa_access_token', 'demo-token'));
}

export async function openAuthenticated(page: Page, path: string, currentUser: AuthUser = demoUser) {
  await mockApi(page, currentUser);
  await authenticate(page, currentUser);
  await page.goto(path);
}
