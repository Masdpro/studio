import { Suspense } from 'react';
import { CustomerRegistrationForm } from '@/components/auth/CustomerRegistrationForm';

export default function CustomerRegistrationPage() {
  return (
    <div className="container mx-auto py-12">
      <Suspense><CustomerRegistrationForm /></Suspense>
    </div>
  );
}
