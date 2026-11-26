// Public DTOs follow the proposed backend v1 contract. Review changes with service owners.
export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  correlationId?: string;
  details?: unknown;
}

export type PaymentMethod = "COD" | "BANK_TRANSFER" | "EWALLET";
