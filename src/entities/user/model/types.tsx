export interface User {
  id: string;
  email: string;
  displayName: string | null;
  createdAt?: string;
  updatedAt?: string;
}