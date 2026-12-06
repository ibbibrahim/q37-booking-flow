import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

// Shown instead of an endless spinner when a request can't be loaded (invalid id, 403, 404, ...).
export function CreativeRequestLoadError({ message }: { message: string }) {
  const navigate = useNavigate();
  return (
    <div className="max-w-xl mx-auto py-16">
      <Card>
        <CardContent className="flex flex-col items-center gap-4 pt-6 text-center">
          <p className="text-base font-semibold text-card-foreground">{message}</p>
          <Button variant="outline" onClick={() => navigate('/creative-requests')}>
            Back to requests
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
