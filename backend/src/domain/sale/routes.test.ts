import { describe, expect, it } from 'vitest';
import {
  getSaleFavoritePermission,
  isAwayStatusWorkspacePatch,
  isKanbanBoardWorkspacePatch,
  isManualCommentWorkspacePatch,
} from './routes';

const existingSale = {
  kind: 'repair',
  status: 'new',
  paidAmount: 0,
  master: null,
  issuedBy: null,
  productSnapshot: {
    name: 'iPhone 13',
    serialNumber: 'SN-001',
  },
  discount: { mode: 'amount', value: 0 },
  paymentHistory: [],
  lineItems: [],
  timeline: [],
};

describe('isManualCommentWorkspacePatch', () => {
  it('returns true when only timeline changes', () => {
    expect(
      isManualCommentWorkspacePatch(existingSale, {
        kind: 'repair',
        status: 'new',
        paidAmount: 0,
        discount: { mode: 'amount', value: 0 },
        deviceName: 'iPhone 13',
        serialNumber: 'SN-001',
        timeline: [
          {
            id: 'comment-1',
            kind: 'manual',
            author: 'Manager',
            message: 'Need client callback.',
            createdAt: '2026-06-09T10:00:00.000Z',
          },
        ],
        paymentHistory: [],
        lineItems: [],
      }),
    ).toBe(true);
  });

  it('treats omitted unchanged workspace fields as comment-only changes', () => {
    expect(
      isManualCommentWorkspacePatch(
        {
          ...existingSale,
          master: 'master-1',
        },
        {
          kind: 'repair',
          status: 'new',
          paidAmount: 0,
          discount: { mode: 'amount', value: 0 },
          timeline: [
            {
              id: 'comment-1',
              kind: 'manual',
              author: 'Master',
              message: 'Diagnostics started.',
              createdAt: '2026-06-09T10:00:00.000Z',
            },
          ],
          paymentHistory: [],
          lineItems: [],
        },
      ),
    ).toBe(true);
  });

  it('returns false when workspace data changes together with timeline', () => {
    expect(
      isManualCommentWorkspacePatch(existingSale, {
        kind: 'repair',
        status: 'inRepair',
        paidAmount: 0,
        discount: { mode: 'amount', value: 0 },
        deviceName: 'iPhone 13',
        serialNumber: 'SN-001',
        timeline: [
          {
            id: 'system-1',
            kind: 'system',
            author: 'Manager',
            message: 'Status changed to "In repair".',
            createdAt: '2026-06-09T10:05:00.000Z',
          },
        ],
        paymentHistory: [],
        lineItems: [],
      }),
    ).toBe(false);
  });

  it('returns false when userNote changes together with a system timeline entry', () => {
    expect(
      isManualCommentWorkspacePatch(existingSale, {
        userNote: 'Call before pickup',
        timeline: [
          {
            id: 'system-note-1',
            kind: 'system',
            author: 'Manager',
            message: 'Manager updated note.',
            createdAt: '2026-06-09T10:05:00.000Z',
          },
        ],
      }),
    ).toBe(false);
    expect(
      isManualCommentWorkspacePatch(
        { ...existingSale, userNote: 'Call before pickup' },
        {
          userNote: '',
          timeline: [
            {
              id: 'comment-clear-1',
              kind: 'manual',
              author: 'Manager',
              message: 'Cleared.',
              createdAt: '2026-06-09T10:05:00.000Z',
            },
          ],
        },
      ),
    ).toBe(false);
  });

  it('returns false when a new timeline entry is not manual', () => {
    expect(
      isManualCommentWorkspacePatch(existingSale, {
        timeline: [
          {
            id: 'system-1',
            kind: 'system',
            author: 'Manager',
            message: 'Manager updated note.',
            createdAt: '2026-06-09T10:05:00.000Z',
          },
        ],
      }),
    ).toBe(false);
    expect(
      isManualCommentWorkspacePatch(existingSale, {
        timeline: [
          {
            id: 'untyped-1',
            author: 'Manager',
            message: 'Legacy untyped entry.',
            createdAt: '2026-06-09T10:05:00.000Z',
          },
        ],
      }),
    ).toBe(false);
  });

  it('returns true when userNote matches saved note and timeline adds a manual entry', () => {
    expect(
      isManualCommentWorkspacePatch(
        { ...existingSale, userNote: 'Call before pickup' },
        {
          userNote: '  Call before pickup  ',
          timeline: [
            {
              id: 'comment-2',
              kind: 'manual',
              author: 'Manager',
              message: 'Need client callback.',
              createdAt: '2026-06-09T10:05:00.000Z',
            },
          ],
        },
      ),
    ).toBe(true);
  });

  it('returns true for a manual-only timeline entry even when stored entries exist', () => {
    expect(
      isManualCommentWorkspacePatch(
        {
          ...existingSale,
          timeline: [
            {
              id: 'old-1',
              author: 'Manager',
              message: 'Order created.',
              createdAt: '2026-06-09T09:00:00.000Z',
            },
          ],
        },
        {
          timeline: [
            {
              id: 'comment-3',
              kind: 'manual',
              author: 'Manager',
              message: 'Client confirmed pickup time.',
              createdAt: '2026-06-09T10:05:00.000Z',
            },
          ],
        },
      ),
    ).toBe(true);
  });
});

describe('isKanbanBoardWorkspacePatch', () => {
  const boardPayload = {
    kind: 'repair',
    status: 'inRepair',
    paidAmount: 0,
    discount: { mode: 'amount', value: 0 },
    deviceName: 'iPhone 13',
    serialNumber: 'SN-001',
    timeline: [
      {
        id: 'system-1',
        author: 'Dispatcher',
        message: 'Status changed.',
        createdAt: '2026-06-09T10:05:00.000Z',
      },
    ],
    paymentHistory: [],
    lineItems: [],
  };

  it('returns true when only repair status changes', () => {
    expect(isKanbanBoardWorkspacePatch(existingSale, boardPayload)).toBe(true);
    expect(
      isKanbanBoardWorkspacePatch(existingSale, boardPayload),
    ).toBe(true);
  });

  it('returns true when only the master is assigned', () => {
    expect(
      isKanbanBoardWorkspacePatch(existingSale, {
        ...boardPayload,
        status: 'new',
        masterId: 'master-1',
      }),
    ).toBe(true);
  });

  it('returns false for product sales', () => {
    expect(
      isKanbanBoardWorkspacePatch(
        { ...existingSale, kind: 'sale' },
        { ...boardPayload, kind: 'sale' },
      ),
    ).toBe(false);
  });

  it('returns false when line items change with the status', () => {
    expect(
      isKanbanBoardWorkspacePatch(existingSale, {
        ...boardPayload,
        lineItems: [
          {
            id: 'item-1',
            kind: 'service',
            name: 'Diagnostics',
            price: 250,
            quantity: 1,
          },
        ],
      }),
    ).toBe(false);
  });

  it('returns false when userNote changes with the board patch', () => {
    expect(
      isKanbanBoardWorkspacePatch(existingSale, {
        ...boardPayload,
        userNote: 'Call client',
      }),
    ).toBe(false);
  });

  it('returns true when status changes and stored line items only differ by mongo id shape', () => {
    expect(
      isKanbanBoardWorkspacePatch(
        {
          ...existingSale,
          lineItems: [
            {
              id: 'item-1',
              kind: 'service',
              productId: null,
              catalogProductId: null,
              serviceId: { toString: () => '507f1f77bcf86cd799439011' },
              name: 'Diagnostics',
              price: 250,
              quantity: 1,
              warrantyPeriod: 0,
              serialNumbers: [],
            },
          ],
        },
        {
          ...boardPayload,
          lineItems: [
            {
              id: 'item-1',
              kind: 'service',
              serviceId: '507f1f77bcf86cd799439011',
              name: 'Diagnostics',
              price: 250,
              quantity: 1,
              warrantyPeriod: 0,
              serialNumbers: [],
            },
          ],
        },
      ),
    ).toBe(true);
  });

  it('returns true when a kanban move omits unchanged line items', () => {
    expect(
      isKanbanBoardWorkspacePatch(
        {
          ...existingSale,
          lineItems: [
            {
              id: 'device-placeholder',
              kind: 'service',
              name: 'iPhone 13',
              price: 0,
              quantity: 1,
            },
          ],
        },
        {
          kind: 'repair',
          status: 'inRepair',
          timeline: boardPayload.timeline,
        },
      ),
    ).toBe(true);
  });

  it('returns true when only kanbanRank changes on a repair sale', () => {
    expect(
      isKanbanBoardWorkspacePatch(existingSale, {
        ...boardPayload,
        status: 'new',
        kanbanRank: 1500,
      }),
    ).toBe(true);
  });

  it('returns false when kanbanRank changes on a product sale', () => {
    expect(
      isKanbanBoardWorkspacePatch(
        { ...existingSale, kind: 'sale' },
        {
          ...boardPayload,
          kind: 'sale',
          status: 'new',
          kanbanRank: 1500,
        },
      ),
    ).toBe(false);
  });
});

describe('isAwayStatusWorkspacePatch', () => {
  const awayPayload = {
    kind: 'repair',
    status: 'away',
    timeline: [
      {
        id: 'system-1',
        author: 'Support',
        message: 'Status changed to "Away".',
        createdAt: '2026-06-09T10:05:00.000Z',
      },
    ],
  };

  it('returns true when only repair status changes to away', () => {
    expect(isAwayStatusWorkspacePatch(existingSale, awayPayload)).toBe(true);
  });

  it('returns true for product sales', () => {
    expect(
      isAwayStatusWorkspacePatch(
        { ...existingSale, kind: 'sale', status: 'reserved' },
        { ...awayPayload, kind: 'sale' },
      ),
    ).toBe(true);
  });

  it('returns false when the target status is not away', () => {
    expect(
      isAwayStatusWorkspacePatch(existingSale, {
        ...awayPayload,
        status: 'inRepair',
      }),
    ).toBe(false);
  });

  it('returns false when status is already away', () => {
    expect(
      isAwayStatusWorkspacePatch(
        { ...existingSale, status: 'away' },
        awayPayload,
      ),
    ).toBe(false);
  });

  it('returns false when line items change with the status', () => {
    expect(
      isAwayStatusWorkspacePatch(existingSale, {
        ...awayPayload,
        lineItems: [
          {
            id: 'item-1',
            kind: 'service',
            name: 'Diagnostics',
            price: 250,
            quantity: 1,
          },
        ],
      }),
    ).toBe(false);
  });

  it('returns false when userNote changes with the away patch', () => {
    expect(
      isAwayStatusWorkspacePatch(existingSale, {
        ...awayPayload,
        userNote: 'Client is away',
      }),
    ).toBe(false);
  });

  it('returns false when master is assigned together with away', () => {
    expect(
      isAwayStatusWorkspacePatch(existingSale, {
        ...awayPayload,
        masterId: 'master-1',
      }),
    ).toBe(false);
  });
});

describe('getSaleFavoritePermission', () => {
  it('requires orders.manage for repair orders', () => {
    expect(getSaleFavoritePermission('repair')).toBe('orders.manage');
  });

  it('requires sales.manage for product sales', () => {
    expect(getSaleFavoritePermission('sale')).toBe('sales.manage');
  });
});

