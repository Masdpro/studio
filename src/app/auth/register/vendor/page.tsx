import { CustomerFirst } from '@/components/auth/CustomerFirst';
import { VendorRegistrationForm } from '@/components/auth/VendorRegistrationForm';

export default function VendorRegistrationPage() {
  return (
    <div className="container mx-auto py-12">
      <CustomerFirst what="store"><VendorRegistrationForm /></CustomerFirst>
    </div>
  );
}
