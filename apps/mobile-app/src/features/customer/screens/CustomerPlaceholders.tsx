import React from 'react';
import { UserRole } from '@yourmart/shared-types';
import { WorkspacePlaceholderScreen } from '../../../components/WorkspacePlaceholderScreen';

export function CustomerHomePlaceholderScreen() {
  return (
    <WorkspacePlaceholderScreen
      accountType={UserRole.CUSTOMER}
      title="Customer Home"
      description="Discover nearby hyperlocal stores, fresh groceries, and 15-minute essentials."
      icon="home"
    />
  );
}

export function CustomerOrdersPlaceholderScreen() {
  return (
    <WorkspacePlaceholderScreen
      accountType={UserRole.CUSTOMER}
      title="My Orders"
      description="View active deliveries, past receipts, and one-tap reorder history."
      icon="package"
    />
  );
}

export function CustomerNotificationsPlaceholderScreen() {
  return (
    <WorkspacePlaceholderScreen
      accountType={UserRole.CUSTOMER}
      title="Notifications"
      description="Order status alerts, dispatch notifications, and payment updates."
      icon="bell"
    />
  );
}

export function CustomerProfilePlaceholderScreen() {
  return (
    <WorkspacePlaceholderScreen
      accountType={UserRole.CUSTOMER}
      title="Customer Profile"
      description="Manage saved delivery addresses, preferences, and account settings."
      icon="user"
    />
  );
}

export function CustomerStackPlaceholderScreen({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <WorkspacePlaceholderScreen
      accountType={UserRole.CUSTOMER}
      title={title}
      description={description}
    />
  );
}
