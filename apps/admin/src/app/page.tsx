import { Button } from '@repo/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@repo/ui/card';

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-neutral-50 p-8">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Admin</CardTitle>
          <CardDescription>Backoffice app, scaffolded with Next.js and Tailwind CSS.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-neutral-600">
            This app shares its UI components with the web app via the{' '}
            <code className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs">@repo/ui</code> package.
          </p>
        </CardContent>
        <CardFooter>
          <Button variant="secondary">Sign in</Button>
        </CardFooter>
      </Card>
    </div>
  );
}
