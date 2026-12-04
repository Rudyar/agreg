import { useState } from 'react';
import type { User } from 'oidc-client-ts';
import { signOut } from '@/auth/session';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { type ThemeChoice, useTheme } from '@/lib/theme';
import { YouTubeAccount } from './YouTubeAccount';

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' }
];

export function SettingsPage({ user }: { user: User }) {
  const { theme, setTheme } = useTheme();
  const [signingOut, setSigningOut] = useState(false);
  const name = user.profile.name ?? user.profile.email ?? 'Signed in';
  const email = user.profile.name ? user.profile.email : undefined;

  return (
    <main className="mx-auto grid max-w-2xl gap-6 px-4 py-8 sm:px-8">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center gap-3">
          <Avatar className="size-10">
            <AvatarFallback>{name.charAt(0).toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{name}</p>
            <p className="truncate text-sm text-muted-foreground">
              {email ?? 'Signed in with Google'}
            </p>
          </div>
          <Button
            variant="outline"
            disabled={signingOut}
            onClick={() => {
              setSigningOut(true);
              void signOut();
            }}
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Connected accounts</CardTitle>
          <CardDescription>
            Where Agreg reads your content from.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <YouTubeAccount />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
        </CardHeader>
        <CardContent>
          <ToggleGroup
            type="single"
            variant="outline"
            aria-label="Theme"
            value={theme}
            onValueChange={value => {
              // Radix sends '' when the active item is clicked again.
              if (value) setTheme(value as ThemeChoice);
            }}
          >
            {THEMES.map(option => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className="px-4"
              >
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </CardContent>
      </Card>
    </main>
  );
}
