import { CenteredCard } from './CenteredCard';

export function ConfigErrorScreen({ missing }: { missing: string[] }) {
  return (
    <CenteredCard
      title="Missing configuration"
      description="Add these variables to apps/web/.env.local, then restart the dev server."
    >
      <ul className="list-disc pl-5 font-mono text-sm">
        {missing.map(key => (
          <li key={key}>{key}</li>
        ))}
      </ul>
    </CenteredCard>
  );
}
