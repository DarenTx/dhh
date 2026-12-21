/** Styles shared by the property-detail tab subcomponents. */
export const PROPERTY_TAB_STYLES = `
    .action-bar {
      display: flex;
      justify-content: flex-end;
      margin-bottom: 1rem;
    }
    .btn-primary {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      padding: 0.5rem 1rem;
      background: var(--blue-700);
      color: var(--white);
      border: none;
      border-radius: 0.375rem;
      font-size: 0.9375rem;
      font-weight: 500;
      cursor: pointer;
      &:hover {
        background: var(--blue-800);
      }
    }
    .btn-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.375rem;
      min-height: 2.25rem;
      padding: 0.375rem 0.75rem;
      font-size: 0.875rem;
      font-weight: 600;
      border: 1px solid var(--slate-200);
      border-radius: 0.375rem;
      background: var(--white);
      cursor: pointer;
      color: var(--slate-700);
      &:hover {
        background: var(--slate-50);
      }
    }
    .btn-icon-primary {
      color: var(--blue-700);
      border-color: var(--blue-200);
      &:hover {
        background: var(--blue-100);
      }
    }
    .btn-icon-danger {
      color: var(--danger);
      border-color: var(--danger-bg-soft);
      &:hover {
        background: var(--danger-soft);
      }
    }
    .lease-card {
      background: var(--white);
      border: 1px solid var(--slate-200);
      border-radius: 0.5rem;
      padding: 1rem;
      margin-bottom: 0.75rem;
    }
    .loading {
      color: var(--slate-500);
    }
    .empty {
      color: var(--slate-600);
    }
`;
