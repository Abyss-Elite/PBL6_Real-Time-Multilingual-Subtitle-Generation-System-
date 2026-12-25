
export interface User {
  id: string;
  email: string;
  displayName: string | null;
  role?: "USER" | "ADMIN";
  createdAt: string;
  updatedAt: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  displayName: string;
}

export interface AuthResponse {
  success: boolean;
  message: string;
  data: {
    user: User;
    accessToken: string;
    refreshToken: string;
  };
  
}

export interface RegisterResponse {
  success: boolean;
  message: string;
  data: { email: string };
}

export interface MessageResponse {
  success: boolean;
  message: string;
}

export interface ForgotPasswordResponse {
  success: boolean;
  message: string;
}
