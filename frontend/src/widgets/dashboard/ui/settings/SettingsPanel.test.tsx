import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { createDefaultSettingsForm } from '../../../../entities/settings';
import type { AppSettingsFormValues } from '../../../../entities/settings';
import * as backupApi from '../../../../entities/backup';
import * as systemDbApi from '../../../../entities/backup';
import { persistPrintFormLayoutOverrides } from '../../model/print-form-local-overrides';
import { SettingsPanel } from './SettingsPanel';
import { useEffect, useRef, useState } from 'react';
import { cleanup } from '@testing-library/react';

const defaultBackups = [
  {
    id: 'project-goods-20260607-100000',
    createdAt: '2026-06-07T10:00:00.000Z',
    updatedAt: '2026-06-07T10:00:01.000Z',
    status: 'completed' as const,
    type: 'manual' as const,
    archiveFile: 'project-goods-20260607-100000.archive.gz',
    sizeBytes: 7,
    author: 'Owner',
    durationMs: 1000,
    error: '',
  },
];

const defaultDbHealth = {
  status: 'ok' as const,
  ok: true,
  readyState: 1,
  latencyMs: 12,
  dbName: 'inventory',
  mongoVersion: '7.0.14',
  uptimeSeconds: 86400,
  connections: { current: 8, available: 92 },
  collectedAt: '2026-07-28T12:00:00.000Z',
};

const defaultDbStats = {
  dbName: 'inventory',
  collectedAt: '2026-07-28T12:00:00.000Z',
  dataSizeBytes: 1200,
  storageSizeBytes: 2400,
  indexSizeBytes: 350,
  collections: [
    {
      name: 'sales',
      count: 10,
      sizeBytes: 1000,
      storageSizeBytes: 2000,
      totalIndexSizeBytes: 300,
      avgObjSizeBytes: 100,
      nindexes: 4,
    },
  ],
  totals: {
    documents: 10,
    dataSizeBytes: 1000,
    storageSizeBytes: 2000,
    totalIndexSizeBytes: 300,
  },
};

beforeEach(() => {
  vi.spyOn(backupApi, 'listBackups').mockResolvedValue(
    defaultBackups,
  );
  vi.spyOn(backupApi, 'createBackup').mockResolvedValue(
    defaultBackups[0],
  );
  vi.spyOn(backupApi, 'deleteBackup').mockResolvedValue({
    id: 'project-goods-20260607-100000',
    deleted: true,
  });
  vi.spyOn(backupApi, 'downloadBackup').mockResolvedValue({
    blob: new Blob(),
    filename: 'project-goods-20260607-100000.archive.gz',
  });
  vi.spyOn(backupApi, 'restoreBackup').mockResolvedValue({
    restoredBackupId: 'project-goods-20260607-100000',
    safetyBackupId: 'project-goods-20260607-100100-safety',
    success: true,
  });
  vi.spyOn(backupApi, 'restoreBackupFromFile').mockResolvedValue({
    restoredArchiveFile: 'project-goods-20260607-100000.archive.gz',
    safetyBackupId: 'project-goods-20260607-100100-safety',
    success: true,
  });
  vi.spyOn(systemDbApi, 'getDbHealth').mockResolvedValue(
    defaultDbHealth,
  );
  vi.spyOn(systemDbApi, 'getDbStats').mockResolvedValue(
    defaultDbStats,
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

const SettingsPanelHarness = () => {
  const [form, setForm] = useState<AppSettingsFormValues>(
    createDefaultSettingsForm,
  );
  const latestFormRef = useRef(form);
  useEffect(() => {
    latestFormRef.current = form;
  }, [form]);

  return (
    <SettingsPanel
      form={form}
      isSaving={false}
      canEditSettings={true}
      canEditPrintForms={true}
      canManageBackups={true}
      onChange={(field, value) =>
        setForm((current) => ({ ...current, [field]: value }))
      }
      onSubmit={() => {
        persistPrintFormLayoutOverrides(
          'employee-test',
          latestFormRef.current.printForms,
        );
      }}
    />
  );
};

const BackupOnlySettingsPanelHarness = () => {
  const [form, setForm] = useState<AppSettingsFormValues>(
    createDefaultSettingsForm,
  );

  return (
    <SettingsPanel
      form={form}
      isSaving={false}
      canEditSettings={false}
      canEditPrintForms={false}
      canManageBackups={true}
      onChange={(field, value) =>
        setForm((current) => ({ ...current, [field]: value }))
      }
      onSubmit={() => undefined}
    />
  );
};

const PrintOnlySettingsPanelHarness = () => {
  const [form, setForm] = useState<AppSettingsFormValues>(
    createDefaultSettingsForm,
  );

  return (
    <SettingsPanel
      form={form}
      isSaving={false}
      canEditSettings={false}
      canEditPrintForms={true}
      canManageBackups={false}
      onChange={(field, value) =>
        setForm((current) => ({ ...current, [field]: value }))
      }
      onSubmit={() => undefined}
    />
  );
};

describe('SettingsPanel', () => {
  it('shows company, print form, backup and database settings tabs', async () => {
    render(<SettingsPanelHarness />);

    expect(
      screen.getByRole('tab', { name: 'Company' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: 'Print forms' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: 'Dashboard' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: 'Backups' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: 'Database' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Orders' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Numbering' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Finance' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Notifications' }),
    ).not.toBeInTheDocument();
  });

  it('allows saving default optional company print fields', async () => {
    render(<SettingsPanelHarness />);

    expect(screen.getByLabelText('Company address')).toHaveValue('');
    expect(screen.getByLabelText('Company ID')).toHaveValue('');
    expect(screen.getByLabelText('Company IBAN')).toHaveValue('');
    expect(screen.getByLabelText('Company e-mail')).toHaveValue('');
    expect(screen.getByLabelText('Company site')).toHaveValue('');
    expect(
      screen.getByRole('button', { name: 'Save settings' }),
    ).toBeEnabled();
  });

  it('disables save when an optional company field is filled with an invalid value', async () => {
    render(<SettingsPanelHarness />);

    fireEvent.change(screen.getByLabelText('Company IBAN'), {
      target: { value: 'bad-iban' },
    });

    expect(
      screen.getByRole('button', { name: 'Save settings' }),
    ).toBeDisabled();
  });

  it('keeps valid company print fields in form state', async () => {
    render(<SettingsPanelHarness />);

    fireEvent.change(screen.getByLabelText('Company address'), {
      target: { value: 'Kyiv, Main street 1' },
    });
    fireEvent.change(screen.getByLabelText('Company ID'), {
      target: { value: '12345678' },
    });
    fireEvent.change(screen.getByLabelText('Company IBAN'), {
      target: { value: 'UA123456789123456789123456789' },
    });
    fireEvent.change(screen.getByLabelText('Company e-mail'), {
      target: { value: 'billing@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Company site'), {
      target: { value: 'https://example.com' },
    });

    expect(screen.getByLabelText('Company address')).toHaveValue(
      'Kyiv, Main street 1',
    );
    expect(screen.getByLabelText('Company ID')).toHaveValue(
      '12345678',
    );
    expect(screen.getByLabelText('Company IBAN')).toHaveValue(
      'UA123456789123456789123456789',
    );
    expect(screen.getByLabelText('Company e-mail')).toHaveValue(
      'billing@example.com',
    );
    expect(screen.getByLabelText('Company site')).toHaveValue(
      'https://example.com',
    );
    expect(
      screen.getByRole('button', { name: 'Save settings' }),
    ).toBeEnabled();
  });

  it('supports print form add, duplicate, delete and live preview', async () => {
    render(<SettingsPanelHarness />);

    fireEvent.click(screen.getByRole('tab', { name: 'Print forms' }));
    expect(screen.getByLabelText('Document template')).toHaveValue(
      'receipt',
    );
    expect(document.body.textContent).toContain('Receipt');
    expect(document.body.textContent).toContain('Services');
    expect(document.body.textContent).toContain('Products');
    expect(document.querySelector('.settings-print-preview-page')?.textContent).toContain('Квитанція');
    expect(document.querySelector('.settings-print-preview-page')?.textContent).toContain('Послуги');
    expect(document.querySelector('.settings-print-preview-page')?.textContent).toContain('Товари');

    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByLabelText('Template name')).toHaveValue(
      'New template',
    );
    expect(
      (
        screen.getByLabelText(
          'Document template',
        ) as HTMLSelectElement
      ).value,
    ).toMatch(/^form-/);
    expect(
      screen.getByRole('button', { name: 'Heading' }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Editable table' }),
    );
    expect(
      screen.getAllByText('Editable table').length,
    ).toBeGreaterThan(1);
    fireEvent.click(screen.getByRole('button', { name: 'Add row' }));

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Duplicate' })[0],
    );
    expect(screen.getByLabelText('Template name')).toHaveValue(
      'New template copy',
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete template' }),
    );
    expect(screen.getByText('New template')).toBeInTheDocument();
  }, 20000);

  it('persists print layout overrides only after Save settings', async () => {
    render(<SettingsPanelHarness />);

    fireEvent.click(screen.getByRole('tab', { name: 'Print forms' }));
    fireEvent.change(screen.getByLabelText('Document template'), {
      target: { value: 'barcode' },
    });

    const topMarginInput = screen.getByLabelText('Top, mm');
    fireEvent.change(topMarginInput, { target: { value: '2.5' } });

    expect(
      window.localStorage.getItem(
        'project-goods.print-form-overrides.employee-test',
      ),
    ).toBeNull();

    fireEvent.click(
      screen.getByRole('button', { name: 'Save settings' }),
    );

    const stored = JSON.parse(
      window.localStorage.getItem(
        'project-goods.print-form-overrides.employee-test',
      ) ?? '{}',
    );

    expect(stored.barcode?.contentMargins?.topMm).toBe(2.5);
  });

  it('switches between built-in print templates in the builder', async () => {
    render(<SettingsPanelHarness />);

    fireEvent.click(screen.getByRole('tab', { name: 'Print forms' }));
    const templateSelect = screen.getByLabelText('Document template');

    expect(templateSelect).toHaveValue('receipt');
    expect(screen.getByLabelText('Template name')).toHaveValue(
      'Receipt',
    );
    expect(
      screen.getByRole('button', { name: /1\. Text/ }),
    ).toBeInTheDocument();

    fireEvent.change(templateSelect, {
      target: { value: 'barcode' },
    });

    expect(screen.getByLabelText('Document template')).toHaveValue(
      'barcode',
    );
    expect(screen.getByLabelText('Template name')).toHaveValue(
      'Barcode',
    );
    expect(screen.getByLabelText('Page size')).toHaveValue('label');
    expect(screen.getByLabelText('Orientation')).toHaveValue(
      'landscape',
    );
    expect(
      screen.getByRole('button', { name: /1\. Barcode/ }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Document template'), {
      target: { value: 'check' },
    });

    expect(screen.getByLabelText('Document template')).toHaveValue(
      'check',
    );
    expect(screen.getByLabelText('Template name')).toHaveValue(
      'Check',
    );
    expect(screen.getByLabelText('Page size')).toHaveValue('A4');
    expect(
      screen.getByRole('button', { name: /1\. Heading/ }),
    ).toBeInTheDocument();
  });

  it('disables save while service name is invalid', async () => {
    render(<SettingsPanelHarness />);

    const serviceName = screen.getByLabelText(
      'Service name in header',
    );
    fireEvent.change(serviceName, { target: { value: '' } });

    expect(
      screen.getByRole('button', { name: 'Save settings' }),
    ).toBeDisabled();
  });

  it('shows only backups and database to a backup-only employee', async () => {
    render(<BackupOnlySettingsPanelHarness />);

    expect(
      screen.queryByRole('tab', { name: 'Company' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('tab', { name: 'Print forms' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: 'Backups' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: 'Database' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Save settings' }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText('project-goods-20260607-100000'),
    ).toBeInTheDocument();
  });

  it('shows only print forms to a print-only employee', () => {
    render(<PrintOnlySettingsPanelHarness />);

    expect(
      screen.queryByRole('tab', { name: 'Company' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: 'Print forms' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('tab', { name: 'Backups' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('tab', { name: 'Database' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Save settings' }),
    ).toBeInTheDocument();
  });

  it('loads database report when Database tab is opened', async () => {
    render(<BackupOnlySettingsPanelHarness />);

    fireEvent.click(screen.getByRole('tab', { name: 'Database' }));

    expect(await screen.findByText('Healthy')).toBeInTheDocument();
    expect(screen.getByText('sales')).toBeInTheDocument();
    expect(systemDbApi.getDbHealth).toHaveBeenCalled();
    expect(systemDbApi.getDbStats).toHaveBeenCalled();
    expect(
      screen.queryByRole('button', { name: 'Save settings' }),
    ).not.toBeInTheDocument();
  });

  it('shows backup restore, restore from file, and delete actions', async () => {
    render(<BackupOnlySettingsPanelHarness />);

    expect(
      screen.getByText(
        /Automatic backup: daily at 15:00 UTC \/ 18:00 Kyiv time/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Restore from file' }),
    ).toHaveClass('success-button');
    expect(
      await screen.findByRole('button', { name: 'Restore' }),
    ).toHaveClass('warning-button');
    expect(
      screen.getByRole('button', { name: 'Delete' }),
    ).toHaveClass('danger-button');
    expect(
      screen.queryByRole('button', { name: 'Open in folder' }),
    ).not.toBeInTheDocument();
  });

  it('shows failed backup errors in a separate card panel', async () => {
    const longError =
      'mongodump was not found. Install MongoDB Database Tools on the backend host or configure BACKUP_CREATE_COMMAND/BACKUP_RESTORE_COMMAND.';

    vi.spyOn(backupApi, 'listBackups').mockResolvedValueOnce([
      {
        id: 'project-goods-20260607-123001',
        createdAt: '2026-06-07T12:30:01.000Z',
        updatedAt: '2026-06-07T12:30:01.000Z',
        status: 'failed',
        type: 'manual',
        archiveFile: 'project-goods-20260607-123001.archive.gz',
        sizeBytes: 0,
        author: 'Temporary Admin',
        durationMs: 0,
        error: longError,
      },
    ]);

    render(<BackupOnlySettingsPanelHarness />);

    expect(
      await screen.findByText('project-goods-20260607-123001'),
    ).toBeInTheDocument();
    expect(screen.getByText('Error')).toBeInTheDocument();
    expect(screen.getByText(longError)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('requires delete confirmation before deleting a backup', async () => {
    render(<BackupOnlySettingsPanelHarness />);

    fireEvent.click(
      await screen.findByRole('button', { name: 'Delete' }),
    );
    expect(backupApi.deleteBackup).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getAllByRole('button', { name: 'Delete' }).at(-1)!,
    );

    expect(backupApi.deleteBackup).toHaveBeenCalledWith(
      'project-goods-20260607-100000',
    );
    expect(
      await screen.findByText('Backup deleted.'),
    ).toBeInTheDocument();
  });

  it('removes deleted backup from the list without showing loading state', async () => {
    let resolveList:
      | ((value: typeof defaultBackups) => void)
      | undefined;
    vi.spyOn(backupApi, 'listBackups')
      .mockResolvedValueOnce(defaultBackups)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveList = resolve;
          }),
      );

    render(<BackupOnlySettingsPanelHarness />);

    expect(
      await screen.findByText('project-goods-20260607-100000'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Delete' }).at(-1)!,
    );

    expect(
      await screen.findByText('Backup deleted.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Loading backups...'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText('project-goods-20260607-100000'),
    ).not.toBeInTheDocument();
    expect(screen.getByText('No backups yet.')).toBeInTheDocument();

    resolveList?.([]);
  });

  it('requires RESTORE before enabling restore confirmation', async () => {
    render(<BackupOnlySettingsPanelHarness />);

    fireEvent.click(
      await screen.findByRole('button', { name: 'Restore' }),
    );
    expect(
      screen.getAllByRole('button', { name: 'Restore' }).at(-1),
    ).toBeDisabled();

    fireEvent.change(
      screen.getByLabelText('Type RESTORE to confirm'),
      {
        target: { value: 'RESTORE' },
      },
    );

    expect(
      screen.getAllByRole('button', { name: 'Restore' }).at(-1),
    ).toBeEnabled();
  });

  it('restores a backup from a selected file after confirmation', async () => {
    render(<BackupOnlySettingsPanelHarness />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Restore from file' }),
    );

    const confirmButton = screen
      .getAllByRole('button', {
        name: 'Restore from file',
      })
      .at(-1)!;
    expect(confirmButton).toBeDisabled();

    const file = new File(
      ['archive'],
      'project-goods-20260607-100000.archive.gz',
      {
        type: 'application/gzip',
      },
    );
    fireEvent.change(screen.getByLabelText('Backup archive file'), {
      target: { files: [file] },
    });
    expect(
      screen.getByText('project-goods-20260607-100000.archive.gz'),
    ).toBeInTheDocument();
    expect(confirmButton).toBeDisabled();

    fireEvent.change(
      screen.getByLabelText('Type RESTORE to confirm'),
      {
        target: { value: 'RESTORE' },
      },
    );
    expect(confirmButton).toBeEnabled();

    fireEvent.click(confirmButton);

    expect(backupApi.restoreBackupFromFile).toHaveBeenCalledWith(
      file,
      'RESTORE',
    );
    expect(
      await screen.findByText(
        'Backup file restored. Safety backup: project-goods-20260607-100100-safety.',
      ),
    ).toBeInTheDocument();
  });

  it('shows restore-from-file errors inside the modal', async () => {
    vi.spyOn(backupApi, 'restoreBackupFromFile').mockRejectedValue(
      new Error('Backup archive file must end with .archive.gz.'),
    );
    render(<BackupOnlySettingsPanelHarness />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Restore from file' }),
    );

    const file = new File(
      ['archive'],
      'project-goods-20260812-045952.archive (1).gz',
      { type: 'application/gzip' },
    );
    fireEvent.change(screen.getByLabelText('Backup archive file'), {
      target: { files: [file] },
    });
    fireEvent.change(
      screen.getByLabelText('Type RESTORE to confirm'),
      {
        target: { value: 'RESTORE' },
      },
    );

    fireEvent.click(
      screen
        .getAllByRole('button', { name: 'Restore from file' })
        .at(-1)!,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Backup archive file must end with .archive.gz.',
    );
    // Modal stays open so the operator can fix the file selection
    expect(
      screen.getByLabelText('Backup archive file'),
    ).toBeInTheDocument();
  });
  it('shows a toast notification with "Backup created." after creating a backup', async () => {
    render(<BackupOnlySettingsPanelHarness />);

    const createButton = await screen.findByRole('button', {
      name: 'Create backup',
    });
    fireEvent.click(createButton);

    expect(backupApi.createBackup).toHaveBeenCalled();
    const toast = await screen.findByRole('status');
    expect(toast).toHaveTextContent('Backup created.');
    expect(toast).toHaveClass('toast', 'toast-success');
  });

  it('renders settings tabs as clean anchor links, preserves keyboard nav, and replaces forbidden URL tabs', () => {
    window.history.replaceState(
      null,
      '',
      '/?page=settings&settingsTab=company&saleId=sale-1',
    );
    render(<SettingsPanelHarness />);

    const companyTab = screen.getByRole('tab', { name: 'Company' });
    const printTab = screen.getByRole('tab', { name: 'Print forms' });

    expect(companyTab.tagName).toBe('A');
    expect(companyTab).toHaveAttribute('href', '/?page=settings&settingsTab=company');
    expect(printTab.tagName).toBe('A');
    expect(printTab).toHaveAttribute('href', '/?page=settings&settingsTab=print');

    const ctrlClick = createEvent.click(printTab, { button: 0, ctrlKey: true });
    fireEvent(printTab, ctrlClick);
    expect(ctrlClick.defaultPrevented).toBe(false);
    expect(printTab).toHaveAttribute('aria-selected', 'false');

    const middleClick = createEvent.click(printTab, { button: 1 });
    fireEvent(printTab, middleClick);
    expect(middleClick.defaultPrevented).toBe(false);
    expect(printTab).toHaveAttribute('aria-selected', 'false');

    const plainClick = createEvent.click(printTab, { button: 0 });
    fireEvent(printTab, plainClick);
    expect(plainClick.defaultPrevented).toBe(true);
    expect(printTab).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowLeft' });
    expect(companyTab).toHaveAttribute('aria-selected', 'true');
  });
});
