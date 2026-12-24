'use client';

import { Button } from '@/components/ui/button';

export const ReloadButton = () => (
  <Button variant="outline" onClick={() => window.location.reload()}>Reintentar</Button>
);
