import type React from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  Employee,
  EmployeeFormValues,
} from '../../../../entities/employee';
import type { Sale } from '../../../../entities/sale';
import {
  getDashboardHref,
  getEmployeesTabFromUrl,
  isEmployeesTab,
  isPlainLeftClick,
  type EmployeesTab,
} from '../../../../shared/config/routing';
import { EmployeeInformationPanel } from './EmployeeInformationPanel';
import { EmployeeManagementPanel } from './EmployeeManagementPanel';

export type { EmployeesTab };

const employeesTabStorageKey = 'project-goods.employees-active-tab';

export interface EmployeesPanelProps {
  employees: Employee[];
  sales: Sale[];
  form: EmployeeFormValues;
  isLoading: boolean;
  isSalesLoading: boolean;
  isSaving: boolean;
  isEditing: boolean;
  canManageEmployees: boolean;
  canManageOwnerAccounts: boolean;
  currentEmployeeId: string;
  onChange: <K extends keyof EmployeeFormValues>(
    field: K,
    value: EmployeeFormValues[K],
  ) => void;
  onSubmit: () => void | Promise<boolean | void>;
  onCancelEdit: () => void;
  onEdit: (employee: Employee) => void;
  onDelete: (employee: Employee) => void;
  syncedEmployeesTab?: EmployeesTab | null;
  onNavigateEmployeesTab?: (
    tab: EmployeesTab,
    options?: { replace?: boolean; previousTab?: EmployeesTab },
  ) => void;
};

export const EmployeesPanel: React.FC<EmployeesPanelProps> = ({
  employees,
  sales,
  form,
  isLoading,
  isSalesLoading,
  isSaving,
  isEditing,
  canManageEmployees,
  canManageOwnerAccounts,
  currentEmployeeId,
  onChange,
  onSubmit,
  onCancelEdit,
  onEdit,
  onDelete,
  syncedEmployeesTab = null,
  onNavigateEmployeesTab,
}) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<EmployeesTab>(() => {
    const urlTab = syncedEmployeesTab ?? getEmployeesTabFromUrl();
    if (urlTab) return urlTab;
    try {
      const stored = window.localStorage.getItem(employeesTabStorageKey);
      return isEmployeesTab(stored) ? stored : 'employees';
    } catch {
      return 'employees';
    }
  });

  useEffect(() => {
    if (syncedEmployeesTab) {
      setActiveTab(syncedEmployeesTab);
    }
  }, [syncedEmployeesTab]);

  useEffect(() => {
    try {
      window.localStorage.setItem(employeesTabStorageKey, activeTab);
    } catch {
      // Ignore localStorage write errors.
    }
  }, [activeTab]);

  const handleTabChange = (nextTab: EmployeesTab) => {
    const previousTab = activeTab;
    setActiveTab(nextTab);
    onNavigateEmployeesTab?.(nextTab, { previousTab });
  };

  const tabs: Array<{ key: EmployeesTab; labelKey: string }> = [
    { key: 'employees', labelKey: 'employees.tabs.employees' },
    { key: 'information', labelKey: 'employees.tabs.information' },
  ];

  return (
    <section className="employees-panel orders-page">
      <div className="orders-tabs" role="tablist" aria-label={t('employees.tabs.ariaLabel')}>
        {tabs.map((tab) => (
          <a
            key={tab.key}
            href={getDashboardHref('employees', { employeesTab: tab.key })}
            role="tab"
            aria-selected={activeTab === tab.key}
            className={activeTab === tab.key ? 'orders-tab orders-tab-active' : 'orders-tab'}
            onClick={(event) => {
              if (!isPlainLeftClick(event)) return;
              event.preventDefault();
              handleTabChange(tab.key);
            }}
          >
            {t(tab.labelKey)}
          </a>
        ))}
      </div>

      {activeTab === 'employees' ? (
        <EmployeeManagementPanel
          employees={employees}
          form={form}
          isLoading={isLoading}
          isSaving={isSaving}
          isEditing={isEditing}
          canManageEmployees={canManageEmployees}
          canManageOwnerAccounts={canManageOwnerAccounts}
          currentEmployeeId={currentEmployeeId}
          onChange={onChange}
          onSubmit={onSubmit}
          onCancelEdit={onCancelEdit}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ) : (
        <EmployeeInformationPanel
          employees={employees}
          sales={sales}
          isLoading={isSalesLoading}
          currentEmployeeId={currentEmployeeId}
        />
      )}
    </section>
  );
};