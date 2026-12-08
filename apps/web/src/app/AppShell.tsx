import type { User } from 'oidc-client-ts';
import { Link, NavLink, Outlet } from 'react-router';
import { AgregMark } from '@/components/brand/AgregMark';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { NAV_ITEMS } from './navigation';

/** Signed-in layout: one top bar on every screen size, then the page. */
export function AppShell({ user }: { user: User }) {
  const initial = (user.profile.name ?? user.profile.email ?? '?')
    .charAt(0)
    .toUpperCase();

  return (
    <>
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:px-8">
          <Link
            to="/"
            className="mr-auto flex items-center gap-2 text-lg font-semibold tracking-tight"
          >
            <AgregMark />
            agreg
          </Link>

          <nav aria-label="Main" className="flex gap-1">
            {NAV_ITEMS.map(item => (
              <NavLink
                key={item.to}
                to={item.to}
                // Library stays active on a playlist page; Feed only on /.
                end={item.to === '/'}
                className={({ isActive }) =>
                  buttonVariants({ variant: isActive ? 'secondary' : 'ghost' })
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <Button asChild variant="ghost" size="icon" className="rounded-full">
            <Link to="/settings" aria-label="Settings">
              <Avatar>
                <AvatarFallback>{initial}</AvatarFallback>
              </Avatar>
            </Link>
          </Button>
        </div>
      </header>
      <Outlet />
    </>
  );
}
