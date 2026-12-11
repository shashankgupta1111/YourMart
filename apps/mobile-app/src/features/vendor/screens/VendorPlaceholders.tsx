import React from 'react';
import { UserRole } from '@yourmart/shared-types';
import { WorkspacePlaceholderScreen } from '../../../components/WorkspacePlaceholderScreen';

export function VendorDashboardPlaceholderScreen() {
  return (
    <WorkspacePlaceholderScreen
      accountType={UserRole.VENDOR}
      title="Vendor Dashboard"
      description="Real-time storefront KPIs, pending order queue, and shop availability."
      icon="dashboard"
    />
  );
}

export function VendorLiveOrdersPlaceholderScreen() {
  return (
    <WorkspacePlaceholderScreen
      accountType={UserRole.VENDOR}
      title="Live Orders"
      description="Accept incoming orders, mark ready for pickup, and coordinate dispatch."
      icon="zap"
    />
  );
}

export function VendorCataloguePlaceholderScreen() {
  return (
    <WorkspacePlaceholderScreen
      accountType={UserRole.VENDOR}
      title="Catalogue & Inventory"
      description="Manage SKUs, pricing, stock levels, and product photos."
      icon="package"
    />
  );
}

export function VendorSubscriptionPlaceholderScreen() {
  return (
    <WorkspacePlaceholderScreen
      accountType={UserRole.VENDOR}
      title="Billing & Plans"
      description="Manage your YourMart vendor subscription tier and invoices."
      icon="card"
    />
  );
}

export function VendorSettingsPlaceholderScreen() {
  return (
    <WorkspacePlaceholderScreen
      accountType={UserRole.VENDOR}
      title="Store Settings"
      description="Configure shop hours, delivery radius, KYC status, and workspace account."
      icon="settings"
    />
  );
}

export function VendorStackPlaceholderScreen({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <WorkspacePlaceholderScreen
      accountType={UserRole.VENDOR}
      title={title}
      description={description}
    />
  );
}
