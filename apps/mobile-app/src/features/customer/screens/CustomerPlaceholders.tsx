import React from 'react';
import { UserRole } from '@yourmart/shared-types';
import { WorkspacePlaceholderScreen } from '../../../components/WorkspacePlaceholderScreen';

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
