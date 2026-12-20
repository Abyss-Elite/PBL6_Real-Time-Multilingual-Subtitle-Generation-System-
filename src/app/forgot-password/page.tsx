import { AuthLayout } from "@/widgets/auth/AuthLayout";
import { ForgotPasswordForm } from "@/features/auth/ui/ForgotPasswordForm";

export default function ForgotPasswordPage() {
  return (
    <AuthLayout
      title="Forgot your password?"
      subtitle="Enter your email address and we'll help you reset your password."
    >
      <ForgotPasswordForm />
    </AuthLayout>
  );
}