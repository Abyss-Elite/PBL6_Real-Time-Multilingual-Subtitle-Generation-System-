import { AuthLayout } from "@/widgets/auth/AuthLayout";
import { LoginForm } from "@/features/auth/ui/LoginForm";

export default function LoginPage() {
  return (
    <AuthLayout
      title="Welcome back!"
      subtitle="Sign in to continue to AbyssLive"
    >
      <LoginForm />
    </AuthLayout>
  );
}