import type { ReactNode } from 'react';
import { AgregMark } from '@/components/brand/AgregMark';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';

type Props = {
  title: string;
  description?: string;
  children?: ReactNode;
};

/** Shared frame for the full-page screens before sign-in. */
export function CenteredCard({ title, description, children }: Props) {
  return (
    <main className="flex min-h-svh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <AgregMark className="mb-4 size-10" />
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        {children && <CardContent>{children}</CardContent>}
      </Card>
    </main>
  );
}
