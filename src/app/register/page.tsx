import { AuthLayout } from "@/widgets/auth/AuthLayout";
import { RegisterForm } from "@/features/auth/ui/RegisterForm";

export default function RegisterPage() {
  return (
    <AuthLayout
      title="Create your account"
      subtitle="Start breaking language barriers today."
    >
      <RegisterForm />
    </AuthLayout>
  );
}