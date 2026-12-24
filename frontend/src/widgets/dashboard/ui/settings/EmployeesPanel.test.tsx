import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmployeesPanel } from './EmployeesPanel';

vi.mock('./EmployeeManagementPanel', () => ({
  EmployeeManagementPanel: () => <div>Employee management content</div>,
}));

vi.mock('./EmployeeInformationPanel', () => ({
  EmployeeInformationPanel: () => <div>Employee information content</div>,
}));

const defaultProps = {
  employees: [],
  sales: [],
  form: {
    name: '',
    phone: '',
    email: '',
    username: '',
    password: '',
    role: 'manager' as const,
    permissions: [],
    isActive: true,
    note: '',
    cashboxIds: [],
  },
  isLoading: false,
  isSalesLoading: false,
  isSaving: false,
  isEditing: false,
  canManageEmployees: true,
  canManageOwnerAccounts: true,
  currentEmployeeId: 'emp-1',
  onChange: vi.fn(),
  onSubmit: vi.fn(),
  onCancelEdit: vi.fn(),
  onEdit: vi.fn(),
  onDelete: vi.fn(),
};

describe('EmployeesPanel', () => {
  afterEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('renders employees tabs as clean anchor links and respects URL tab + click modifiers', () => {
    window.history.replaceState(
      null,
      '',
      '/?page=employees&employeesTab=information',
    );
    const onNavigateEmployeesTab = vi.fn();

    render(
      <EmployeesPanel
        {...defaultProps}
        syncedEmployeesTab="information"
        onNavigateEmployeesTab={onNavigateEmployeesTab}
      />,
    );

    expect(screen.getByText('Employee information content')).toBeInTheDocument();

    const employeesTab = screen.getByRole('tab', {
      name: /^(employees|співробітники)$/i,
    });
    const infoTab = screen.getByRole('tab', {
      name: /^(information|інформація)$/i,
    });

    expect(employeesTab.tagName).toBe('A');
    expect(employeesTab).toHaveAttribute(
      'href',
      '/?page=employees&employeesTab=employees',
    );
    expect(infoTab.tagName).toBe('A');
    expect(infoTab).toHaveAttribute(
      'href',
      '/?page=employees&employeesTab=information',
    );
    expect(infoTab).toHaveAttribute('aria-selected', 'true');

    const ctrlClick = createEvent.click(employeesTab, {
      button: 0,
      ctrlKey: true,
    });
    fireEvent(employeesTab, ctrlClick);
    expect(ctrlClick.defaultPrevented).toBe(false);
    expect(onNavigateEmployeesTab).not.toHaveBeenCalled();

    const middleClick = createEvent.click(employeesTab, { button: 1 });
    fireEvent(employeesTab, middleClick);
    expect(middleClick.defaultPrevented).toBe(false);
    expect(onNavigateEmployeesTab).not.toHaveBeenCalled();

    const plainClick = createEvent.click(employeesTab, { button: 0 });
    fireEvent(employeesTab, plainClick);
    expect(plainClick.defaultPrevented).toBe(true);
    expect(onNavigateEmployeesTab).toHaveBeenCalledWith('employees', {
      previousTab: 'information',
    });
    expect(screen.getByText('Employee management content')).toBeInTheDocument();
  });
});
