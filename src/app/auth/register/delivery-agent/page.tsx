import { CustomerFirst } from '@/components/auth/CustomerFirst';
import { DeliveryAgentRegistrationForm } from '@/components/auth/DeliveryAgentRegistrationForm';

export default function DeliveryAgentRegistrationPage() {
  return (
    <div className="container mx-auto py-12">
      <CustomerFirst what="delivery profile"><DeliveryAgentRegistrationForm /></CustomerFirst>
    </div>
  );
}
