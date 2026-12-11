import React from 'react';
import { UserRole } from '@yourmart/shared-types';
import { WorkspacePlaceholderScreen } from '../../../components/WorkspacePlaceholderScreen';

export function DeliveryJobsFeedPlaceholderScreen() {
  return (
    <WorkspacePlaceholderScreen
      accountType={UserRole.DELIVERY_PARTNER}
      title="Available Deliveries"
      description="View nearby verified pickup jobs and accept deliveries in your zone."
      icon="package"
    />
  );
}

export function DeliveryActiveTripPlaceholderScreen() {
  return (
    <WorkspacePlaceholderScreen
      accountType={UserRole.DELIVERY_PARTNER}
      title="Active Trip"
      description="Navigate pickup-to-drop routes, share live GPS, and verify handover OTP."
      icon="navigation"
    />
  );
}

export function DeliveryEarningsPlaceholderScreen() {
  return (
    <WorkspacePlaceholderScreen
      accountType={UserRole.DELIVERY_PARTNER}
      title="Partner Earnings"
      description="Track completed payouts, daily incentives, and settlement history."
      icon="wallet"
    />
  );
}

export function DeliveryProfilePlaceholderScreen() {
  return (
    <WorkspacePlaceholderScreen
      accountType={UserRole.DELIVERY_PARTNER}
      title="Partner Profile"
      description="Manage online/offline shift toggle, vehicle KYC, and workspace session."
      icon="user"
    />
  );
}

export function DeliveryStackPlaceholderScreen({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <WorkspacePlaceholderScreen
      accountType={UserRole.DELIVERY_PARTNER}
      title={title}
      description={description}
    />
  );
}
