import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { CheckCircle2, Copy, Github } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export default function GitHubSetup() {
  const [repoName, setRepoName] = useState('phi-pii-redaction-tool');
  const [description, setDescription] = useState('HIPAA & FERPA compliant PHI/PII redaction tool for document processing');
  const [isPrivate, setIsPrivate] = useState(false);
  const [createdRepo, setCreatedRepo] = useState<any>(null);
  const { toast } = useToast();

  const { data: userData } = useQuery<{ success: boolean; user: { login: string; email?: string } }>({
    queryKey: ['/api/github/user'],
  });

  const createRepoMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest('POST', '/api/github/create-repo', { 
        name: repoName, 
        description, 
        isPrivate 
      });
      return await response.json();
    },
    onSuccess: (data: any) => {
      if (data.success) {
        setCreatedRepo(data.repo);
        toast({
          title: 'Repository created!',
          description: `${data.repo.full_name} has been created successfully.`,
        });
      } else {
        toast({
          title: 'Error',
          description: data.error || 'Failed to create repository',
          variant: 'destructive'
        });
      }
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.message || 'Failed to create repository',
        variant: 'destructive'
      });
    }
  });

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({
      title: 'Copied!',
      description: 'Command copied to clipboard',
    });
  };

  const gitCommands = createdRepo ? [
    'git init',
    'git add .',
    'git commit -m "Initial commit: PHI/PII redaction tool"',
    `git branch -M main`,
    `git remote add origin ${createdRepo.clone_url}`,
    'git push -u origin main'
  ] : [];

  return (
    <div className="container mx-auto py-8 max-w-4xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2 flex items-center gap-2">
          <Github className="w-8 h-8" />
          Create GitHub Repository
        </h1>
        <p className="text-muted-foreground">
          Set up a new GitHub repository for your PHI/PII redaction tool
        </p>
      </div>

      {userData?.user && (
        <Alert className="mb-6">
          <AlertDescription>
            Connected as <strong>{userData.user.login}</strong> ({userData.user.email || 'No email'})
          </AlertDescription>
        </Alert>
      )}

      {!createdRepo ? (
        <Card>
          <CardHeader>
            <CardTitle>Repository Details</CardTitle>
            <CardDescription>
              Configure your new GitHub repository
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="repo-name">Repository Name</Label>
              <Input
                id="repo-name"
                value={repoName}
                onChange={(e) => setRepoName(e.target.value)}
                placeholder="my-awesome-project"
                data-testid="input-repo-name"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="A brief description of your project"
                rows={3}
                data-testid="input-description"
              />
            </div>

            <div className="flex items-center space-x-2">
              <Switch
                id="private"
                checked={isPrivate}
                onCheckedChange={setIsPrivate}
                data-testid="switch-private"
              />
              <Label htmlFor="private">Private repository</Label>
            </div>

            <Button
              onClick={() => createRepoMutation.mutate()}
              disabled={!repoName || createRepoMutation.isPending}
              className="w-full"
              data-testid="button-create-repo"
            >
              {createRepoMutation.isPending ? 'Creating...' : 'Create Repository'}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          <Alert className="border-green-500">
            <CheckCircle2 className="h-4 w-4 text-green-500" />
            <AlertDescription>
              Repository <strong>{createdRepo.full_name}</strong> created successfully!
            </AlertDescription>
          </Alert>

          <Card>
            <CardHeader>
              <CardTitle>Repository Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Label className="text-sm text-muted-foreground">URL</Label>
                <div className="flex items-center gap-2 mt-1">
                  <Input
                    value={createdRepo.html_url}
                    readOnly
                    className="flex-1"
                    data-testid="text-repo-url"
                  />
                  <Button
                    size="icon"
                    variant="outline"
                    onClick={() => window.open(createdRepo.html_url, '_blank')}
                    data-testid="button-open-repo"
                  >
                    <Github className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Next Steps: Push Your Code</CardTitle>
              <CardDescription>
                Run these commands in the Shell to push your code to GitHub
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {gitCommands.map((cmd, index) => (
                  <div key={index} className="flex items-center gap-2 group">
                    <code className="flex-1 bg-muted px-3 py-2 rounded text-sm font-mono">
                      {cmd}
                    </code>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => copyToClipboard(cmd)}
                      data-testid={`button-copy-${index}`}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>

              <Alert className="mt-4">
                <AlertDescription>
                  <strong>Note:</strong> Open the Shell tab in Replit and run these commands one by one to push your code to the new repository.
                </AlertDescription>
              </Alert>
            </CardContent>
          </Card>

          <Button
            variant="outline"
            onClick={() => setCreatedRepo(null)}
            className="w-full"
            data-testid="button-create-another"
          >
            Create Another Repository
          </Button>
        </div>
      )}
    </div>
  );
}
